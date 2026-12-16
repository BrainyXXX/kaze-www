// Kaze M2 — dane ośrodka dla mapy 3D: GeoJSON tras, wyciągów i stacji z danych resortDetail (Supabase, OpenSkiMap).
// Czysty JS: testowany w tests/kazemap-data.test.mjs.
import { orientRun, orientLift, runStats, LEVEL } from './skigraph.js';

const lngLat = (g) => g.map(([lat, lng]) => [lng, lat]);
const nb = '\u00A0';
const fmtKmM = (m) => (m >= 1000 ? `${String(Math.round(m / 100) / 10).replace('.', ',')}${nb}km` : `${Math.round(m / 10) * 10}${nb}m`);
function runStatsLen(g) {
  let s = 0;
  for (let i = 1; i < g.length; i++) {
    const [a, b] = g[i - 1], [c, d] = g[i];
    const x = (d - b) * Math.cos(((a + c) / 2) * Math.PI / 180) * 111320, y = (c - a) * 110540;
    s += Math.hypot(x, y);
  }
  return s;
}
// 0.8: rodzaj wyciągu z OSM → znaczek na mapie (tools/map-icons.py). Krzesła: liczba miejsc i szybkie (wyprzęgane).
const LIFT_TYPE = { gondola: 'gondola', cable_car: 'cablecar', mixed_lift: 'mixed', funicular: 'funicular', railway: 'funicular', chair_lift: 'chair',
  drag_lift: 'drag', 't-bar': 'tbar', 'j-bar': 'jbar', platter: 'platter', rope_tow: 'rope', magic_carpet: 'carpet' };
const FAST_NAME = /express|expres|ekspres|xpress|\bjet\b|speed|rapid|turbo|high.?speed|kuppelbar|débrayable|debrayable|ad agganciamento/i;
/**
 * Szybkie (wyprzęgane) krzesło: z OSM (aerialway:detachable), a gdy brak — z nazwy („Express”), liczby miejsc (6+ to prawie
 * zawsze wyprzęgane), prędkości (długość / czas > 3,2 m/s; stałe krzesła jeżdżą ~2–2,5 m/s) albo przepustowości (≥ 2400 os./h przy 4+).
 */
export function isFastLift(l) {
  if (!l || (l.kind || 'chair_lift') !== 'chair_lift') return false;
  if (l.detachable === true) return true;
  if (l.detachable === false) return false;
  if (FAST_NAME.test(l.name || '')) return true;
  const seats = l.occupancy ?? l.seats;
  if (seats >= 6) return true;
  const len = l.length_m || l.len;
  const dur = l.duration_s ?? l.duration;
  if (len > 150 && dur > 30 && len / dur > 3.2) return true;
  if (seats >= 4 && l.capacity >= 2400) return true;
  return false;
}
/** Klucz znaczka: chair-6-1 (krzesło, 6 miejsc, szybkie), gondola, tbar… (bez stanu). */
export function liftIcon(l) {
  const type = LIFT_TYPE[l?.kind] || 'chair';
  if (type !== 'chair') return type;
  const s = Number(l.occupancy ?? l.seats);
  const seats = [1, 2, 3, 4, 6, 8].includes(s) ? s : s === 5 ? 4 : s > 8 ? 8 : 0;
  return `chair-${seats}-${seats && isFastLift(l) ? 1 : 0}`;
}

// pastylka: numer trasy (krótki), a gdy go nie ma — krótka nazwa
function pillLabel(p) {
  const ref = (p.ref || '').split(/[,;]/)[0].trim();
  if (ref && ref.length <= 5) return ref;
  if (p.name && p.name.length <= 14) return p.name;
  return null;
}

/** Trasy ośrodka w kształcie dla grafu i karty (z orientacją z góry na dół). */
export function runsOf(detail) {
  return (detail?.pistes || []).filter((p) => p.geom?.length > 1).map((p) => orientRun({
    id: p.id, name: p.name || null, ref: p.ref || null, difficulty: p.difficulty || 'easy', oneway: p.oneway ?? null,
    profile: p.profile || null, step: p.profile_step || 25, geom: p.geom, lit: !!p.lit, grooming: p.grooming || null, snowmaking: !!p.snowmaking,
  }));
}
export function liftsOf(detail) {
  return (detail?.lifts || []).filter((l) => l.geom?.length > 1).map((l) => orientLift({
    id: l.id, name: l.name || null, kind: l.kind || 'chair_lift', eleBottom: l.ele_bottom ?? null, eleTop: l.ele_top ?? null,
    upFirst: l.up_first ?? true, duration: l.duration_s ?? null, capacity: l.capacity ?? null, occupancy: l.occupancy ?? l.seats ?? null, geom: l.geom,
    detachable: l.detachable ?? null, length_m: l.length_m ?? null,
  }));
}

