// Kaze v25 — import z OpenSkiMap i OpenStreetMap (ODbL): ośrodki narciarskie spoza Europy, ośrodki biegowe, ich wyciągi i trasy
// oraz miejsca przy ośrodkach (schroniska, wypożyczalnie, ratownicy, AED, toalety, parkingi, lodowiska, termy…).
// Uruchamiane w przeglądarce, wysyłka przez tymczasową funkcję kaze_import (jednorazowy token, usuwana po imporcie).
//   await __kz25.ski({ dry: true })            liczby bez zapisu
//   await __kz25.ski({ token })                 ośrodki → wyciągi → trasy
//   await __kz25.places({ token })              miejsca (Overpass, kafel po kaflu, można wznowić: { from: numerKafla })
// Postęp: __kz25.stat, dziennik: __kz25.log
(function () {
  const OSM = 'https://tiles.openskimap.org/geojson/';
  const OVER = ['https://overpass-api.de/api/interpreter', 'https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
  const SB = 'https://jkjuuslfqgvywtmrsuwy.supabase.co', KEY = 'sb_publishable_B35ph5XyCe3YZtds4O1lnw_lZm8JNqf';
  const H = { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' };
  const DEAD = new Set(['abandoned', 'disused', 'proposed', 'planned', 'construction']);
  const DIFF = { novice: 'novice', easy: 'easy', intermediate: 'intermediate', advanced: 'advanced', expert: 'expert', freeride: 'freeride', extreme: 'expert' };
  const R = 6371000, rad = (d) => (d * Math.PI) / 180, sleep = window.__kzSleep || ((ms) => new Promise((ok) => setTimeout(ok, ms)));
  const clip = (s, n = 80) => (s == null || String(s).trim() === '' ? null : String(s).trim().slice(0, n));
  const dist = (a, b) => { const dLa = rad(b[0] - a[0]), dLo = rad(b[1] - a[1]); const h = Math.sin(dLa / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
  const lengthOf = (g) => { let s = 0; for (let i = 1; i < g.length; i++) s += dist(g[i - 1], g[i]); return s; };
  function simplify(g, tol) {
    const out = (l) => l.map(([a, b]) => [+a.toFixed(5), +b.toFixed(5)]);
    if (g.length < 3) return out(g);
    const la0 = rad(g[0][0]), P = g.map(([la, lo]) => [rad(lo) * Math.cos(la0) * R, rad(la) * R]);
    const keep = new Uint8Array(g.length); keep[0] = keep[g.length - 1] = 1;
    const st = [[0, g.length - 1]];
    while (st.length) {
      const [s, e] = st.pop(); let md = 0, mi = -1; const [x1, y1] = P[s], dx = P[e][0] - x1, dy = P[e][1] - y1, L = Math.hypot(dx, dy);
      for (let i = s + 1; i < e; i++) { const d = L < 1e-6 ? Math.hypot(P[i][0] - x1, P[i][1] - y1) : Math.abs(dy * (P[i][0] - x1) - dx * (P[i][1] - y1)) / L; if (d > md) { md = d; mi = i; } }
      if (md > tol && mi > 0) { keep[mi] = 1; st.push([s, mi], [mi, e]); }
    }
    return out(g.filter((_, i) => keep[i]));
  }
  const K = (window.__kz25 = { stat: {}, log: [] });
  const log = (s) => K.log.push(new Date().toISOString().slice(11, 19) + ' ' + s);
  async function stream(file, cb) {
    const r = await fetch(OSM + file); if (!r.ok) throw new Error(file + ' ' + r.status);
    const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
    for (;;) {
      const { value, done } = await rd.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      let a = 0, i;
      while ((i = buf.indexOf('\n', a)) >= 0) { let l = buf.slice(a, i).trim(); a = i + 1; if (l[0] !== '{') continue; if (l.endsWith(',')) l = l.slice(0, -1); if (l.length < 40 || !l.includes('"Feature"')) continue; try { cb(JSON.parse(l)); } catch (e) { K.stat.bad = (K.stat.bad || 0) + 1; } }
      buf = buf.slice(a);
    }
  }
  async function rpc(token, body) {
    let n = 0;
    for (const [key, rows] of Object.entries(body)) {
      for (let t = 0; ; t++) {
        const r = await fetch(`${SB}/rest/v1/rpc/kaze_import`, { method: 'POST', headers: H, body: JSON.stringify({ p_token: token, p_kind: key.replace(/^p_/, ''), p_rows: rows }) }).catch((e) => ({ ok: false, status: 0, text: async () => e.message }));
        if (r.ok) { n += Number(await r.text()); break; }
        if (t >= 3) throw new Error('zapis ' + key + ' ' + r.status + ' ' + (await r.text()).slice(0, 200));
        await sleep(3000 * (t + 1));
      }
    }
    return n;
  }
  async function table(sel, name = 'resorts') { const out = []; for (let off = 0; ; off += 1000) { const j = await (await fetch(`${SB}/rest/v1/${name}?select=${sel}&order=id&offset=${off}&limit=1000`, { headers: H })).json(); out.push(...j); if (j.length < 1000) return out; } }
  const lines = (g) => (g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []).map((c) => c.map(([lo, la]) => [la, lo])).filter((c) => c.length > 1);
  const areasOf = (p) => (p.skiAreas || []).map((s) => s.properties?.id || s.id).filter(Boolean);

  K.ski = async ({ token, dry } = {}) => {
    const S = (K.stat = { step: 'ośrodki', areas: 0, neu: 0, lifts: 0, pistes: 0, xc: 0, sent: 0 });
    const have = new Set((await table('id')).map((x) => x.id)); S.have = have.size;
    const A = new Map(), region = [];
    await stream('ski_areas.geojson', (f) => {
      const p = f.properties || {}, g = f.geometry || {}; S.areas++;
      if (!p.id || DEAD.has(p.status)) return;
      const pl = (p.places || [])[0] || p.location || {}, loc = pl.localized?.en || {};
      if (have.has(p.id)) { if (loc.region) region.push({ id: p.id, region: clip(loc.region) }); return; }
      if (!clip(p.name)) return;
      const act = p.activities || [], st = p.statistics || {}, by = st.runs?.byActivity || {};
      const km = (x) => Object.values(x?.byDifficulty || {}).reduce((a, d) => a + (d.lengthInKm || 0), 0);
      const dh = km(by.downhill), nk = km(by.nordic), nl = Object.values(st.lifts?.byType || {}).reduce((a, d) => a + (d.count || 0), 0);
      const kind = act.includes('downhill') && nl >= 1 && dh >= 0.5 ? 'downhill' : act.includes('nordic') && nk >= 5 ? 'nordic' : null;
      if (!kind) return;
      const c = []; (function walk(x) { if (typeof x?.[0] === 'number') c.push(x); else (x || []).forEach(walk); })(g.coordinates);
      if (!c.length) return;
      const la = c.map((x) => x[1]), lo = c.map((x) => x[0]);
      const box = [Math.min(...la), Math.min(...lo), Math.max(...la), Math.max(...lo)];
      A.set(p.id, { id: p.id, name: clip(p.name), country: pl.iso3166_1Alpha2 || null, region: clip(loc.region), place: clip(loc.locality), kind, lifts: nl, pistes_km: +(kind === 'nordic' ? nk : dh).toFixed(1),
        min_ele: st.minElevation ?? null, max_ele: st.maxElevation ?? null, base_ele: st.minElevation != null ? Math.round(st.minElevation) : null, top_ele: st.maxElevation != null ? Math.round(st.maxElevation) : null,
        website: clip((p.websites || [])[0], 300), box });
    });
    S.neu = A.size; S.down = [...A.values()].filter((x) => x.kind === 'downhill').length;
    const grow = (id, g) => { const b = A.get(id).box; g.forEach(([la, lo]) => { b[0] = Math.min(b[0], la); b[1] = Math.min(b[1], lo); b[2] = Math.max(b[2], la); b[3] = Math.max(b[3], lo); }); };
    const L = [], P = [], X = [];
    S.step = 'wyciągi';
    await stream('lifts.geojson', (f) => {
      const p = f.properties || {}; if (DEAD.has(p.status)) return; const id = areasOf(p).find((x) => A.has(x)); if (!id) return;
      lines(f.geometry).slice(0, 1).forEach((g) => { grow(id, g); L.push({ id: p.id, resort_id: id, name: clip(p.name), kind: p.liftType || null, seats: Number(p.occupancy) || null, length_m: Math.round(lengthOf(g)), geom: simplify(g, 3) }); S.lifts++; });
    });
    S.step = 'trasy';
    await stream('runs.geojson', (f) => {
      const p = f.properties || {}; if (DEAD.has(p.status)) return; const id = areasOf(p).find((x) => A.has(x)); if (!id) return;
      const uses = p.uses || [];
      lines(f.geometry).forEach((g, k) => {
        grow(id, g);
        const base = { id: p.id + (k ? '-' + k : ''), resort_id: id, name: clip(p.name), difficulty: DIFF[p.difficulty] || null, length_m: Math.round(lengthOf(g)), lit: p.lit === true ? true : p.lit === false ? false : null, grooming: clip(p.grooming, 20) };
        if (uses.includes('downhill')) { P.push({ ...base, ref: clip(p.ref, 12), geom: simplify(g, 4) }); S.pistes++; } else { const use = uses.includes('nordic') ? 'nordic' : uses.includes('skitour') ? 'skitour' : uses.includes('sled') ? 'sled' : null; if (use) { X.push({ ...base, use, geom: simplify(g, 7) }); S.xc++; } }
      });
    });
    const rows = [...A.values()].map(({ box, ...x }) => ({ ...x, lat: +((box[0] + box[2]) / 2).toFixed(5), lng: +((box[1] + box[3]) / 2).toFixed(5), min_lat: box[0], min_lng: box[1], max_lat: box[2], max_lng: box[3] })).filter((x) => x.max_lng - x.min_lng < 3);
    S.mb = +((JSON.stringify(L).length + JSON.stringify(P).length + JSON.stringify(X).length) / 1e6).toFixed(1);
    const byC = {}; rows.forEach((x) => { byC[x.country] = (byC[x.country] || 0) + 1; }); S.top = Object.entries(byC).sort((a, b) => b[1] - a[1]).slice(0, 12).map((x) => x.join(' ')).join(', ');
    K.data = { rows, L, P, X };
    if (dry) { S.step = 'próba bez zapisu'; S.done = true; return S; }
    const push = async (key, list, n) => { for (let i = 0; i < list.length; i += n) { S.step = `${key} ${i}/${list.length}`; S.sent += await rpc(token, { [key]: list.slice(i, i + n) }); } log(`${key}: ${list.length}`); };
    await push('p_resorts', rows, 300); await push('p_lifts', L, 500); await push('p_pistes', P, 400); await push('p_xc', X, 300);
    S.step = 'KONIEC'; S.done = true; return S;
  };

  // ——— miejsca ———
  const kindOf = (t) => {
    if (t.tourism === 'alpine_hut') return 'hut';
    if (t.tourism === 'wilderness_hut' || (t.amenity === 'shelter' && ['weather_shelter', 'basic_hut', 'lean_to'].includes(t.shelter_type))) return 'shelter';
    if (t.emergency === 'defibrillator') return 'aed';
    if (t.emergency === 'mountain_rescue' || t.emergency === 'ski_patrol' || t.emergency === 'first_aid' || t.amenity === 'ski_patrol' || /mountain_rescue/.test(t.emergency_service || '')) return 'rescue';
    if (t.amenity === 'ski_rental' || t.shop === 'ski' || t.rental?.includes('ski') || t['ski:rental'] === 'yes') return 'rental';
    if (t.amenity === 'ski_school') return 'school';
    if (t.leisure === 'ice_rink') return 'icerink';
    if (t.amenity === 'charging_station') return 'charger';
    if (t.leisure === 'water_park' || t.amenity === 'public_bath' || t.natural === 'hot_spring') return 'spa';
    if (t.tourism === 'viewpoint') return t.name ? 'view' : null;
    if (t.highway === 'via_ferrata') return 'ferrata';
    if (t.leisure === 'high_ropes_course' || t.sport === 'climbing_adventure') return 'ropes';
    if (t.amenity === 'bicycle_repair_station') return 'repair';
    if (t.amenity === 'toilets') return 'wc';
    if (t.amenity === 'drinking_water') return 'water';
    if (t.amenity === 'parking') return 'parking';
    if (t.amenity === 'luggage_locker' || t.amenity === 'lockers') return 'locker';
    if (t.leisure === 'marina') return t.name ? 'marina' : null;
    if (t.sport === 'wakeboarding' || /wake/.test(t.sport || '')) return 'wake';
    if (t.amenity === 'boat_rental') return 'boats';
    if (t['piste:type'] === 'snow_park') return 'snowpark';
    if (['restaurant', 'cafe', 'fast_food', 'bar', 'pub'].includes(t.amenity)) return t.name ? 'food' : null;
    return null;
  };
  // w całym kaflu tylko to, czego szuka się z daleka; toalety, parkingi, jedzenie i woda wyłącznie przy samych ośrodkach
  const FAR = ['tourism=alpine_hut', 'tourism=wilderness_hut', 'emergency=defibrillator', 'emergency=mountain_rescue', 'emergency=ski_patrol', 'amenity=ski_rental', 'amenity=ski_school', 'leisure=ice_rink', 'leisure=water_park', 'highway=via_ferrata', 'leisure=high_ropes_course', 'amenity=bicycle_repair_station', 'amenity=boat_rental', 'sport=wakeboarding', 'natural=hot_spring'];
  const NEAR = ['amenity=toilets', 'amenity=parking', 'amenity=restaurant', 'amenity=cafe', 'amenity=drinking_water', 'amenity=charging_station', 'amenity=luggage_locker', 'tourism=viewpoint', 'shop=ski', 'emergency=first_aid', 'amenity=shelter'];
  K.places = async ({ token, from = 0, dry, max = 1e9 } = {}) => {
    const S = (K.stat = { step: 'miejsca', tiles: 0, at: from, found: 0, sent: 0, fails: [] });
    const rs = (await table('id,kind,country,min_lat,min_lng,max_lat,max_lng')).filter((r) => r.min_lat != null && r.max_lng - r.min_lng < 1.5);
    const T = new Map();
    rs.forEach((r) => { const k = `${Math.floor((r.min_lat + r.max_lat) / 2)},${Math.floor((r.min_lng + r.max_lng) / 2)}`; if (!T.has(k)) T.set(k, []); T.get(k).push(r); });
    const W = { PL: 0, SK: 1, CZ: 1, AT: 2, IT: 2, SI: 3, CH: 3, DE: 3, FR: 3, AD: 4, ES: 4, UA: 4, RO: 4, BG: 4, HR: 4, SE: 5, NO: 5, FI: 5 };
    const rank = (l) => Math.min(...l.map((r) => W[r.country] ?? 9));
    const tiles = [...T.entries()].sort((a, b) => rank(a[1]) - rank(b[1]) || b[1].length - a[1].length); S.tiles = tiles.length;
    const seen = new Set(); let out = [];
    const flush = async (force) => { while (out.length >= 500 || (force && out.length)) { const part = out.splice(0, 500); if (!dry) S.sent += await rpc(token, { p_places: part }); } };
    let srv = 0;
    for (let i = from; i < tiles.length && i < from + max; i++) {
      const [key, list] = tiles[i], [la, lo] = key.split(',').map(Number); S.at = i;
      const grp = (list) => { const m = {}; list.forEach((x) => { const [k, v] = x.split('='); (m[k] = m[k] || []).push(v); }); return m; };
      const sel = (list, bb) => Object.entries(grp(list)).map(([k, v]) => (v.length > 1 ? `nwr["${k}"~"^(${v.join('|')})$"](${bb});` : `nwr["${k}"="${v[0]}"](${bb});`)).join('');
      // prostokąty ośrodków, które na siebie zachodzą, łączymy w jeden
      let box = list.map((r) => [r.min_lat - 0.008, r.min_lng - 0.012, r.max_lat + 0.008, r.max_lng + 0.012]);
      for (let again = true; again;) { again = false; outer: for (let p = 0; p < box.length; p++) for (let q = p + 1; q < box.length; q++) { const A = box[p], B = box[q]; if (A[0] <= B[2] && B[0] <= A[2] && A[1] <= B[3] && B[1] <= A[3]) { box[p] = [Math.min(A[0], B[0]), Math.min(A[1], B[1]), Math.max(A[2], B[2]), Math.max(A[3], B[3])]; box.splice(q, 1); again = true; break outer; } } }
      const q = `[out:json][timeout:60];(${sel(FAR, `${la},${lo},${la + 1},${lo + 1}`)}${box.map((bb) => sel(NEAR, bb.map((x) => x.toFixed(4)).join(','))).join('')});out center tags 9000;`;
      let j = null;
      for (let t = 0; t < 6 && !j; t++) {
        try { const r = await fetch(OVER[srv % OVER.length], { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }); if (r.ok) j = await r.json(); else { srv++; await sleep(4000 + t * 4000); } } catch (e) { srv++; await sleep(4000); }
      }
      if (!j) { S.fails.push(i); continue; }
      for (const e of j.elements || []) {
        const t = e.tags || {}, kind = kindOf(t), p = e.center || e; if (!kind || p.lat == null) continue;
        if (t.access === 'private' || t.access === 'no' || t.disused === 'yes') continue;
        if (kind === 'parking' && (!t.name && !(Number(t.capacity) >= 40) && e.type === 'node')) continue;
        if (kind === 'parking' && ['street_side', 'lane', 'underground'].includes(t.parking)) continue;
        const id = e.type[0] + e.id; if (seen.has(id)) continue; seen.add(id);
        const r = list.find((x) => p.lat >= x.min_lat - 0.01 && p.lat <= x.max_lat + 0.01 && p.lon >= x.min_lng - 0.015 && p.lon <= x.max_lng + 0.015);
        out.push({ id, kind, name: clip(t.name), lat: +p.lat.toFixed(5), lng: +p.lon.toFixed(5), resort_id: r?.id || null, ele: Number(t.ele) > 0 ? Math.round(Number(t.ele)) : null, phone: clip(t.phone || t['contact:phone'], 40), web: clip(t.website || t['contact:website'], 200), hours: clip(t.opening_hours, 160), fee: t.fee === 'yes' ? true : t.fee === 'no' ? false : null });
        S.found++; S[kind] = (S[kind] || 0) + 1;
      }
      await flush(false); await sleep(1200);
    }
    if (dry) K.out = out; await flush(true); S.step = 'KONIEC'; S.done = true; log('miejsca ' + S.found); return S;
  };
})();
