// Kaze v26 — słupy wyciągów z OpenStreetMap (ODbL) przypięte do wyciągów z bazy; do modeli 3D.
//   __kzp.run({ token, countries: ['PL','SK',…] })   postęp: __kzp.stat
(function () {
  const SB = 'https://jkjuuslfqgvywtmrsuwy.supabase.co', KEY = 'sb_publishable_B35ph5XyCe3YZtds4O1lnw_lZm8JNqf';
  const H = { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }, sleep = window.__kzSleep;
  const K = (window.__kzp = { stat: { at: '', found: 0, used: 0, sent: 0, fails: [] } });
  const all = async (path) => { const out = []; for (let o = 0; ; o += 1000) { const j = await (await fetch(`${SB}/rest/v1/${path}&order=id&offset=${o}&limit=1000`, { headers: H })).json(); out.push(...j); if (j.length < 1000) return out; } };
  const over = async (q) => { for (let t = 0; t < 6; t++) { try { const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }); if (r.ok) return await r.json(); } catch (e) { /* jeszcze raz */ } await sleep(8000 * (t + 1)); } return null; };
  const send = async (rows) => { for (let t = 0; ; t++) { const r = await fetch(`${SB}/rest/v1/rpc/kaze_import`, { method: 'POST', headers: H, body: JSON.stringify({ p_token: K.token, p_kind: 'objects', p_rows: rows }) }).catch(() => ({ ok: false, text: async () => 'sieć' })); if (r.ok) return; if (t > 3) throw new Error((await r.text()).slice(0, 160)); await sleep(3000); } };
  K.run = async ({ token, countries }) => {
    K.token = token;
    for (const c of countries) {
      K.stat.at = c;
      const rs = await all(`resorts?select=id&country=eq.${c}`), ids = new Set(rs.map((r) => r.id));
      let L = []; const idl = [...ids]; for (let i = 0; i < idl.length; i += 60) L.push(...await all(`lifts?select=id,resort_id,kind,geom&resort_id=in.(${idl.slice(i, i + 60).join(',')})`));
      const j = await over(`[out:json][timeout:180];area["ISO3166-1"="${c}"][admin_level=2]->.a;node["aerialway"="pylon"](area.a);out skel qt;`);
      if (!j) { K.stat.fails.push(c); continue; }
      const N = j.elements; K.stat.found += N.length;
      // siatka 0,005° z odcinkami wyciągów
      const G = new Map(), key = (la, lo) => Math.floor(la / 0.005) + ':' + Math.floor(lo / 0.005);
      for (const l of L) for (let i = 1; i < (l.geom || []).length; i++) { const a = l.geom[i - 1], b = l.geom[i]; const n = Math.max(1, Math.ceil(Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) / 0.0025)); const seen = new Set(); for (let k = 0; k <= n; k++) { const la = a[0] + (b[0] - a[0]) * k / n, lo = a[1] + (b[1] - a[1]) * k / n; const q = key(la, lo); if (seen.has(q)) continue; seen.add(q); if (!G.has(q)) G.set(q, []); G.get(q).push([l, a, b]); } }
      const rows = [];
      for (const p of N) {
        const kx = 111320 * Math.cos(p.lat * Math.PI / 180), ky = 110574; let best = null, bd = 18;
        for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) for (const [l, a, b] of G.get((Math.floor(p.lat / 0.005) + i) + ':' + (Math.floor(p.lon / 0.005) + k)) || []) {
          const ax = (a[1] - p.lon) * kx, ay = (a[0] - p.lat) * ky, bx = (b[1] - p.lon) * kx, by = (b[0] - p.lat) * ky, dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(ax + dx * t, ay + dy * t);
          if (d < bd) { bd = d; best = l; }
        }
        if (best) rows.push({ id: 'n' + p.id, resort_id: best.resort_id, lift_id: best.id, k: 'pylon', lat: +p.lat.toFixed(6), lng: +p.lon.toFixed(6) });
      }
      K.stat.used += rows.length;
      for (let i = 0; i < rows.length; i += 500) { await send(rows.slice(i, i + 500)); K.stat.sent += Math.min(500, rows.length - i); }
      await sleep(4000);
    }
    K.stat.at = 'KONIEC';
  };
})();
