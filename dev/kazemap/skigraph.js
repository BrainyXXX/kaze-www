// Kaze M2 — graf ośrodka: trasy w dół, wyciągi w górę. Czysty JS (bez Reacta), testowany w tests/skigraph.test.mjs.
//  • trasa: gęsto co ~25 m, zawsze z góry na dół (kierunek z profilu wysokości z OpenSkiMap)
//  • wyciąg: stacja dolna → górna; kolejką linową i gondolą da się też zjechać na dół
//  • przejścia: z trasy na trasę tylko tam, gdzie się stykają (≤ 30 m) i nie trzeba podchodzić pod górę;
//    do i z wyciągu: dojście do 70 m od stacji
//  • filtr trudności: 'easy' = zielone i niebieskie, 'red' = do czerwonych, 'all' = wszystkie
// Wynik: kroki („Krzesło B1 → Niebieska 3 → …”), czas dotarcia, linia do narysowania (świecąca ścieżka 3D).

const R = 6371000;
const rad = (d) => (d * Math.PI) / 180;
export function dist(a, b) {
  const dLat = rad(b[0] - a[0]), dLng = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

// trudność → poziom filtra (konwencja europejska: zielona novice, niebieska easy, czerwona intermediate, czarna advanced/expert)
export const LEVEL = { novice: 0, easy: 0, intermediate: 1, advanced: 2, expert: 2, freeride: 3, extreme: 3 };
export const FILTER = { easy: 0, red: 1, all: 3 };
// średnia prędkość zjazdu z przystankami (m/s) — do szacowania czasu dotarcia
const RUN_SPEED = { novice: 3.6, easy: 4.6, intermediate: 5.6, advanced: 6.1, expert: 6.1, freeride: 4.4, extreme: 4.0 };
// prędkość wyciągu (m/s) gdy OSM nie podaje czasu jazdy
const LIFT_SPEED = { cable_car: 9, gondola: 5, mixed_lift: 5, chair_lift: 2.3, drag_lift: 3, 't-bar': 3, 'j-bar': 3, platter: 3, rope_tow: 2, magic_carpet: 0.8, zip_line: 8, funicular: 8 };
const DOWN_OK = new Set(['cable_car', 'gondola', 'mixed_lift', 'funicular']);
const WALK = 1.1; // m/s w butach narciarskich
const STEP = 25;  // gęstość węzłów na trasie
const JOIN = 30;  // trasa ↔ trasa
const STATION = 70; // trasa ↔ stacja wyciągu
const WAIT = 120; // domyślne czekanie pod wyciągiem (zastąpi je kolejka z tłumu w M4)
const DOWN_PENALTY = 900; // zjazd kolejką w dół tylko wtedy, gdy nie da się zjechać na nartach w wybranym filtrze

function lineLen(g) { let s = 0; for (let i = 1; i < g.length; i++) s += dist(g[i - 1], g[i]); return s; }

/** Punkty co ~step metrów wzdłuż linii, z odległością od początku. */
export function densify(g, step = STEP) {
  const out = [{ p: g[0], d: 0 }];
  let acc = 0;
  for (let i = 1; i < g.length; i++) {
    const a = g[i - 1], b = g[i], seg = dist(a, b);
    const n = Math.max(1, Math.round(seg / step));
    for (let k = 1; k <= n; k++) {
      const f = k / n;
      out.push({ p: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], d: acc + seg * f });
    }
    acc += seg;
  }
  return out;
}

/** Wysokość w odległości d od początku trasy (profil co `step` m). */
export function eleAt(profile, step, d) {
  if (!profile?.length) return null;
  const x = d / (step || STEP);
  const i = Math.max(0, Math.min(profile.length - 1, Math.floor(x)));
  const j = Math.min(profile.length - 1, i + 1);
  const f = Math.max(0, Math.min(1, x - i));
  return profile[i] + (profile[j] - profile[i]) * f;
}