/**
 * GeoJSON dla warstw mapy. queue: { liftId: minuty } (kolejki z tłumu, M4), status: { liftId: 'open' | 'closed' }.
 * Zwraca { runs, lifts, stations, bbox }.
 */
export function resortGeo(detail, { queue = {}, status = {}, words = null } = {}) {
  const runs = runsOf(detail), lifts = liftsOf(detail);
  let minLat = 90, minLng = 180, maxLat = -90, maxLng = -180;
  const grow = (g) => g.forEach(([a, b]) => { minLat = Math.min(minLat, a); maxLat = Math.max(maxLat, a); minLng = Math.min(minLng, b); maxLng = Math.max(maxLng, b); });
  const runF = runs.map((r) => {
    grow(r.geom);
    const s = runStats(r);
    const props = { id: r.id, difficulty: r.difficulty, level: LEVEL[r.difficulty] ?? 1, len: s.len, drop: s.drop ?? 0 };
    const label = pillLabel(r);
    if (label) props.label = label;
    const nm = runName(r.name, r.ref);
    if (nm) props.name = nm;
    if (r.ref) props.ref = r.ref;
    if (r.lit) props.lit = true;
    // 0.8: podpis z boku trasy (pokazuje się tylko tam, gdzie nie zasłania innych napisów): długość, spadek, nachylenie,
    // a w drugiej linii oświetlenie i naśnieżanie
    const bits = [fmtKmM(s.len)];
    if (s.drop) bits.push(`↓${nb}${s.drop}${nb}m`);
    if (s.avg != null) bits.push(`${s.avg}%`);
    props.info = bits.join('  ·  ');
    const extra = [r.lit && words?.lit, r.snowmaking && words?.snow].filter(Boolean);
    if (extra.length) props.info2 = extra.join(' · ');
    return { type: 'Feature', id: r.id, properties: props, geometry: { type: 'LineString', coordinates: lngLat(r.geom) } };
  });
  const liftF = [], stF = [];
  for (const l of lifts) {
    grow(l.geom);
    const st = status[l.id] || 'open';
    liftF.push({ type: 'Feature', id: l.id, properties: { id: l.id, kind: l.kind, status: st, name: l.name || '' }, geometry: { type: 'LineString', coordinates: lngLat(l.geom) } });
    const q = queue[l.id];
    const len = Math.round(runStatsLen(l.geom));
    // znaczek tylko przy stacji dolnej (tam się wsiada); górna stacja to mała kropka — o połowę mniej znaczków na mapie
    const base = { lift: l.id, icon: `kz-l-${liftIcon(l)}-${st === 'closed' ? 1 : 0}`, status: st, name: l.name ? shortLift(l.name) : '', len };
    stF.push({ type: 'Feature', properties: { ...base, pos: 'bottom', ...(Number.isFinite(q) ? { queue: Math.max(1, Math.round(q)) } : {}) }, geometry: { type: 'Point', coordinates: [l.geom[0][1], l.geom[0][0]] } });
    const e = l.geom[l.geom.length - 1];
    stF.push({ type: 'Feature', properties: { ...base, pos: 'top' }, geometry: { type: 'Point', coordinates: [e[1], e[0]] } });
  }
  // 0.8: obszary stoków (wielokąty z OSM) i trasy biegowe / saneczkowe / skiturowe
  const areaF = (detail?.areas || []).filter((a) => Array.isArray(a.geom) && a.geom[0]?.length >= 4).map((a) => ({ type: 'Feature', id: a.id,
    properties: { id: a.id, difficulty: a.difficulty || 'easy' }, geometry: { type: 'Polygon', coordinates: a.geom.map((ring) => lngLat(ring)) } }));
  const xcF = (detail?.xc || []).filter((x) => x.geom?.length > 1).map((x) => {
    grow(x.geom);
    return { type: 'Feature', id: x.id, properties: { id: x.id, use: x.use, name: x.name || '', lit: !!x.lit, len: x.length_m || 0 }, geometry: { type: 'LineString', coordinates: lngLat(x.geom) } };
  });
  return {
    runs: { type: 'FeatureCollection', features: runF },
    lifts: { type: 'FeatureCollection', features: liftF },
    stations: { type: 'FeatureCollection', features: stF },
    areas: { type: 'FeatureCollection', features: areaF },
    xc: { type: 'FeatureCollection', features: xcF },
    bbox: runF.length || liftF.length ? [[minLng, minLat], [maxLng, maxLat]] : null,
  };
}

