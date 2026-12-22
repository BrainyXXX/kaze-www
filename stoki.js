// Kaze v26 — szerokości stoków i drzewa z mapy wysokości drzew 1 m (Meta / WRI „High Resolution Canopy Height”, CC BY 4.0)
// oraz z obrysów stoków w OpenStreetMap. Uruchamiane w karcie na adresie kubełka S3 (te same źródło, zwykłe zapytania o zakres bajtów).
//   await __kzw.one(resort, { dry: true })   jeden ośrodek bez zapisu
//   __kzw.all({ token, ids })                 kolejka; postęp w __kzw.stat
(function () {
  const SB = 'https://jkjuuslfqgvywtmrsuwy.supabase.co', KEY = 'sb_publishable_B35ph5XyCe3YZtds4O1lnw_lZm8JNqf';
  const H = { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' };
  const PX = 40075016.685578488 / (512 * 65536), HALF = 20037508.342789244, RM = 6378137, rad = Math.PI / 180, sleep = window.__kzSleep;
  const gx = (lng) => (lng * rad * RM + HALF) / PX, gy = (lat) => (HALF - RM * Math.log(Math.tan(Math.PI / 4 + (lat * rad) / 2))) / PX;
  const latOf = (y) => (2 * Math.atan(Math.exp((HALF - y * PX) / RM)) - Math.PI / 2) / rad, lngOf = (x) => (x * PX - HALF) / RM / rad;
  const K = (window.__kzw = { stat: { done: 0, n: 0, mb: 0, fails: [] }, log: [] });
  const qkey = (x, y) => { let q = ''; for (let i = 9; i > 0; i--) { let d = 0; const m = 1 << (i - 1); if (x & m) d += 1; if (y & m) d += 2; q += d; } return q; };
  const tiffs = new Map();
  async function range(u, a, b) { for (let t = 0; ; t++) { try { const r = await fetch(u, { headers: { Range: `bytes=${a}-${b}` } }); if (r.status === 404 || r.status === 403) return null; if (r.ok) { const x = await r.arrayBuffer(); K.stat.mb += x.byteLength / 1e6; return x; } } catch (e) { /* jeszcze raz */ } if (t > 4) throw new Error('S3'); await sleep(1500 * (t + 1)); } }
  // nagłówek TIFF/BigTIFF czytamy sami: potrzebne tylko adresy pasków (1 pasek = 1 wiersz 65 536 px)
  async function open(tx, ty) {
    const k = qkey(tx, ty); if (tiffs.has(k)) return tiffs.get(k);
    const u = `/forests/v1/alsgedi_global_v6_float/chm/${k}.tif`;
    const p = (async () => {
      const im = await (async () => { try { const t = await GeoTIFF.fromUrl(u, { blockSize: 262144, cacheSize: 60 }); return await t.getImage(0); } catch (e) { return null; } })();
      if (!im) return null; const fd = im.fileDirectory;
      const off = fd.StripOffsets || (await fd.loadValue?.('StripOffsets')), len = fd.StripByteCounts || (await fd.loadValue?.('StripByteCounts'));
      return { u, off, len, pred: fd.Predictor || 1, comp: fd.Compression };
    })();
    tiffs.set(k, p); return p;
  }
  async function inflate(buf) { return new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); }
  /** okno mapy wysokości drzew: { x0, y0, w, h, d } w pikselach globalnych */
  async function win(x0, y0, x1, y1) {
    const w = x1 - x0, h = y1 - y0, d = new Uint8Array(w * h); let any = false;
    for (let ty = Math.floor(y0 / 65536); ty <= Math.floor((y1 - 1) / 65536); ty++) for (let tx = Math.floor(x0 / 65536); tx <= Math.floor((x1 - 1) / 65536); tx++) {
      const T = await open(tx, ty); if (!T || !T.off) continue; any = true;
      const r0 = Math.max(0, y0 - ty * 65536), r1 = Math.min(65536, y1 - ty * 65536), c0 = Math.max(0, x0 - tx * 65536), c1 = Math.min(65536, x1 - tx * 65536), STEP = 384;
      const jobs = []; for (let a = r0; a < r1; a += STEP) jobs.push([a, Math.min(r1, a + STEP)]);
      const work = async () => { while (jobs.length) { const [a, b] = jobs.shift(); const s = Number(T.off[a]), e = Number(T.off[b - 1]) + Number(T.len[b - 1]); const buf = await range(T.u, s, e - 1); if (!buf) continue;
        await Promise.all(Array.from({ length: b - a }, async (_, i) => { const r = a + i, o = Number(T.off[r]) - s; const row = await inflate(buf.slice(o, o + Number(T.len[r]))); if (T.pred === 2) for (let q = 1; q < row.length; q++) row[q] = (row[q] + row[q - 1]) & 255; d.set(row.subarray(c0, c1), (ty * 65536 + r - y0) * w + (tx * 65536 + c0 - x0)); })); } };
      await Promise.all([work(), work(), work()]);
    }
    return any ? { x0, y0, w, h, d } : null;
  }
  const TYP = { novice: 46, easy: 44, intermediate: 40, advanced: 34, expert: 30, freeride: 24, extreme: 22 };
  const inRing = (p, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
  // odległość od punktu wzdłuż kierunku do brzegu wielokąta (najbliższe przecięcie)
  const ray = (p, d, rings) => { let best = Infinity; for (const r of rings) for (let i = 1; i < r.length; i++) { const ax = r[i - 1][0] - p[0], ay = r[i - 1][1] - p[1], bx = r[i][0] - r[i - 1][0], by = r[i][1] - r[i - 1][1], den = d[0] * by - d[1] * bx; if (Math.abs(den) < 1e-9) continue; const t = (ax * by - ay * bx) / den, s = (ax * d[1] - ay * d[0]) / den; if (t > 0 && s >= 0 && s <= 1 && t < best) best = t; } return best; };
  const smooth = (a) => { const m = a.map((_, i) => { const x = a.slice(Math.max(0, i - 1), i + 2).sort((p, q) => p - q); return x[x.length >> 1]; }); return m.map((_, i) => { const x = m.slice(Math.max(0, i - 1), i + 2); return x.reduce((p, q) => p + q, 0) / x.length; }); };

  // duże ośrodki (Ski amadé, Dolomiti Superski): trasy dzielone na kratki 0,12°, każda liczona osobno; drzewa z największych kratek
  K.big = async (R, o) => {
    const P = await K.list(R.id), G = new Map(); P.forEach((p) => { const m = p.geom[p.geom.length >> 1]; const k = Math.floor(m[0] / 0.09) + ':' + Math.floor(m[1] / 0.12); if (!G.has(k)) G.set(k, []); G.get(k).push(p.id); });
    const sum = { runs: 0, osm: 0, forest: 0, typ: 0 }; for (const ids of G.values()) { const r = await K.one(R, { ...o, trees: 0, only: new Set(ids) }); for (const k in sum) sum[k] += r[k] || 0; } return sum;
  };
  K.list = async (rid) => { const out = []; for (let o = 0; ; o += 1000) { const j = await (await fetch(`${SB}/rest/v1/pistes?resort_id=eq.${encodeURIComponent(rid)}&select=id,geom&order=id&offset=${o}&limit=1000`, { headers: H })).json(); out.push(...j); if (j.length < 1000) return out.filter((p) => p.geom?.length > 1); } };
  K.one = async (R, { token, dry, trees = 5200, only = null } = {}) => {
    const id = encodeURIComponent(R.id);
    const get = async (t, sel) => { const out = []; for (let o = 0; ; o += 1000) { const j = await (await fetch(`${SB}/rest/v1/${t}?resort_id=eq.${id}&select=${sel}&order=id&offset=${o}&limit=1000`, { headers: H })).json(); out.push(...j); if (j.length < 1000) return out; } };
    const P = (await get('pistes', 'id,difficulty,geom')).filter((p) => p.geom?.length > 1 && (!only || only.has(p.id))), A = await get('piste_areas', 'id,geom');
    if (!P.length) return { runs: 0 };
    let a = 90, b = 180, c = -90, e = -180; P.forEach((p) => p.geom.forEach(([la, lo]) => { a = Math.min(a, la); c = Math.max(c, la); b = Math.min(b, lo); e = Math.max(e, lo); }));
    const mpp = PX * Math.cos(((a + c) / 2) * rad), M = Math.ceil(170 / mpp);
    const x0 = Math.floor(gx(b)) - M, x1 = Math.ceil(gx(e)) + M, y0 = Math.floor(gy(c)) - M, y1 = Math.ceil(gy(a)) + M;
    if ((x1 - x0) * (y1 - y0) > 6e8) throw new Error('za duży obszar');
    const W = await win(x0, y0, x1, y1);
    const at = (x, y) => { const i = Math.round(x) - x0, j = Math.round(y) - y0; return !W || i < 0 || j < 0 || i >= W.w || j >= W.h ? 0 : W.d[j * W.w + i]; };
    // „las”: większość pola ok. 5 × 5 m ma ponad 3 m wysokości
    const q = 2.4 / mpp; const wood = (x, y) => { let n = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (at(x + i * q, y + j * q) >= 3) n++; return n >= 5; };
    const rings = A.filter((z) => Array.isArray(z.geom)).map((z) => { const r = z.geom.map((g) => g.map(([la, lo]) => [gx(lo), gy(la)])); const xs = r[0].map((v) => v[0]), ys = r[0].map((v) => v[1]); return { r, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; });
    const rows = [], samples = []; const cnt = { osm: 0, forest: 0, typ: 0 };
    for (const p of P) {
      const g = p.geom.map(([la, lo]) => [gx(lo), gy(la)]), acc = [0]; for (let i = 1; i < g.length; i++) acc.push(acc[i - 1] + Math.hypot(g[i][0] - g[i - 1][0], g[i][1] - g[i - 1][1]) * mpp);
      const L = acc[acc.length - 1]; if (L < 10) continue;
      const pos = (d) => { d = Math.max(0, Math.min(L, d)); let i = 1; while (i < acc.length - 1 && acc[i] < d) i++; const f = (d - acc[i - 1]) / Math.max(1e-6, acc[i] - acc[i - 1]); return [g[i - 1][0] + (g[i][0] - g[i - 1][0]) * f, g[i - 1][1] + (g[i][1] - g[i - 1][1]) * f]; };
      const ds = []; for (let d = 0; d < L; d += 25) ds.push(d); if (L - ds[ds.length - 1] < 6 && ds.length > 1) ds.pop(); ds.push(L);
      const T = TYP[p.difficulty] || 40, S = { osm: 0, forest: 0, typ: 0 };
      const side = ds.map((d) => {
        const c0 = pos(d), u = pos(d - 14), v = pos(d + 14), l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1, dx = (v[0] - u[0]) / l, dy = (v[1] - u[1]) / l;
        const nl = [dy, -dx]; // lewa strona w kierunku jazdy (oś y piksela rośnie na południe)
        samples.push([c0[0], c0[1]]);
        const hit = rings.filter((z) => c0[0] >= z.x0 && c0[0] <= z.x1 && c0[1] >= z.y0 && c0[1] <= z.y1 && inRing(c0, z.r[0]) && !z.r.slice(1).some((h) => inRing(c0, h)));
        if (hit.length) { const f = (s) => Math.min(110, Math.max(...hit.map((z) => ray(c0, [nl[0] * s, nl[1] * s], z.r))) * mpp); const x = f(1), y = f(-1); if (x + y >= 8) { S.osm++; return [x, y]; } }
        if (W) {
          // linia z OSM bywa przesunięta o kilka metrów: gdy stoi w lesie, szukamy najbliższej przecinki (do 22 m)
          let o = 0; if (wood(c0[0], c0[1])) { o = null; for (let m = 3; m <= 22 && o === null; m += 2) for (const s of [1, -1]) if (o === null && !wood(c0[0] + (nl[0] * s * m) / mpp, c0[1] + (nl[1] * s * m) / mpp)) o = s * m; }
          if (o !== null) {
            const edge = (s) => { for (let m = 1.5; m <= 75; m += 1.5) { const k = o + s * m, X = c0[0] + (nl[0] * k) / mpp, Y = c0[1] + (nl[1] * k) / mpp; if (wood(X, Y) && wood(X + (nl[0] * s * 4.5) / mpp, Y + (nl[1] * s * 4.5) / mpp)) return m; } return null; };
            let x = edge(1), y = edge(-1);
            if (x != null && y != null && x + y <= 140) { S.forest++; return [Math.max(2, x + o), Math.max(2, y - o)]; }
            if (x != null && x > 42) x = null; if (y != null && y > 42) y = null;
            if (x != null || y != null) { S.forest++; if (x == null) x = Math.max(T / 3, T - y); else y = Math.max(T / 3, T - x); return [Math.max(2, x + o), Math.max(2, y - o)]; }
          }
        }
        S.typ++; return [T / 2, T / 2];
      });
      const wl = smooth(side.map((s) => s[0])).map((x) => Math.round(x)), wr = smooth(side.map((s) => s[1])).map((x) => Math.round(x));
      const src = Object.entries(S).sort((m, n) => n[1] - m[1])[0][0]; cnt[src]++;
      rows.push({ id: p.id, wl, wr, s: src });
    }
    // drzewa: najwyższy punkt każdej kratki ok. 8 m w pasie 60 m od tras; najbliżej brzegu najpierw
    let tr = null;
    if (W && trees) {
      const C = Math.round(8 / mpp), near = new Map(), RR = 60 / mpp;
      for (const [sx, sy] of samples) for (let cy = Math.floor((sy - RR - y0) / C); cy <= (sy + RR - y0) / C; cy++) for (let cx = Math.floor((sx - RR - x0) / C); cx <= (sx + RR - x0) / C; cx++) { const dd = Math.hypot(cx * C + C / 2 + x0 - sx, cy * C + C / 2 + y0 - sy); if (dd > RR) continue; const k = cy * 65536 + cx, o = near.get(k); if (o === undefined || dd < o) near.set(k, dd); }
      let list = [];
      for (const [k, dd] of near) { const cy = Math.floor(k / 65536), cx = k % 65536; let m = 0, mx = 0, my = 0; for (let j = 0; j < C; j += 2) for (let i = 0; i < C; i += 2) { const v = at(x0 + cx * C + i, y0 + cy * C + j); if (v > m) { m = v; mx = x0 + cx * C + i; my = y0 + cy * C + j; } } if (m >= 5) list.push([mx, my, m, dd * (0.75 + ((k * 7919) % 100) / 200)]); }
      list.sort((m, n) => m[3] - n[3]); const all = list.length; list = list.slice(0, trees);
      if (list.length > 20) {
        const la0 = latOf(y1), ln0 = lngOf(x0), kx = 111320 * Math.cos(la0 * rad), B = new Uint8Array(list.length * 5);
        list.forEach(([X, Y, m], i) => { const dx = Math.round((lngOf(X) - ln0) * kx * 2), dy = Math.round((latOf(Y) - la0) * 110574 * 2); B[i * 5] = dx & 255; B[i * 5 + 1] = dx >> 8; B[i * 5 + 2] = dy & 255; B[i * 5 + 3] = dy >> 8; B[i * 5 + 4] = Math.min(255, m); });
        let s = ''; for (let i = 0; i < B.length; i += 8192) s += String.fromCharCode(...B.subarray(i, i + 8192));
        tr = { resort_id: R.id, lat0: +la0.toFixed(6), lng0: +ln0.toFixed(6), n: list.length, d: btoa(s), all };
      }
    }
    const med = rows.map((r) => r.wl.map((x, i) => x + r.wr[i])).flat().sort((x, y) => x - y);
    const out = { runs: rows.length, ...cnt, med: med[med.length >> 1], p10: med[Math.floor(med.length * 0.1)], p90: med[Math.floor(med.length * 0.9)], trees: tr ? `${tr.n}/${tr.all}` : 0 };
    if (dry) return { ...out, rows, tr };
    const send = async (fn, body) => { for (let t = 0; ; t++) { const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: H, body: JSON.stringify(body) }).catch(() => ({ ok: false, status: 0, text: async () => 'sieć' })); if (r.ok) return; if (t > 3) throw new Error(fn + ' ' + r.status + ' ' + (await r.text()).slice(0, 120)); await sleep(2500 * (t + 1)); } };
    for (let i = 0; i < rows.length; i += 200) await send('kaze_import', { p_token: token, p_kind: 'widths', p_rows: rows.slice(i, i + 200) });
    if (tr) { const { all, ...x } = tr; await send('kaze_import_trees', { p_token: token, p_rows: [x] }); }
    return out;
  };
  K.all = async ({ token, ids }) => {
    K.stat.n = ids.length;
    for (const id of ids) { if (K.stop) break; K.stat.at = id; try { const r = await K.one({ id }, { token }); K.log.push([id, r]); } catch (e) { K.stat.fails.push([id, e.message.slice(0, 80)]); } K.stat.done++; if (tiffs.size > 14) tiffs.clear(); }
    K.stat.end = true;
  };
})();