/** Trasa zawsze z góry na dół: odwraca geometrię i profil, gdy zaczyna się niżej, niż kończy. */
export function orientRun(r) {
  const p = r.profile;
  if (p?.length >= 2 && p[0] + 2 < p[p.length - 1]) return { ...r, geom: [...r.geom].reverse(), profile: [...p].reverse(), flipped: true };
  return r;
}
/** Wyciąg zawsze od stacji dolnej do górnej. */
export function orientLift(l) {
  return l.upFirst === false ? { ...l, geom: [...l.geom].reverse(), flipped: true } : l;
}

/** Statystyki trasy do karty: długość, spadek, średnie i maksymalne nachylenie w % (max z odcinków ~50 m). */
export function runStats(r) {
  const len = lineLen(r.geom);
  const p = r.profile || [];
  if (p.length < 2 || len < 1) return { len: Math.round(len), drop: null, avg: null, max: null, top: null, bottom: null };
  const step = r.step || STEP;
  const drop = Math.max(0, p[0] - p[p.length - 1]);
  let max = 0;
  const w = Math.max(1, Math.round(50 / step));
  for (let i = 0; i + w < p.length; i++) max = Math.max(max, ((p[i] - p[i + w]) / (w * step)) * 100);
  const horiz = Math.max(1, (p.length - 1) * step);
  return { len: Math.round(len), drop: Math.round(drop), avg: Math.round((drop / horiz) * 100), max: Math.round(Math.max(max, (drop / horiz) * 100)), top: p[0], bottom: p[p.length - 1] };
}

/** Nachylenie (%) w kolejnych odcinkach profilu, wygładzone na ~50 m — do koloru trasy wg stromości. */
export function slopeSeries(r) {
  const p = r.profile || [], step = r.step || STEP;
  if (p.length < 2) return [];
  const out = [];
  for (let i = 0; i < p.length - 1; i++) {
    const a = Math.max(0, i - 1), b = Math.min(p.length - 1, i + 2);
    out.push(Math.max(0, ((p[a] - p[b]) / ((b - a) * step)) * 100));
  }
  return out;
}

// prosta siatka do szukania sąsiadów
function grid(cell) {
  const m = new Map();
  const key = (p) => `${Math.floor(p[0] / cell)},${Math.floor(p[1] / cell)}`;
  return {
    add(p, v) { const k = key(p); if (!m.has(k)) m.set(k, []); m.get(k).push(v); },
    near(p) {
      const i = Math.floor(p[0] / cell), j = Math.floor(p[1] / cell), out = [];
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = m.get(`${i + a},${j + b}`); if (l) out.push(...l); }
      return out;
    },
  };
}

/**
 * Graf ośrodka. runs: [{ id, name, ref, difficulty, profile, step, geom: [[lat,lng],…] }],
 * lifts: [{ id, name, kind, eleBottom, eleTop, upFirst, duration, geom }]. queue: { liftId: sekundy } (opcjonalnie).
 */