// „Kolej linowa Kasprowy Wierch - odcinek I, Kasprowy Wierch Cable Car - section 1” → „Kasprowy Wierch - odcinek I”
// „Chair lift IV "Kotelnica Express"” → „Kotelnica Express”; „T-bar 2” → „2” (rodzaj pokazuje ikona stacji)
const LIFT_PREFIX = /^(kolej (linowa|krzesełkowa|gondolowa)|wyciąg( (orczykowy|talerzykowy|taśmowy|krzesełkowy))?|lanovka|vlek|sedačková lanovka|kabinová lanovka|lyžiarsky vlek|sesselbahn|gondelbahn|seilbahn|schlepplift|skilift|chair ?lift|chairlift|t-bar|j-bar|drag ?lift|platter( lift)?|rope ?tow|magic carpet|gondola( lift)?|cable ?car|funicular|télésiège|téléski|télécabine|téléphérique|seggiovia|sciovia|cabinovia|funivia)\s+((des|du|de la)\s+|de l'|d'|de\s+)?/i;
export function shortLift(name) {
  let n = String(name).split(/,\s*/)[0].trim();
  n = n.replace(LIFT_PREFIX, '');
  const quoted = n.match(/["„“”«»]([^"„“”«»]{2,})["„“”«»]/);
  if (quoted) n = quoted[1];
  n = n.replace(/["„“”«»]/g, '').trim();
  return n.length > 26 ? `${n.slice(0, 25)}…` : n;
}

// nazwa trasy na mapie: bez ogólnego przedrostka; gdy zostaje sam numer (już jest w pastylce), nie dublujemy napisu
const RUN_PREFIX = /^(trasa( zjazdowa| narciarska)?|nartostrada|piste|run|sjezdovka|zjazdovka|abfahrt|skipiste|pista)\s+(nr\.?\s*)?/i;
export function runName(name, ref) {
  if (!name) return null;
  const n = String(name).split(/,\s*/)[0].replace(RUN_PREFIX, '').replace(/["„“”«»]/g, '').trim();
  if (!n || /^[0-9ivx]+[a-z]?$/i.test(n) || (ref && n.toLowerCase() === String(ref).split(/[,;]/)[0].trim().toLowerCase())) return null;
  return n;
}

/** GeoJSON świecącej ścieżki nawigacji z wyniku route(): kroki jako odcinki (spacer przerywany). */
export function navGeo(res) {
  if (!res?.line?.length) return { type: 'FeatureCollection', features: [] };
  return { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { type: 'path' }, geometry: { type: 'LineString', coordinates: lngLat(res.line) } }] };
}

/** Punkt na trasie w odległości d (m) od początku — do kropki, którą przesuwa palec na wykresie. */
export function pointAlong(geom, d) {
  const R = 6371000, rad = (x) => (x * Math.PI) / 180;
  const dist = (a, b) => { const dLat = rad(b[0] - a[0]), dLng = rad(b[1] - a[1]); const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2; return 2 * R * Math.asin(Math.min(1, Math.sqrt(h))); };
  let acc = 0;
  for (let i = 1; i < geom.length; i++) {
    const seg = dist(geom[i - 1], geom[i]);
    if (acc + seg >= d) { const f = seg ? (d - acc) / seg : 0; return [geom[i - 1][0] + (geom[i][0] - geom[i - 1][0]) * f, geom[i - 1][1] + (geom[i][1] - geom[i - 1][1]) * f]; }
    acc += seg;
  }
  return geom[geom.length - 1];
}
