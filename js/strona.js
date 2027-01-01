/* Kaze, strona główna: języki, dzień na górze (przewijanie = pora dnia i kamera), ekipa, zbiórka, film, pora roku, zapis. */
(function () {
  'use strict';
  var D = document, H = D.documentElement, W = window, T = W.KAZE_T || { pl: {} };
  var RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function $(s, r) { return (r || D).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || D).querySelectorAll(s)); }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function mix(a, b, t) { return a + (b - a) * t; }
  function sm(a, b, x) { /* działa też malejąco */ x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function hhmm(m) { m = Math.round(m); return Math.floor(m / 60) + ':' + pad(m % 60); }

  /* ---------- języki ---------- */
  var lang = 'pl', renders = [];
  function t(k, p) { var s = (T[lang] || {})[k]; if (s == null) s = T.pl[k] != null ? T.pl[k] : k; if (p) for (var x in p) s = s.split('{' + x + '}').join(p[x]); return s; }
  function apply(l) {
    lang = T[l] ? l : 'pl'; H.lang = lang; D.title = t('_title');
    $$('[data-i18n]').forEach(function (n) { n.innerHTML = t(n.getAttribute('data-i18n')); });
    [['ph', 'placeholder'], ['alt', 'alt'], ['aria', 'aria-label']].forEach(function (a) { $$('[data-i18n-' + a[0] + ']').forEach(function (n) { n.setAttribute(a[1], t(n.getAttribute('data-i18n-' + a[0]))); }); });
    $$('[data-lang]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-lang') === lang ? 'true' : 'false'); });
    $('[data-langsel]').value = lang;
    $$('[data-lang-src]').forEach(function (i) { var s = i.getAttribute('data-lang-src').replace('{l}', lang); if (i.getAttribute('src') !== s) i.src = s; });
    renders.forEach(function (f) { f(); }); try { localStorage.setItem('kaze-lang', lang); } catch (e) {}
  }
  $$('[data-lang]').forEach(function (b) { b.addEventListener('click', function () { apply(b.getAttribute('data-lang')); layout(); }); });

  $('[data-langsel]').addEventListener('change', function () { apply(this.value); layout(); });

  /* ---------- sklepy: iPhone i komputer dostają App Store, Android Google Play albo zapis na wiadomość ---------- */
  (function () {
    var play = W.KAZE_ANDROID === true, droid = /Android/i.test(navigator.userAgent), phone = droid || /iPhone|iPad|iPod/i.test(navigator.userAgent);
    var show = { ios: !droid, play: play && (droid || !phone), wait: droid && !play };
    $$('[data-store]').forEach(function (a) { a.hidden = !show[a.getAttribute('data-store')]; });
    $$('.get__qr').forEach(function (q) { q.hidden = phone; });
    if (phone && !droid) $('.top__cta').href = $('[data-store="ios"]').href; if (droid && play) $('.top__cta').href = $('[data-store="play"]').href;
    if (play) { $$('[data-no-play]').forEach(function (e) { e.hidden = true; }); $('[data-a2]').setAttribute('data-i18n', 'a2_play'); }
    if (droid && !play) { $$('.launch').forEach(function (e) { e.hidden = true; }); $('.final .get').hidden = true; } // przycisk „Daj znać” prowadzi właśnie tu
  })();

  /* ---------- zapis ---------- */
  var API = /kazeapp\.pl$/.test(location.hostname) ? 'https://bragoholding.pl/kaze-api/' : '/api/', EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  $$('[data-join]').forEach(function (f) {
    var inp = $('input[type="email"]', f), btn = $('button', f), box = $('input[name="zgoda"]', f), msg = $('.join__msg', f);
    function say(k, s) { msg.setAttribute('data-kind', k); msg.textContent = s; }
    inp.addEventListener('input', function () { inp.removeAttribute('aria-invalid'); if (msg.getAttribute('data-kind') === 'error') say('', ''); });
    box.addEventListener('change', function () { if (msg.getAttribute('data-kind') === 'error') say('', ''); });
    f.addEventListener('submit', function (e) {
      e.preventDefault(); var v = inp.value.trim();
      if (!EMAIL.test(v)) { inp.setAttribute('aria-invalid', 'true'); say('error', t('m_invalid')); inp.focus(); return; }
      if (!box.checked) { say('error', t('m_consent')); box.focus(); return; }
      btn.disabled = true; btn.textContent = t('m_load'); var fd = new FormData(f); fd.set('email', v); fd.set('lang', lang);
      fetch(API + 'zapis.php', { method: 'POST', body: fd }).then(function (r) { return r.json(); }).then(function (j) {
        if (j && j.ok) { say('ok', t('m_ok')); inp.value = ''; box.checked = false; }
        else if (j && j.error === 'dup') say('error', t('m_dup')); else if (j && j.error === 'invalid') { inp.setAttribute('aria-invalid', 'true'); say('error', t('m_invalid')); } else say('error', t('m_net'));
      }).catch(function () { say('error', t('m_net')); }).then(function () { btn.disabled = false; btn.innerHTML = t('join_btn'); });
    });
  });

  /* ---------- obóz: sprawdzanie obecności jak w aplikacji ---------- */
  (function () {
    var list = $('[data-kids]'), tabs = $$('[data-ctabs] button'), cur = 0, btn = $('[data-roll]'), say = $('[data-roll-s]'), here = {}, timers = [], state = 0;
    var G = [[['Zosia', 'akane', 'e-en', 'k_lift', 71], ['Antek', 'tokiwa', 'e-matsu', 'k_run', 81], ['Lena', 'fuji', 'e-tsuki', 'k_nophone'], ['Igor', 'asagi', 'e-nami', 'k_run', 23], ['Maja', 'yamabuki', 'e-hoshi', 'k_lift', 77]],
      [['Kuba', 'asagi', 'e-yama', 'k_run', 66], ['Hania', 'yamabuki', 'e-hi', 'k_run', 48], ['Franek', 'fuji', 'e-hishi', 'k_lift', 90], ['Pola', 'tokiwa', 'e-yuki', 'k_nophone']],
      [['Staś', 'tokiwa', 'e-mitsu', 'k_lift', 88], ['Ala', 'akane', 'e-hoshi', 'k_run', 59], ['Leon', 'asagi', 'e-nami', 'k_nophone'], ['Iga', 'fuji', 'e-tsuki', 'k_run', 64], ['Tosia', 'yamabuki', 'e-yuki', 'k_lift', 45]]];
    function draw() {
      var g = G[cur], n = 0; list.innerHTML = g.map(function (k) { var h = here[k[0]]; if (h) n++; return '<li' + (h ? ' class="is-here"' : '') + '><span class="av av--' + k[1] + '"><svg aria-hidden="true"><use href="#' + k[2] + '"/></svg></span><div class="kid__st"><b>' + k[0] + '</b><span>' + t(h ? 'k_here' : k[3]) + '</span></div>' + (k[4] ? '<span class="kid__bat num"><svg aria-hidden="true"><use href="#i-bateria"/></svg>' + k[4] + '%</span>' : '') + '</li>'; }).join('');
      $('[data-cpres]').textContent = t('camp_pres', { a: g.length, b: g.length }); var msg = state ? t('roll_r', { a: n, b: g.length }) : t('roll_i'); if (say.textContent !== msg && (!state || n === 0 || n === g.length)) say.textContent = msg; if (state && n === g.length) { state = 2; btn.disabled = false; }
    }
    function reset() { timers.forEach(clearTimeout); timers = []; here = {}; state = 0; btn.disabled = false; }
    btn.addEventListener('click', function () { reset(); state = 1; btn.disabled = true; draw(); var o = G[cur].slice().sort(function (a, b) { return (a[3] === 'k_nophone') - (b[3] === 'k_nophone'); }); o.forEach(function (k, i) { timers.push(setTimeout(function () { here[k[0]] = 1; draw(); }, 500 + i * i * 170 + i * 260)); }); });
    function pick(i, f) { cur = i; reset(); tabs.forEach(function (b, j) { b.setAttribute('aria-selected', j === i ? 'true' : 'false'); b.tabIndex = j === i ? 0 : -1; }); if (f) tabs[i].focus(); draw(); }
    tabs.forEach(function (b, i) { b.addEventListener('click', function () { pick(i); }); b.addEventListener('keydown', function (e) { var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { e.preventDefault(); pick((i + d + tabs.length) % tabs.length, true); } }); });
    renders.push(draw);
  })();

  /* ====================================================== GÓRA ====================================================== */
  var story = $('[data-story]'), stage = $('[data-stage]'), cv = $('[data-cv]'), top = $('[data-top]'), hourEl = $('[data-hour-el]'), hint = $('[data-hint]');
  var CH = $$('[data-ch]').map(function (el) { return { k: el.getAttribute('data-ch'), el: el, box: $('.ch__in', el), a: 0, b: 0, on: null }; }), IX = {}; CH.forEach(function (c, i) { IX[c.k] = i; });
  // kolory pór dnia: tło góra/dół, tekst, tekst drugi, ściana makiety, cień, światło z gora.js, godzina
  function hex(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
  function P(a, b, f, f2, wa, wb, sh, day, min) { return { a: hex(a), b: hex(b), f: hex(f), f2: hex(f2), wa: hex(wa).map(n), wb: hex(wb).map(n), sh: sh, day: day, min: min }; function n(x) { return x / 255; } }
  var PAL = {
    hero: P('#2347d8', '#2f55e2', '#fffffb', '#dbe3ff', '#12267a', '#5b7cf5', [0.03, 0.07, 0.34, 0.42], 'swit', 430),
    zjazd: P('#cddcfd', '#eef3ff', '#113285', '#3b4c83', '#1b3bb8', '#4a6cf0', [0.08, 0.16, 0.45, 0.20], 'rano', 520),
    ekipa: P('#d9e5ff', '#f6f9ff', '#113285', '#3b4c83', '#1b3bb8', '#5073f2', [0.08, 0.16, 0.45, 0.18], 'dzien', 615),
    zbiorka: P('#e6edff', '#fbfcff', '#113285', '#3b4c83', '#1b3bb8', '#5073f2', [0.08, 0.16, 0.45, 0.18], 'dzien', 750),
    film: P('#141c50', '#2a2f7c', '#fffffb', '#cdd5ff', '#101a5c', '#4258d6', [0.01, 0.02, 0.12, 0.5], 'zloto', 940),
    noc: P('#050a20', '#0d1840', '#fffffb', '#b9c5ee', '#0a1448', '#2a47c0', [0, 0.01, 0.05, 0.6], 'noc', 1150),
    lato: P('#cfe3ff', '#f3f8ff', '#113285', '#3b4c83', '#1b3bb8', '#5073f2', [0.08, 0.16, 0.45, 0.18], 'maj', 600)
  };
  // kamera: az, el, dist, tx, ty, tz, przesunięcie x/y w ekranie [komputer, telefon]
  var CAM = {
    hero: [[317, 19, 11.7, 0.1, 0, 0.62, 0.425, -0.02], [317, 21, 10.6, 0, 0, 0.62, 0, -0.04]],
    zjazd: [[322, 25, 3.5, 0, 0, 0.05, 0.27, 0], [324, 28, 3.4, 0, 0, 0, 0, -0.02]],
    ekipa: [[322, 32, 7.8, -0.75, 0.32, 0.62, -0.37, -0.04], [324, 36, 7.9, -0.55, 0.2, 0.62, 0, -0.10]],
    zbiorka: [[312, 38, 8.1, -0.5, 0.3, 0.6, 0.29, -0.02], [314, 40, 8.6, -0.45, 0.2, 0.6, 0, -0.08]],
    film: [[292, 21, 10.2, 0, 0, 0.7, 0.22, 0.05], [296, 23, 10.4, 0, 0, 0.62, 0, -0.04]],
    noc: [[333, 27, 8.0, -0.4, 0.25, 0.62, -0.27, 0], [331, 30, 8.0, -0.4, 0.25, 0.6, 0, -0.04]],
    lato: [[317, 26, 10.5, 0, 0, 0.6, 0.25, 0.04], [317, 27, 10.4, 0, 0, 0.6, 0, -0.04]]
  };
  var MOB = matchMedia('(max-width: 860px) and (min-height: 501px)'), mob = MOB.matches, vh = 0, stH = 0, G = null, cur = null, SW = 1, SH = 1, sTop = 0, sEnd = 0, rW = 0, rH = 0, sky = $('[data-sky]');
  function layout() {
    mob = MOB.matches; vh = innerHeight; stH = stage.offsetHeight; SW = stage.clientWidth; SH = stage.clientHeight; var y0 = story.getBoundingClientRect().top + scrollY; sTop = y0; sEnd = y0 + story.offsetHeight; rW = rP.clientWidth; rH = rP.clientHeight; var sp = seaBox.parentNode; seaX = (innerWidth - sp.clientWidth) / 2 + parseFloat(getComputedStyle(sp).paddingLeft);
    CH.forEach(function (c) {
      var r = c.el.offsetTop + y0, h = c.el.offsetHeight, bh = c.box.offsetHeight, topAt = mob ? stH : 0;
      if (c.k === 'hero') { c.a = 0; c.b = Math.max(0, r + h - bh - topAt) + (mob ? 60 : 0); } else { c.a = r - topAt; c.b = r + h - topAt - bh; }
      if (c.b < c.a) c.b = c.a;
    });
    if (G) { busy(); G.size(SW, SH, dpr()); G.sky.top = mob ? 84 : 130; }
    tick(true);
  }
  // gdzie jesteśmy w dniu: rozdział i, przejście u (0..1) do i+1, p = postęp w środku rozdziału
  function where() {
    var y = scrollY, i, c, n; if (y <= CH[0].b) return { i: 0, j: 0, u: 0, p: CH[0].b ? y / CH[0].b : 0 };
    for (i = 0; i < CH.length; i++) { c = CH[i]; n = CH[i + 1]; if (y <= c.b) return { i: i, j: i, u: 0, p: c.b > c.a ? (y - c.a) / (c.b - c.a) : 0 }; if (!n) break; if (y < n.a) return { i: i, j: i + 1, u: (y - c.b) / (n.a - c.b), p: 1 }; }
    return { i: CH.length - 1, j: CH.length - 1, u: 0, p: 1, end: true };
  }
  function css(c) { return 'rgb(' + c.map(Math.round).join(',') + ')'; }
  function mix3(a, b, u) { return [mix(a[0], b[0], u), mix(a[1], b[1], u), mix(a[2], b[2], u)]; }
  function mixn(a, b, u) { return a.map(function (x, i) { return mix(x, b[i], u); }); }

  /* ---------- ekipa: jazda po prawdziwych trasach i wyciągach ---------- */
  // kolejność odcinków: L = wyciąg, R = trasa (numery z danych)
  var PLAN = { you: [['L', 3], ['R', 18], ['L', 3], ['R', 17], ['R', 11], ['L', 3], ['R', 14], ['R', 11]], kasia: [['L', 0], ['R', 7], ['L', 0], ['R', 10], ['L', 1], ['R', 19]], marek: [['L', 3], ['L', 6], ['R', 3], ['R', 17], ['R', 11]], ola: [['L', 1], ['R', 19], ['L', 1], ['R', 13], ['R', 1]] };
  var CREW = ['you', 'kasia', 'marek', 'ola'], COL = { you: [0.96, 0.45, 0.56, 1], kasia: [0.95, 0.68, 0.1, 1], marek: [0.1, 0.62, 0.72, 1], ola: [0.56, 0.42, 0.88, 1] }, ppl = {}, zj = null, stats = null, bikeP = {}, g3 = null;
  function buildDay(k, off) {
    var J = g3.data, pts = [], tm = 540 + off, s = 0, runs = 0, down = 0, km = 0, seg = PLAN[k], n = 0, lunch = false, last = null, inRun = false;
    function add(x, y, z, dt, ty) { if (last) s += Math.hypot(x - last[0], y - last[1]); tm += dt; pts.push({ x: x, y: y, z: z, t: tm, s: s, k: ty }); last = [x, y]; }
    while (tm < 938) {
      var q = seg[n++ % seg.length];
      if (q[0] === 'L') {
        inRun = false; var l = J.lifts[q[1]], g = l.g, ax = g[0] / 1000, ay = g[1] / 1000, bx = g[2] / 1000, by = g[3] / 1000, N = Math.ceil(l.l / 45), i, sp = /gondola/.test(l.k) ? 330 : 270, w = 12 + (n * 7 + off) % 7; if (tm > 925) break;
        if (!lunch && tm > 720) { w += 50; lunch = true; }
        add(ax, ay, g3.hz(ax, ay), last ? w : 0, 'w'); for (i = 1; i <= N; i++) { var x = mix(ax, bx, i / N), y = mix(ay, by, i / N); add(x, y, g3.hz(x, y) + 0.05, l.l / N / sp, 'l'); }
      } else {
        var r = J.runs[q[1]], p = g3.pairs(r.g), j; if (!inRun) { runs++; inRun = true; } down += r.t - r.b; km += r.l;
        for (j = 0; j < p.length; j++) { var z = g3.hz(p[j][0], p[j][1]), d = last ? Math.hypot(p[j][0] - last[0], p[j][1] - last[1]) * 1000 : 0; add(p[j][0], p[j][1], z + 0.004, d / 620, 'r'); }
      }
    }
    var geoP = pts.map(function (a) { return [a.x, a.y, a.z]; }); g3.raw('day-' + k, geoP);
    return { pts: pts, runs: runs, down: Math.round(down), km: km / 1000, end: tm };
  }
  function liveT() { return 585 + (clock * 0.2 + 219) % 330; }
  function at(o, tm) {
    var p = o.pts, a = 0, b = p.length - 1; if (tm <= p[0].t) return { x: p[0].x, y: p[0].y, z: p[0].z, s: 0, k: 'w' }; if (tm >= p[b].t) return { x: p[b].x, y: p[b].y, z: p[b].z, s: p[b].s, k: 'w' };
    while (b - a > 1) { var m = (a + b) >> 1; if (p[m].t <= tm) a = m; else b = m; } var u = (tm - p[a].t) / Math.max(1e-6, p[b].t - p[a].t), A = p[a], B = p[b]; if (B.k === 'w') u = 0;
    return { x: mix(A.x, B.x, u), y: mix(A.y, B.y, u), z: mix(A.z, B.z, u), s: mix(A.s, B.s, u), k: B.k };
  }
  function buildRun() { // Bieńkula: prawdziwe punkty, przewijanie = zjazd
    var r = g3.data.runs[18], p = g3.pairs(r.g), s = [0], i, L, sl = []; for (i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); L = s[s.length - 1];
    g3.line('zjazd', p, 0.006); var e = p.map(function (q) { return g3.ele(q[0], q[1]); }), e0 = e[0], e1 = e[e.length - 1]; e = e.map(function (x) { return r.b + (x - e1) / (e0 - e1) * (r.t - r.b); });
    for (i = 0; i < p.length; i++) { var a = Math.max(0, i - 3), b = Math.min(p.length - 1, i + 3); sl.push((e[a] - e[b]) / ((s[b] - s[a]) * 1000)); }
    var X = function (q) { return q / L * 400; }, Y = function (h) { return 8 + (r.t - h) / (r.t - r.b) * 78; }, d = e.map(function (h, i) { return (i ? 'L' : 'M') + X(s[i]).toFixed(1) + ' ' + Y(h).toFixed(1); }).join(' ');
    $('[data-r-base]').setAttribute('d', d); $('[data-r-ink]').setAttribute('d', d); $('[data-r-fill]').setAttribute('d', d + ' L400 96 L0 96Z');
    zj = { p: p, s: s, L: L, e: e, sl: sl, r: r, Y: Y };
  }
  function runAt(u) { var q = u * zj.L, i = 1; while (i < zj.s.length - 1 && zj.s[i] < q) i++; var f = (q - zj.s[i - 1]) / (zj.s[i] - zj.s[i - 1]), a = zj.p[i - 1], b = zj.p[i]; return { x: mix(a[0], b[0], f), y: mix(a[1], b[1], f), e: mix(zj.e[i - 1], zj.e[i], f), sl: mix(zj.sl[i - 1], zj.sl[i], f), q: q }; }

  /* ---------- stan sceny ---------- */
  var paused = RM, clock = 0, last = 0, rise0 = 0, risen = false, drag = 0, dragV = 0, held = null, camS = null, running = false, meet = null, mPos = {}, ghost = false, ping = null, film = { t: 540, play: false, user: false }, wipe = 0, seasonAuto = false, seasonUser = false, spdS = 0;
  var pins = {}; $$('[data-pin]').forEach(function (e) { pins[e.getAttribute('data-pin')] = { el: e, b: $('b', e), txt: '' }; });
  function label(k, s) { var p = pins[k]; if (p.txt !== s) { p.txt = s; p.w = 0; p.b.innerHTML = s; } }

  function camAt(w) {
    var m = mob ? 1 : 0, A = CAM[CH[w.i].k][m].slice(), B = CAM[CH[w.j].k][m].slice(), u = sm(0.12, 0.88, w.u);
    [[A, w.i, w.i === w.j ? w.p : 1], [B, w.j, 0]].forEach(function (q) {
      var k = CH[q[1]].k, c = q[0], p = q[2];
      if (k === 'zjazd' && zj) { var r = runAt(clamp(p, 0, 1)); c[3] = r.x; c[4] = r.y; c[5] = G.hz(r.x, r.y) + 0.05; c[0] += (p - 0.5) * 16; }
      if (k === 'hero') c[0] += p * 6;
    });
    if (CH[w.i].k === 'film') { A[0] += (film.t - 540) / 400 * 40 - 14; } if (CH[w.j].k === 'film' && w.i !== w.j) B[0] += (film.t - 540) / 400 * 40 - 14;
    var C = mixn(A, B, u), asp = SW / Math.max(1, SH), f = mob ? Math.max(1, 1.02 / asp) : clamp(1.62 / asp, 0.94, 1.5); C[2] *= f; if (!mob) C[6] *= asp < 1.35 ? 0.8 : asp > 1.68 ? 1.12 : 1; return C;
  }
  var memo = new Map(); function n255(x) { return x / 255; }
  function prop(e, k, v) { v = String(v); var m = memo.get(e); if (!m) memo.set(e, m = {}); if (m[k] !== v) { m[k] = v; e.style.setProperty(k, v); } }
  function put(e, k, v) { var m = memo.get(e); if (!m) memo.set(e, m = {}); if (m[k] !== v) { m[k] = v; e.style[k] = v; } }
  function tick(force) {
    var w = where(), A = PAL[CH[w.i].k], B = PAL[CH[w.j].k], u = sm(0.38, 0.62, w.u); cur = w;
    if (scrollY < sEnd + 50 || force) {
      // kolory nieba idą do WebGL i na jedną warstwę za tekstem; style całej strony ruszają się najwyżej kilka razy na przejście
      var ca = mix3(A.a, B.a, u), cb = mix3(A.b, B.b, u), fq = Math.round(sm(0.46, 0.54, w.u) * 3) / 3; if (G) { G.sky.a = ca.map(n255); G.sky.b = cb.map(n255); } else { put(stage, 'background', 'linear-gradient(' + css(ca) + ',' + css(cb) + ')'); prop(story, '--bga', css(ca)); prop(story, '--bgb', css(cb)); }
      put(sky, 'backgroundColor', css(cb)); prop(stage, '--bgb', css(cb)); prop(story, '--fg', css(mix3(A.f, B.f, fq))); prop(story, '--fg2', css(mix3(A.f2, B.f2, fq)));
      CH.forEach(function (c, i) { var o = 1; if (!mob) { if (i === w.i && w.i !== w.j) o = 1 - sm(0.16, 0.4, w.u); else if (i === w.j && w.i !== w.j) o = sm(0.6, 0.84, w.u); else if (i !== w.i) o = 0; } var off = o <= 0.01; if (c.on !== o) { c.on = o; c.box.style.setProperty('--o', o.toFixed(3)); c.el.classList.toggle('is-off', off); } });
      var min = w.i === IX.film && w.i === w.j ? film.t : mix(A.min, B.min, w.u); prop(top, '--houro', (w.i === IX.film && w.u < 0.5) || (w.j === IX.film && w.u >= 0.5) || CH[w.i].k === 'lato' || (CH[w.j].k === 'lato' && w.u > 0.5) ? 0 : 1); set(hourEl, hhmm(min));
      var sideR = CH[w.i].el.classList.contains('ch--r'), sideRj = CH[w.j].el.classList.contains('ch--r'), mg = { hero: 0.55, zjazd: 1, ekipa: 0.9, zbiorka: 0.95, film: 0.5, noc: 0.92, lato: 0.75 }, um = sm(0.3, 0.7, w.u);
      var ml = mob ? 0 : mix(sideR ? 0 : mg[CH[w.i].k], sideRj ? 0 : mg[CH[w.j].k], um), mr = mob ? 0 : mix(sideR ? mg[CH[w.i].k] : 0, sideRj ? mg[CH[w.j].k] : 0, um); if (G) { G.sky.ml = ml; G.sky.mr = mr; } else { prop(story, '--ml', ml.toFixed(3)); prop(story, '--mr', mr.toFixed(3)); }
      hint.classList.toggle('is-off', !(w.i === 0 && w.u < 0.25));
      stage.classList.toggle('is-tap', CH[w.i].k === 'zbiorka' && w.u < 0.4);
    }
    var past = scrollY > sEnd - 70, light = !past && lum(mix3(A.a, B.a, u)) < 0.35;
    top.classList.toggle('is-solid', past); top.classList.toggle('is-light', light); top.classList.toggle('is-inkd', !past && !light); top.classList.toggle('is-past', past || scrollY > vh);
    if (w.i !== IX.film || w.i !== w.j) { if (film.play && !film.user) setPlay(false); }
  }
  function lum(c) { return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255; }

  // na telefonie, gdy nic się nie dzieje, wystarcza co druga klatka: telefon się nie grzeje i nie zwalnia
  var busyT = 0, odd = 0, dirty = false; function busy(ms) { busyT = Math.max(busyT, performance.now() + (ms || 900)); }
  function calm() { return risen && now0 > busyT && !held && !film.play && !meet && !ping && Math.abs(dragV) < 2; } var now0 = 0;
  var raf = 0; // zawsze najwyżej jedna zamówiona klatka, także po powrocie do karty
  function frame(now) {
    if (!running) return; raf = requestAnimationFrame(frame); now0 = now; if (dirty) { dirty = false; tick(); sync(); if (!running) return; }
    var idle = mob && calm(); if (idle) { odd = (odd + 1) % (weak ? 4 : 2); if (odd) return; } else odd = 0;
    var raw = last ? (now - last) / 1000 : 0.016; last = now; if (!idle && !was) pace(raw); was = idle; step(Math.min(idle ? 0.15 : 0.05, raw), now);
  }
  // rozdzielczość pod możliwości telefonu: poniżej ok. 46 kl./s schodzimy w dół od razu, a gdy to nic nie daje (telefon sam trzyma 30), wracamy
  var LV = [1, 0.8, 0.64], lvl = 0, seenF = -30, slow = 0, before = 0, locked = false, weak = false, was = false, quality = 1;
  try { lvl = Math.min(2, +sessionStorage.getItem('kaze-jakosc') || 0); quality = LV[lvl]; } catch (e) {}
  function dpr() { return Math.min(W.devicePixelRatio || 1, mob || Math.min(SW, SH) < 501 ? 1.6 : 1.75) * quality; }
  function setLv(i) { lvl = i; quality = LV[i]; seenF = -6; slow = 0; G.size(SW, SH, dpr()); }
  function keep() { try { sessionStorage.setItem('kaze-jakosc', lvl); } catch (e) {} } // zapamiętane dopiero, gdy obniżka naprawdę pomogła
  function pace(dt) {
    if (locked || D.hidden || dt > 0.4 || (rise0 < 0.5 && !risen)) return; if (++seenF < 1) return; slow = slow ? mix(slow, dt, 0.09) : dt; if (seenF < 24) return;
    if (before && slow > before * 0.92) { locked = true; weak = lvl === 2 && slow > 0.045; if (!weak) setLv(lvl - 1); keep(); return; }
    if (slow > 0.0215) { if (lvl < 2) { before = slow; setLv(lvl + 1); } else { locked = true; weak = slow > 0.036; keep(); } } else if (before) { before = 0; keep(); }
  }
  // mapa światła wchodzi na kartę dopiero, gdy palec odpocznie (najdłużej po 1,5 s), i zawsze jedna na raz
  var queue = Promise.resolve(); function rest1() { return queue = queue.then(function () { return new Promise(function (ok) { var t0 = performance.now(); (function f() { if (performance.now() > busyT - 600 || performance.now() - t0 > 1500) setTimeout(ok, 60); else setTimeout(f, 80); })(); }); }); }
  function step(dt, now) {
    if (!paused) clock += dt; var w = cur || where(), st = G.state, k = CH[w.i].k, kj = CH[w.j].k, act = w.u < 0.5 ? k : kj;
    if (!risen) { rise0 = RM ? 1 : Math.min(1, rise0 + dt / 2.7); st.rise = rise0; st.map = 1 - sm(0.28, 0.62, rise0); if (rise0 >= 1) { risen = true; st.map = 0; } }
    var C = camAt(w); if (!camS || RM) camS = C.slice(); else { var kf = 1 - Math.exp(-dt * 7); for (var i = 0; i < C.length; i++) camS[i] = mix(camS[i], C[i], kf); }
    if (!held) { drag += dragV * dt; dragV *= Math.exp(-dt * 3.2); drag *= Math.exp(-dt * (Math.abs(dragV) > 1 ? 0 : 0.25)); if (w.u > 0.1) drag *= Math.exp(-dt * 2.5); }
    st.az = camS[0] + drag + (risen ? 0 : (1 - sm(0, 1, rise0)) * 34); st.el = camS[1] + (risen ? 0 : (1 - sm(0, 1, rise0)) * 26); st.dist = camS[2]; st.tx = camS[3]; st.ty = camS[4]; st.tz = camS[5]; st.ox = camS[6]; st.oy = camS[7]; st.time = clock;
    var A = PAL[k], B = PAL[kj], u = sm(0.2, 0.8, w.u); G.setDay(A.day, B.day, u); G.setWall(mix3(A.wa, B.wa, u), mix3(A.wb, B.wb, u)); G.shadow = mixn(A.sh, B.sh, u); st.wind = act === 'lato' ? 0 : act === 'zbiorka' || act === 'ekipa' ? 0.35 : 1;

    /* pora roku */
    var inL = kj === 'lato' ? (k === 'lato' ? 1 : w.u) : 0; if (inL > 0.98 && !seasonAuto) { seasonAuto = true; autoSeason(); }
    var a = st.az * Math.PI / 180; st.wd = [Math.cos(a) * -1, Math.sin(a)]; st.wipe = inL > 0.02 && wipe > 0.4 ? st.tx * st.wd[0] + st.ty * st.wd[1] + mix(-2.72, 2.72, wipe / 100) : -99; if (wipe >= 99.5 && inL > 0.02) st.wipe = 99;

    if (act === 'lato') seasonFit(st);

    /* ludzie */
    var live = liveT(), pos = {}, tm = act === 'film' ? film.t : live;
    CREW.forEach(function (c) { pos[c] = at(ppl[c], tm); });
    var pz = null; if (act === 'zjazd') { pz = runAt(clamp(k === 'zjazd' && w.i === w.j ? w.p : k === 'zjazd' ? 1 : 0, 0, 1)); pos.you = { x: pz.x, y: pz.y, z: G.hz(pz.x, pz.y) + 0.004, k: 'r' }; hud(pz, dt); }
    if (meet) meetStep(pos, now); if (act === 'lato') CREW.forEach(function (c) { var b = bikeP[c]; if (b) { var q = along(b, (clock * 0.03 + b.off) % 1); pos[c] = { x: q[0], y: q[1], z: G.hz(q[0], q[1]) + 0.006, k: 'r' }; } });

    if (ping) { var pu = (now - ping.t) / 1000; st.ping = [pos.kasia.x, pos.kasia.y, clamp(pu / 1.5, 0, 1), pu < 1.5 ? 1 : 0]; if (pu > 7) { ping = null; pingSay(); } else if (pu > 1.4 && !ping.ans) { ping.ans = true; pingSay(); } } else st.ping[3] = 0;
    st.meet = meet ? [meet.x, meet.y, clock, act === 'zbiorka' ? 1 : 0] : [0, 0, 0, 0];

    G.render(function (g) { lines(g, act, w, pos, pz, now); });
    place(pos, act, w);
  }
  function lines(g, act, w, pos, pz, now) {
    var st = g.state, al = st.map > 0.01 ? 1 : act === 'hero' ? 0.0 : act === 'zjazd' ? 0.35 : act === 'noc' ? 0.5 : 0.85, DC = { novice: [0.12, 0.6, 0.35], easy: [0.13, 0.36, 0.95], intermediate: [0.88, 0.18, 0.24], advanced: [0.08, 0.09, 0.16] };
    if (al > 0.01) g.runs.forEach(function (d) { var c = st.map > 0.5 ? [1, 1, 1] : DC[d] || DC.easy; g.stroke('runs-' + d, { c: [c[0], c[1], c[2], al], w: act === 'zjazd' ? 1.6 : 2.4, season: -1 }); });
    if (act === 'lato' && wipe > 1) g.bikes.forEach(function (k) { var c = k === 'black' ? [0.05, 0.06, 0.1] : [0.86, 0.13, 0.2]; g.stroke('bikes-' + k, { c: [1, 1, 1, 0.9], w: 5.4, season: 1 }); g.stroke('bikes-' + k, { c: [c[0], c[1], c[2], 1], w: 3, season: 1 }); });
    if (act === 'zjazd' && pz) { g.stroke('zjazd', { c: [0.07, 0.2, 0.52, 0.55], w: 2.2, dash: [0.03, 0.5, 0] }); g.stroke('zjazd', { c: [0.14, 0.28, 0.85, 1], c2: [1, 0.4, 0.54, 1], w: 6, spd: 9, cut: [0, pz.q] }); }
    if (act === 'film') CREW.forEach(function (c) { var s = at(ppl[c], film.t).s, q = COL[c]; g.stroke('day-' + c, { c: [q[0], q[1], q[2], 0.42], w: 2, cut: [0, s] }); g.stroke('day-' + c, { c: q, w: 5, cut: [Math.max(0, s - 1.6), s], dash: [-1, 0, 0] }); });
    if (act === 'zbiorka' && meet) CREW.forEach(function (c) { var m = mPos[c]; if (m && m.u < 1) { var q = COL[c]; g.stroke('m-' + c, { c: q, w: 4, cut: [m.u * m.L, 99], dash: [0.07, 0.55, 0] }); } });
    if (ping && ping.ans && act === 'ekipa') { G.line('ping', arc(pos.you, pos.kasia), 0.012); g.stroke('ping', { c: [0.96, 0.42, 0.55, 1], w: 4, dash: [0.09, 0.55, now / 900 % 1] }); }
  }
  function arc(a, b) { var r = [], i, n = 24; for (i = 0; i <= n; i++) r.push([mix(a.x, b.x, i / n), mix(a.y, b.y, i / n)]); return r; }
  function along(b, u) { u = u < 0 ? 0 : u; var q = u * b.L, i = 1; while (i < b.s.length - 1 && b.s[i] < q) i++; var f = (q - b.s[i - 1]) / (b.s[i] - b.s[i - 1] || 1); return [mix(b.p[i - 1][0], b.p[i][0], f), mix(b.p[i - 1][1], b.p[i][1], f)]; }

  var lblT = 0, pinBox = $('[data-pins]');
  function place(pos, act, w) {
    var showL = act === 'ekipa' || act === 'zbiorka', nowT = performance.now(), upd = nowT - lblT > 350; if (upd) lblT = nowT;
    put(pinBox, 'opacity', risen || rise0 > 0.86 ? 1 : 0); pinBox.classList.toggle('is-lab', showL && (w.u < 0.45 || w.u > 0.6));
    CREW.forEach(function (c) {
      var p = pos[c], e = pins[c].el, s = G.project(p.x, p.y, p.z + 0.012), hide = !s || s.y < (mob ? 62 : 80) || (act === 'zjazd' && c !== 'you') || (act === 'lato' && (c === 'ola' || p.x * G.state.wd[0] + p.y * G.state.wd[1] > G.state.wipe - 0.03)) || (act === 'noc');
      if (e.hidden !== !!hide) e.hidden = !!hide; if (hide) return;
      pins[c].x = s.x; pins[c].y = s.y; e.style.transform = 'translate(' + s.x.toFixed(1) + 'px,' + s.y.toFixed(1) + 'px)'; if (upd) e.classList.toggle('is-low', !G.seen(p.x, p.y, p.z + 0.03));
      if (upd || pins[c].dirty) { pins[c].dirty = false; label(c, text(c, p, pos, act)); }
    });
    var lim = mob ? 74 : 92; if (upd && showL) {
      var pl = [], mp = meet && act === 'zbiorka' ? G.project(meet.x, meet.y, G.hz(meet.x, meet.y) + 0.01) : null; if (mp) { pl.push({ x: mp.x, y: mp.y - 40, w: 44 }); pl.push({ x: mp.x, y: mp.y, w: 20 }); }
      var xy = {}; CREW.forEach(function (c) { var e = pins[c].el; if (e.hidden) return; var r = [pins[c].x, pins[c].y]; xy[c] = r; pl.push({ x: r[0], y: r[1], w: 17, c: c }); });
      CREW.forEach(function (c) { var r = xy[c]; if (!r) return; var hw = (pins[c].w = pins[c].w || pins[c].b.offsetWidth) / 2 + 5, best = -1, dy = [36, -36, 64, -64]; for (var k = 0; k < 4; k++) { var y = r[1] + dy[k]; if (y < lim || y > SH - 10 || r[0] - hw < 0 || r[0] + hw > SW) continue; if (!pl.some(function (q) { return q.c !== c && Math.abs(q.x - r[0]) < q.w + hw && Math.abs(q.y - y) < 26; })) { best = k; pl.push({ x: r[0], y: y, w: hw }); break; } } pins[c].b.className = ['is-none', '', 'is-up', 'is-far', 'is-top'][best + 1]; });
    }
    var m = pins.meet, on = meet && act === 'zbiorka'; if (m.el.hidden !== !on) m.el.hidden = !on; if (on) { var q = G.project(meet.x, meet.y, G.hz(meet.x, meet.y) + 0.01); if (q) m.el.style.transform = 'translate(' + q.x.toFixed(1) + 'px,' + q.y.toFixed(1) + 'px)'; }
  }
  function text(c, p, pos, act) {
    var N = { you: ghost ? t('p_ghost') : t('p_you'), kasia: 'Kasia', marek: 'Marek', ola: 'Ola' }[c];
    if (act === 'zbiorka' && meet) return N + ', ' + (mPos[c].u >= 1 ? t('zb_here') : t('zb_min', { n: Math.max(1, Math.ceil(mPos[c].eta * (1 - mPos[c].u))) }));
    if (c === 'kasia' && ping && ping.ans) return 'Kasia: ' + t('p_come'); if (c === 'ola' && act === 'ekipa') return 'Ola<em>18%</em>'; if (c === 'you') return N;
    return p.k === 'l' ? N + ', ' + t('p_lift') : N;
  }
  renders.push(function () { CREW.forEach(function (c) { pins[c].dirty = true; }); });

  /* ---------- liczniki zjazdu ---------- */
  var rSpd = $('[data-r-spd]'), rDown = $('[data-r-down]'), rAlt = $('[data-r-alt]'), rInk = $('[data-r-ink]'), rDot = $('[data-r-dot]'), rBox = $('[data-run]'), rP = $('.run__p');
  function hud(r, dt) {
    var u = r.q / zj.L, v = u <= 0.002 || u >= 0.998 ? 0 : (24 + clamp(r.sl, 0, 0.5) * 118) * mix(0.35, 1, sm(0, 0.09, u)) * mix(0.3, 1, sm(1, 0.95, u)); spdS = RM ? v : mix(spdS, v, 1 - Math.exp(-dt * 5)); set(rSpd, Math.round(spdS)); set(rDown, Math.round(zj.r.t - r.e)); set(rAlt, Math.round(r.e));
    rInk.style.clipPath = 'inset(-12px ' + ((1 - u) * 100).toFixed(2) + '% -12px 0)'; rDot.style.transform = 'translate(' + (u * rW).toFixed(1) + 'px,' + (-(96 - zj.Y(r.e)) / 96 * rH).toFixed(1) + 'px)';
  }
  function set(e, v) { v = String(v); if (e.textContent !== v) e.textContent = v; }

  /* ---------- „Gdzie jesteś?” i duch ---------- */
  var pSt = $('[data-ping-st]');
  function pingSay() { if (!ping) { pSt.textContent = ''; return; } if (!ping.ans) { pSt.textContent = t('ek_ask'); return; } var a = at(ppl.you, liveT()), b = at(ppl.kasia, liveT()); pSt.textContent = t('ek_dist', { d: Math.max(10, Math.round(Math.hypot(a.x - b.x, a.y - b.y) * 100) * 10) }); pins.kasia.dirty = true; }
  $('[data-ping]').addEventListener('click', function () { if (!G) return; ping = { t: performance.now(), ans: false }; pingSay(); });
  $('[data-ghost]').addEventListener('click', function () { ghost = !ghost; this.setAttribute('aria-checked', ghost ? 'true' : 'false'); pins.you.el.classList.toggle('is-ghost', ghost); pins.you.dirty = true; });
  renders.push(function () { if (ppl.you) pingSay(); });

  /* ---------- zbiórka ---------- */
  var mLi = $$('[data-m]'), mT = $('[data-meet-t]'), mS = $('[data-meet-s]');
  function setMeet(x, y) {
    var tm = liveT(); meet = { x: x, y: y, t: performance.now() };
    CREW.forEach(function (c) {
      var o = mPos[c] && mPos[c].cur ? mPos[c].cur : at(ppl[c], tm), d = Math.hypot(o.x - x, o.y - y), dz = G.ele(x, y) - G.ele(o.x, o.y), eta = Math.max(1, Math.round(d * 1000 * 1.3 / 480 + (dz > 25 ? 4 + dz / 80 : 0)));
      G.line('m-' + c, arc(o, { x: x, y: y }), 0.012); mPos[c] = { x0: o.x, y0: o.y, L: d, eta: eta, u: d < 0.03 ? 1 : 0, dur: 1500 + eta * 900 }; if (RM) mPos[c].u = 1;
    });
    pins.meet.el.hidden = true; meetTxt(); if (navigator.vibrate) navigator.vibrate(10);
  }
  function meetStep(pos, now) {
    var ch = false; CREW.forEach(function (c) { var m = mPos[c], u = clamp((now - meet.t - 500) / m.dur, 0, 1); if (RM) u = 1; u = m.L < 0.03 ? 1 : u; if ((u >= 1) !== (m.u >= 1)) ch = true; m.u = u; var a = { x: mix(m.x0, meet.x, u), y: mix(m.y0, meet.y, u), k: 'r' }; if (u >= 1) { var n = CREW.indexOf(c) * 1.57 + 0.8; a.x += Math.cos(n) * 0.055; a.y += Math.sin(n) * 0.055; } a.z = G.hz(a.x, a.y) + 0.004; m.cur = a; pos[c] = a; }); meetTxt();
    if (cur && CH[cur.i].k !== 'zbiorka' && CH[cur.j].k !== 'zbiorka') { meet = null; mPos = {}; meetTxt(); }
  }
  function meetTxt() {
    var mx = 0, on = 0; if (meet) CREW.forEach(function (c) { var m = mPos[c]; if (m.u >= 1) on++; else mx = Math.max(mx, Math.ceil(m.eta * (1 - m.u))); });
    set(mT, (!meet ? t('zb_none') : on === 4 ? t('zb_done') : t('zb_t', { n: mx })).replace(/&nbsp;/g, '\u00a0')); set(mS, meet && on < 4 ? t('zb_s', { a: on }) : '');
    mLi.forEach(function (li) { var m = mPos[li.getAttribute('data-m')]; set($('i', li), !meet || !m ? '–' : m.u >= 1 ? t('zb_here') : t('zb_min', { n: Math.max(1, Math.ceil(m.eta * (1 - m.u))) })); });
  }
  renders.push(function () { meetTxt(); });
  $('[data-meet-btn]').addEventListener('click', function () { if (G) setMeet(-0.12, 0.02); });

  /* ---------- film ---------- */
  var play = $('[data-play]'), scrub = $('[data-scrub]'), reelT = $('[data-reel-t]'), pUse = $('use', play);
  function setPlay(on) { film.play = on; play.setAttribute('aria-pressed', on ? 'true' : 'false'); play.setAttribute('aria-label', t(on ? 'fi_stop' : 'fi_play')); pUse.setAttribute('href', on ? '#i-pause' : '#i-play'); }
  function filmUI() { scrub.value = film.t; scrub.style.setProperty('--p', ((film.t - 540) / 4).toFixed(2) + '%'); set(reelT, hhmm(film.t)); scrub.setAttribute('aria-valuetext', hhmm(film.t)); }
  play.addEventListener('click', function () { film.user = true; if (!film.play && film.t >= 939) film.t = 540; setPlay(!film.play); });
  scrub.addEventListener('input', function () { busy(); film.user = true; setPlay(false); film.t = +scrub.value; filmUI(); tick(); });
  function filmStep(dt) { if (film.play) { film.t += dt * 17; if (film.t >= 940) { film.t = 940; setPlay(false); } filmUI(); if (cur.i === IX.film) set(hourEl, hhmm(film.t)); } }
  renders.push(function () { setPlay(film.play); });

  /* ---------- pora roku ---------- */
  var sea = $('[data-season]');
  function seaUI() { sea.style.setProperty('--p', wipe.toFixed(1) + '%'); sea.setAttribute('aria-valuetext', t(wipe < 50 ? 'la_w' : 'la_s')); }
  sea.addEventListener('input', function () { busy(); seasonUser = true; wipe = +sea.value; seaUI(); });
  var seaBox = $('.season'), seaW = 0, seaX = 0;
  function seasonFit(st) { // koniec suwaka = brzeg makiety, więc kropka stoi dokładnie nad granicą śniegu
    var a = G.project(st.tx - st.wd[0] * 2.72, st.ty - st.wd[1] * 2.72, 0.3), b = G.project(st.tx + st.wd[0] * 2.72, st.ty + st.wd[1] * 2.72, 0.3); if (!a || !b) return;
    var l = Math.max(mob ? 20 : 24, a.x - 14), r = Math.min(SW - (mob ? 20 : vh <= 500 ? 70 : 24), b.x + 14), k = Math.round(l) + '|' + Math.round(r); if (k === seaW) return; seaW = k; seaBox.style.marginLeft = (l - seaX).toFixed(0) + 'px'; seaBox.style.width = (r - l).toFixed(0) + 'px';
  }
  function autoSeason() { if (RM) { wipe = 60; sea.value = 60; seaUI(); return; } var t0 = performance.now(); (function f(n) { if (seasonUser) return; busy(); var u = clamp((n - t0) / 2600, 0, 1); u = u * u * (3 - 2 * u); wipe = u * 64; sea.value = wipe; seaUI(); if (u < 1) requestAnimationFrame(f); })(t0); }
  renders.push(seaUI);

  /* ---------- palec i mysz ---------- */
  stage.addEventListener('pointerdown', function (e) { if (!G || e.button || e.target.closest('.ctl')) return; busy(); held = { x: e.clientX, y: e.clientY, d: drag, t: performance.now(), lx: e.clientX, lt: performance.now(), mv: false }; dragV = 0; try { stage.setPointerCapture(e.pointerId); } catch (x) {} });
  stage.addEventListener('pointermove', function (e) { if (!held) return; var dx = e.clientX - held.x, n = performance.now(); if (Math.abs(dx) > 6) { held.mv = true; stage.classList.add('is-drag'); if (hint) hint.classList.add('is-gone'); } if (!held.mv) return; var k = mob ? 0.42 : 0.2; drag = held.d + dx * k; dragV = mix(dragV, (e.clientX - held.lx) * k / Math.max(0.008, (n - held.lt) / 1000), 0.4); held.lx = e.clientX; held.lt = n; });
  function up(e) { if (!held) return; var h = held; held = null; stage.classList.remove('is-drag'); if (performance.now() - h.lt > 90) dragV = 0; dragV = clamp(dragV, -160, 160); if (e.type === 'pointerup' && !h.mv && Math.abs(e.clientY - h.y) < 10 && cur && CH[cur.i].k === 'zbiorka' && cur.u < 0.5) { var r = stage.getBoundingClientRect(), p = G.pick(e.clientX - r.left, e.clientY - r.top); if (p) setMeet(p[0], p[1]); } }
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);

  $$('[data-turn]').forEach(function (b) { b.addEventListener('click', function () { if (!G) return; hint.classList.add('is-gone'); var d = +b.getAttribute('data-turn') * 24, t0 = performance.now(), a = drag; if (RM) { drag = a + d; return; } dragV = 0; (function f(n) { busy(); var u = clamp((n - t0) / 420, 0, 1); drag = a + d * (1 - Math.pow(1 - u, 3)); if (u < 1) requestAnimationFrame(f); })(t0); }); });
  var pBtn = $('[data-pause]'); function pUI() { pBtn.setAttribute('aria-label', t(paused ? 'ctl_g' : 'ctl_p')); $('[data-pause-i]').setAttribute('d', paused ? 'M8 5l11 7-11 7z' : 'M8.5 5v14M15.5 5v14'); story.classList.toggle('is-paused', paused); }
  pBtn.addEventListener('click', function () { paused = !paused; if (paused) setPlay(false); pUI(); }); renders.push(pUI);
  // klawiatura: fokus w scenie, której nie widać, przewija do niej
  story.addEventListener('focusin', function (e) { var c = CH.filter(function (x) { return x.el.contains(e.target); })[0]; if (c && !mob && c.on !== 1 && c !== CH[0] && e.target.matches(':focus-visible')) scrollTo({ top: c.a + 4, behavior: 'auto' }); });

  /* ---------- start ---------- */
  function sync() { var go = !!G && G.ready && !D.hidden && scrollY < sEnd; if (go && !running) { running = true; last = 0; cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); } if (!go) running = false; }
  var tk = false; addEventListener('scroll', function () { busy(); if (running) { dirty = true; return; } if (tk) return; tk = true; requestAnimationFrame(function () { tk = false; tick(); sync(); }); }, { passive: true });
  var rz = 0, rw = 0; addEventListener('resize', function () { if (mob && innerWidth === rw && Math.abs(innerHeight - vh) < 130) return; rw = innerWidth; clearTimeout(rz); rz = setTimeout(layout, 120); }); D.addEventListener('visibilitychange', sync);
  var lostT = 0, swapped = false;
  function fail() {
    G = null; loaded = false; running = false; story.classList.remove('on3d'); story.classList.add('no3d'); if (!swapped) $$('[data-no3d]').forEach(function (e) { e.setAttribute('data-was', e.getAttribute('data-i18n')); }); swapped = true; $$('[data-no3d]').forEach(function (e) { e.setAttribute('data-i18n', e.getAttribute('data-no3d')); e.innerHTML = t(e.getAttribute('data-no3d')); });
    set(rSpd, 66); set(rDown, 377); set(rAlt, 634); layout();
  }
  function make() { try { return W.KazeGora(cv, { base: 'gora/', v: W.KAZE_V, small: Math.min(innerWidth, innerHeight) < 600, calm: rest1, onLost: function () { G = null; loaded = false; running = false; story.classList.remove('on3d'); put(pinBox, 'opacity', 0); tick(true); clearTimeout(lostT); lostT = setTimeout(fail, 4000); }, onBack: function () { clearTimeout(lostT); start3d(); }, keep: /[?&]kadr/.test(location.search) }); } catch (e) { return null; } }
  function start3d() { g0 = make(); if (!g0) { fail(); return; } var me = g0; me.load.then(function () { return prep(me); }).then(function () { if (me !== g0) return; loaded = true; begin(); }).catch(function (e) { if (W.console) console.warn('Kaze 3D:', e && e.message); if (me === g0 && !(e && e.message === 'gl')) fail(); }); }
  var g0 = null;
  var introDone = !H.classList.contains('intro'), loaded = false;
  // trasy ekipy liczą się jeszcze pod ekranem startowym, po jednej, żeby nie zatrzymać animacji
  function prep(me) {
    function nap() { return new Promise(function (ok) { setTimeout(ok, 0); }); } function go(f) { return function () { if (me !== g0) return; g3 = me; f(); return nap(); }; }
    return CREW.reduce(function (p, c, i) { return p.then(go(function () { ppl[c] = buildDay(c, [0, 7, 3, 12][i]); })); }, Promise.resolve().then(go(buildRun))).then(go(function () {
      var B = g3.data.bikes, off = { you: ['Otik', 0.1], kasia: ['Bestyja', 0.35], marek: ['Skrzyczne', 0.4] }; Object.keys(off).forEach(function (c) { var l = 0, b = null; B.forEach(function (x) { if (x.n === off[c][0] && x.g.length > l) { l = x.g.length; b = x; } }); if (!b) return; var p = g3.pairs(b.g), s = [0], i; for (i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); bikeP[c] = { p: p, s: s, L: s[s.length - 1], off: off[c][1] }; });
      stats = ppl.you; set($('[data-st-runs]'), stats.runs); set($('[data-st-down]'), stats.down); set($('[data-st-km]'), Math.round(stats.km)); stampMap();
    }));
  }
  function begin() {
    if (!introDone || !loaded || G || !g0 || !g0.ready) return; G = g0; camS = null; clearTimeout(lostT); story.classList.remove('no3d'); if (risen) { G.state.rise = 1; G.state.map = 0; } if (swapped) { swapped = false; $$('[data-no3d]').forEach(function (e) { e.setAttribute('data-i18n', e.getAttribute('data-was')); }); apply(lang); }
    story.classList.add('on3d'); layout(); filmUI(); sync(); G.rest().catch(function () {});
  }
  function stampMap() { // prawdziwy kształt dnia z góry: trzy różne zjazdy i gondola
    var end = 0, n = 0, p = stats.pts, i; for (i = 1; i < p.length; i++) if (p[i].k === 'w' && p[i - 1].k !== 'w' && ++n === 3) { end = i; break; }
    p = p.slice(0, end || p.length); var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; p.forEach(function (a) { x0 = Math.min(x0, a.x); x1 = Math.max(x1, a.x); y0 = Math.min(y0, a.y); y1 = Math.max(y1, a.y); });
    var X = function (a) { return ((y1 - a.y) / (y1 - y0) * 284 + 8).toFixed(1); }, Y = function (a) { return ((a.x - x0) / (x1 - x0) * 92 + 9).toFixed(1); }, run = '', lift = '', pr = '';
    p.forEach(function (a) { var q = X(a) + ' ' + Y(a); if (a.k === 'r') run += (pr === 'r' ? 'L' : 'M') + q; else if (a.k === 'l') lift += (pr === 'l' ? 'L' : 'M') + q; pr = a.k; });
    $('[data-st-path]').setAttribute('d', run); $('[data-st-lift]').setAttribute('d', lift); var z = p[p.length - 1], c = $('[data-st-end]'); c.setAttribute('cx', X(z)); c.setAttribute('cy', Y(z));
  }
  start3d();
  var _step = step; step = function (dt, now) { filmStep(dt); if (cur && cur.i === IX.film && cur.i === cur.j && !film.user && !film.play && film.t < 541 && !paused) setPlay(true); _step(dt, now); };

  /* pieczątka, menu */
  if ('IntersectionObserver' in W) { var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting && (!mob || true)) { e.target.classList.add('is-in'); io.disconnect(); } }); }, { threshold: 0.7 }); io.observe($('[data-stamp]')); } else $('[data-stamp]').classList.add('is-in');
  $$('.top__nav a').forEach(function (a) { a.addEventListener('click', function (e) { var id = a.getAttribute('href').slice(1), el = D.getElementById(id), c = CH.filter(function (x) { return x.el === el; })[0]; if (c) { e.preventDefault(); scrollTo({ top: c.a + 4, behavior: RM ? 'auto' : 'smooth' }); history.replaceState(null, '', '#' + id); } }); });

  /* ---------- wejście: wiatr składa się w znak, potem mapa wstaje w górę ---------- */
  (function () {
    var ov = $('[data-intro]'); if (introDone || !ov) return; try { sessionStorage.setItem('kaze-intro', '1'); } catch (e) {}
    var logo = $('[data-introlo]', ov), done = false, timer = setTimeout(exit, 1850);
    function exit() {
      if (done) return; done = true; clearTimeout(timer); var tg = $$('.top__logo').filter(function (i) { return i.offsetWidth > 0; })[0], a = $('svg', logo).getBoundingClientRect(), b = tg && tg.getBoundingClientRect();
      if (b && b.width && a.width) { logo.style.transition = 'transform 700ms cubic-bezier(0.65, 0, 0.25, 1)'; logo.style.transform = 'translate(' + (b.left - a.left).toFixed(1) + 'px,' + (b.top - a.top).toFixed(1) + 'px) scale(' + (b.width / a.width * 0.97).toFixed(4) + ')'; }
      ov.classList.add('is-out'); introDone = true; setTimeout(begin, 200); setTimeout(function () { H.classList.remove('intro'); }, 720);
    }
    ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(function (n) { addEventListener(n, exit, { once: true, passive: true }); });
  })();

  /* ---------- start języka ---------- */
  var sl = ''; try { sl = new URLSearchParams(location.search).get('lang') || localStorage.getItem('kaze-lang') || ''; } catch (e) {}
  if (!sl) sl = (navigator.language || 'pl').slice(0, 2).toLowerCase(); apply(T[sl] ? sl : /^(pl|cz)$/.test(sl) ? 'pl' : 'en'); layout(); if (D.fonts && D.fonts.ready) D.fonts.ready.then(layout); addEventListener('load', layout);
  if (location.hash) { var hc = CH.filter(function (c) { return c.el.id === location.hash.slice(1); })[0]; if (hc) setTimeout(function () { scrollTo(0, hc.a + 4); }, 60); }

  /* do testów klatka po klatce: ?kadr */
  if (/[?&]kadr/.test(location.search)) W.__kaze = { get G() { return G; }, step: function (dt) { running = false; tick(true); step(dt || 0.016, performance.now()); }, stop: function () { running = false; }, full: function () { rise0 = 1; risen = true; if (G) { G.state.rise = 1; G.state.map = 0; } camS = null; }, set: function (o) { if (o.rise != null) { rise0 = o.rise; risen = false; } if (o.wipe != null) { seasonUser = seasonAuto = true; wipe = o.wipe; sea.value = wipe; seaUI(); } if (o.film != null) { film.user = true; film.t = o.film; filmUI(); } if (o.meet) setMeet(o.meet[0], o.meet[1]); if (o.clock != null) clock = o.clock; }, CH: CH, stats: function () { return stats; }, at: at, ppl: ppl };
})();