export function buildGraph(runs, lifts, queue = {}) {
  const nodes = []; // { p, ele, f } f = indeks elementu
  const feats = []; // { type, id, name, ref, difficulty, kind }
  const adj = [];
  const addNode = (p, ele, f) => { nodes.push({ p, ele, f }); adj.push([]); return nodes.length - 1; };
  const edge = (a, b, s, f, len, pen = 0) => adj[a].push({ to: b, s, f, len, pen });
  const cell = 0.0006; // ~60 m
  const G = grid(cell);
  const runNodes = [];
  for (const raw of runs) {
    if (!raw.geom || raw.geom.length < 2) continue;
    const r = orientRun(raw);
    const fi = feats.push({ type: 'run', id: r.id, name: r.name || null, ref: r.ref || null, difficulty: r.difficulty || 'easy', level: LEVEL[r.difficulty] ?? 1 }) - 1;
    const pts = densify(r.geom);
    const ids = pts.map((x) => addNode(x.p, eleAt(r.profile, r.step, x.d), fi));
    const v = RUN_SPEED[r.difficulty] || 5;
    for (let i = 1; i < ids.length; i++) {
      const len = pts[i].d - pts[i - 1].d;
      edge(ids[i - 1], ids[i], len / v, fi, len);
    }
    ids.forEach((n) => { G.add(nodes[n].p, n); runNodes.push(n); });
  }
  const stations = [];
  for (const raw of lifts) {
    if (!raw.geom || raw.geom.length < 2) continue;
    const l = orientLift(raw);
    const fi = feats.push({ type: 'lift', id: l.id, name: l.name || null, kind: l.kind || 'chair_lift', level: -1 }) - 1;
    const a = addNode(l.geom[0], l.eleBottom ?? null, fi), b = addNode(l.geom[l.geom.length - 1], l.eleTop ?? null, fi);
    const len = lineLen(l.geom);
    const ride = Number.isFinite(l.duration) && l.duration > 0 ? l.duration : len / (LIFT_SPEED[l.kind] || 3);
    edge(a, b, ride + (queue[l.id] ?? WAIT), fi, len);
    if (DOWN_OK.has(l.kind)) edge(b, a, ride + (queue[l.id] ?? WAIT) + DOWN_PENALTY, fi, len, DOWN_PENALTY);
    stations.push([a, 'bottom'], [b, 'top']);
  }
  // przejścia trasa ↔ trasa (bez podchodzenia)
  for (const n of runNodes) {
    const A = nodes[n];
    for (const m of G.near(A.p)) {
      if (m === n || nodes[m].f === A.f) continue;
      const B = nodes[m], d = dist(A.p, B.p);
      if (d > JOIN) continue;
      if (A.ele != null && B.ele != null && B.ele - A.ele > 6) continue;
      edge(n, m, 4 + d / 2.5, -1, d);
    }
  }
  // stacje: z trasy do dolnej stacji i z górnej stacji na trasę
  for (const [s, pos] of stations) {
    for (const m of G.near(nodes[s].p)) {
      const d = dist(nodes[s].p, nodes[m].p);
      if (d > STATION) continue;
      if (pos === 'bottom') edge(m, s, d / WALK, -1, d); else edge(s, m, d / WALK, -1, d);
      // kolejka/gondola w dół: z dolnej stacji też można zejść na trasę
      if (pos === 'bottom') edge(s, m, d / WALK, -1, d); else edge(m, s, d / WALK, -1, d);
    }
  }
  // przesiadka stacja ↔ stacja (np. Kasprowy: górna stacja odcinka I → dolna odcinka II)
  for (let i = 0; i < stations.length; i++) for (let j = 0; j < stations.length; j++) {
    if (i === j) continue;
    const a = stations[i][0], b = stations[j][0];
    if (nodes[a].f === nodes[b].f) continue;
    const d = dist(nodes[a].p, nodes[b].p);
    if (d <= STATION) edge(a, b, d / WALK, -1, d);
  }
  return { nodes, feats, adj };
}

/** Najbliższy węzeł (opcjonalnie tylko z tras dozwolonych przez filtr). */
export function nearestNode(g, p, level = 3) {
  let best = -1, bd = Infinity;
  g.nodes.forEach((n, i) => {
    const f = g.feats[n.f];
    if (f.type === 'run' && f.level > level) return;
    const d = dist(p, n.p);
    if (d < bd) { bd = d; best = i; }
  });
  return best < 0 ? null : { i: best, d: bd };
}

/**
 * Trasa z punktu do punktu. filter: 'easy' | 'red' | 'all'. Zwraca null, gdy nie da się dojechać w tym filtrze.
 * { steps: [{ type, id, name, ref, difficulty, kind, timeS, lengthM, dropM }], timeS, line: [[lat,lng],…] }
 */
