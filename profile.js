// Kaze v26 — profile wysokości tras z OpenSkiMap dla ośrodków dodanych w v25 (trasy bez profilu).
(function () {
  const SB = 'https://jkjuuslfqgvywtmrsuwy.supabase.co', KEY = 'sb_publishable_B35ph5XyCe3YZtds4O1lnw_lZm8JNqf', H = { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }, sleep = window.__kzSleep;
  const K = (window.__kzpr = { stat: { need: 0, seen: 0, hit: 0, sent: 0 } });
  K.run = async (token) => {
    const need = new Set(); let last = ''; for (let bad = 0; ;) { const j = await fetch(`${SB}/rest/v1/pistes?select=id&profile=is.null&id=gt.${last}&order=id&limit=1000`, { headers: H }).then((r) => r.json()).catch(() => null); if (!Array.isArray(j)) { if (++bad > 8) throw new Error('lista: ' + JSON.stringify(j).slice(0, 120)); await sleep(3000); continue; } j.forEach((x) => need.add(x.id)); if (j.length < 1000) break; last = j[j.length - 1].id; } K.stat.need = need.size;
    let out = []; const send = async (rows) => { for (let t = 0; ; t++) { const r = await fetch(`${SB}/rest/v1/rpc/kaze_import_prof`, { method: 'POST', headers: H, body: JSON.stringify({ p_token: token, p_rows: rows }) }).catch(() => ({ ok: false, text: async () => 'sieć' })); if (r.ok) { K.stat.sent += Number(await r.text()); return; } if (r.status === 400) { if (rows.length < 2) { K.stat.bad = (K.stat.bad || 0) + 1; return; } const m = rows.length >> 1; await send(rows.slice(0, m)); await send(rows.slice(m)); return; } if (t > 3) throw new Error('sieć'); await sleep(3000); } };
    const rd = (await fetch('https://tiles.openskimap.org/geojson/runs.geojson')).body.pipeThrough(new TextDecoderStream()).getReader(); let buf = '';
    for (;;) { const { done, value } = await rd.read(); if (done) break; buf += value; let a = 0, i;
      while ((i = buf.indexOf('\n', a)) >= 0) { let l = buf.slice(a, i).trim(); a = i + 1; if (l[0] !== '{' || l.length < 40) continue; if (l.endsWith(',')) l = l.slice(0, -1); let f; try { f = JSON.parse(l); } catch (e) { continue; } K.stat.seen++;
        const p = f.properties || {}; if (!need.has(p.id) || f.geometry?.type !== 'LineString') continue; const e = p.elevationProfile; if (!K.ex && e) K.ex = JSON.stringify(e).slice(0, 200);
        let h = e?.heights, s = e?.resolution; if (!h && f.geometry.coordinates[0].length > 2) { h = f.geometry.coordinates.map((c) => c[2]); s = null; }
        if (!h || h.length < 2 || !s) continue; K.stat.hit++; const st = Math.max(1, Math.ceil(h.length / 120)); const hh = h.filter((_, k) => k % st === 0 || k === h.length - 1).map((x) => Math.round(x)); out.push({ id: p.id, h: hh, s: +(s * st).toFixed(2) });
        if (out.length >= 400) { await send(out.splice(0, 400)); } }
      buf = buf.slice(a); }
    if (out.length) await send(out); K.stat.done = true;
  };
})();
