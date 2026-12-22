window.__kzRowerCore=(function(){
// Kaze 1.0 — trasy rowerowe z OpenStreetMap (ODbL): z odpowiedzi Overpass (out geom) robi wiersze tabel trails i bike_parks.
// Czysty JS bez sieci: działa w Node (tests/rower.test.mjs, porownaj.mjs) i w przeglądarce (rower.js).
//
// Co wchodzi:  relacja route=mtb · droga z wyraźnym przeznaczeniem dla rowerów górskich · droga wewnątrz obszaru bike parku
// Co odpada:   zakaz dla rowerów, teren prywatny, dzika (informal), nieczynna, w budowie, w parku narodowym bez wyraźnej zgody
// Kolor:       oznakowanie parku (`colour` krótkiej trasy zjazdowej) → `mtb:scale:imba` → brak. Nigdy z samego S0–S5.
//              Skala IMBA wg wiki OSM: 0 najłatwiejsza (biała), 1 zielona, 2 niebieska, 3 czarna, 4 podwójnie czarna.
//              `colour` długiego szlaku to kolor znaków na drzewach, więc trasy kind='route' koloru nie mają.
// geom:        [[lat, lng, wysokość], …] w kolejności jazdy; wysokość tylko, gdy import miał model terenu.
const R = 6371000, rad = (d) => (d * Math.PI) / 180;
const dist = (a, b) => { const x = Math.sin(rad(b[0] - a[0]) / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
const lengthOf = (g) => { let s = 0; for (let i = 1; i < g.length; i++) s += dist(g[i - 1], g[i]); return s; };
const HARD = { ł: 'l', ø: 'o', đ: 'd', ß: 'ss', æ: 'ae', œ: 'oe', ı: 'i' };
const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[łøđßæœı]/g, (c) => HARD[c]).replace(/[’'`´]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const clip = (s, n = 80) => (s == null || String(s).trim() === '' ? null : String(s).trim().slice(0, n));

// ——— nazwy ———
const TYPE_IN_BRACKETS = /\((?:freeride|dirt ?jump|downhill|dh|enduro|mtb|bike ?park[^)]*)\)/gi;
/** Klucz nazwy: „Otik MTB Trail” = „Otik”, „flying gangster (freeride)” = „Flying Gangster”, „Hang Man II” = „Hangman II”. */
const nameKey = (name) => fold(String(name || '').replace(TYPE_IN_BRACKETS, ' ')).replace(/\b(mtb|trails?|trasa|sciezka|rowerowa|singletrack|singletrail|bike|downhill)\b/g, ' ').replace(/(\p{L})trail\b/gu, '$1').replace(/\s+/g, '');
const cleanName = (name) => clip(String(name || '').replace(TYPE_IN_BRACKETS, ' ').replace(/\s+/g, ' '));

// ——— tagi ———
const DEAD_VAL = new Set(['construction', 'proposed', 'planned', 'abandoned', 'disused', 'razed', 'demolished', 'removed', 'dismantled']);
const isDead = (t) => DEAD_VAL.has(t.highway) || DEAD_VAL.has(t.state) || DEAD_VAL.has(t.route) || ['disused', 'abandoned', 'construction', 'proposed', 'razed', 'demolished', 'removed'].some((k) => t[k] === 'yes' || Object.keys(t).some((x) => x.startsWith(k + ':') && /:(highway|route|leisure|mtb)$/.test(x))) || t.opening_hours === 'closed' || t.opening_hours === 'off';
const BIKE_OK = new Set(['designated', 'yes', 'permissive', 'mtb', 'official']);
const BIKE_NO = new Set(['no', 'private', 'dismount', 'use_sidepath', 'forestry', 'agricultural']);
/** Zakaz dla rowerów. Znak dla rowerów (bicycle=…) jest ważniejszy niż ogólny access, tak jak w OSM: access=no + bicycle=designated to trasa tylko dla rowerów. */
const isForbidden = (t) => BIKE_NO.has(t.bicycle) || t.mtb === 'no' || t.informal === 'yes' || (!BIKE_OK.has(t.bicycle) && t.mtb !== 'designated' && [t.access, t.vehicle].some((v) => ['no', 'private', 'forestry', 'agricultural', 'military', 'delivery'].includes(v)));
const consent = (t) => BIKE_OK.has(t.bicycle) || t.mtb === 'designated';
const WAYS = new Set(['path', 'cycleway', 'track', 'footway', 'bridleway']);
const PAVED = /^(asphalt|paved|paving_stones|concrete|sett|cobblestone|grass_paver)/;
const TRAIL_WORD = /trail|flow|singletr|enduro|\bdh\b|downhill|bike ?park|\bmtb\b|jump|pump/i;
/** Droga wyraźnie zrobiona dla rowerów górskich. Samo bicycle=yes albo mtb:scale na szlaku pieszym to za mało. */
function isDedicated(t) {
  if (!WAYS.has(t.highway)) return false;
  const only = t.foot === 'no' || ((t.access === 'no' || t.access === 'private') && t.foot == null);
  const forBikes = t.bicycle === 'designated' || t.bicycle === 'mtb' || t.bicycle === 'official' || t.mtb === 'designated' || (t.bicycle === 'yes' && only);
  const imba = t['mtb:scale:imba'] != null;
  if (PAVED.test(t.surface || '') && !imba && !t['mtb:type']) return false;
  if (!forBikes) return imba && !!clip(t.name) && !t.sac_scale;
  const down = t.oneway === 'yes' || /^(down|-)/.test(t.incline || '');
  return imba || t.mtb === 'designated' || t.bicycle === 'mtb' || !!t['mtb:type'] || t['mtb:scale'] != null || (only && (down || TRAIL_WORD.test(t.name || '') || !!t.colour)) || (t.highway !== 'track' && TRAIL_WORD.test(t.name || ''));
}

const HEX = { '#ff0000': 'red', '#f00': 'red', '#e30613': 'red', '#0000ff': 'blue', '#00f': 'blue', '#000000': 'black', '#000': 'black', '#00ff00': 'green', '#008000': 'green' };
const MARK = { green: 'green', blue: 'blue', red: 'red', black: 'black', 'double_black': 'double_black' };
const IMBA = ['green', 'green', 'blue', 'black', 'double_black'];
const markOf = (t) => { const v = String(t.colour || t.color || '').toLowerCase().trim(); return MARK[HEX[v] || v] || null; };
const imbaOf = (t) => { const m = /^[0-4]$/.exec(String(t['mtb:scale:imba'] ?? '').trim()); return m ? Number(m[0]) : null; };
const sOf = (t) => { const m = /^([0-6])\s*[+-]?$/.exec(String(t['mtb:scale'] ?? '').trim()); return m ? Number(m[1]) : null; };
/** Kolor i skala trasy: { color, scale }. scale: 'S2' albo 'IMBA 3', gdy kolor pochodzi ze skali IMBA, a nie z oznakowania. */
function gradeOf(tagsList, route) {
  const s = Math.max(-1, ...tagsList.map((t) => sOf(t) ?? -1)), scale = s >= 0 ? 'S' + s : null;
  if (route) return { color: null, scale };
  const mark = tagsList.map(markOf).find(Boolean);
  if (mark) return { color: mark, scale };
  const im = Math.max(-1, ...tagsList.map((t) => imbaOf(t) ?? -1));
  return im >= 0 ? { color: IMBA[im], scale: 'IMBA ' + im } : { color: null, scale };
}
function kindOf(tagsList, name) {
  const n = name || '', ty = tagsList.map((t) => t['mtb:type']).filter(Boolean);
  if (ty.includes('dirtjump') || /\bjump/i.test(n)) return 'jump';
  if (/flow/i.test(n)) return 'flow';
  if (ty.includes('downhill') || /\bdh\b|\bdh\+|downhill/i.test(n)) return 'dh';
  if (/enduro/i.test(n)) return 'enduro';
  return null;
}

// ——— geometria ———
const xy = (g, la0) => g.map(([la, lo]) => [rad(lo) * Math.cos(rad(la0)) * R, rad(la) * R]);
function simplify(g, tol) {
  if (g.length < 3) return g.slice();
  const P = xy(g, g[0][0]), keep = new Uint8Array(g.length); keep[0] = keep[g.length - 1] = 1;
  const st = [[0, g.length - 1]];
  while (st.length) {
    const [s, e] = st.pop(); let md = 0, mi = -1; const [x1, y1] = P[s], dx = P[e][0] - x1, dy = P[e][1] - y1, L2 = dx * dx + dy * dy;
    for (let i = s + 1; i < e; i++) { const k = L2 ? Math.max(0, Math.min(1, ((P[i][0] - x1) * dx + (P[i][1] - y1) * dy) / L2)) : 0; const d = Math.hypot(P[i][0] - x1 - k * dx, P[i][1] - y1 - k * dy); if (d > md) { md = d; mi = i; } }
    if (md > tol && mi > 0) { keep[mi] = 1; st.push([s, mi], [mi, e]); }
  }
  return g.filter((_, i) => keep[i]);
}
/** Punkty nie rzadziej niż co `step` metrów (żeby profil wysokości miał z czego powstać). */
function densify(g, step) {
  const out = [g[0]];
  for (let i = 1; i < g.length; i++) { const a = g[i - 1], b = g[i], n = Math.ceil(dist(a, b) / step); for (let k = 1; k <= n; k++) out.push(k === n ? b : [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); }
  return out;
}
const pts = (geo) => (geo || []).filter((p) => p && p.lat != null).map((p) => [p.lat, p.lon]);
/** Najmniejsza odległość między dwiema trasami (po punktach co ok. 60 m), z szybkim odrzuceniem po prostokątach. */
function near(a, b, lim) {
  const pad = lim / 111000, pl = pad / Math.cos(rad(a.box[0]));
  if (a.box[0] > b.box[2] + pad || b.box[0] > a.box[2] + pad || a.box[1] > b.box[3] + pl || b.box[1] > a.box[3] + pl) return false;
  for (const p of a.thin) for (const q of b.thin) if (Math.abs(p[0] - q[0]) < pad && dist(p, q) <= lim) return true;
  return false;
}
const boxOf = (g) => { let a = 90, b = 180, c = -90, d = -180; for (const [la, lo] of g) { if (la < a) a = la; if (la > c) c = la; if (lo < b) b = lo; if (lo > d) d = lo; } return [a, b, c, d]; };
const thin = (g, step = 60) => { const out = [g[0]]; let s = 0; for (let i = 1; i < g.length; i++) { s += dist(g[i - 1], g[i]); if (s >= step) { out.push(g[i]); s = 0; } } out.push(g[g.length - 1]); return out; };

/**
 * Skleja kawałki w kolejności jazdy. segs: [{ g, one, inc, tags }], g w kierunku rysowania w OSM; one = jednokierunkowa zgodnie z g (−1: pod prąd).
 * Oddaje łańcuchy: [{ g, fwd, back, tags }]; fwd/back = metry przejechane zgodnie i niezgodnie z oznaczonym kierunkiem.
 */
function chain(segs, gap = 60) {
  const left = segs.filter((s) => s.g.length > 1).map((s, i) => ({ ...s, i, len: lengthOf(s.g) }));
  const out = [];
  while (left.length) {
    // zaczynamy od pierwszego w kolejności relacji i dokładamy po obu końcach to, co najbliżej
    const first = left.shift(); let parts = [{ s: first, rev: first.one === -1 }];
    const end = (x) => (x.rev ? x.s.g[0] : x.s.g[x.s.g.length - 1]), start = (x) => (x.rev ? x.s.g[x.s.g.length - 1] : x.s.g[0]);
    for (;;) {
      const tail = end(parts[parts.length - 1]), head = start(parts[0]); let best = null;
      left.forEach((s, i) => {
        const a = s.g[0], b = s.g[s.g.length - 1];
        const wrong = (rev) => (s.one === 1 && rev) || (s.one === -1 && !rev) ? 25 : 0; // pod prąd tylko, gdy nie ma innego wyjścia
        for (const [d, atEnd, rev] of [[dist(tail, a), true, false], [dist(tail, b), true, true], [dist(head, b), false, false], [dist(head, a), false, true]]) {
          const cost = d + wrong(rev) + (atEnd ? 0 : 1); if (d <= gap && (!best || cost < best.cost)) best = { cost, i, atEnd, rev };
        }
      });
      if (!best) break;
      const s = left.splice(best.i, 1)[0]; const p = { s, rev: best.rev };
      parts = best.atEnd ? [...parts, p] : [p, ...parts];
    }
    let g = [], fwd = 0, back = 0;
    for (const { s, rev } of parts) {
      const q = rev ? s.g.slice().reverse() : s.g;
      g = g.concat(g.length && dist(g[g.length - 1], q[0]) < 1 ? q.slice(1) : q);
      const dir = s.one || s.inc || 0; if (dir) { if ((dir === 1) !== rev) fwd += s.len; else back += s.len; }
    }
    out.push({ g, fwd, back, tags: parts.map((p) => p.s.tags), refs: parts.map((p) => p.s.ref), first: Math.min(...parts.map((p) => p.s.i)) });
  }
  return out.sort((a, b) => lengthOf(b.g) - lengthOf(a.g));
}
const oneOf = (t) => (t.oneway === 'yes' || t.oneway === '1' || t['oneway:bicycle'] === 'yes' ? 1 : t.oneway === '-1' ? -1 : 0);
const incOf = (t) => { const v = String(t.incline || ''); if (/^(down|-\s*\d)/.test(v)) return 1; return 0; };

/** Suma metrów w dół i w górę z wygładzonego profilu; drgania mniejsze niż `eps` m to szum modelu terenu, nie górki. */
function upDown(ele, eps = 4) {
  const e = ele.map((v, i) => { if (!i || i === ele.length - 1) return v; const w = ele.slice(Math.max(0, i - 1), i + 2); return w.reduce((a, b) => a + b, 0) / w.length; });
  let up = 0, down = 0, ref = e[0], ext = e[0], dir = 0;
  const close = () => { if (dir > 0) up += ext - ref; else if (dir < 0) down += ref - ext; };
  for (const v of e) {
    if (!dir) { if (Math.abs(v - ref) >= eps) { dir = Math.sign(v - ref); ext = v; } } else if ((v - ext) * dir > 0) ext = v;
    else if (Math.abs(v - ext) >= eps) { close(); ref = ext; ext = v; dir = -dir; }
  }
  close();
  return { up: Math.round(up), down: Math.round(down) };
}

// punkt w wielokącie złożonym z dowolnie pociętych krawędzi (parzystość przecięć, nie trzeba składać pierścieni)
const inEdges = (edges, [la, lo]) => { let n = false; for (const [a, b] of edges) if (a[0] > la !== b[0] > la && lo < ((b[1] - a[1]) * (la - a[0])) / (b[0] - a[0]) + a[1]) n = !n; return n; };
const edgesOf = (lines) => lines.flatMap((g) => g.slice(1).map((p, i) => [g[i], p]));

// ——— parki ———
const PARK_NAME = /bike ?park|trail ?(park|center|centre|centrum)|enduro ?trails|singl[e]?t(rack|rail|rek)|pump ?track|dirt ?park|bike ?arena|bike ?world|gravity ?park|mtb ?(park|zone|arena)|tr[ai]ilpark/i;
const parkKind = (name, t = {}) => (/pump/i.test(name) || /pump/.test(t.cycling || '') ? 'pumptrack' : /dirt/i.test(name) ? 'dirtpark' : /bike ?park|gravity|bike ?arena|bike ?world/i.test(name) ? 'bikepark' : 'trailcenter');
const parkNameOf = (t) => [t.cycle_network, t['network:name'], t.operator].map((x) => clip(x)).find((x) => x && PARK_NAME.test(x)) || null;
const SPORT = /\b(mtb|bmx|cycling|freeride|downhill|mountain_biking)\b/;
const slug = (s) => fold(s).replace(/ /g, '-').slice(0, 48);

/**
 * elements: elementy Overpass (out geom; mogą się powtarzać między zapytaniami, także „out tags” bez geometrii)
 * opts: { resorts: [{ id, name, country, min_lat, … }], ele(lat, lng) → m | null, country, places: [{ name, lat, lng, w }] }
 * → { trails, parks, skipped: { powód: ile }, nameless: [parki bez nazwy, do nazwania po miejscowości] }
 */
function build(elements, opts = {}) {
  const { resorts = [], ele = null, country = null, places = [] } = opts;
  const skipped = {}, skip = (why) => { skipped[why] = (skipped[why] || 0) + 1; };
  const W = new Map(), Rl = [], seenR = new Set(), nodes = [];
  const parks0 = [], npEdges = [];
  const mergeWay = (id, tags, g, c) => { const w = W.get(id) || { id, tags: null, g: [], c: null }; if (c) w.c = w.c || c; if (tags && (!w.tags || Object.keys(tags).length)) w.tags = tags; if (g.length > w.g.length) w.g = g; W.set(id, w); };
  for (const e of elements) {
    if (e.type === 'way') mergeWay(e.id, e.tags || null, pts(e.geometry), e._c);
    else if (e.type === 'node') nodes.push(e);
    else if (e.type === 'relation' && !seenR.has(e.id) && e.members) { seenR.add(e.id); Rl.push(e); }
  }
  for (const r of Rl) for (const m of r.members) if (m.type === 'way') mergeWay(m.ref, null, pts(m.geometry));

  // parki narodowe i obszary bike parków
  for (const r of Rl) {
    const t = r.tags || {}, lines = r.members.filter((m) => m.type === 'way').map((m) => pts(m.geometry)).filter((g) => g.length > 1);
    if (t.boundary === 'national_park' || (t.boundary === 'protected_area' && t.protect_class === '2')) { const edges = edgesOf(lines); if (edges.length) npEdges.push({ edges, box: boxOf(lines.flat()) }); }
  }
  for (const w of W.values()) if (w.tags?.boundary === 'national_park' && w.g.length > 3) npEdges.push({ edges: edgesOf([w.g]), box: boxOf(w.g) });
  const feature = (type, id, t, g, at, land) => {
    if (isDead(t) || ['no', 'private'].includes(t.access) || t.building) return;
    const name = clip(t.name), sp = SPORT.test((t.sport || '').replace(/;/g, ' '));
    if (!name || t.shop || t.amenity === 'bicycle_rental' || t.tourism === 'hotel') return;
    if (!(PARK_NAME.test(name) && (t.leisure || t.sport || t.tourism || t.landuse || t.type === 'site')) && !(t.leisure && /\b(mtb|bmx|freeride|downhill|mountain_biking)\b/.test((t.sport || '').replace(/;/g, ' ')))) return;
    if (!sp && !PARK_NAME.test(name)) return;
    parks0.push({ id: `o-${type}${id}`, name, land, kind: parkKind(name, t), website: clip(t.website || t['contact:website'] || t.url, 300), at, edges: g && g.length > 3 && dist(g[0], g[g.length - 1]) < 2 ? edgesOf([g]) : null, box: g?.length ? boxOf(g) : [...at, ...at], trails: [] });
  };
  nodes.forEach((n) => feature('n', n.id, n.tags || {}, null, [n.lat, n.lon], n._c));
  for (const w of W.values()) if (w.tags && w.tags.leisure && !w.tags.highway && w.g.length) { const b = boxOf(w.g); feature('w', w.id, w.tags, w.g, [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], w.c); }
  for (const r of Rl) if (r.tags?.type === 'site' || (r.tags?.type === 'multipolygon' && r.tags.leisure)) { const g = r.members.flatMap((m) => pts(m.geometry)); if (g.length) { const b = boxOf(g); feature('r', r.id, r.tags, null, [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], r._c); } }

  const inNP = (p) => npEdges.some((n) => p[0] >= n.box[0] && p[0] <= n.box[2] && p[1] >= n.box[1] && p[1] <= n.box[3] && inEdges(n.edges, p));
  // metry w parku narodowym bez zgody na rowery
  const noConsent = (segs) => { let s = 0; for (const x of segs) if (!consent(x.tags || {}) && npEdges.length) { const q = thin(x.g, 80); const inside = q.filter(inNP).length / q.length; s += inside * lengthOf(x.g); } return s; };

  const used = new Set(), T = [];
  const add = (id, name, segs, own, meta) => {
    const chains = chain(segs); if (!chains.length) return;
    const total = chains.reduce((a, c) => a + lengthOf(c.g), 0);
    chains.forEach((c, i) => {
      const len = lengthOf(c.g);
      if (i > 0 && (len < 150 || len < total * 0.12)) return; // ogryzki po rozjazdach; dłuższe odnogi idą jako kolejne kawałki tej samej trasy
      let g = c.g, fixed = c.fwd + c.back > len * 0.5;
      if (c.back > c.fwd) g = g.slice().reverse();
      const row = { id: i ? `${id}-${i + 1}` : id, name, kind: meta.kind, ...gradeOf(own ? [own, ...c.tags] : c.tags, meta.route || meta.kind === 'uphill'), refs: c.refs, len, g, fixed, one: null, website: meta.website, parkName: meta.parkName, land: meta.land || country, tags: c.tags };
      const ones = segs.filter((s) => s.one).reduce((a, s) => a + lengthOf(s.g), 0);
      row.one = ones > total * 0.6 ? true : segs.some((s) => s.tags?.oneway === 'no') ? false : null;
      T.push(row);
    });
  };

  // 1. relacje route=mtb
  for (const r of Rl) {
    const t = r.tags || {}; if (t.route !== 'mtb') continue;
    if (isDead(t)) { skip('nieczynna'); continue; }
    if (BIKE_NO.has(t.bicycle) || ['no', 'private'].includes(t.access)) { skip('zakaz'); continue; }
    const mem = r.members.filter((m) => m.type === 'way' && !/^(alternat|excursion|approach|connection|detour|link)/.test(m.role || ''));
    const all = mem.map((m) => { const w = W.get(m.ref); return { ref: m.ref, g: w?.g || [], tags: w?.tags || {}, one: m.role === 'forward' ? 1 : m.role === 'backward' ? -1 : oneOf(w?.tags || {}), inc: incOf(w?.tags || {}) }; }).filter((x) => x.g.length > 1);
    if (!all.length) { skip('bez przebiegu'); continue; }
    const total = all.reduce((a, x) => a + lengthOf(x.g), 0);
    const bad = all.filter((x) => isForbidden(x.tags) || isDead(x.tags)), badM = bad.reduce((a, x) => a + lengthOf(x.g), 0);
    if (badM > total * 0.15) { skip('zakaz'); all.forEach((x) => used.add(x.ref)); continue; }
    const segs = all.filter((x) => !bad.includes(x));
    if (noConsent(segs) > 100) { skip('park narodowy bez zgody'); all.forEach((x) => used.add(x.ref)); continue; }
    const pname = parkNameOf(t), inc = parseFloat(String(t.incline || '').replace('%', ''));
    const net = /^(l|r|n|i)cn$/.test(t.network || '') || !!t['osmc:symbol'];
    const route = t.roundtrip === 'yes' || total > 15000 || (net && imbaOf(t) == null && !PARK_NAME.test(t.cycle_network || '')) || (!pname && markOf(t) == null && imbaOf(t) == null && sOf(t) == null && total > 8000);
    const climb = !route && ((Number.isFinite(inc) && inc > 0) || t.incline === 'up');
    if (!route) all.forEach((x) => used.add(x.ref));
    add('r' + r.id, cleanName(t.name) || clip(t.ref), segs, t, { route, kind: route ? 'route' : climb ? 'uphill' : kindOf([t, ...segs.map((s) => s.tags)], t.name), website: clip(t.website || t.url, 300), parkName: pname, land: r._c });
  }

  // odnoga relacji złożona z dróg innej, krótszej trasy to ta druga trasa (T-Line wpisana też do Bongo Bongo)
  for (let i = T.length - 1; i >= 0; i--) { const x = T[i]; if (/-\d+$/.test(x.id) && T.some((y) => y !== x && !/-\d+$/.test(y.id) && y.id !== x.id.replace(/-\d+$/, '') && x.refs.every((f) => y.refs.includes(f)))) T.splice(i, 1); }

  // 2. pojedyncze drogi: wyraźnie dla rowerów górskich albo wewnątrz obszaru bike parku; te same nazwy blisko siebie to jedna trasa
  const relKeys = T.filter((x) => x.kind !== 'route').map((x) => ({ key: nameKey(x.name), box: boxOf(x.g), thin: thin(x.g) }));
  const groups = new Map();
  for (const w of W.values()) {
    const t = w.tags; if (!t || !t.highway || used.has(w.id) || w.g.length < 2) continue;
    const mid = w.g[w.g.length >> 1], inPark = WAYS.has(t.highway) && !PAVED.test(t.surface || '') && parks0.some((p) => p.edges && inEdges(p.edges, mid));
    if (!isDedicated(t) && !(inPark && (consent(t) || t['mtb:scale'] != null))) continue;
    if (isDead(t)) { skip('nieczynna'); continue; }
    if (isForbidden(t)) { skip('zakaz'); continue; }
    if (!nameKey(t.name) && !inPark && imbaOf(t) == null && t.oneway !== 'yes' && !(sOf(t) >= 1)) { skip('bez nazwy, łącznik'); continue; }
    const seg = { ref: w.id, c: w.c, g: w.g, tags: t, one: oneOf(t), inc: incOf(t) };
    if (noConsent([seg]) > 60) { skip('park narodowy bez zgody'); continue; }
    const key = nameKey(t.name);
    if (key) {
      const me = { box: boxOf(w.g), thin: thin(w.g) };
      if (relKeys.some((x) => x.key === key && near(x, me, 400))) { skip('ta sama trasa jest już jako relacja'); continue; }
    }
    const k = key || `?${imbaOf(t) ?? ''}/${sOf(t) ?? ''}`; if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push({ ...seg, named: !!key, box: boxOf(w.g), thin: thin(w.g) });
  }
  for (const [k, list] of groups) {
    const lim = k[0] === '?' ? 12 : 600; // bez nazwy łączymy tylko stykające się kawałki
    const left = list.slice();
    while (left.length) {
      const g = [left.shift()];
      for (let i = 0; i < g.length; i++) for (let j = left.length - 1; j >= 0; j--) if (near(g[i], left[j], lim)) g.push(left.splice(j, 1)[0]);
      const named = g[0].named, len = g.reduce((a, s) => a + lengthOf(s.g), 0);
      if (len < (named ? 60 : 150)) { skip('za krótka'); continue; }
      const t = g.slice().sort((a, b) => lengthOf(b.g) - lengthOf(a.g))[0].tags, name = named ? cleanName(t.name) : null;
      add('w' + Math.min(...g.map((s) => s.ref)), name, g, null, { route: false, kind: g.every((s) => /^(up|\d)/.test(s.tags.incline || '')) ? 'uphill' : kindOf(g.map((s) => s.tags), t.name), website: clip(t.website || t.url, 300), parkName: parkNameOf(t), land: g.map((x) => x.c).find(Boolean) });
    }
  }

  // 3. wysokości: kierunek jazdy w dół, metry w dół i w górę
  for (const x of T) {
    x.box = boxOf(x.g); x.thin = thin(x.g);
    const route = x.kind === 'route';
    let g = simplify(x.g, route ? 12 : 3); if (!route) g = densify(g, 60);
    x.drop = null; x.up = null;
    if (ele && !route) {
      const e = g.map((p) => ele(p[0], p[1]));
      if (e.every((v) => Number.isFinite(v))) {
        const net = e[e.length - 1] - e[0], q = upDown(e);
        if (net > 8 && !x.fixed && x.kind !== 'uphill') { g.reverse(); e.reverse(); [q.up, q.down] = [q.down, q.up]; } else if (net > 15 && x.fixed && q.up > q.down * 3) x.kind = 'uphill';
        x.drop = q.down; x.up = q.up;
        g = g.map((p, i) => [p[0], p[1], Math.round(e[i])]);
      }
    }
    x.geom = g.map((p) => (p.length > 2 ? [+p[0].toFixed(5), +p[1].toFixed(5), p[2]] : [+p[0].toFixed(5), +p[1].toFixed(5)]));
    x.mid = x.thin[x.thin.length >> 1];
  }

  // 4. parki: nazwa z sieci/operatora → nazwany obiekt w OSM → ośrodek zimowy → skupisko co najmniej 3 tras
  const inBox = (r, p, pad = 0.003) => r.min_lat != null && p[0] >= r.min_lat - pad && p[0] <= r.max_lat + pad && p[1] >= r.min_lng - pad * 1.5 && p[1] <= r.max_lng + pad * 1.5;
  const area = (r) => (r.max_lat - r.min_lat) * (r.max_lng - r.min_lng);
  const resortAt = (x) => resorts.filter((r) => r.kind !== 'nordic' && x.thin.filter((p) => inBox(r, p)).length >= x.thin.length * 0.5).sort((a, b) => area(a) - area(b))[0] || null;
  const P = new Map(), free = T.filter((x) => x.kind !== 'route');
  const put = (key, mk, x) => { if (!P.has(key)) P.set(key, { ...mk(), list: [] }); P.get(key).list.push(x); x.park = key; };
  for (const x of free) x.resort = resortAt(x);
  for (const x of free) if (x.parkName) put('n-' + slug(x.parkName), () => ({ name: x.parkName, kind: parkKind(x.parkName) }), x);
  for (const x of free) {
    if (x.park) continue;
    const f = parks0.filter((p) => p.kind !== 'pumptrack' && (p.edges ? x.thin.filter((q) => inEdges(p.edges, q)).length >= x.thin.length * 0.5 : false) || (p.kind === 'bikepark' && x.thin.some((q) => dist(q, p.at) < 400)))[0];
    if (f) put(f.id, () => ({ name: f.name, kind: f.kind, website: f.website, at: f.at }), x);
  }
  // trasa obok parku o znanej nazwie należy do niego (Contessa Line w Leogang nie ma w OSM podanego operatora)
  for (let again = true; again;) { again = false; for (const x of free) { if (x.park) continue; for (const [key, p] of P) if (p.list.some((y) => near(x, y, 250)) ) { put(key, null, x); again = true; break; } } }
  // skupiska: trasy w odległości do 1,5 km; gdy wyjdzie coś szerszego niż 15 km, tylko bliższe sąsiedztwo
  const groupBy = (list, lim) => { const left = list.slice(), out = []; while (left.length) { const g = [left.shift()]; for (let i = 0; i < g.length; i++) for (let j = left.length - 1; j >= 0; j--) if (near(g[i], left[j], lim)) g.push(left.splice(j, 1)[0]); out.push(g); } return out; };
  const span = (g) => { const b = boxOf(g.flatMap((x) => x.thin)); return dist([b[0], b[1]], [b[2], b[3]]); };
  const split = (list, lim) => groupBy(list, lim).flatMap((g) => (span(g) > 15000 && lim > 200 ? split(g, lim / 2) : [g]));
  const names = (g) => new Set(g.filter((x) => x.kind !== 'uphill').map((x) => nameKey(x.name) || x.id)).size;
  const nameless = [];
  for (const g of split(free.filter((x) => !x.park && (x.name || x.color || x.scale)), 1500)) {
    const r = g.map((x) => x.resort).filter(Boolean).sort((a, b) => g.filter((x) => x.resort === b).length - g.filter((x) => x.resort === a).length)[0];
    const inR = r ? g.filter((x) => x.resort === r) : [];
    if (r && inR.length >= g.length / 2) g.forEach((x) => put('r-' + r.id, () => ({ name: r.name, kind: 'trailcenter', website: r.website || null, resort: r }), x));
    else if (names(g) >= 3) {
      const id = 'c-' + g.map((x) => x.id.replace(/-\d+$/, '')).sort()[0];
      const b = boxOf(g.flatMap((x) => x.thin)), mid = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
      const town = places.map((p) => ({ p, d: dist(mid, [p.lat, p.lng]) / (p.w || 1) })).filter((x) => x.d < 9000).sort((a, b2) => a.d - b2.d)[0]?.p;
      g.forEach((x) => put(id, () => ({ name: town?.name || null, kind: 'trailcenter' }), x));
      if (!town) nameless.push({ fallback: g.find((x) => x.name)?.name || 'MTB', id, lat: +mid[0].toFixed(5), lng: +mid[1].toFixed(5) });
    }
  }
  // bezimienne drogi zostają tylko w parku; reszta byłaby kreską bez znaczenia
  const keep = T.filter((x) => { if (x.kind === 'route' ? !x.name : !x.name && !x.park) { skip('bez nazwy, poza parkiem'); return false; } return true; });
  const most = (l) => l.filter(Boolean).sort((a, b2) => l.filter((x) => x === b2).length - l.filter((x) => x === a).length)[0] || null;
  const parks = [];
  for (const [id, p] of P) {
    const list = p.list.filter((x) => keep.includes(x)); if (!list.length) continue;
    const down = list.filter((x) => x.kind !== 'uphill'), g = list.flatMap((x) => x.thin), b = boxOf(g);
    const rs = list.map((x) => x.resort).filter(Boolean), r = p.resort || rs.sort((a, b2) => rs.filter((x) => x === b2).length - rs.filter((x) => x === a).length)[0];
    const res = r && rs.filter((x) => x === r).length >= list.length / 2 ? r : null;
    const site = p.website || list.map((x) => x.website).filter(Boolean).map((u) => { try { return new URL(u).origin; } catch (e) { return null; } }).find(Boolean) || null;
    list.forEach((x) => { x.parkId = id; x.resortId = res?.id || null; });
    parks.push({ id, name: p.name, country: res?.country || most(list.map((x) => x.land)) || country, kind: p.kind, lat: +((b[0] + b[2]) / 2).toFixed(5), lng: +((b[1] + b[3]) / 2).toFixed(5), min_lat: +b[0].toFixed(5), min_lng: +b[1].toFixed(5), max_lat: +b[2].toFixed(5), max_lng: +b[3].toFixed(5),
      resort_id: res?.id || null, trails: names(list), trails_km: +(down.reduce((a, x) => a + x.len, 0) / 1000).toFixed(1), drop_m: Math.max(0, ...down.map((x) => x.drop || 0)) || null, website: site });
  }
  // nazwane bike parki i pumptracki bez opisanych tras też są miejscami
  for (const f of parks0) if (!P.has(f.id) && !parks.some((p) => dist([p.lat, p.lng], f.at) < 1500 && (nameKey(p.name) === nameKey(f.name) || f.kind !== 'pumptrack')))
    parks.push({ id: f.id, name: f.name, country: f.land || country, kind: f.kind, lat: +f.at[0].toFixed(5), lng: +f.at[1].toFixed(5), min_lat: +f.box[0].toFixed(5), min_lng: +f.box[1].toFixed(5), max_lat: +f.box[2].toFixed(5), max_lng: +f.box[3].toFixed(5), resort_id: resorts.find((r) => inBox(r, f.at))?.id || null, trails: null, trails_km: null, drop_m: null, website: f.website });
  const trails = keep.map((x) => ({ id: x.id, resort_id: x.resortId || null, park_id: x.parkId || null, name: x.name, scale: x.scale, kind: x.kind, color: x.color, oneway: x.one, length_m: Math.round(x.len), drop_m: x.drop, geom: x.geom, lat: +x.mid[0].toFixed(5), lng: +x.mid[1].toFixed(5) }));
  return { trails, parks, skipped, nameless };
}

/** Wiersze gaszące trasy, których nie ma już w OSM: puste geom i kind 'gone', więc nic ich nie narysuje ani nie dopasuje. */
function goneRows(existing, fresh) {
  const ok = new Set(fresh.map((x) => x.id)), live = existing.filter((x) => x.kind !== 'gone'), gone = live.filter((x) => !ok.has(x.id));
  // więcej niż połowa znika naraz: to raczej urwana odpowiedź Overpass niż prawdziwa zmiana
  if (live.length >= 10 && gone.length > live.length / 2) return { rows: [], refused: gone.length };
  return { rows: gone.map((x) => ({ id: x.id, resort_id: null, park_id: null, name: x.name || null, scale: null, kind: 'gone', color: null, oneway: null, length_m: 0, drop_m: null, geom: [], lat: x.lat, lng: x.lng })), refused: 0 };
}

// ——— oficjalne listy (noc/parki/*.json) ———
// słowa, które operator dokleja do nazwy: kolor, numer, sponsor
const COLOR_WORD = /\b(green|blue|red|black|zielon[ay]|niebiesk[ai]|czerwon[ay]|czarn[ay])\b/gi;
const OFFICIAL_NOISE = /\b(no \d+|green|blue|red|black|zielon[ay]|niebiesk[ai]|czerwon[ay]|czarn[ay]|by \S+|fired by \S+|line|trail|2 0|pucharowa)\b/g;
const officialKey = (name) => { const f = fold(String(name || '').replace(/\(.*?\)/g, (m) => (/flow|air/i.test(m) ? m : ' '))); const k = f.replace(OFFICIAL_NOISE, ' ').replace(/\s+/g, ''); return (k || f.replace(/\s+/g, '')).replace(/^rocknroll?a$/, 'rocknrolla'); };
const same = (a, b) => { const x = officialKey(a), y = officialKey(b); return !!x && !!y && Math.min(x.length, y.length) >= 5 && (x.startsWith(y) || y.startsWith(x)); };
/** Nazwa do pokazania: „RED DZIDA” → „Dzida”, „No. 2 Otik” → „Otik”. */
function prettyOfficial(name) {
  const raw = String(name || '').replace(/^no\.? ?\d+\s+/i, '').trim(), bare = raw.replace(COLOR_WORD, ' ').replace(/\s+/g, ' ').trim();
  const n = raw === raw.toUpperCase() || /^(BLUE|RED|BLACK|GREEN) [A-ZŁŚŻŹĆŃÓĘĄ]{3}/.test(raw) ? bare || raw : raw;
  return clip(n.replace(/\p{L}+/gu, (w) => (w.length > 2 && w === w.toUpperCase() ? w[0] + w.slice(1).toLowerCase() : w)));
}
const main = (x) => !/^\D\d+-\d+$/.test(x.id);
/** Łączy oficjalną listę z trasami z OSM: { both: [[oficjalna, trasa]], only: [oficjalne bez przebiegu], extra: [trasy spoza listy] }. */
function matchOfficial(official, trails) {
  const left = trails.filter((x) => x.kind !== 'route' && x.kind !== 'gone' && main(x)), both = [], only = [];
  for (const pass of [(a, b) => officialKey(a) === officialKey(b), same]) for (const o of official) {
    if (both.some((x) => x[0] === o)) continue;
    const i = left.findIndex((x) => x.name && pass(o.name, x.name)); if (i >= 0) both.push([o, left.splice(i, 1)[0]]);
  }
  for (const o of official) if (!both.some((x) => x[0] === o)) only.push(o);
  return { both, only, extra: left };
}

/**
 * Nakłada oficjalne pliki na park z OSM. Zwraca { parks, trails }: wiersze parków z faktami i trasy, którym park podaje kolor.
 * Oznakowanie parku jest ważniejsze niż kolor z OSM. Trasa z listy, której nie ma w OSM, trafia do facts.trails bez id,
 * a aplikacja pokazuje ją jako „bez przebiegu na mapie”. resorts: skąd wziąć miejsce, gdy OSM nie zna parku (Słotwiny).
 */
function applyOfficial(files, parks, trails, resorts = []) {
  const outP = [], outT = [], notes = [];
  for (const f of files) {
    const F = f.facts || {}, list = f.trails || [];
    const score = (p) => (list.length ? matchOfficial(list, trails.filter((x) => x.park_id === p.id)).both.length : 0);
    const cand = parks.filter((p) => !outP.some((q) => q.id === p.id) && ((f.resort_id && p.resort_id === f.resort_id) || (f.lat != null && dist([p.lat, p.lng], [f.lat, f.lng]) < 4000) || score(p) >= Math.max(3, list.length * 0.5)))
      .map((p) => ({ p, s: score(p), n: nameKey(p.name) === nameKey(f.name) ? 1 : 0 })).filter((x) => x.s > 0 || x.n || !list.length).sort((a, b) => b.s - a.s || b.n - a.n);
    let p = cand[0]?.p;
    // jedyny park w tym ośrodku to ten sam park, nawet gdy nazwy tras w OSM są inne niż na liście
    if (!p && f.resort_id && files.filter((q) => q.resort_id === f.resort_id).length === 1) p = parks.filter((q) => q.resort_id === f.resort_id && !outP.some((x) => x.id === q.id)).sort((a, b) => (b.trails || 0) - (a.trails || 0))[0];
    if (!p) {
      if (!list.length) { notes.push(`${f.name}: strona nie wymienia tras, pominięty`); continue; } // Bachledka: operator nie potwierdza bike parku
      const r = resorts.find((x) => x.id === f.resort_id);
      if (!r && f.lat == null) { notes.push(`${f.name}: nie wiadomo, gdzie to jest`); continue; }
      const at = f.lat != null ? [f.lat, f.lng] : [(r.min_lat + r.max_lat) / 2, (r.min_lng + r.max_lng) / 2];
      p = { id: 'f-' + f.slug, name: f.name, country: f.country, kind: f.kind, lat: +at[0].toFixed(5), lng: +at[1].toFixed(5), min_lat: r?.min_lat ?? at[0], min_lng: r?.min_lng ?? at[1], max_lat: r?.max_lat ?? at[0], max_lng: r?.max_lng ?? at[1], resort_id: f.resort_id || null, trails: 0, trails_km: null, drop_m: null, website: null };
    }
    const m = matchOfficial(list, trails.filter((x) => x.park_id === p.id));
    for (const [o, x] of m.both) if (o.color && o.color !== x.color) outT.push({ ...x, color: o.color, scale: /^IMBA/.test(x.scale || '') ? null : x.scale });
    const facts = {}; for (const [k, v] of Object.entries(F)) if (v && v.v != null) facts[k] = { v: v.v, src: v.src || null, until: v.until || null };
    if (list.length) facts.trails = { v: list.map((o) => { const hit = m.both.find((b) => b[0] === o); return { ...(hit ? { id: hit[1].id } : null), name: hit?.[1].name || prettyOfficial(o.name), color: o.color || hit?.[1].color || null, length_m: o.length_m || null, drop_m: o.drop_m || null, kind: o.kind || null }; }), src: F.url_map?.v || list[0].src || F.url?.v || null, until: null };
    const sources = [...new Set([...Object.values(F).map((v) => v?.src), ...list.map((o) => o.src)].filter(Boolean))].slice(0, 20);
    outP.push({ ...p, name: f.name, kind: f.kind || p.kind, resort_id: p.resort_id || f.resort_id || null, uplift: typeof F.uplift?.v === 'boolean' ? F.uplift.v : null, trails: list.length ? m.both.length + m.only.length + m.extra.filter((x) => x.name && x.kind !== 'uphill').length : p.trails, website: clip(F.url?.v, 300) || p.website, facts, sources, checked_at: f.checked_at });
    if (m.only.length) notes.push(`${f.name}: bez przebiegu w OSM: ${m.only.map((o) => prettyOfficial(o.name)).join(', ')}`);
  }
  return { parks: outP, trails: outT, notes };
}

return {dist,lengthOf,fold,nameKey,isDead,isForbidden,isDedicated,gradeOf,simplify,densify,chain,upDown,build,goneRows,officialKey,prettyOfficial,matchOfficial,applyOfficial};})();
window.__kzRowerParki=[{"slug":"bachledka-bike","name":"Bachledka (rowery)","country":"SK","kind":"bikepark","lat":null,"lng":null,"resort_id":"7617186c8f3c9ee816ec5a24285942c23d0579d4","checked_at":"2026-12-23","facts":{"uplift":{"v":true,"src":"https://bachledka.sk/en/cyklistika","until":null},"uplift_kind":{"v":"kolej linowa 10-os.","src":"https://bachledka.sk/en/cyklistika","until":null},"url":{"v":"https://bachledka.sk/en/cyklistika","src":"https://bachledka.sk/en/cyklistika","until":null}},"trails":[],"uwagi":["Oficjalna strona nie wymienia bike parku ani tras zjazdowych, tylko 4 trasy turystyczne (nie dodane do trails). Agregatory mówią o bike parku, ale operator tego nie potwierdza: nie pokazywać w aplikacji jako bike park bez weryfikacji.","lat/lng: źródła nie podają współrzędnych, pole null."],"braki":["lista tras","sezon","godziny","url_map","url_status","url_tickets","wypożyczalnia"]},{"slug":"czarna-gora-bike","name":"Bike Park Czarna Góra","country":"PL","kind":"bikepark","lat":null,"lng":null,"resort_id":"273f3261dc22cd9b0265d9b3dd3bfa8f6ee6a845","checked_at":"2026-12-23","facts":{"uplift":{"v":true,"src":"https://www.bikeparkczarnagora.pl/trasy-rowerowe/","until":null},"uplift_kind":{"v":"krzesełko (Luxtorpeda) i wyciąg Efka","src":"https://www.bikeparkczarnagora.pl/trasy-rowerowe/","until":null},"url":{"v":"https://www.bikeparkczarnagora.pl","src":"https://www.bikeparkczarnagora.pl/trasy-rowerowe/","until":null},"url_map":{"v":"https://www.bikeparkczarnagora.pl/plan-parku/","src":"https://www.bikeparkczarnagora.pl/trasy-rowerowe/","until":null},"rental":{"v":true,"src":"https://www.bikeparkczarnagora.pl/trasy-rowerowe/","until":null}},"trails":[{"name":"Family","color":null,"length_m":1260,"drop_m":60,"kind":null,"src":"https://www.bikeparkczarnagora.pl/trasy-rowerowe/"},{"name":"Top Gun","color":null,"length_m":610,"drop_m":60,"kind":null,"src":"https://www.bikeparkczarnagora.pl/trasy-rowerowe/"},{"name":"Muflon","color":null,"length_m":720,"drop_m":60,"kind":null,"src":"https://www.bikeparkczarnagora.pl/trasy-rowerowe/"},{"name":"Dual Slalom","color":null,"length_m":450,"drop_m":60,"kind":null,"src":"https://www.bikeparkczarnagora.pl/trasy-rowerowe/"},{"name":"Dirt","color":null,"length_m":460,"drop_m":60,"kind":"jump","src":"https://www.bikeparkczarnagora.pl/trasy-rowerowe/"},{"name":"Whipe Line","color":null,"length_m":300,"drop_m":60,"kind":null,"src":"https://www.bikeparkczarnagora.pl/trasy-rowerowe/"},{"name":"Milky Way","color":null,"length_m":6050,"drop_m":380,"kind":null,"src":"https://www.bikeparkczarnagora.pl/trasy-rowerowe/"},{"name":"Żmija","color":null,"length_m":700,"drop_m":100,"kind":null,"src":"https://www.bikeparkczarnagora.pl/trasy-rowerowe/"},{"name":"Gargamel","color":null,"length_m":2900,"drop_m":260,"kind":"dh","src":"https://www.bikeparkczarnagora.pl/trasy-rowerowe/"},{"name":"Freeride","color":null,"length_m":1650,"drop_m":380,"kind":"dh","src":"https://www.bikeparkczarnagora.pl/trasy-rowerowe/"},{"name":"Wtyczka","color":null,"length_m":350,"drop_m":35,"kind":"dh","src":"https://www.bikeparkczarnagora.pl/trasy-rowerowe/"},{"name":"Sowa","color":null,"length_m":800,"drop_m":180,"kind":"dh","src":"https://www.bikeparkczarnagora.pl/trasy-rowerowe/"},{"name":"DH Lux","color":null,"length_m":2150,"drop_m":380,"kind":"dh","src":"https://www.bikeparkczarnagora.pl/trasy-rowerowe/"},{"name":"Kalifornia","color":null,"length_m":1200,"drop_m":325,"kind":"dh","src":"https://www.bikeparkczarnagora.pl/trasy-rowerowe/"},{"name":"Dzik","color":null,"length_m":1300,"drop_m":320,"kind":"dh","src":"https://www.bikeparkczarnagora.pl/trasy-rowerowe/"},{"name":"Klakier","color":null,"length_m":2200,"drop_m":380,"kind":"dh","src":"https://www.bikeparkczarnagora.pl/trasy-rowerowe/"},{"name":"DH Torpeda","color":null,"length_m":2100,"drop_m":380,"kind":"dh","src":"https://www.bikeparkczarnagora.pl/trasy-rowerowe/"},{"name":"Kambodża","color":null,"length_m":2140,"drop_m":380,"kind":"dh","src":"https://www.bikeparkczarnagora.pl/trasy-rowerowe/"},{"name":"DH Cup","color":null,"length_m":550,"drop_m":100,"kind":"dh","src":"https://www.bikeparkczarnagora.pl/trasy-rowerowe/"}],"uwagi":["Strona podaje poziomy trudności słownie, bez kolorów. Family-Whipe Line: wyciąg Efka; reszta: Luxtorpeda. Skills Arena i Kids Arena poza listą.","Godziny opublikowane dotyczą sezonu 2026 (do 25.10), nie wpisane.","lat/lng: źródła nie podają współrzędnych, pole null."],"braki":["kolory","sezon i godziny 2027","url_status","url_tickets"]},{"slug":"enduro-trails-bielsko","name":"Enduro Trails Bielsko-Biała","country":"PL","kind":"trailcenter","lat":null,"lng":null,"resort_id":null,"checked_at":"2026-12-23","facts":{"hours":{"v":[{"days":"1-7","from":"06:00","to":"22:00","note":null}],"src":"https://endurotrails.pl/sciezki/trasy","until":"2027-03-31"},"url":{"v":"https://endurotrails.pl/en/","src":"https://endurotrails.pl/sciezki/trasy","until":null},"url_map":{"v":"https://endurotrails.pl/en/trails-1/map-of-trails","src":"https://endurotrails.pl/en/trails-1/trails/blue-trails/twister","until":null}},"trails":[{"name":"Stefanka","color":"green","length_m":860,"drop_m":null,"kind":null,"src":"https://ms.archiwum.bielsko-biala.pl/sites/default/files/2020-04/Enduro%20Trails%20Bielsko.pdf"},{"name":"Twister","color":"blue","length_m":4400,"drop_m":null,"kind":"flow","src":"https://ms.archiwum.bielsko-biala.pl/sites/default/files/2020-04/Enduro%20Trails%20Bielsko.pdf"},{"name":"Stary Zielony","color":"red","length_m":2500,"drop_m":null,"kind":null,"src":"https://ms.archiwum.bielsko-biala.pl/sites/default/files/2020-04/Enduro%20Trails%20Bielsko.pdf"},{"name":"DH+","color":"black","length_m":2000,"drop_m":null,"kind":"dh","src":"https://ms.archiwum.bielsko-biala.pl/sites/default/files/2020-04/Enduro%20Trails%20Bielsko.pdf"},{"name":"Cyganka","color":"green","length_m":1650,"drop_m":null,"kind":null,"src":"https://ms.archiwum.bielsko-biala.pl/sites/default/files/2020-04/Enduro%20Trails%20Bielsko.pdf"},{"name":"Cygan","color":"red","length_m":2600,"drop_m":null,"kind":null,"src":"https://ms.archiwum.bielsko-biala.pl/sites/default/files/2020-04/Enduro%20Trails%20Bielsko.pdf"},{"name":"Daglezjowy","color":null,"length_m":4600,"drop_m":null,"kind":null,"src":"https://ms.archiwum.bielsko-biala.pl/sites/default/files/2020-04/Enduro%20Trails%20Bielsko.pdf"},{"name":"Kamieniołom","color":"black","length_m":1800,"drop_m":null,"kind":null,"src":"https://ms.archiwum.bielsko-biala.pl/sites/default/files/2020-04/Enduro%20Trails%20Bielsko.pdf"},{"name":"Gondola","color":"red","length_m":2000,"drop_m":null,"kind":null,"src":"https://ms.archiwum.bielsko-biala.pl/sites/default/files/2020-04/Enduro%20Trails%20Bielsko.pdf"},{"name":"Dębowiec","color":"red","length_m":2700,"drop_m":null,"kind":null,"src":"https://ms.archiwum.bielsko-biala.pl/sites/default/files/2020-04/Enduro%20Trails%20Bielsko.pdf"},{"name":"Dziabar","color":"black","length_m":1300,"drop_m":null,"kind":null,"src":"https://ms.archiwum.bielsko-biala.pl/sites/default/files/2020-04/Enduro%20Trails%20Bielsko.pdf"},{"name":"Rock'n'Rolla","color":"blue","length_m":6200,"drop_m":null,"kind":"flow","src":"https://slaskie.travel/route/1019970"},{"name":"SahAira","color":"red","length_m":1740,"drop_m":null,"kind":null,"src":"https://ms.archiwum.bielsko-biala.pl/sites/default/files/2020-04/Enduro%20Trails%20Bielsko.pdf"},{"name":"Bystry","color":"blue","length_m":2660,"drop_m":71,"kind":null,"src":"https://slaskie.travel/route/1019972"},{"name":"Gaciok","color":"red","length_m":2345,"drop_m":143,"kind":null,"src":"https://slaskie.travel/route/1019973"}],"uwagi":["Długości i kolory 13 tras z dokumentu miasta (stan 31.10.2019); Bystry, Gaciok, Rock'n'Rolla z oficjalnego portalu woj. śląskiego. Lista 15 nazw zgodna z endurotrails.pl.","Daglezjowy to trasa podjazdowa (oznaczenie pomarańczowe).","Sprzeczności na slaskie.travel: Bystry 2660 m / 0,95 km; Gaciok 2345 m / 1,94 km; Rock'n'Rolla 6200 m / 4,93 km.","Wyciąg: kolej na Szyndzielnię istnieje, ale nie sprawdzono, czy operator potwierdza przewóz rowerów; uplift nie wpisany.","lat/lng: źródła nie podają współrzędnych, pole null.","Kontrola 23.12: operator wprost potwierdza tylko kolor Twister i Rock'n'Rolla (niebieskie); Bystry i Gaciok potwierdza slaskie.travel; pozostałe kolory z dokumentu miasta z 31.10.2019, do sprawdzenia na mapie PDF operatora."],"braki":["aktualne długości i przewyższenia na stronie operatora","sezon","uplift","url_status"]},{"slug":"gora-zar","name":"PKL Bike Park Żar","country":"PL","kind":"bikepark","lat":null,"lng":null,"resort_id":null,"checked_at":"2026-12-23","facts":{"trails_n":{"v":5,"src":"https://www.pkl.pl/gora-zar/trasy-rowerowe.html?setlang=2","until":null},"url":{"v":"https://www.pkl.pl/gora-zar/trasy-rowerowe.html?setlang=2","src":"https://www.pkl.pl/gora-zar/trasy-rowerowe.html?setlang=2","until":null}},"trails":[{"name":"Family Line","color":"green","length_m":2500,"drop_m":null,"kind":null,"src":"https://www.pkl.pl/gora-zar/trasy-rowerowe.html?setlang=2"},{"name":"Easy Line","color":"green","length_m":3800,"drop_m":null,"kind":null,"src":"https://www.pkl.pl/gora-zar/trasy-rowerowe.html?setlang=2"},{"name":"Air Line","color":"green","length_m":2300,"drop_m":null,"kind":null,"src":"https://www.pkl.pl/gora-zar/trasy-rowerowe.html?setlang=2"},{"name":"Flow Downhill","color":"black","length_m":2000,"drop_m":null,"kind":"dh","src":"https://www.pkl.pl/gora-zar/trasy-rowerowe.html?setlang=2"},{"name":"Natural Downhill","color":"black","length_m":1800,"drop_m":null,"kind":"dh","src":"https://www.pkl.pl/gora-zar/trasy-rowerowe.html?setlang=2"}],"uwagi":["Wszystkie trasy oznaczone jako nieczynne (zima). Strona wspomina, że Easy Line biegnie obok kolei, ale nie pisze wprost o przewozie rowerów.","lat/lng: źródła nie podają współrzędnych, pole null."],"braki":["uplift","sezon","godziny","przewyższenia","url_map","url_status","url_tickets","wypożyczalnia"]},{"slug":"jasna-bike","name":"Jasná Bike Park","country":"SK","kind":"bikepark","lat":null,"lng":null,"resort_id":"cd6cd576ac1a8785d423d174200b9a4a920df1e1","checked_at":"2026-12-23","facts":{"uplift":{"v":true,"src":"https://www.jasna.sk/en/activities/summer-activities/bike-park","until":null},"uplift_kind":{"v":"kolej A6 Biela Púť – Priehyba","src":"https://www.jasna.sk/en/activities/summer-activities/bike-park","until":null},"url":{"v":"https://www.jasna.sk/en/activities/summer-activities/bike-park","src":"https://www.jasna.sk/en/activities/summer-activities/bike-park","until":null},"url_map":{"v":"https://www.jasna.sk/fileadmin/resort_upload/jasna/jas_mapa_bikepark_A4_0826_web.pdf","src":"https://www.jasna.sk/en/activities/summer-activities/bike-park","until":null},"url_tickets":{"v":"https://www.gopass.travel/homepage/jasna/","src":"https://www.jasna.sk/en/activities/summer-activities/bike-park","until":null}},"trails":[{"name":"Sport Trail","color":null,"length_m":null,"drop_m":null,"kind":"technical","src":"https://www.jasna.sk/en/activities/summer-activities/bike-park"},{"name":"Flow Trail","color":null,"length_m":null,"drop_m":null,"kind":"flow","src":"https://www.jasna.sk/en/activities/summer-activities/bike-park"},{"name":"Kids Trail","color":null,"length_m":300,"drop_m":null,"kind":null,"src":"https://www.jasna.sk/en/activities/summer-activities/bike-park"}],"uwagi":["Mapa PDF podaje długości 3,0 / 1,5 / 2,9 / 1,5 / 0,3 km i typy Flow, Sport, Gravel, Road, Kids, ale bez czytelnego przypisania: warto obejrzeć PDF wzrokowo. Sezon 2027 bez dat.","lat/lng: źródła nie podają współrzędnych, pole null."],"braki":["kolory","długości Sport i Flow","sezon","godziny","przewyższenia","url_status","wypożyczalnia"]},{"slug":"kasina-bike-park","name":"Kasina Bike Park","country":"PL","kind":"bikepark","lat":null,"lng":null,"resort_id":"18c21d5f11b37e323ada3800a62ebbb1eaec957f","checked_at":"2026-12-23","facts":{"uplift":{"v":true,"src":"https://kasinaski.pl/en/bike-park-description/","until":null},"uplift_kind":{"v":"krzesełko","src":"https://kasinaski.pl/en/bike-park-description/","until":null},"url":{"v":"https://kasinaski.pl/en/bike-park-2/","src":"https://kasinaski.pl/en/bike-park-2/","until":null},"url_map":{"v":"https://kasinaski.pl/en/bike-park-trails-map/","src":"https://kasinaski.pl/en/bike-park-trails-map/","until":null},"url_tickets":{"v":"https://kasinaski.pl/en/price-lists/bike-park-price-list/","src":"https://kasinaski.pl/en/bike-park-trails-map/","until":null}},"trails":[{"name":"BLUE COOLER","color":"blue","length_m":4500,"drop_m":null,"kind":"flow","src":"https://kasinaski.pl/en/bike-park-trails-map/"},{"name":"RED ANAKONDA","color":"red","length_m":3000,"drop_m":null,"kind":"jump","src":"https://kasinaski.pl/en/bike-park-trails-map/"},{"name":"RED DZIKA","color":"red","length_m":1840,"drop_m":null,"kind":"technical","src":"https://kasinaski.pl/en/bike-park-trails-map/"},{"name":"BLACK DH CUP","color":"black","length_m":1740,"drop_m":null,"kind":"dh","src":"https://kasinaski.pl/en/bike-park-trails-map/"},{"name":"Black Jumpline","color":"black","length_m":null,"drop_m":null,"kind":"jump","src":"https://kasinaski.pl/en/bike-park-description/"}],"uwagi":["Mapa tras ma 4 trasy; strona z opisem dodaje Black Jumpline (bez długości) oraz Pumptrack i Skill Park (pętle treningowe, pominięte w trails).","visitmalopolska (narowery.visitmalopolska.pl/bike-park-kasina) podaje 9 tras; nie zgadza się z operatorem, trails_n nie wpisane.","Stara domena bikeparkkasina.pl nie odpowiada.","lat/lng: źródła nie podają współrzędnych, pole null."],"braki":["daty sezonu 2027","godziny bike parku","przewyższenia","url_status","wypożyczalnia"]},{"slug":"kotelnica-gravity-park","name":"Gravity Park Kotelnica","country":"PL","kind":"bikepark","lat":null,"lng":null,"resort_id":"0f8835a2f4fdcb5d19a63c665a77e9e99f8aa42a","checked_at":"2026-12-23","facts":{"uplift":{"v":true,"src":"https://bialkatatrzanska.pl/lato/","until":null},"trails_n":{"v":6,"src":"https://bialkatatrzanska.pl/en/summer/gravity-park/","until":null},"url":{"v":"https://bialkatatrzanska.pl/en/summer/gravity-park/","src":"https://bialkatatrzanska.pl/en/summer/gravity-park/","until":null},"url_tickets":{"v":"https://bialkatatrzanska.pl/en/summer/price-list/","src":"https://bialkatatrzanska.pl/en/summer/gravity-park/flow-and-jump/","until":null}},"trails":[{"name":"Flow & Jump","color":"blue","length_m":2300,"drop_m":null,"kind":"flow","src":"https://bialkatatrzanska.pl/en/summer/gravity-park/"},{"name":"Łasica","color":"red","length_m":1900,"drop_m":null,"kind":"enduro","src":"https://bialkatatrzanska.pl/en/summer/gravity-park/"},{"name":"Lisica","color":"red","length_m":1000,"drop_m":null,"kind":"enduro","src":"https://bialkatatrzanska.pl/en/summer/gravity-park/"},{"name":"Kołster","color":"red","length_m":1700,"drop_m":null,"kind":"dh","src":"https://bialkatatrzanska.pl/en/summer/gravity-park/"},{"name":"Kołster Jump Line","color":null,"length_m":null,"drop_m":null,"kind":"jump","src":"https://bialkatatrzanska.pl/en/summer/gravity-park/"},{"name":"Parzenica DH","color":"black","length_m":1700,"drop_m":null,"kind":"dh","src":"https://bialkatatrzanska.pl/en/summer/gravity-park/parzenica-dh/"}],"uwagi":["Strona pyta w FAQ, dlaczego rowery elektryczne nie mogą jechać koleją, więc e-bike wyciągiem nie wjedzie. Przewóz zwykłych rowerów: bialkatatrzanska.pl/lato (z pliku osrodki/kotelnica.json).","Na lato 2027 zapowiedziana nowa zielona trasa, bez nazwy i długości."],"braki":["season","hours","drop_m","rental"]},{"slug":"kouty-bike","name":"Bikepark Kouty","country":"CZ","kind":"bikepark","lat":null,"lng":null,"resort_id":"e7c8a2a533a74321ec42ced9c5b8ee8a74a7cb08","checked_at":"2026-12-23","facts":{"uplift":{"v":true,"src":"https://kouty.cz/en/bike-park/","until":null},"uplift_kind":{"v":"krzesełko 6-os.","src":"https://kouty.cz/en/bike-park/","until":null},"trails_n":{"v":4,"src":"https://kouty.cz/en/bike-park/","until":null},"url":{"v":"https://kouty.cz/en/bike-park/","src":"https://kouty.cz/en/bike-park/","until":null},"rental":{"v":true,"src":"https://kouty.cz/en/bike-park/","until":null}},"trails":[{"name":"Coal-mining routes","color":"blue","length_m":5000,"drop_m":null,"kind":null,"src":"https://kouty.cz/en/bike-park/"},{"name":"Stará medvědice","color":null,"length_m":3000,"drop_m":null,"kind":null,"src":"https://kouty.cz/en/bike-park/"},{"name":"Hřebenovka","color":"red","length_m":3500,"drop_m":null,"kind":null,"src":"https://kouty.cz/en/bike-park/"},{"name":"Koutíkův sen","color":"black","length_m":2500,"drop_m":500,"kind":"dh","src":"https://kouty.cz/en/bike-park/"}],"uwagi":["Stará medvědice: trasa pomarańczowa (poza skalą kolorów), tekst strony wspomina też czerwony; color null.","Harmonogram na stronie z 2019 r., sezon i godziny nie wpisane. Przewyższenie 500 m przy Koutíkův sen.","lat/lng: źródła nie podają współrzędnych, pole null."],"braki":["aktualny sezon i godziny","url_map","url_status","url_tickets"]},{"slug":"leogang","name":"Epic Bikepark Leogang","country":"AT","kind":"bikepark","lat":null,"lng":null,"resort_id":"180faeea32aba7b22fbe1438b0a3a82f6a2a4ad8","checked_at":"2026-12-23","facts":{"season":{"v":{"from":"2027-05-06","to":"2027-11-07"},"src":"https://bikepark.saalfelden-leogang.com/Operating-hours-and-prices","until":"2027-11-07"},"hours":{"v":[{"days":"1-7","from":"09:00","to":"16:30","note":"Asitz, Steinberg, Riders Playground"}],"src":"https://bikepark.saalfelden-leogang.com/Operating-hours-and-prices","until":"2027-11-07"},"uplift":{"v":true,"src":"https://bikepark.saalfelden-leogang.com/Operating-hours-and-prices","until":null},"uplift_kind":{"v":"kolej linowa Asitz","src":"https://bikepark.saalfelden-leogang.com/Operating-hours-and-prices","until":null},"url":{"v":"https://bikepark.saalfelden-leogang.com/Lines-and-Trails","src":"https://bikepark.saalfelden-leogang.com/en/tracks/AntoniusTrail","until":null},"url_status":{"v":"https://bikepark.saalfelden-leogang.com/Trail-status-en","src":"https://bikepark.saalfelden-leogang.com/en/tracks/AntoniusTrail","until":null},"url_tickets":{"v":"https://shop.saalfelden-leogang.com/en/pages/summer-day-multiday-tickets-bike-overview","src":"https://bikepark.saalfelden-leogang.com/en/tracks/AntoniusTrail","until":null},"url_map":{"v":"https://bikepark.saalfelden-leogang.com/Lines-and-Trails","src":"https://bikepark.saalfelden-leogang.com/en/tracks/AntoniusTrail","until":null}},"trails":[{"name":"Gateway","color":"blue","length_m":null,"drop_m":null,"kind":null,"src":"https://bikepark.saalfelden-leogang.com/en/tracks/AntoniusTrail"},{"name":"T-LINE by GoPro","color":"red","length_m":null,"drop_m":null,"kind":null,"src":"https://bikepark.saalfelden-leogang.com/en/tracks/AntoniusTrail"},{"name":"Hangover","color":"black","length_m":null,"drop_m":null,"kind":null,"src":"https://bikepark.saalfelden-leogang.com/en/tracks/AntoniusTrail"},{"name":"Back to the Roots","color":"black","length_m":1300,"drop_m":125,"kind":null,"src":"https://bikepark.saalfelden-leogang.com/en/tracks/back-to-the-roots"},{"name":"Steinberg Line by FOX","color":"blue","length_m":null,"drop_m":null,"kind":null,"src":"https://bikepark.saalfelden-leogang.com/en/tracks/AntoniusTrail"},{"name":"Hangman I","color":"red","length_m":null,"drop_m":null,"kind":null,"src":"https://bikepark.saalfelden-leogang.com/en/tracks/AntoniusTrail"},{"name":"Hot Shots fired by GoPro","color":"black","length_m":null,"drop_m":null,"kind":null,"src":"https://bikepark.saalfelden-leogang.com/en/tracks/AntoniusTrail"},{"name":"Antonius Trail","color":"black","length_m":1400,"drop_m":150,"kind":null,"src":"https://bikepark.saalfelden-leogang.com/en/tracks/AntoniusTrail"},{"name":"Flow Link by FOX","color":"red","length_m":null,"drop_m":null,"kind":"flow","src":"https://bikepark.saalfelden-leogang.com/en/tracks/AntoniusTrail"},{"name":"Hangman II","color":"blue","length_m":null,"drop_m":null,"kind":null,"src":"https://bikepark.saalfelden-leogang.com/en/tracks/AntoniusTrail"},{"name":"Flying Gangster","color":"red","length_m":null,"drop_m":null,"kind":null,"src":"https://bikepark.saalfelden-leogang.com/en/tracks/AntoniusTrail"},{"name":"Speedster","color":"black","length_m":null,"drop_m":null,"kind":null,"src":"https://bikepark.saalfelden-leogang.com/en/tracks/AntoniusTrail"},{"name":"Steinberg Link","color":"blue","length_m":null,"drop_m":null,"kind":null,"src":"https://bikepark.saalfelden-leogang.com/en/tracks/AntoniusTrail"},{"name":"Vali's Hölle","color":"black","length_m":null,"drop_m":null,"kind":null,"src":"https://bikepark.saalfelden-leogang.com/en/tracks/AntoniusTrail"},{"name":"Bongo Bongo","color":"black","length_m":null,"drop_m":null,"kind":null,"src":"https://bikepark.saalfelden-leogang.com/en/tracks/AntoniusTrail"},{"name":"Greenhorn Line","color":"blue","length_m":800,"drop_m":null,"kind":null,"src":"https://bikepark.saalfelden-leogang.com/en/tracks/AntoniusTrail"},{"name":"Maxxis Line","color":"red","length_m":null,"drop_m":null,"kind":null,"src":"https://bikepark.saalfelden-leogang.com/en/tracks/AntoniusTrail"},{"name":"Lumberjack Line","color":"black","length_m":null,"drop_m":null,"kind":null,"src":"https://bikepark.saalfelden-leogang.com/en/tracks/AntoniusTrail"},{"name":"Maxi Jump Line","color":"blue","length_m":null,"drop_m":null,"kind":"jump","src":"https://bikepark.saalfelden-leogang.com/en/tracks/AntoniusTrail"},{"name":"Voltage Line","color":null,"length_m":null,"drop_m":null,"kind":null,"src":"https://bikepark.saalfelden-leogang.com/en/tracks/AntoniusTrail"},{"name":"Contessa Line","color":"blue","length_m":null,"drop_m":null,"kind":null,"src":"https://bikepark.saalfelden-leogang.com/en/tracks/AntoniusTrail"},{"name":"Rookie Line","color":null,"length_m":null,"drop_m":null,"kind":null,"src":"https://bikepark.saalfelden-leogang.com/en/tracks/AntoniusTrail"},{"name":"Mini Shred Line","color":null,"length_m":null,"drop_m":null,"kind":null,"src":"https://bikepark.saalfelden-leogang.com/en/tracks/AntoniusTrail"},{"name":"Mini Speedster","color":"blue","length_m":null,"drop_m":null,"kind":null,"src":"https://bikepark.saalfelden-leogang.com/en/tracks/AntoniusTrail"},{"name":"AlteSchmiede Trail","color":"red","length_m":null,"drop_m":null,"kind":null,"src":"https://bikepark.saalfelden-leogang.com/en/tracks/AntoniusTrail"}],"uwagi":["Kolory z poziomu trudności parku: easy=blue, intermediate=red, difficult=black (czarny wprost potwierdzony tylko dla Back to the Roots).","Główna lista Lines-and-Trails ma 15 tras; pozostałe z nawigacji stron tras (linie treningowe). Riederfeld (800 m, easy) pominięta.","Asitz w 2027: do 13.05 rowery tylko do stacji pośredniej; przerwa 10-12.06 (UCI).","lat/lng: źródła nie podają współrzędnych, pole null."],"braki":["długości i przewyższenia większości tras (są na osobnych podstronach, nie otwierane)","trails_n","trails_km","wypożyczalnia (tylko link)"]},{"slug":"saalbach-bike","name":"Saalbach Hinterglemm (bike)","country":"AT","kind":"bikepark","lat":null,"lng":null,"resort_id":"180faeea32aba7b22fbe1438b0a3a82f6a2a4ad8","checked_at":"2026-12-23","facts":{"uplift":{"v":true,"src":"https://www.saalbach.com/en/summer/mountain-biking/top-10-trails","until":null},"uplift_kind":{"v":"kolejki linowe (Schattberg X-press, Reiterkogel, Kohlmais, Zwölferkogel)","src":"https://www.saalbach.com/en/summer/mountain-biking/the-first-time","until":null},"url":{"v":"https://www.saalbach.com/en/summer/mountain-biking/top-10-trails","src":"https://www.saalbach.com/en/summer/mountain-biking/top-10-trails","until":null},"url_map":{"v":"https://www.saalbach.com/en/summer/mountain-biking/interactive-trail-map","src":"https://www.saalbach.com/en/summer/mountain-biking/the-first-time","until":null},"url_status":{"v":"https://www.saalbach.com/en/live-info/lifts-and-pistes","src":"https://www.saalbach.com/en/summer/mountain-biking/the-first-time","until":null}},"trails":[{"name":"Hacklberg Trail","color":null,"length_m":6000,"drop_m":null,"kind":"flow","src":"https://www.saalbach.com/en/summer/mountain-biking/top-10-trails"},{"name":"Bergstadl Trail","color":null,"length_m":null,"drop_m":null,"kind":"technical","src":"https://www.saalbach.com/en/summer/mountain-biking/top-10-trails"},{"name":"Wurzel Trail","color":null,"length_m":null,"drop_m":null,"kind":"technical","src":"https://www.saalbach.com/en/summer/mountain-biking/top-10-trails"},{"name":"X-Line","color":null,"length_m":6000,"drop_m":1025,"kind":"technical","src":"https://www.saalbach.com/en/summer/mountain-biking/top-10-trails"},{"name":"Pro Line","color":null,"length_m":null,"drop_m":null,"kind":"technical","src":"https://www.saalbach.com/en/summer/mountain-biking/top-10-trails"},{"name":"Blue Line","color":null,"length_m":null,"drop_m":null,"kind":"flow","src":"https://www.saalbach.com/en/summer/mountain-biking/top-10-trails"},{"name":"Monti Trail (dawniej Milka Line)","color":null,"length_m":null,"drop_m":null,"kind":"flow","src":"https://www.saalbach.com/en/summer/mountain-biking/top-10-trails"},{"name":"Z-Line","color":null,"length_m":null,"drop_m":null,"kind":null,"src":"https://www.saalbach.com/en/summer/mountain-biking/top-10-trails"},{"name":"Hochalm Trail","color":null,"length_m":null,"drop_m":null,"kind":"technical","src":"https://www.saalbach.com/en/summer/mountain-biking/top-10-trails"},{"name":"Evil Eye Trail","color":null,"length_m":null,"drop_m":null,"kind":null,"src":"https://www.saalbach.com/en/summer/mountain-biking/the-first-time"}],"uwagi":["Lista NIEPEŁNA: tylko 'Top 10' i artykuł regionu; pełna lista w interaktywnej mapie. Nie używać do weryfikacji kompletności OSM.","Resort_id taki sam jak Leogang (wg zlecenia).","lat/lng: źródła nie podają współrzędnych, pole null."],"braki":["pełna lista tras","kolory","większość długości","sezon","godziny","url_tickets","wypożyczalnia"]},{"slug":"singltrek-pod-smrkem","name":"Singltrek pod Smrkem","country":"CZ","kind":"trailcenter","lat":null,"lng":null,"resort_id":null,"checked_at":"2026-12-23","facts":{"trails_n":{"v":12,"src":"https://podsmrkem.singltrek.cz/en/trail-loops","until":null},"url":{"v":"https://podsmrkem.singltrek.cz/en","src":"https://podsmrkem.singltrek.cz/en/trail-loops","until":null},"url_map":{"v":"https://podsmrkem.singltrek.cz/en/trail-map","src":"https://podsmrkem.singltrek.cz/en/trail-loops","until":null}},"trails":[{"name":"Nástupní","color":"green","length_m":null,"drop_m":null,"kind":null,"src":"https://podsmrkem.singltrek.cz/en/trail-loops"},{"name":"Hřebenáč","color":"blue","length_m":null,"drop_m":null,"kind":null,"src":"https://podsmrkem.singltrek.cz/en/trail-loops"},{"name":"Obora","color":"red","length_m":null,"drop_m":null,"kind":null,"src":"https://podsmrkem.singltrek.cz/en/trail-loops"},{"name":"Rapický okruh","color":null,"length_m":null,"drop_m":null,"kind":null,"src":"https://podsmrkem.singltrek.cz/en/trail-loops"},{"name":"Asfaltový traverz","color":null,"length_m":null,"drop_m":null,"kind":null,"src":"https://podsmrkem.singltrek.cz/en/trail-loops"},{"name":"Libverdská strana","color":"red","length_m":null,"drop_m":null,"kind":null,"src":"https://podsmrkem.singltrek.cz/en/trail-loops"},{"name":"Ludvíkovský traverz","color":"red","length_m":null,"drop_m":null,"kind":null,"src":"https://podsmrkem.singltrek.cz/en/trail-loops"},{"name":"Novoměstská strana","color":"red","length_m":null,"drop_m":null,"kind":null,"src":"https://podsmrkem.singltrek.cz/en/trail-loops"},{"name":"Okolo Měděnce","color":"black","length_m":null,"drop_m":null,"kind":null,"src":"https://podsmrkem.singltrek.cz/en/trail-loops"},{"name":"Nad Czerniawou","color":null,"length_m":null,"drop_m":null,"kind":null,"src":"https://podsmrkem.singltrek.cz/en/trail-loops"},{"name":"Zajecznik","color":"red","length_m":null,"drop_m":null,"kind":null,"src":"https://podsmrkem.singltrek.cz/en/trail-loops"},{"name":"Hejnický Hřeben","color":"black","length_m":null,"drop_m":null,"kind":null,"src":"https://podsmrkem.singltrek.cz/en/trail-loops"}],"uwagi":["Polskie nazwy (https://podsmrkem.singltrek.cz/pl/okregi-sciezek): Abordaż, Grzebień, Rezerwa na zwierzynę łowną, Obwód Rapic, Trawers asfaltowy, Strona Libverd, Trawers Ludvíkovský, Impreza Nowego Miasta, Wokół miedzi, Nad Czerniawą, Królik, Hejnický Hřeben (tłumaczenia maszynowe strony, kolejność jak w liście).","lat/lng: źródła nie podają współrzędnych, pole null."],"braki":["długości pętli (są na mapie PDF, nieczytanej)","sezon","godziny","url_status"]},{"slug":"slotwiny-bike","name":"Bike Park Słotwiny Arena","country":"PL","kind":"bikepark","lat":null,"lng":null,"resort_id":"5bf24db989106f3eac5533e9e82b082a2edc473e","checked_at":"2026-12-23","facts":{"uplift":{"v":true,"src":"https://slotwinyarena.pl/en/bike-park-map/","until":null},"uplift_kind":{"v":"krzesełko 6-os.","src":"https://slotwinyarena.pl/en/bike-park-map/","until":null},"trails_n":{"v":4,"src":"https://slotwinyarena.pl/en/bike-park-map/","until":null},"url":{"v":"https://slotwinyarena.pl/en/bike-park-map/","src":"https://slotwinyarena.pl/en/bike-park-map/","until":null},"url_map":{"v":"https://slotwinyarena.pl/en/bike-park-map/","src":"https://slotwinyarena.pl/en/bike-park-map/","until":null},"url_tickets":{"v":"https://slotwinyarena.pl/en/price-lists/bike-park-tickets/","src":"https://slotwinyarena.pl/en/bike-park-map/","until":null}},"trails":[{"name":"GAŁGAN NIEBIESKA","color":"blue","length_m":2700,"drop_m":null,"kind":null,"src":"https://slotwinyarena.pl/en/bike-park-map/"},{"name":"GREEN DOOKOŁA ŚWIATA","color":"green","length_m":3100,"drop_m":null,"kind":null,"src":"https://slotwinyarena.pl/en/bike-park-map/"},{"name":"RED DZIDA","color":"red","length_m":1500,"drop_m":null,"kind":null,"src":"https://slotwinyarena.pl/en/bike-park-map/"},{"name":"BLUE KOMETA","color":"blue","length_m":2300,"drop_m":null,"kind":null,"src":"https://slotwinyarena.pl/en/bike-park-map/"}],"uwagi":["Kolory z nazw tras. Strona pisze o prawie 10 km (suma listy 9,6 km). The Penguin Trail to ścieżka piesza, pominięta.","lat/lng: źródła nie podają współrzędnych, pole null."],"braki":["daty sezonu 2027","godziny bike parku","przewyższenia","url_status","wypożyczalnia"]},{"slug":"szczyrk-bike","name":"Szczyrk Bike Park by TREK","country":"PL","kind":"bikepark","lat":null,"lng":null,"resort_id":"542b6410fa9c7dabb463c928c8a8f6b1b2087c9b","checked_at":"2026-12-23","facts":{"uplift":{"v":true,"src":"https://www.szczyrkowski.pl/en/bikes/szczyrk-enduro-trails-by-trek","until":null},"uplift_kind":{"v":"gondola 10-os. i krzesełko 6-os.","src":"https://www.szczyrkowski.pl/en/bikes/szczyrk-enduro-trails-by-trek","until":null},"trails_n":{"v":6,"src":"https://www.szczyrkowski.pl/en/bikes/szczyrk-enduro-trails-by-trek","until":null},"trails_km":{"v":16,"src":"https://www.szczyrkowski.pl/en/bikes/szczyrk-enduro-trails-by-trek","until":null},"url":{"v":"https://www.szczyrkowski.pl/en/bikes/szczyrk-enduro-trails-by-trek","src":"https://www.szczyrkowski.pl/en/bikes/szczyrk-enduro-trails-by-trek","until":null},"url_map":{"v":"https://www.szczyrkowski.pl/en/resort/map-pistes-and-lifts","src":"https://www.szczyrkowski.pl/en/bikes/szczyrk-enduro-trails-by-trek","until":null},"url_tickets":{"v":"https://www.gopass.travel/EN/homepage/szczyrk/purchase-step-booking?idcategory=24&product_type=1&idproduct=3874&date=","src":"https://www.szczyrkowski.pl/en/bikes/szczyrk-enduro-trails-by-trek","until":null},"rental":{"v":true,"src":"https://www.szczyrkowski.pl/en/bikes/szczyrk-enduro-trails-by-trek","until":null}},"trails":[{"name":"No. 1 Hip HopA Air 2.0","color":null,"length_m":2300,"drop_m":193,"kind":"jump","src":"https://www.szczyrkowski.pl/en/bikes/szczyrk-enduro-trails-by-trek"},{"name":"No. 1 Hip HopA Flow","color":null,"length_m":5600,"drop_m":420,"kind":"flow","src":"https://www.szczyrkowski.pl/en/bikes/szczyrk-enduro-trails-by-trek"},{"name":"No. 2 Otik","color":null,"length_m":2850,"drop_m":360,"kind":null,"src":"https://www.szczyrkowski.pl/en/bikes/szczyrk-enduro-trails-by-trek"},{"name":"No. 3 Zbój","color":null,"length_m":1512,"drop_m":190,"kind":null,"src":"https://www.szczyrkowski.pl/en/bikes/szczyrk-enduro-trails-by-trek"},{"name":"No. 4 Otesanek","color":null,"length_m":723,"drop_m":120,"kind":null,"src":"https://www.szczyrkowski.pl/en/bikes/szczyrk-enduro-trails-by-trek"},{"name":"No. 5 Pucharowa Bestyja","color":null,"length_m":2000,"drop_m":408,"kind":"dh","src":"https://www.szczyrkowski.pl/en/bikes/szczyrk-enduro-trails-by-trek"}],"uwagi":["Strona nie przypisuje kolorów do tras (tylko ogólna legenda niebieski/czerwony/czarny).","Suma długości z listy ok. 15 km, strona podaje 16 km. Skill Zone poza listą.","lat/lng: źródła nie podają współrzędnych, pole null."],"braki":["kolory tras","daty sezonu 2027","godziny","url_status"]}];
// Kaze 1.0 — import tras rowerowych i bike parków z OpenStreetMap (ODbL) przez Overpass, z wysokościami z otwartego modelu terenu
// (Terrain Tiles na AWS, format terrarium). Uruchamiane w przeglądarce jako jeden plik złożony przez tools/rower/zloz.mjs.
//   await __kzr.run({ dry: true, only: 'pl' })     liczby bez zapisu (wynik w __kzr.data)
//   __kzr.run({ token })                           wszystko: PL+SK+CZ, potem parki w Alpach; postęp w __kzr.stat, dziennik w __kzr.log
//   __kzr.run({ token })                           jeszcze raz = wznowienie: pobrane kafle zostają w pamięci karty, zapis jest powtarzalny
//   copy(JSON.stringify(await __kzr.dump()))       zrzut z bazy do porownaj.mjs --db
// Ponowny import gasi trasy usunięte z OSM (kind 'gone', puste geom) i chowa parki bez tras (trails = 0).
(function () {
  const C = window.__kzRowerCore, FILES = window.__kzRowerParki || [];
  const OVER = window.__kzOver || 'https://overpass-api.de/api/interpreter';
  const DEM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium', Z = 13;
  const SB = 'https://jkjuuslfqgvywtmrsuwy.supabase.co', KEY = 'sb_publishable_B35ph5XyCe3YZtds4O1lnw_lZm8JNqf';
  const H = { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' };
  const sleep = window.__kzSleep || ((ms) => new Promise((ok) => setTimeout(ok, ms)));
  const K = (window.__kzr = window.__kzr || { stat: {}, log: [], cache: new Map(), dem: new Map() });
  const log = (s) => K.log.push(new Date().toISOString().slice(11, 19) + ' ' + s);

  // kraje: kafle [południe, zachód, północ, wschód]; Alpy: najważniejsze parki jako prostokąty wokół środka (km)
  const COUNTRY = { PL: [49.0, 14.0, 54.9, 24.2], SK: [47.7, 16.8, 49.65, 22.6], CZ: [48.5, 12.0, 51.1, 18.9] };
  const ALPS = [
    ['Saalbach, Leogang, Fieberbrunn', 'AT', 47.41, 12.65, 13], ['Serfaus-Fiss-Ladis', 'AT', 47.05, 10.62, 9], ['Sölden', 'AT', 46.96, 11.0, 10], ['Innsbruck, Mutters', 'AT', 47.25, 11.38, 10],
    ['Kitzbühel, Kirchberg', 'AT', 47.43, 12.35, 10], ['Schladming', 'AT', 47.38, 13.69, 8], ['Semmering', 'AT', 47.63, 15.83, 6], ['Nauders, Reschen', 'AT', 46.87, 10.51, 9], ['Petzen', 'AT', 46.53, 14.77, 7],
    ['Livigno', 'IT', 46.52, 10.13, 11], ['Kronplatz', 'IT', 46.74, 11.96, 8], ['Paganella', 'IT', 46.15, 11.03, 9], ['Val di Sole, Daolasa', 'IT', 46.32, 10.85, 10], ['Alta Badia, Sellaronda', 'IT', 46.54, 11.84, 12],
    ['Lenzerheide', 'CH', 46.75, 9.55, 9], ['Laax, Flims', 'CH', 46.83, 9.25, 9], ['Davos, Klosters', 'CH', 46.8, 9.85, 11], ['Verbier', 'CH', 46.09, 7.25, 8],
    ['Morzine, Les Gets, Châtel', 'FR', 46.2, 6.76, 14], ["Alpe d'Huez, Les 2 Alpes", 'FR', 45.06, 6.1, 12], ['Kranjska Gora', 'SI', 46.48, 13.78, 6],
  ].map(([name, country, lat, lng, km]) => { const a = km / 111, b = km / (111 * Math.cos((lat * Math.PI) / 180)); return { name, country, box: [lat - a, lng - b, lat + a, lng + b] }; });
  const TILE = 1.5;
  const tilesOf = (code) => { const [s, w, n, e] = COUNTRY[code], out = []; for (let a = s; a < n; a += TILE) for (let b = w; b < e; b += TILE * 1.5) out.push([a, b, Math.min(n, a + TILE), Math.min(e, b + TILE * 1.5)]); return out; };

  // ——— Overpass ———
  const NAMES = 'bike ?park|trail ?(park|center|centre)|pump ?track|dirt ?park|singletr|singltrek|gravity ?park|enduro ?trail';
  const bb = (b) => `(${b.map((x) => x.toFixed(4)).join(',')})`;
  const qRel = (b, a) => `${a}rel["route"="mtb"]${bb(b)}${a ? '(area.a)' : ''}->.r;.r out geom;way(r.r);out tags;`;
  const qWay = (b, a) => {
    const f = bb(b) + (a ? '(area.a)' : ''), P = '["highway"~"^(path|cycleway|track|footway|bridleway)$"]';
    return `${a}(way["highway"]["mtb:scale:imba"]${f};way["highway"]["mtb"="designated"]${f};way["highway"]["mtb:type"]["bicycle"]${f};way["highway"]["bicycle"="mtb"]${f};`
      + `way${P}["bicycle"="designated"]["mtb:scale"]${f};way${P}["bicycle"~"^(designated|yes)$"]["foot"="no"]["name"]${f};way${P}["bicycle"="designated"]["foot"="no"]["oneway"="yes"]["highway"!="cycleway"]${f};`
      + `way${P}["bicycle"="designated"]["access"~"^(no|private)$"]${f};way["highway"="path"]["bicycle"="designated"]["name"~"trail|flow|singl|enduro|downhill|jump",i]${f};);out geom;`
      + `(nwr["leisure"]["name"]["sport"~"mtb|bmx|freeride|downhill|mountain"]${f};nwr["leisure"]["name"~"${NAMES}",i]${f};nwr["tourism"]["name"~"${NAMES}",i]${f};nwr["sport"]["name"~"${NAMES}",i]${f};)->.p;.p out geom;`
      + `way.p["leisure"];map_to_area->.pa;way(area.pa)["highway"~"^(path|track|cycleway)$"];out geom;`;
  };
  async function over(q) {
    for (let t = 0; t < 5; t++) {
      let wait = 6000 * (t + 1);
      try {
        const r = await fetch(OVER, { method: 'POST', body: 'data=' + encodeURIComponent('[out:json][timeout:180][maxsize:805306368];' + q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
        if (r.ok) { const j = await r.json(); if (!/error|timed out|out of memory/i.test(j.remark || '')) return j.elements || []; log('Overpass: ' + String(j.remark).slice(0, 120)); if (/timed out|out of memory/i.test(j.remark)) return null; } else { log('Overpass ' + r.status); if (r.status === 400) throw new Error('zapytanie: ' + (await r.text()).replace(/<[^>]+>/g, ' ').slice(0, 300)); if (r.status === 429) wait = 40000; }
      } catch (e) { if (/^zapytanie/.test(e.message)) throw e; log('sieć: ' + e.message); }
      await sleep(wait);
    }
    return null;
  }
  // kafel, który nie zmieścił się w limicie, dzielimy na cztery (najwyżej dwa razy)
  async function tile(kind, code, b, depth = 0) {
    const key = `${kind} ${code} ${b.map((x) => x.toFixed(3)).join(',')}`;
    if (K.cache.has(key)) return K.cache.get(key);
    const country = COUNTRY[code] ? code : ALPS.find((x) => x.name === code)?.country, a = COUNTRY[code] ? `area["ISO3166-1"="${code}"]["admin_level"="2"]->.a;` : '';
    K.stat.step = key;
    let el = await over(kind === 'rel' ? qRel(b, a) : kind === 'way' ? qWay(b, a) : `${a}(rel["boundary"="national_park"]${a ? '(area.a)' : bb(b)};way["boundary"="national_park"]${a ? '(area.a)' : bb(b)};);out geom;`);
    if (!el && kind !== 'np' && depth < 2) { const m = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; el = []; for (const q of [[b[0], b[1], m[0], m[1]], [m[0], b[1], b[2], m[1]], [b[0], m[1], m[0], b[3]], [m[0], m[1], b[2], b[3]]]) { const x = await tile(kind, code, q, depth + 1); if (!x) { el = null; break; } el = el.concat(x); } }
    if (!el) { K.stat.fails.push(key); return null; }
    el.forEach((e) => { e._c = e._c || country; });
    K.cache.set(key, el); K.stat.elements += el.length; await sleep(1500);
    return el;
  }

  // ——— wysokości ———
  const N = 2 ** Z, px = (lat, lng) => { const s = Math.sin((lat * Math.PI) / 180); return [((lng + 180) / 360) * N * 256, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * N * 256]; };
  async function demTile(k) {
    if (K.dem.has(k)) return;
    for (let t = 0; t < 3; t++) {
      try {
        const r = await fetch(`${DEM}/${Z}/${k}.png`); if (!r.ok) throw new Error(r.status);
        const im = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), cv = new OffscreenCanvas(256, 256), cx = cv.getContext('2d', { willReadFrequently: true });
        cx.drawImage(im, 0, 0); const d = cx.getImageData(0, 0, 256, 256).data, out = new Float32Array(65536);
        for (let i = 0; i < 65536; i++) out[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768;
        K.dem.set(k, out); return;
      } catch (e) { await sleep(1000 * (t + 1)); }
    }
    K.dem.set(k, null); K.stat.demFail++;
  }
  const at = (x, y) => { const T = K.dem.get(`${x >> 8}/${y >> 8}`); return T ? T[(y & 255) * 256 + (x & 255)] : NaN; };
  /** wysokość z czterech najbliższych pikseli */
  const ele = (lat, lng) => { const [x, y] = px(lat, lng), a = x - 0.5, b = y - 0.5, x0 = Math.floor(a), y0 = Math.floor(b), fx = a - x0, fy = b - y0; return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy; };
  async function loadDem(trails) {
    const need = new Set();
    for (const t of trails) if (t.kind !== 'route') for (const [la, lo] of C.densify(t.geom, 60)) { const [x, y] = px(la, lo); for (const dx of [-1, 1]) for (const dy of [-1, 1]) need.add(`${(x + dx) >> 8}/${(y + dy) >> 8}`); }
    const list = [...need].filter((k) => !K.dem.has(k)); let i = 0;
    await Promise.all(Array.from({ length: 6 }, async () => { while (i < list.length) { const k = list[i++]; K.stat.step = `wysokości ${i}/${list.length}`; await demTile(k); } }));
  }

  // ——— Supabase ———
  async function table(name, sel, more = '') { const out = []; for (let off = 0; ; off += 1000) { const r = await fetch(`${SB}/rest/v1/${name}?select=${sel}${more}&order=id&offset=${off}&limit=1000`, { headers: H }); if (!r.ok) throw new Error(`${name} ${r.status}`); const j = await r.json(); out.push(...j); if (j.length < 1000) return out; } }
  async function send(token, kind, rows, max = 250) {
    for (let i = 0; i < rows.length;) {
      const part = []; let size = 0; while (i < rows.length && part.length < max && size < 700000) { size += JSON.stringify(rows[i]).length; part.push(rows[i++]); }
      K.stat.step = `zapis ${kind} ${i}/${rows.length}`;
      for (let t = 0; ; t++) {
        const r = await fetch(`${SB}/rest/v1/rpc/kaze_import`, { method: 'POST', headers: H, body: JSON.stringify({ p_token: token, p_kind: kind, p_rows: part }) }).catch((e) => ({ ok: false, status: 0, text: async () => e.message }));
        if (r.ok) { K.stat.sent += Number(await r.text()) || 0; break; }
        if (t >= 3) throw new Error(`zapis ${kind} ${r.status} ${(await r.text()).slice(0, 200)}`);
        await sleep(3000 * (t + 1));
      }
    }
  }

  async function region(id, parts, resorts, { token, dry, dem }) {
    const S = K.stat, el = []; const failed = S.fails.length;
    for (const [code, boxes] of parts) {
      for (const b of boxes) for (const kind of ['rel', 'way']) { const x = await tile(kind, code, b); if (x) for (const e of x) el.push(e); }
      const x = await tile('np', code, boxes[0]); if (x) for (const e of x) el.push(e);
    }
    const full = S.fails.length === failed;
    S.step = `${id}: sklejanie`; await sleep(50);
    let out = C.build(el, { resorts });
    if (dem !== false) await loadDem(out.trails);
    // nazwy skupisk: najbliższe miasto albo wieś (miasto waży więcej)
    let places = [];
    if (out.nameless.length) { S.step = `${id}: nazwy ${out.nameless.length} skupisk`; const q = await over(`(${out.nameless.map((c) => `node(around:9000,${c.lat},${c.lng})["place"~"^(city|town|village)$"];`).join('')});out;`); places = (q || []).filter((n) => n.tags?.name).map((n) => ({ name: n.tags.name, lat: n.lat, lng: n.lon, w: { city: 3, town: 2, village: 1 }[n.tags.place] })); }
    out = C.build(el, { resorts, places, ele: dem === false ? null : ele });
    out.parks.forEach((p) => { if (!p.name) p.name = out.nameless.find((x) => x.id === p.id)?.fallback || 'MTB'; });
    const lands = new Set(parts.map(([code]) => (COUNTRY[code] ? code : ALPS.find((x) => x.name === code).country)));
    const off = C.applyOfficial(FILES.filter((f) => lands.has(f.country)), out.parks, out.trails, resorts);
    const parks = [...out.parks.filter((p) => !off.parks.some((q) => q.id === p.id)), ...off.parks], trails = out.trails.map((x) => off.trails.find((y) => y.id === x.id) || x);
    off.notes.forEach(log);
    // co jest w bazie na tym terenie, a czego nie ma już w OSM; tylko przy komplecie odpowiedzi
    let gone = { rows: [], refused: 0 }, lost = [];
    const whole = id === 'pl' || !COUNTRY[id]; // jeden kraj: kafle zachodzą na sąsiadów, więc nic nie gasimy
    if (full && whole) {
      const inB = (p) => parts.some(([, bs]) => bs.some((b) => p.lat >= b[0] && p.lat <= b[2] && p.lng >= b[1] && p.lng <= b[3])) && (id !== 'pl' || !ALPS.some(({ box: b }) => p.lat >= b[0] && p.lat <= b[2] && p.lng >= b[1] && p.lng <= b[3]));
      gone = C.goneRows((await table('trails', 'id,name,kind,lat,lng', '&lat=not.is.null')).filter(inB), trails);
      if (gone.refused) log(`${id}: zniknęłoby ${gone.refused} tras naraz, nic nie gaszę`);
      else lost = (await table('bike_parks', 'id,name,kind,lat,lng,trails')).filter((p) => inB(p) && p.trails !== 0 && !parks.some((q) => q.id === p.id)).map(({ id: pid, name, kind, lat, lng }) => ({ id: pid, name, kind, lat, lng, trails: 0 }));
    } else if (!full) log(`${id}: część kafli nie przyszła, bez gaszenia starych tras`);
    const sum = { parki: parks.length, trasy: trails.filter((x) => x.kind !== 'route').length, szlaki: trails.filter((x) => x.kind === 'route').length, zKolorem: trails.filter((x) => x.color).length, zWysokoscia: trails.filter((x) => x.drop_m != null).length, bezPrzebiegu: off.parks.reduce((a, p) => a + (p.facts.trails?.v || []).filter((x) => !x.id).length, 0), gaszone: gone.rows.length, mb: +(JSON.stringify(trails).length / 1e6).toFixed(1), odrzucone: out.skipped };
    S.regions[id] = sum; log(`${id}: ${JSON.stringify(sum)}`);
    K.data = K.data || {}; K.data[id] = { trails, parks, gone: gone.rows, lost };
    if (dry) return;
    await send(token, 'parks', parks); await send(token, 'trails', trails); await send(token, 'trails', gone.rows); await send(token, 'parks', lost);
  }

  /** only: 'pl' (PL+SK+CZ) | 'alpy' | nazwa jednego parku z listy ALPS */
  K.run = async ({ token, dry = false, only = null, dem = true } = {}) => {
    if (!C) throw new Error('brak rowerCore: użyj pliku z tools/rower/zloz.mjs');
    if (!dry && !token) throw new Error('potrzebny token albo dry: true');
    K.stat = { step: 'start', elements: 0, sent: 0, demFail: 0, fails: [], regions: {} };
    try {
      const resorts = (await table('resorts', 'id,name,country,kind,website,min_lat,min_lng,max_lat,max_lng')).filter((r) => r.max_lng - r.min_lng < 1.5);
      const lands = { pl: ['PL', 'SK', 'CZ'].map((c) => [c, tilesOf(c)]) };
      if (!only || only === 'pl') await region('pl', lands.pl, resorts, { token, dry, dem });
      if (COUNTRY[only]) await region(only, [[only, tilesOf(only)]], resorts, { token, dry, dem });
      for (const x of ALPS) if (!only || only === 'alpy' || only === x.name) await region(x.name, [[x.name, [x.box]]], resorts, { token, dry, dem });
      K.stat.step = 'KONIEC'; K.stat.done = true;
    } catch (e) { K.stat.error = e.message; log('BŁĄD ' + e.message); throw e; }
    return K.stat;
  };
  K.dump = async () => ({ trails: await table('trails', 'id,resort_id,park_id,name,scale,kind,color,oneway,length_m,drop_m,lat,lng'), parks: await table('bike_parks', 'id,name,country,kind,lat,lng,resort_id,uplift,trails,trails_km,drop_m,facts,checked_at') });
})();
