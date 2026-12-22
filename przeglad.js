// Przegląd mapy w prawdziwym Mapboxie (przeglądarka prowadzącego). Dane z bazy, kształty i style z kodu aplikacji.
(function () {
  const SB = 'https://jkjuuslfqgvywtmrsuwy.supabase.co', KEY = 'sb_publishable_B35ph5XyCe3YZtds4O1lnw_lZm8JNqf', H = { apikey: KEY, Authorization: 'Bearer ' + KEY };
  const V = (window.__kv = {});
  V.boot = async (token) => {
    document.head.innerHTML = '<meta charset="utf-8"><title>Kaze — przegląd mapy</title><link rel="stylesheet" href="https://api.mapbox.com/mapbox-gl-js/v3.18.0/mapbox-gl.css">';
    document.body.innerHTML = '<div id="m" style="position:fixed;inset:0;background:#ccd"></div><div id="t" style="position:fixed;left:10px;top:10px;font:600 14px system-ui;background:#fff;padding:6px 10px;border-radius:8px;z-index:9"></div>';
    document.body.className = ''; document.documentElement.className = '';
    await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://api.mapbox.com/mapbox-gl-js/v3.18.0/mapbox-gl.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
    mapboxgl.accessToken = token; return mapboxgl.version;
  };
  V.get = async (id) => { const g = async (t, s, c = 'resort_id') => { const out = []; for (let o = 0; ; o += 1000) { const j = await (await fetch(`${SB}/rest/v1/${t}?${c}=eq.${id}&select=${s}&limit=1000&offset=${o}`, { headers: H })).json(); out.push(...j); if (j.length < 1000) return out; } };
    const [r] = await g('resorts', '*', 'id'); return { r, pistes: await g('pistes', '*'), lifts: await g('lifts', '*'), areas: await g('piste_areas', 'id,difficulty,geom'), trees: (await g('resort_trees', '*'))[0] || null, pylons: await g('map_objects', '*'), xc: [] }; };
  // surowy korytarz do kontroli szerokości: lewy i prawy brzeg wprost z próbek, na zdjęciu lotniczym
  V.edges = (p) => {
    const kx = 111320 * Math.cos(p.geom[0][0] * Math.PI / 180), ky = 110574, g = p.geom.map(([a, b]) => [b * kx, a * ky]), acc = [0]; for (let i = 1; i < g.length; i++) acc.push(acc[i - 1] + Math.hypot(g[i][0] - g[i - 1][0], g[i][1] - g[i - 1][1]));
    const L = acc[acc.length - 1], pos = (d) => { d = Math.max(0, Math.min(L, d)); let i = 1; while (i < acc.length - 1 && acc[i] < d) i++; const f = (d - acc[i - 1]) / Math.max(1e-6, acc[i] - acc[i - 1]); return [g[i - 1][0] + (g[i][0] - g[i - 1][0]) * f, g[i - 1][1] + (g[i][1] - g[i - 1][1]) * f]; };
    const n = p.wl.length, F = []; for (let i = 0; i < n; i++) { const d = i === n - 1 ? L : i * 25, c = pos(d), u = pos(d - 14), v = pos(d + 14), l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1, nx = -(v[1] - u[1]) / l, ny = (v[0] - u[0]) / l; F.push([[(c[0] + nx * p.wl[i]) / kx, (c[1] + ny * p.wl[i]) / ky], [(c[0] - nx * p.wr[i]) / kx, (c[1] - ny * p.wr[i]) / ky]]); }
    return { type: 'Feature', properties: { src: p.w_src, name: p.ref || p.name || '' }, geometry: { type: 'MultiLineString', coordinates: F } };
  };
  V.audit = async (id, zoom) => {
    const D = (V.D = await V.get(id)); if (V.map) V.map.remove();
    const b = [[D.r.min_lng, D.r.min_lat], [D.r.max_lng, D.r.max_lat]];
    V.map = new mapboxgl.Map({ container: 'm', preserveDrawingBuffer: true, projection: 'mercator', fadeDuration: 0, ...(zoom ? zoom : { bounds: b, fitBoundsOptions: { padding: 30 } }), style: { version: 8, sources: { s: { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 18, attribution: 'Esri World Imagery' } }, layers: [{ id: 's', type: 'raster', source: 's' }] } });
    await new Promise((ok) => V.map.once('load', ok));
    const F = D.pistes.filter((p) => p.wl && p.wl.length > 1 && !['freeride', 'extreme'].includes(p.difficulty)).map(V.edges);
    V.map.addSource('e', { type: 'geojson', data: { type: 'FeatureCollection', features: F } });
    V.map.addLayer({ id: 'e', type: 'line', source: 'e', paint: { 'line-width': 1.6, 'line-color': ['match', ['get', 'src'], 'osm', '#00E5FF', 'forest', '#FFE600', '#FF3B7B'] } });
    document.getElementById('t').textContent = `${D.r.name.slice(0, 40)} — niebieskie: OSM, żółte: las, różowe: typowa`;
    await new Promise((ok) => V.map.once('idle', ok)); return F.length;
  };
})();