const START_R = 150, END_R = 500; // dojście pieszo do pierwszego i od ostatniego węzła
export function route(g, from, to, filter = 'all') {
  const level = FILTER[filter] ?? 3;
  const ok = (n) => { const f = g.feats[g.nodes[n].f]; return !(f.type === 'run' && f.level > level); };
  const s0 = nearestNode(g, from, level), t0 = nearestNode(g, to, level);
  if (!s0 || !t0) return null;
  const N = g.nodes.length, D = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), via = new Array(N), src = new Int32Array(N).fill(-1);
  // kilka punktów startu i mety: z dojściem pieszo (np. koniec nartostrady 270 m od stacji w Kuźnicach)
  const ends = new Map();
  const heap = [];
  g.nodes.forEach((n, i) => {
    if (!ok(i)) return;
    const ds = dist(from, n.p), dt = dist(to, n.p);
    if (ds <= Math.max(START_R, s0.d + 1)) { D[i] = ds / WALK; src[i] = i; heap.push([D[i], i]); }
    if (dt <= Math.max(END_R, t0.d + 1)) ends.set(i, dt / WALK);
  });
  heap.sort((a, b) => a[0] - b[0]);
  const push = (x) => { heap.push(x); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  let best = Infinity, end = -1;
  while (heap.length) {
    const [dU, u] = pop();
    if (dU > D[u]) continue;
    if (dU >= best) break;
    if (ends.has(u) && dU + ends.get(u) < best) { best = dU + ends.get(u); end = u; }
    for (const e of g.adj[u]) {
      if (e.f >= 0) { const f = g.feats[e.f]; if (f.type === 'run' && f.level > level) continue; }
      const nd = dU + e.s;
      if (nd < D[e.to]) { D[e.to] = nd; prev[e.to] = u; via[e.to] = e; src[e.to] = src[u]; push([nd, e.to]); }
    }
  }
  if (end < 0) return null;
  const t = { i: end, d: dist(to, g.nodes[end].p) };
  const startI = src[end];
  const chain = [];
  for (let v = t.i; v !== startI && v >= 0; v = prev[v]) chain.push([prev[v], v, via[v]]);
  chain.reverse();
  const steps = [];
  let pens = 0;
  const line = [from, g.nodes[startI].p];
  const walkIn = dist(from, g.nodes[startI].p);
  if (walkIn > 40) steps.push({ type: 'walk', id: null, name: null, ref: null, difficulty: null, kind: null, timeS: walkIn / WALK, lengthM: walkIn, eleStart: null, eleEnd: null });
  for (const [a, b, e] of chain) {
    line.push(g.nodes[b].p);
    const f = e.f >= 0 ? g.feats[e.f] : null;
    const type = f ? f.type : 'walk';
    const last = steps[steps.length - 1];
    // ta sama trasa z kilku odcinków OSM (ten sam numer albo nazwa i trudność) to jeden krok
    const same = last && last.type === type && (type === 'walk' || last.id === f.id
      || (type === 'run' && last.difficulty === f.difficulty && ((f.ref && last.ref === f.ref) || (f.name && last.name === f.name))));
    if (same) {
      last.timeS += e.s - (e.pen || 0); last.lengthM += e.len; last.eleEnd = g.nodes[b].ele ?? last.eleEnd;
    } else {
      steps.push({ type, id: f?.id || null, name: f?.name || null, ref: f?.ref || null, difficulty: f?.difficulty || null, kind: f?.kind || null,
        timeS: e.s - (e.pen || 0), lengthM: e.len, eleStart: g.nodes[a].ele, eleEnd: g.nodes[b].ele, down: !!e.pen });
    }
    pens += e.pen || 0;
  }
  line.push(to);
  if (t.d > 40) steps.push({ type: 'walk', id: null, name: null, ref: null, difficulty: null, kind: null, timeS: t.d / WALK, lengthM: t.d, eleStart: null, eleEnd: null });
  // krótkie przejścia (< 40 m) doklejamy do sąsiednich kroków, żeby lista była czysta
  const clean = [];
  const sameRun = (x, y) => x && y && x.type === 'run' && y.type === 'run' && x.difficulty === y.difficulty
    && (x.id === y.id || (x.ref && x.ref === y.ref) || (x.name && x.name === y.name));
  for (const st of steps) {
    if (st.type === 'walk' && st.lengthM < 40 && clean.length) { clean[clean.length - 1].timeS += st.timeS; continue; }
    const last = clean[clean.length - 1];
    if (sameRun(last, st)) { last.timeS += st.timeS; last.lengthM += st.lengthM; last.eleEnd = st.eleEnd ?? last.eleEnd; continue; }
    clean.push(st);
  }
  for (const st of clean) st.dropM = st.eleStart != null && st.eleEnd != null ? Math.round(st.eleStart - st.eleEnd) : null;
  const total = best - pens;
  return { steps: clean.map((x) => ({ ...x, timeS: Math.round(x.timeS), lengthM: Math.round(x.lengthM) })), timeS: Math.round(total), line };
}
