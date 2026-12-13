/* Kaze, kazeapp.pl: języki, ślad dnia, pokazy funkcji, licznik miejsc, zapis na listę. */
(function () {
  'use strict';
  var D = document, H = D.documentElement, NS = 'http://www.w3.org/2000/svg';
  var RM = false; try { RM = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
  var LAUNCH = Date.UTC(2027, 0, 18);
  var T = window.KAZE_T || { pl: {} };
  function $(s, r) { return (r || D).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || D).querySelectorAll(s)); }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function ease(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function hhmm(min) { min = Math.round(min); return Math.floor(min / 60) + ':' + pad(min % 60); }
  function svg(tag, attrs, parent) { var e = D.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
  function once(el, fn, th) {
    if (!el) return;
    if (!('IntersectionObserver' in window)) { fn(); return; }
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { io.disconnect(); fn(); } }); }, { threshold: th || 0.35 });
    io.observe(el);
  }
  function watch(el, onIn, onOut, th) {
    if (!el) return;
    if (!('IntersectionObserver' in window)) { onIn(); return; }
    new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) onIn(); else if (onOut) onOut(); }); }, { threshold: th || 0.15 }).observe(el);
  }

  /* ---------- języki ---------- */
  var lang = 'pl', left = null, renders = [];
  T.pl = T.pl || {};
  T.pl._title = D.title;
  var nodes = $$('[data-i18n]'), phs = $$('[data-i18n-ph]'), alts = $$('[data-i18n-alt]'), arias = $$('[data-i18n-aria]');
  nodes.forEach(function (n) { var k = n.getAttribute('data-i18n'); if (!(k in T.pl)) T.pl[k] = n.innerHTML; });
  phs.forEach(function (n) { T.pl[n.getAttribute('data-i18n-ph')] = n.getAttribute('placeholder'); });
  alts.forEach(function (n) { T.pl[n.getAttribute('data-i18n-alt')] = n.getAttribute('alt'); });
  arias.forEach(function (n) { T.pl[n.getAttribute('data-i18n-aria')] = n.getAttribute('aria-label'); });
  function nb(s) {
    if (typeof s !== 'string') return s;
    s = s.replace(/(\d) (min|Min\.|km\/h|km|m|Hm|%)(?=[\s.,)<]|$)/g, '$1 $2');
    if (lang === 'pl' || lang === 'cs' || lang === 'sk') { var re = /(^|[\s(„>])([aiouwzkvsAIOUWZKVS]) /g; s = s.replace(re, '$1$2 ').replace(re, '$1$2 '); }
    return s;
  }
  function t(k, p) {
    var s = (T[lang] && T[lang][k] != null) ? T[lang][k] : (T.pl[k] != null ? T.pl[k] : k);
    if (p) for (var x in p) s = s.split('{' + x + '}').join(p[x]);
    return nb(s);
  }
  function setLeft(n) {
    if (typeof n !== 'number' || isNaN(n)) return;
    left = Math.max(0, n);
    $$('[data-left]').forEach(function (b) { b.textContent = String(left); });
  }
  function launch() {
    var d = Math.ceil((LAUNCH - Date.now()) / 86400000);
    var s = d > 1 ? t('launch', { d: d }) : d === 1 ? t('launch1') : t('launch0');
    $$('[data-launch]').forEach(function (el) { el.textContent = s; });
  }
  function apply(l) {
    lang = T[l] ? l : 'pl';
    H.lang = lang;
    D.title = t('_title').replace(/ /g, ' ');
    nodes.forEach(function (n) { n.innerHTML = t(n.getAttribute('data-i18n')); });
    phs.forEach(function (n) { n.setAttribute('placeholder', t(n.getAttribute('data-i18n-ph'))); });
    alts.forEach(function (n) { n.setAttribute('alt', t(n.getAttribute('data-i18n-alt'))); });
    arias.forEach(function (n) { n.setAttribute('aria-label', t(n.getAttribute('data-i18n-aria'))); });
    $$('[data-lang]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-lang') === lang ? 'true' : 'false'); });
    if (left !== null) setLeft(left);
    launch();
    renders.forEach(function (fn) { fn(); });
    try { localStorage.setItem('kaze-lang', lang); } catch (e) {}
  }
  $$('[data-lang]').forEach(function (b) { b.addEventListener('click', function () { apply(b.getAttribute('data-lang')); }); });
  function tabs(list, onPick) {
    var bs = $$('[role="tab"]', list);
    function pick(i, focus) {
      bs.forEach(function (b, j) { b.setAttribute('aria-selected', j === i ? 'true' : 'false'); b.tabIndex = j === i ? 0 : -1; });
      if (focus) bs[i].focus();
      onPick(i);
    }
    bs.forEach(function (b, i) {
      b.addEventListener('click', function () { if (b.getAttribute('aria-selected') !== 'true') pick(i); });
      b.addEventListener('keydown', function (e) {
        var n = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (n) { e.preventDefault(); pick((i + n + bs.length) % bs.length, true); }
        if (e.key === 'Home') { e.preventDefault(); pick(0, true); }
        if (e.key === 'End') { e.preventDefault(); pick(bs.length - 1, true); }
      });
    });
  }

  /* ---------- nagłówek, zegar dnia, ślad dnia ---------- */
  var top = $('[data-top]'), clock = $('[data-clock]'), clockB = clock && $('b', clock);
  var day = $('[data-day]'), dl = $('[data-dayline]'), secs = $$('[data-time]');
  var navLinks = $$('.top__nav a'), geo = null, line = null, ticking = false;
  var band = $('[data-heroband]');
  function buildLine() {
    if (!dl || getComputedStyle(dl).display === 'none') { line = null; return; }
    $$('.dayline__t, .dayline__tick', dl).forEach(function (n) { n.remove(); });
    var base = $('.dayline__base', dl), ink = $('.dayline__ink', dl), d = 'M14 0';
    for (var y = 20; y <= geo.h; y += 20) d += ' L' + (14 + Math.sin(y / 170) * 5).toFixed(1) + ' ' + y;
    base.setAttribute('d', d); ink.setAttribute('d', d);
    var L = ink.getTotalLength(); ink.style.strokeDasharray = L; ink.style.strokeDashoffset = L;
    var marks = geo.pts.map(function (p) {
      var x = 14 + Math.sin(p.y / 170) * 5;
      var tk = D.createElement('i'); tk.className = 'dayline__tick'; tk.style.left = x + 'px'; tk.style.top = p.y + 'px'; dl.appendChild(tk);
      var lb = D.createElement('span'); lb.className = 'dayline__t'; lb.style.top = p.y + 'px'; lb.textContent = p.label; dl.appendChild(lb);
      return { y: p.y, tk: tk, lb: lb };
    });
    line = { ink: ink, L: L, dot: $('.dayline__dot', dl), marks: marks };
  }
  function measure() {
    if (!day) return;
    var dTop = day.getBoundingClientRect().top + scrollY, h = day.offsetHeight;
    var pts = secs.map(function (s) {
      var tm = s.getAttribute('data-time'), hm = tm.split(':');
      var y = s.getBoundingClientRect().top + scrollY - dTop + (s.classList.contains('dusk') ? 130 : 110);
      return { y: y, m: +hm[0] * 60 + +hm[1], label: tm };
    });
    geo = { top: dTop, h: h, pts: pts };
    buildLine();
    update();
  }
  function update() {
    ticking = false;
    if (top) top.classList.toggle('is-stuck', scrollY > 4);
    if (top && band) { var hb = band.getBoundingClientRect(); top.classList.toggle('is-onhero', hb.bottom > top.offsetHeight + 40); }
    var mid = innerHeight * 0.45;
    navLinks.forEach(function (a) {
      var s = D.getElementById(a.getAttribute('href').slice(1)); if (!s) return;
      var r = s.getBoundingClientRect(); if (r.top <= mid && r.bottom > mid) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
    if (!geo || !geo.pts.length) return;
    var y = scrollY + innerHeight * 0.5 - geo.top, p = geo.pts;
    var on = y >= p[0].y - 80 && y <= geo.h;
    if (clock) {
      clock.classList.toggle('is-on', on);
      if (on) {
        var m = p[0].m;
        for (var i = 0; i < p.length; i++) {
          if (y >= p[i].y) m = i < p.length - 1 ? lerp(p[i].m, p[i + 1].m, clamp((y - p[i].y) / (p[i + 1].y - p[i].y), 0, 1)) : p[i].m;
        }
        clockB.textContent = pad(Math.floor(m / 60)) + ':' + pad(Math.floor(m % 60));
      }
    }
    if (line) {
      var yy = clamp(y, 0, geo.h);
      line.ink.style.strokeDashoffset = line.L * (1 - yy / geo.h);
      line.dot.style.transform = 'translate(' + (14 + Math.sin(yy / 170) * 5).toFixed(1) + 'px,' + yy.toFixed(0) + 'px)';
      line.marks.forEach(function (mk) { var past = yy >= mk.y; mk.tk.classList.toggle('is-past', past); mk.lb.classList.toggle('is-past', past); });
    }
  }
  addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  var rsz = 0; addEventListener('resize', function () { clearTimeout(rsz); rsz = setTimeout(measure, 150); });
  addEventListener('load', measure);

  /* ---------- hero: powiadomienia ---------- */
  (function () {
    var box = $('[data-notes]'); if (!box) return;
    var ns = $$('.note', box), order = [], next = 0, timer = 0, seen = false;
    function setK(n, k) { n.setAttribute('data-k', k); n.style.setProperty('--k', k === 'in' ? 0 : k); }
    ns.forEach(function (n) { setK(n, 4); });
    if (RM) { [2, 1, 0].forEach(function (i, k) { setK(ns[i], k); }); return; }
    function push() {
      var inc = ns[next]; next = (next + 1) % ns.length;
      setK(inc, 'in'); void inc.offsetWidth;
      order.unshift(inc);
      if (order.length > 3) { var out = order.pop(); setK(out, 3); setTimeout(function () { if (order.indexOf(out) < 0) setK(out, 4); }, 520); }
      order.forEach(function (n, k) { setK(n, k); });
    }
    function run() { if (timer) return; if (!seen) { seen = true; setTimeout(push, 500); } timer = setInterval(push, 2600); }
    function stop() { clearInterval(timer); timer = 0; }
    watch(box.parentNode, run, stop, 0.3);
  })();

  /* ---------- ośrodki ---------- */
  (function () {
    var panel = $('[data-rpanel]'); if (!panel) return;
    var RES = [
      { name: 'Białka Tatrzańska', down: -3, up: -8, wind: 14, best: '9:00–11:00', last: '16:00', lifts: [['Kaniówka', 'ok'], ['Kotelnica', 'q', 5], ['Bania', 'ok']], rep: 'rep1', y: 12, n: 2 },
      { name: 'Szczyrk', down: -1, up: -6, wind: 22, best: '10:00–12:00', last: '16:00', lifts: [['@g', 'q', 8], ['@c', 'ok'], ['@t', 'ok']], rep: 'rep2', y: 7, n: 1 },
      { name: 'Jasná', down: -5, up: -11, wind: 31, best: '9:00–10:30', last: '16:00', lifts: [['@g', 'q', 12], ['@c', 'ok'], ['@t', 'x']], rep: 'rep3', y: 5, n: 0 },
      { name: 'Špindlerův Mlýn', down: -2, up: -7, wind: 9, best: '11:00–13:00', last: '16:30', lifts: [['@g', 'ok'], ['@c', 'ok'], ['@t', 'q', 4]], rep: 'rep4', y: 9, n: 1 }
    ];
    var cur = 0, votes = [null, null, null, null];
    function deg(n) { return (n < 0 ? '−' : '') + Math.abs(n) + '°'; }
    function render(anim) {
      var r = RES[cur], v = votes[cur];
      $('[data-rname]', panel).textContent = r.name;
      $('[data-rlast]', panel).textContent = t('os_last', { t: r.last });
      $('[data-rdown]', panel).textContent = deg(r.down);
      $('[data-rup]', panel).textContent = deg(r.up);
      $('[data-rwind]', panel).innerHTML = r.wind + '<small>km/h</small>';
      $('[data-rbest]', panel).textContent = r.best;
      $('[data-rlifts]', panel).innerHTML = r.lifts.map(function (l) {
        var name = l[0].charAt(0) === '@' ? t('lift_' + l[0].slice(1)) : l[0];
        var st = l[1] === 'ok' ? t('os_open') : l[1] === 'q' ? t('os_q', { n: l[2] }) : t('os_closed');
        return '<li><span class="lift__dot lift__dot--' + l[1] + '"></span><span class="lift__name">' + name + '</span><span class="lift__st">' + st + '</span></li>';
      }).join('');
      $('[data-rrep]', panel).textContent = t(r.rep);
      $('[data-ry]', panel).textContent = r.y + (v === 'y' ? 1 : 0);
      $('[data-rn]', panel).textContent = r.n + (v === 'n' ? 1 : 0);
      $$('[data-vote]', panel).forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-vote') === v ? 'true' : 'false'); });
      if (anim && !RM) { panel.classList.remove('is-swap'); void panel.offsetWidth; panel.classList.add('is-swap'); }
    }
    tabs($('[data-rtabs]'), function (i) { cur = i; render(true); });
    $$('[data-vote]', panel).forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-vote'); votes[cur] = votes[cur] === k ? null : k; render(false);
        var num = $('b', b); num.classList.remove('is-bump'); void num.offsetWidth; num.classList.add('is-bump');
      });
    });
    renders.push(function () { render(false); });
  })();

  /* ---------- nagrywanie: wykres dnia ---------- */
  (function () {
    var prof = $('[data-profile]'); if (!prof) return;
    var sv = $('svg', prof), gL = $('[data-pf-lifts]', prof), gR = $('[data-pf-runs]', prof), cur = $('[data-pf-cur]', prof), tip = $('[data-pf-tip]', prof);
    var DROPS = [280, 240, 180, 300, 200, 260, 160, 240, 220, 190, 300, 170, 210, 170];
    var PEAK = [52, 58, 44, 61, 49, 68, 41, 57, 55, 47, 63, 45, 51, 46], BASE = 770;
    var ev = [], m = 6;
    DROPS.forEach(function (d, i) {
      var ld = d / 300 * 12 + 3; ev.push({ type: 'lift', i: i, t0: m, t1: m + ld, a0: BASE, a1: BASE + d }); m += ld;
      var rd = d / 280 * 6 + 2, pts = [], N = 26, vmax = 0;
      for (var j = 0; j <= N; j++) {
        var u = j / N, alt = BASE + d * Math.pow(1 - u, 1.08) + Math.sin(u * Math.PI * 4) * d * 0.035 * (1 - u);
        var v = 10 + (PEAK[i] - 10) * Math.pow(Math.sin(Math.PI * u), 0.7) * (0.86 + 0.14 * Math.sin(u * 17 + i));
        vmax = Math.max(vmax, v); pts.push({ t: m + rd * u, a: alt, v: v });
      }
      pts.forEach(function (p) { p.v = p.v * PEAK[i] / vmax; });
      ev.push({ type: 'run', i: i, t0: m, t1: m + rd, pts: pts }); m += rd;
      var w = i === 6 ? 48 : 2.5; ev.push({ type: i === 6 ? 'lunch' : 'wait', t0: m, t1: m + w }); m += w;
    });
    var M = m + 4;
    function X(min) { return 8 + min / M * 584; }
    function Y(alt) { return 168 - (alt - 750) / 360 * 150; }
    var dark = H.dataset.theme === 'dark';
    var C = dark ? [[91, 116, 214], [148, 168, 255], [245, 150, 170]] : [[159, 178, 245], [35, 71, 216], [245, 150, 170]];
    function col(v) {
      var k = Math.pow(clamp((v - 18) / 48, 0, 1), 1.6), a, b, f;
      if (k < 0.45) { a = C[0]; b = C[1]; f = k / 0.45; } else { a = C[1]; b = C[2]; f = (k - 0.45) / 0.55; }
      return 'rgb(' + [0, 1, 2].map(function (q) { return Math.round(lerp(a[q], b[q], f)); }).join(',') + ')';
    }
    var defs = svg('defs', {}, sv), cp = svg('clipPath', { id: 'pf-clip' }, defs), cr = svg('rect', { x: 0, y: 0, width: RM ? 600 : 0, height: 180 }, cp);
    gL.setAttribute('clip-path', 'url(#pf-clip)'); gR.setAttribute('clip-path', 'url(#pf-clip)');
    ev.forEach(function (e) {
      if (e.type === 'lift') svg('path', { class: 'pf-lift', d: 'M' + X(e.t0) + ' ' + Y(e.a0) + ' L' + X(e.t1) + ' ' + Y(e.a1), 'vector-effect': 'non-scaling-stroke' }, gL);
      else if (e.type === 'run') {
        for (var j = 0; j < e.pts.length - 1; j++) {
          var a = e.pts[j], b = e.pts[j + 1];
          svg('path', { class: 'pf-run', d: 'M' + X(a.t).toFixed(1) + ' ' + Y(a.a).toFixed(1) + ' L' + X(b.t).toFixed(1) + ' ' + Y(b.a).toFixed(1), stroke: col((a.v + b.v) / 2), 'vector-effect': 'non-scaling-stroke' }, gR);
        }
      } else svg('path', { class: 'pf-flat', d: 'M' + X(e.t0) + ' ' + Y(BASE) + ' L' + X(e.t1) + ' ' + Y(BASE), 'vector-effect': 'non-scaling-stroke' }, gL);
    });
    var nums = $$('[data-count]');
    function fmt(n) { return String(n); }
    if (RM) nums.forEach(function (n) { n.textContent = n.getAttribute('data-count'); });
    else nums.forEach(function (n) { n.textContent = '0'; });
    once(prof, function () {
      if (RM) return;
      var t0 = performance.now(), DUR = 1700;
      (function f(now) {
        var k = clamp((now - t0) / DUR, 0, 1), e = ease(k);
        cr.setAttribute('width', (600 * e).toFixed(1));
        nums.forEach(function (n) { n.textContent = fmt(Math.round(+n.getAttribute('data-count') * e)); });
        if (k < 1) requestAnimationFrame(f);
      })(t0);
    }, 0.5);
    var curMin = ev[16].t0 + 3;
    function show(min) {
      curMin = clamp(min, 0, M);
      var x = X(curMin), txt = '', at = hhmm(9 * 60 + curMin);
      for (var i = 0; i < ev.length; i++) {
        var e = ev[i]; if (curMin < e.t0 || curMin > e.t1) continue;
        if (e.type === 'run') {
          var p = e.pts.reduce(function (a, b) { return Math.abs(b.t - curMin) < Math.abs(a.t - curMin) ? b : a; });
          txt = t('rec_tip_run', { t: at, n: e.i + 1, v: Math.round(p.v) });
        } else txt = t(e.type === 'lift' ? 'rec_tip_lift' : e.type === 'lunch' ? 'rec_tip_lunch' : 'rec_tip_wait', { t: at });
        break;
      }
      if (!txt) txt = t('rec_tip_wait', { t: at });
      cur.setAttribute('x1', x); cur.setAttribute('x2', x);
      tip.hidden = false; tip.textContent = txt;
      tip.style.left = clamp(x / 6, 14, 86) + '%';
      prof.classList.add('is-hover');
    }
    function hide() { tip.hidden = true; prof.classList.remove('is-hover'); }
    function fromEvent(e) { var r = prof.getBoundingClientRect(); return ((e.clientX - r.left) / r.width * 600 - 8) / 584 * M; }
    prof.addEventListener('pointermove', function (e) { show(fromEvent(e)); });
    prof.addEventListener('pointerdown', function (e) { show(fromEvent(e)); });
    prof.addEventListener('pointerleave', hide);
    prof.addEventListener('focus', function () { show(curMin); });
    prof.addEventListener('blur', hide);
    prof.addEventListener('keydown', function (e) {
      var n = { ArrowRight: 4, ArrowLeft: -4 }[e.key];
      if (n) { e.preventDefault(); show(curMin + n); }
      if (e.key === 'Escape') hide();
    });
    renders.push(function () { if (!tip.hidden) show(curMin); });
  })();

  /* ---------- ekipa na mapie ---------- */
  (function () {
    var cm = $('[data-crewmap]'); if (!cm) return;
    var P = { you: $('[data-path="you"]', cm), kasia: $('[data-path="kasia"]', cm), marek: $('[data-path="marek"]', cm) };
    var who = {}; $$('[data-who]', cm).forEach(function (w) { who[w.getAttribute('data-who')] = w; });
    var L = {}; for (var k in P) L[k] = P[k].getTotalLength();
    var DUR = { you: 52000, kasia: 34000, marek: 30000 }, OFF = { you: 0.38, kasia: 0.42, marek: 0.4 };
    var black = $('.pm-piste--black', cm), ola = black.getPointAtLength(black.getTotalLength() * 0.62);
    var arrow = $('[data-arrow]', cm), btn = $('[data-ping]'), ghostBtn = $('[data-ghost]');
    var pos = {}, t0 = performance.now(), running = false, pingUntil = 0, saidAt = 0, ghost = false, lastLbl = 0;
    var kLbl = $('.who__lbl', who.kasia), yLbl = $('.who__lbl', who.you);
    function put(name, p) { who[name].style.left = (p.x / 6).toFixed(2) + '%'; who[name].style.top = (p.y / 4.5).toFixed(2) + '%'; }
    put('ola', ola);
    function kasiaLabel(now) {
      if (now < pingUntil && now > saidAt) { kLbl.textContent = t('map_kasia2'); return; }
      var d = Math.hypot(pos.you.x - pos.kasia.x, pos.you.y - pos.kasia.y) * 2.4;
      kLbl.textContent = t('map_kasia_d', { d: Math.max(10, Math.round(d / 10) * 10) });
    }
    function frame(now) {
      for (var k in P) { var f = RM ? OFF[k] : ((now - t0) / DUR[k] + OFF[k]) % 1; pos[k] = P[k].getPointAtLength(L[k] * f); put(k, pos[k]); }
      if (now < pingUntil) {
        arrow.setAttribute('d', 'M' + pos.you.x.toFixed(1) + ' ' + pos.you.y.toFixed(1) + ' L' + pos.kasia.x.toFixed(1) + ' ' + pos.kasia.y.toFixed(1));
        arrow.style.opacity = 1; arrow.style.strokeDashoffset = RM ? 0 : (-(now / 35) % 14);
      } else arrow.style.opacity = 0;
      if (now - lastLbl > 400 || now < pingUntil) { lastLbl = now; kasiaLabel(now); }
      if (running) requestAnimationFrame(frame);
    }
    frame(performance.now());
    watch(cm, function () { if (!running && !RM) { running = true; requestAnimationFrame(frame); } }, function () { running = false; });
    btn.addEventListener('click', function () {
      var now = performance.now(); pingUntil = now + 4200; saidAt = now + 1200;
      who.kasia.classList.remove('is-pinged'); void who.kasia.offsetWidth; who.kasia.classList.add('is-pinged');
      if (!running) { frame(now); setTimeout(function () { frame(performance.now()); }, 1250); setTimeout(function () { frame(performance.now()); }, 4300); }
    });
    function youLabel() { yLbl.textContent = ghost ? t('ghost_on') : t('map_you'); }
    ghostBtn.addEventListener('click', function () {
      ghost = !ghost; ghostBtn.setAttribute('aria-checked', ghost ? 'true' : 'false');
      who.you.classList.toggle('is-ghost', ghost); youLabel();
    });
    renders.push(function () { youLabel(); lastLbl = 0; if (pos.you) kasiaLabel(performance.now()); });
  })();

  /* ---------- zbiórka: przytrzymaj mapę ---------- */
  (function () {
    var mm = $('[data-meetmap]'); if (!mm) return;
    var sec = mm.closest('section'), lines = $('[data-meet-lines]', mm), hold = $('[data-hold]', mm), pin = $('[data-mpoint]', mm), hint = $('[data-meethint]', mm);
    var tEl = $('[data-meet-t]'), sEl = $('[data-meet-s]'), setBtn = $('[data-meetbtn]'), last = $('[data-lastrun]');
    var ppl = $$('[data-m]', mm).map(function (e) { return { k: e.getAttribute('data-m'), el: e, eta: $('.eta', e), x: parseFloat(e.style.left), y: parseFloat(e.style.top) }; });
    var point = null, moving = [], raf = 0, hintKey = 'meet_hint', spots = [[46, 52], [30, 72], [66, 38]], spotI = 0;
    function card() {
      if (!point) { tEl.innerHTML = t('meet_none_t'); sEl.innerHTML = t('meet_none_s'); return; }
      var now = performance.now(), on = 0, maxEta = 0;
      moving.forEach(function (m) { var u = clamp((now - m.t0) / m.dur, 0, 1); if (u < 1) { on++; maxEta = Math.max(maxEta, Math.ceil(m.eta * (1 - u))); } });
      if (!on) { tEl.innerHTML = t('meet_done'); sEl.innerHTML = t('meet_done_s'); }
      else { tEl.innerHTML = t('meet_t', { n: Math.max(1, maxEta) }); sEl.innerHTML = t('meet_s', { a: on, b: ppl.length }); }
    }
    function setHint(k) { hintKey = k; $('span', hint).innerHTML = t(k); }
    function loop(now) {
      var busy = false;
      moving.forEach(function (m) {
        var u = m.dur ? clamp((now - m.t0) / m.dur, 0, 1) : 1, e = RM ? 1 : ease(u), q = 1 - e;
        var x = q * q * m.sx + 2 * q * e * m.cx + e * e * m.ex, y = q * q * m.sy + 2 * q * e * m.cy + e * e * m.ey;
        m.p.x = x; m.p.y = y; m.p.el.style.left = x.toFixed(2) + '%'; m.p.el.style.top = y.toFixed(2) + '%';
        if (m.p.eta) {
          m.p.eta.classList.add('is-on');
          if (u < 1) { m.p.eta.textContent = t('eta_min', { n: Math.max(1, Math.ceil(m.eta * (1 - u))) }); m.p.eta.classList.remove('is-here'); }
          else { m.p.eta.textContent = t('eta_here'); m.p.eta.classList.add('is-here'); }
        }
        m.line.style.opacity = u < 1 ? 0.75 : 0;
        if (u < 1) busy = true;
      });
      card();
      if (busy) raf = requestAnimationFrame(loop); else { raf = 0; setHint('meet_hint2'); hint.classList.remove('is-off'); }
    }
    function setPoint(x, y) {
      point = { x: x, y: y };
      pin.hidden = true; void pin.offsetWidth; pin.hidden = false;
      pin.style.left = x + '%'; pin.style.top = y + '%';
      hint.classList.add('is-off');
      while (lines.firstChild) lines.removeChild(lines.firstChild);
      var now = performance.now();
      moving = ppl.map(function (p, i) {
        var dx = (x - p.x) * 6, dy = (y - p.y) * 4.5, d = Math.hypot(dx, dy), sgn = i % 2 ? 1 : -1;
        var cx = (p.x + x) / 2 + (-dy / 4.5) * 0.18 * sgn, cy = (p.y + y) / 2 + (dx / 6) * 0.18 * sgn;
        var ang = [175, 5, 120, 60][i] * Math.PI / 180, ex = x + Math.cos(ang) * 9, ey = y + Math.sin(ang) * 12;
        var ln = svg('path', { class: 'pm-meetline', d: 'M' + (p.x * 6).toFixed(1) + ' ' + (p.y * 4.5).toFixed(1) + ' Q' + (cx * 6).toFixed(1) + ' ' + (cy * 4.5).toFixed(1) + ' ' + (ex * 6).toFixed(1) + ' ' + (ey * 4.5).toFixed(1) }, lines);
        return { p: p, t0: now, dur: RM ? 0 : 2200 + d * 10, sx: p.x, sy: p.y, cx: cx, cy: cy, ex: ex, ey: ey, eta: Math.max(1, Math.round(d / 45)), line: ln };
      });
      if (!raf) raf = requestAnimationFrame(loop);
    }
    var holdT = 0, start = null;
    function pct(e) { var r = mm.getBoundingClientRect(); return { x: clamp((e.clientX - r.left) / r.width * 100, 4, 96), y: clamp((e.clientY - r.top) / r.height * 100, 6, 92), cx: e.clientX, cy: e.clientY }; }
    function cancel() { clearTimeout(holdT); holdT = 0; hold.classList.remove('is-on'); start = null; }
    mm.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      start = pct(e); hold.style.left = start.x + '%'; hold.style.top = start.y + '%';
      hold.classList.remove('is-on'); void hold.offsetWidth; hold.classList.add('is-on');
      holdT = setTimeout(function () { var s = start; cancel(); if (s) { setPoint(s.x, s.y); if (navigator.vibrate) navigator.vibrate(12); } }, 600);
    });
    mm.addEventListener('pointermove', function (e) { if (start && Math.hypot(e.clientX - start.cx, e.clientY - start.cy) > 10) cancel(); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) { mm.addEventListener(n, function () { if (holdT) cancel(); }); });
    mm.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    setBtn.addEventListener('click', function () { var s = spots[spotI++ % spots.length]; setPoint(s[0], s[1]); });
    once(sec, function () {
      setTimeout(function () { if (last) last.classList.add('is-in'); }, 500);
      setTimeout(function () { if (!point) { setPoint(46, 52); spotI = 1; } }, RM ? 0 : 3200);
    }, 0.4);
    renders.push(function () { card(); setHint(hintKey); });
  })();

  /* ---------- film dnia ---------- */
  (function () {
    var film = $('[data-film]'); if (!film) return;
    var view = $('[data-fview]', film), plane = $('[data-fplane]', film), sv = $('[data-fsvg]', film), hudBox = $('[data-fhud]', film);
    var clk = $('[data-fclock]', film), play = $('[data-fplay]', film), scrub = $('[data-fscrub]', film);
    var defs = svg('defs', {}, sv), cp = svg('clipPath', { id: 'fm-clip' }, defs); svg('rect', { x: 0, y: 0, width: 600, height: 420, rx: 30 }, cp);
    var gC = svg('g', { 'clip-path': 'url(#fm-clip)' }, sv);
    for (var i = 0; i < 9; i++) {
      var d = '', rx = 60 + i * 58, ry = 40 + i * 50;
      for (var a = 0; a <= 48; a++) {
        var an = a / 48 * Math.PI * 2, s = 1 + 0.07 * Math.sin(3 * an + i) + 0.04 * Math.cos(5 * an - i * 0.7);
        d += (a ? 'L' : 'M') + (300 + Math.cos(an) * rx * s).toFixed(1) + ' ' + (40 + Math.sin(an) * ry * s).toFixed(1);
      }
      svg('path', { class: 'fm-contour', d: d + 'Z' }, gC);
    }
    var LIFT = { 1: [[160, 395], [250, 60]], 2: [[450, 395], [350, 60]] };
    var RUN = { 1: 'C 200 140, 140 200, 150 280 S 110 370, 120 395', 2: 'C 280 150, 230 230, 290 300 S 300 370, 300 395', 3: 'C 330 140, 420 210, 400 290 S 470 370, 470 395', 4: 'C 420 110, 520 180, 520 260 S 560 350, 560 390' };
    var RS = { 1: [250, 60], 2: [250, 60], 3: [350, 60], 4: [350, 60] }, RE = { 1: [120, 395], 2: [300, 395], 3: [470, 395], 4: [560, 390] };
    [1, 2, 3, 4].forEach(function (n) { svg('path', { class: 'fm-piste', d: 'M' + RS[n] + ' ' + RUN[n] }, sv); });
    [1, 2].forEach(function (n) { svg('path', { class: 'fm-lift', d: 'M' + LIFT[n][0] + ' L' + LIFT[n][1] }, sv); });
    var PEOPLE = [
      { k: 'you', c: '#f596aa', start: [160, 395], seq: ['L1', 'R1', 'L1', 'R2', 'L2', 'R3', 'L2', 'R4'], w: [0, 1], peaks: [58, 66, 61, 68] },
      { k: 'kasia', name: 'Kasia', c: '#e3a21a', start: [450, 395], seq: ['L2', 'R4', 'L2', 'R3', 'L2', 'R4', 'L2', 'R3'], w: [0.035, 0.9], peaks: [64, 71, 66, 69] },
      { k: 'marek', name: 'Marek', c: '#4fc3d4', start: [160, 395], seq: ['L1', 'R2', 'L1', 'R1', 'L1', 'R2', 'L1', 'R1'], w: [0.1, 1], peaks: [55, 60, 64, 57] },
      { k: 'ola', name: 'Ola', c: '#a58cf0', start: [450, 395], seq: ['L2', 'R3', 'L2', 'R4', 'L2', 'R3'], w: [0.16, 0.95], peaks: [49, 54, 59] }
    ];
    var WGT = { lift: 1.5, run: 1, trav: 1.4 }, SHIFT = { you: -4.5, kasia: -1.5, marek: 1.5, ola: 4.5 };
    function same(a, b) { return Math.abs(a[0] - b[0]) < 1 && Math.abs(a[1] - b[1]) < 1; }
    PEOPLE.forEach(function (p) {
      var segs = [], at = p.start, r = 0;
      p.seq.forEach(function (tok) {
        var kind = tok[0], n = +tok[1], s0 = kind === 'L' ? LIFT[n][0] : RS[n];
        if (!same(at, s0)) { segs.push({ type: 'trav', d: 'L' + s0, from: at }); at = s0; }
        if (kind === 'L') { segs.push({ type: 'lift', d: 'L' + LIFT[n][1], from: at }); at = LIFT[n][1]; }
        else { segs.push({ type: 'run', d: RUN[n], from: at, peak: p.peaks[r++ % p.peaks.length] }); at = RE[n]; }
      });
      var tmp = svg('path', {}, sv), cum = 0, wcum = 0;
      segs.forEach(function (s) { tmp.setAttribute('d', 'M' + s.from + ' ' + s.d); s.len = tmp.getTotalLength(); s.c0 = cum; cum += s.len; s.w0 = wcum; wcum += s.len * WGT[s.type]; });
      tmp.remove();
      p.segs = segs; p.W = wcum;
      var grp = svg('g', { transform: 'translate(' + SHIFT[p.k] + ' 0)' }, sv);
      p.path = svg('path', { class: 'fm-track', d: 'M' + p.start + ' ' + segs.map(function (s) { return s.d; }).join(' '), stroke: p.c }, grp);
      p.L = p.path.getTotalLength(); p.path.style.strokeDasharray = p.L; p.path.style.strokeDashoffset = p.L;
      p.head = svg('circle', { class: 'fm-head', r: 7, fill: p.c, cx: p.start[0], cy: p.start[1] }, grp);
      p.hud = D.createElement('span'); p.hud.className = 'hud'; p.hud.innerHTML = '<i style="color:' + p.c + '"></i><span></span> <b class="num"></b>';
      hudBox.appendChild(p.hud);
    });
    var tDay = RM ? 1 : 0, playing = false, user = false, last = 0, holdUntil = 0, DUR = 16000;
    function render() {
      var vr = view.getBoundingClientRect(), best = null;
      plane.style.setProperty('--rz', (RM ? -4 : (-16 + 26 * tDay)).toFixed(2) + 'deg');
      PEOPLE.forEach(function (p) {
        var q = clamp((tDay - p.w[0]) / (p.w[1] - p.w[0]), 0, 1), wpos = q * p.W, s = p.segs[0];
        for (var i = 0; i < p.segs.length; i++) { if (wpos >= p.segs[i].w0) s = p.segs[i]; }
        var f = clamp((wpos - s.w0) / (s.len * WGT[s.type]), 0, 1), lp = s.c0 + f * s.len;
        p.path.style.strokeDashoffset = (p.L - lp).toFixed(1);
        var pt = p.path.getPointAtLength(lp); p.head.setAttribute('cx', pt.x.toFixed(1)); p.head.setAttribute('cy', pt.y.toFixed(1));
        p.v = q >= 1 || q <= 0 ? 0 : s.type === 'run' ? Math.round(12 + (s.peak - 12) * Math.pow(Math.sin(Math.PI * f), 0.6)) : s.type === 'lift' ? 18 : 9;
        $('span', p.hud).textContent = p.name || t('rk_you').replace(/ /g, ' ');
        $('b', p.hud).textContent = p.v ? p.v + ' km/h' : '';
        var r = p.head.getBoundingClientRect();
        p.hud.style.transform = 'translate(' + (r.left + r.width / 2 - vr.left - p.hud.offsetWidth / 2).toFixed(0) + 'px,' + (r.top - vr.top - 30).toFixed(0) + 'px)';
        if (!best || p.v > best.v) best = p;
      });
      PEOPLE.forEach(function (p) { p.hud.classList.toggle('is-lead', p === best && p.v > 30); });
      clk.textContent = hhmm(9 * 60 + 420 * tDay);
      scrub.value = Math.round(tDay * 1000); scrub.style.setProperty('--p', (tDay * 100).toFixed(1) + '%');
    }
    function setBtn() {
      $('use', play).setAttribute('href', playing ? '#i-pause' : '#i-play');
      play.setAttribute('aria-pressed', playing ? 'true' : 'false');
      $('.sr', play).textContent = t(playing ? 'film_pause' : 'film_play');
    }
    function step(now) {
      if (!playing) return;
      var dt = Math.min(64, now - (last || now)); last = now;
      if (now < holdUntil) { requestAnimationFrame(step); return; }
      if (tDay >= 1) { tDay = 0; }
      tDay = Math.min(1, tDay + dt / DUR);
      if (tDay >= 1) holdUntil = now + 1600;
      render(); requestAnimationFrame(step);
    }
    function start() { if (playing) return; playing = true; last = 0; setBtn(); requestAnimationFrame(step); }
    function stop() { playing = false; setBtn(); }
    play.addEventListener('click', function () { user = true; if (playing) stop(); else { if (tDay >= 1) tDay = 0; start(); } });
    scrub.addEventListener('input', function () { user = true; stop(); tDay = scrub.value / 1000; render(); });
    render(); setBtn();
    watch(view, function () { if (!user && !RM) start(); render(); }, function () { if (!user) stop(); }, 0.45);
    addEventListener('resize', function () { render(); });
    renders.push(function () { setBtn(); render(); });
  })();

  /* ---------- pieczątka, ranking, relacje ---------- */
  once($('[data-stamp]'), function () { $('[data-stamp]').classList.add('is-in'); }, 0.6);
  once($('[data-stories]'), function () { $('[data-stories]').classList.add('is-in'); }, 0.5);
  (function () {
    var list = $('[data-rklist]'); if (!list) return;
    var RK = {
      crew: [[1, 'Kasia', 'yamabuki', 'hoshi', 71], [2, '@', 'you', '', 68], [3, 'Marek', 'asagi', 'yama', 64], [4, 'Ola', 'fuji', 'tsuki', 59]],
      resort: [[1, 'Tomek', 'akane', 'hi', 84], [2, 'Ania', 'tokiwa', 'matsu', 79], [3, 'Bartek', 'sumi', 'nami', 77], 0, [17, '@', 'you', '', 68]],
      pl: [[1, 'Michał', 'ai', 'yuki', 96], [2, 'Zuza', 'fuji', 'hishi', 93], [3, 'Paweł', 'asagi', 'mitsu', 91], 0, [412, '@', 'you', '', 68]]
    };
    var keys = ['crew', 'resort', 'pl'], cur = 'crew';
    function render(anim) {
      list.innerHTML = RK[cur].map(function (r, i) {
        if (!r) return '<li class="kz-rank__gap" aria-hidden="true"></li>';
        var you = r[1] === '@';
        return '<li class="kz-rank' + (you ? ' kz-rank--you' : '') + (anim && !RM ? ' is-new' : '') + '" style="--i:' + i + '"><span class="kz-rank__pos">' + r[0] + '</span><span class="av av--' + r[2] + ' av--28">' + (r[3] ? '<svg><use href="#e-' + r[3] + '"/></svg>' : '') + '</span><span class="kz-rank__name">' + (you ? t('rk_you') : r[1]) + '</span><span class="kz-rank__value">' + r[4] + '<small>km/h</small></span></li>';
      }).join('');
    }
    tabs($('[data-rktabs]'), function (i) { cur = keys[i]; render(true); });
    renders.push(function () { render(false); });
  })();

  /* ---------- zima i lato ---------- */
  (function () {
    var world = $('[data-world]'); if (!world) return;
    var sv = $('[data-wsvg]', world), thumb = $('[data-wthumb]', world), edge = $('[data-wedge]', world);
    var tagS = $('.world__tag--s', world), tagW = $('.world__tag--w', world), sports = $$('[data-sport]');
    var PAL = {
      w: { sky: ['#97AEF0', '#E6ECFC'], far: '#C6D3F4', mid: '#E4EAFB', near: '#FFFFFB', tree: '#8FA3D8', sun: '#FFF4DA', track: '#2347D8' },
      s: { sky: ['#B9E0CB', '#F7E9BC'], far: '#86B894', mid: '#4F9468', near: '#2E6E47', tree: '#1D5535', sun: '#FFD978', track: '#C9935B' }
    };
    var FAR = [[-80, 250], [0, 244], [144, 151], [264, 218], [432, 67], [600, 193], [756, 101], [936, 227], [1080, 134], [1200, 190], [1290, 230]];
    var MID = [[-80, 310], [0, 302], [216, 210], [384, 277], [576, 175], [744, 269], [936, 193], [1200, 286], [1290, 300]];
    var NEAR = [[-80, 365], [0, 361], [300, 311], [600, 361], [900, 302], [1200, 353], [1290, 360]];
    function poly(pts) { return 'M' + pts.map(function (p) { return p[0] + ' ' + p[1]; }).join(' L') + ' L1290 430 L-80 430 Z'; }
    function yOn(pts, x) { for (var i = 0; i < pts.length - 1; i++) { var a = pts[i], b = pts[i + 1]; if (x >= a[0] && x <= b[0]) return lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0])); } return 400; }
    function trees(pts, xs, size, c, snow) {
      return xs.map(function (x, i) {
        var y = yOn(pts, x) + 6, h = size * (0.8 + (i % 3) * 0.15), w = h * 0.42;
        var g = '<path d="M' + x + ' ' + (y - h) + ' L' + (x + w) + ' ' + y + ' L' + (x - w) + ' ' + y + ' Z" fill="' + c + '"/>';
        if (snow) g += '<path d="M' + x + ' ' + (y - h) + ' L' + (x + w * 0.38) + ' ' + (y - h * 0.62) + ' L' + (x - w * 0.38) + ' ' + (y - h * 0.62) + ' Z" fill="#FFFFFF"/>';
        return g;
      }).join('');
    }
    var CAPS = [[144, 151], [432, 67], [756, 101], [1080, 134]].map(function (p) { var x = p[0], y = p[1]; return 'M' + x + ' ' + y + ' L' + (x - 34) + ' ' + (y + 40) + ' L' + (x - 14) + ' ' + (y + 30) + ' L' + x + ' ' + (y + 44) + ' L' + (x + 14) + ' ' + (y + 31) + ' L' + (x + 36) + ' ' + (y + 42) + ' Z'; }).join(' ');
    var SKI = ['M576 182 C 540 215, 612 238, 566 268 S 520 300, 548 330 S 590 356, 560 384', 'M584 184 C 622 214, 560 242, 604 270 S 650 302, 616 332'];
    var TRAIL = 'M576 182 C 520 198, 640 222, 592 246 S 500 270, 556 292 S 632 318, 566 340 S 520 368, 560 392';
    var LIFTD = 'M770 380 L590 182';
    function season(id, p, clip) {
      var w = id === 'w', o = '<g' + (clip ? ' clip-path="url(#ws-clip)"' : '') + '>';
      o += '<rect x="-100" y="0" width="1400" height="440" fill="url(#ws-sky-' + id + ')"/>';
      o += '<circle class="ws-sun" r="' + (w ? 26 : 34) + '" fill="' + p.sun + '"/>';
      o += '<g data-l="far"><path d="' + poly(FAR) + '" fill="' + p.far + '"/>' + (w ? '<path d="' + CAPS + '" fill="#FFFFFF"/>' : '') + '</g>';
      o += '<g data-l="mid"><path d="' + poly(MID) + '" fill="' + p.mid + '"/>' + trees(MID, [250, 300, 340, 820, 870, 1010, 1060], 26, p.tree, w);
      o += w ? SKI.map(function (d) { return '<path d="' + d + '" fill="none" stroke="' + p.track + '" stroke-width="3" stroke-linecap="round" opacity="0.75"/>'; }).join('')
             : '<path d="' + TRAIL + '" fill="none" stroke="' + p.track + '" stroke-width="5" stroke-linecap="round"/>';
      o += '<circle r="6" fill="#F596AA" stroke="#FFFFFB" stroke-width="2.5"' + (RM ? ' cx="566" cy="268"' : '') + '>' + (RM ? '' : '<animateMotion dur="' + (w ? 6 : 8) + 's" repeatCount="indefinite" path="' + (w ? SKI[0] : TRAIL) + '"/>') + '</circle></g>';
      o += '<g data-l="near"><path d="' + poly(NEAR) + '" fill="' + p.near + '"/>' + trees(NEAR, [40, 110, 190, 470, 530, 690, 750, 1000, 1070, 1140], 46, p.tree, w) + '</g>';
      if (w && !RM) { var f = ''; for (var i = 0; i < 30; i++) { var x = (i * 397) % 1200, r = 1.4 + (i % 4) * 0.5, du = 7 + (i % 5) * 1.6; f += '<circle class="ws-flake" cx="' + x + '" cy="0" r="' + r + '" style="animation-duration:' + du + 's;animation-delay:-' + ((i * 1.7) % du).toFixed(1) + 's"/>'; } o += f; }
      return o + '</g>';
    }
    var defs = '<defs><clipPath id="ws-clip"><rect x="-100" y="-10" width="0" height="460"/></clipPath>' +
      ['w', 's'].map(function (id) { return '<linearGradient id="ws-sky-' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + PAL[id].sky[0] + '"/><stop offset="1" stop-color="' + PAL[id].sky[1] + '"/></linearGradient>'; }).join('') + '</defs>';
    var chairs = '<path d="' + LIFTD + '" stroke="#3A4A7A" stroke-width="2" fill="none"/>';
    if (!RM) for (var c = 0; c < 4; c++) chairs += '<g><path d="M0 0 V9 M-5 9 H5 V14 H-5 Z" stroke="#3A4A7A" stroke-width="2" fill="#3A4A7A"/><animateMotion dur="12s" repeatCount="indefinite" begin="-' + c * 3 + 's" path="' + LIFTD + '"/></g>';
    sv.innerHTML = defs + season('w', PAL.w, false) + season('s', PAL.s, true) + chairs;
    var clipR = $('#ws-clip rect', sv), suns = $$('.ws-sun', sv), layers = $$('[data-l]', sv);
    var v = 0, target = 0, raf = 0, drag = null, touched = false, lastSide = 0;
    function setV(nv) {
      v = clamp(nv, 0, 1);
      var W = world.clientWidth, Hh = world.clientHeight, s = Math.max(W / 1200, Hh / 420), vw = W / s, x0 = (1200 - vw) / 2;
      clipR.setAttribute('width', (x0 + 100 + v * vw).toFixed(1));
      var px = v * W;
      edge.style.setProperty('--wx', px.toFixed(1) + 'px'); edge.style.opacity = v > 0.002 && v < 0.998 ? 1 : 0;
      thumb.style.setProperty('--tx', clamp(px, 24, W - 24).toFixed(1) + 'px');
      var sx = lerp(330, 870, v), sy = lerp(250, 92, v) - Math.sin(Math.PI * v) * 60;
      suns.forEach(function (c) { c.setAttribute('cx', sx.toFixed(1)); c.setAttribute('cy', sy.toFixed(1)); });
      layers.forEach(function (g) { var k = { far: 18, mid: 36, near: 64 }[g.getAttribute('data-l')]; g.setAttribute('transform', 'translate(' + (-v * k).toFixed(1) + ' 0)'); });
      tagS.style.opacity = v > 0.1 ? 1 : 0; tagW.style.opacity = v < 0.9 ? 1 : 0;
      var side = v >= 0.5 ? 1 : 0;
      thumb.setAttribute('aria-valuenow', Math.round(v * 100));
      if (side !== lastSide || !thumb.getAttribute('aria-valuetext')) aria(side);
      lastSide = side;
      sports.forEach(function (s) { s.classList.toggle('is-off', (s.getAttribute('data-sport') === 's') !== !!side); });
    }
    function aria(side) { thumb.setAttribute('aria-valuetext', t(side ? 'season_s' : 'season_w')); }
    function go(to) {
      target = to;
      if (RM) { setV(to); return; }
      if (raf) return;
      var lt = performance.now();
      (function f(now) {
        var dt = now - lt; lt = now;
        var nv = v + (target - v) * (1 - Math.exp(-dt / 120));
        if (Math.abs(target - nv) < 0.002) { setV(target); raf = 0; return; }
        setV(nv); raf = requestAnimationFrame(f);
      })(lt);
    }
    function fx(e) { var r = world.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1); }
    world.addEventListener('pointerdown', function (e) {
      if (e.button) return; touched = true;
      drag = { x: e.clientX, t: performance.now(), moved: false, v0: v, lx: e.clientX, lt: performance.now(), vel: 0 };
      try { world.setPointerCapture(e.pointerId); } catch (er) {}
    });
    world.addEventListener('pointermove', function (e) {
      if (!drag) return;
      if (!drag.moved && Math.abs(e.clientX - drag.x) > 6) { drag.moved = true; world.classList.add('is-drag'); cancelAnimationFrame(raf); raf = 0; }
      if (drag.moved) {
        var now = performance.now(), W = world.clientWidth;
        drag.vel = 0.7 * drag.vel + 0.3 * ((e.clientX - drag.lx) / W) / Math.max(1, now - drag.lt) * 1000;
        drag.lx = e.clientX; drag.lt = now; setV(fx(e));
      }
    });
    function end() {
      if (!drag) return;
      var d = drag; drag = null; world.classList.remove('is-drag');
      if (!d.moved) { go(target > 0.5 ? 0 : 1); return; }
      var to = Math.abs(d.vel) > 0.9 ? (d.vel > 0 ? 1 : 0) : (v > 0.5 ? 1 : 0);
      go(to); if (navigator.vibrate) navigator.vibrate(8);
    }
    world.addEventListener('pointerup', end); world.addEventListener('pointercancel', end);
    thumb.addEventListener('keydown', function (e) {
      var k = e.key;
      if (k === 'ArrowRight' || k === 'ArrowUp' || k === 'End' || k === 'PageUp') { e.preventDefault(); touched = true; go(1); }
      if (k === 'ArrowLeft' || k === 'ArrowDown' || k === 'Home' || k === 'PageDown') { e.preventDefault(); touched = true; go(0); }
      if (k === 'Enter' || k === ' ') { e.preventDefault(); touched = true; go(target > 0.5 ? 0 : 1); }
    });
    setV(0);
    addEventListener('resize', function () { setV(v); });
    once(world, function () {
      if (RM) return;
      setTimeout(function () {
        if (touched) return;
        var t0 = performance.now();
        (function f(now) {
          if (touched) return;
          var k = clamp((now - t0) / 1900, 0, 1); setV(Math.sin(Math.PI * k) * 0.36);
          if (k < 1) requestAnimationFrame(f);
        })(t0);
      }, 400);
    }, 0.6);
    renders.push(function () { aria(v >= 0.5 ? 1 : 0); });
  })();

  /* ---------- obóz ---------- */
  (function () {
    var ul = $('[data-kids]'); if (!ul) return;
    var KIDS = [
      [['Zosia', 'akane', 'hoshi', 'stop', 71, 1], ['Antek', 'tokiwa', 'matsu', 'run', 81], ['Lena', 'fuji', 'tsuki', 'lift', 54], ['Igor', 'asagi', 'nami', 'run', 23], ['Maja', 'yamabuki', 'hishi', 'lift', 77]],
      [['Kuba', 'ai', 'yama', 'run', 66], ['Natalia', 'akane', 'en', 'lift', 92], ['Olek', 'sumi', 'mitsu', 'hut', 38], ['Wiktor', 'tokiwa', 'hi', 'run', 15]],
      [['Hania', 'yamabuki', 'yuki', 'lift', 70], ['Staś', 'fuji', 'hoshi', 'run', 88], ['Ida', 'asagi', 'hishi', 'run', 47], ['Tymek', 'ai', 'matsu', 'lift', 59]]
    ];
    var g = 0, seen = false, alarm = $('[data-calarm]'), pres = $('[data-cpres]');
    function render(anim) {
      var ks = KIDS[g];
      pres.textContent = t('camp_pres', { a: ks.length, b: ks.length });
      ul.innerHTML = ks.map(function (k, i) {
        var st = k[3] === 'stop' ? t('k_stop', { n: 6 }) : t('k_' + k[3]);
        return '<li class="kid' + (k[5] ? ' is-alarm' : '') + (anim && !RM ? ' is-new' : '') + '" style="--i:' + i + '"><span class="av av--' + k[1] + '"><svg><use href="#e-' + k[2] + '"/></svg></span><span><span class="kid__name">' + k[0] + '</span><span class="kid__st">' + st + '</span></span><span class="kid__bat' + (k[4] < 25 ? ' is-low' : '') + '"><svg aria-hidden="true"><use href="#i-bateria"/></svg>' + k[4] + '%</span></li>';
      }).join('');
      alarm.classList.toggle('is-on', seen && g === 0);
    }
    tabs($('[data-ctabs]'), function (i) { g = i; render(true); });
    render(false);
    once(ul, function () { setTimeout(function () { seen = true; if (g === 0) alarm.classList.add('is-on'); }, RM ? 0 : 1300); }, 0.5);
    renders.push(function () { render(false); });
  })();


  /* ---------- góra: nagłówek słowo po słowie ---------- */
  function split(h) {
    var words = h.textContent.trim().split(/ +/);
    h.innerHTML = words.map(function (w, i) { return '<span class="w"><span style="--i:' + i + '">' + w.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</span></span>'; }).join(' ');
  }
  renders.push(function () { $$('[data-split]').forEach(split); });

  /* ---------- góra: żywy ekran mapy z apki ---------- */
  var deckStart = function () {};
  (function () {
    var ph = $('[data-phone]'); if (!ph) return;
    var inn = $('.phone__in', ph), scr = $('[data-scr]', ph);
    function fit() { inn.style.setProperty('--ps', (ph.clientWidth / 410).toFixed(4)); }
    fit(); addEventListener('resize', fit);
    var P = {}; $$('[data-mp]', scr).forEach(function (p) { P[p.getAttribute('data-mp')] = p; });
    var L = {}; for (var k in P) L[k] = P[k].getTotalLength();
    var who = {}; $$('[data-pa]', scr).forEach(function (e) { who[e.getAttribute('data-pa')] = e; });
    var trackG = $('[data-mtrack]', scr), arrow = $('[data-marrow]', scr), pin = $('[data-mpin]', scr), curtain = $('[data-curtain]', scr);
    var isl = $('[data-isl]', scr), islT = $('[data-islt]', scr), islS = $('[data-isls]', scr), islUse = $('[data-islic] use', scr);
    var kLbl = $('[data-pkasia]', scr), elSpeed = $('[data-pspeed]', scr), elDown = $('[data-pdown]', scr), elRuns = $('[data-pruns]', scr);
    var elIslSpeed = $('[data-islspeed]', scr), elIslTime = $('[data-isltime]', scr), elStart = $('[data-pstart]', scr);
    function put(name, x, y) { who[name].style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)'; }
    put('ola', 304, 604); put('ride', 300, 262);
    // twoja trasa: odcinki w kolorach prędkości
    var N = 180, segs = [], spd = [];
    var dark = H.dataset.theme === 'dark', C = dark ? [[91, 116, 214], [148, 168, 255], [245, 150, 170]] : [[150, 172, 245], [35, 71, 216], [245, 150, 170]];
    function col(v) { var q = Math.pow(clamp((v - 20) / 44, 0, 1), 1.3), a, b, f; if (q < 0.5) { a = C[0]; b = C[1]; f = q / 0.5; } else { a = C[1]; b = C[2]; f = (q - 0.5) / 0.5; } return 'rgb(' + [0, 1, 2].map(function (z) { return Math.round(lerp(a[z], b[z], f)); }).join(',') + ')'; }
    var prev = P.you.getPointAtLength(0);
    for (var n = 1; n <= N; n++) {
      var pt = P.you.getPointAtLength(L.you * n / N), v = 22 + 44 * Math.pow(Math.sin(Math.PI * (n / N) * 3.1 + 0.5), 2);
      spd.push(v);
      var sg = svg('path', { class: 'm-tr', d: 'M' + prev.x.toFixed(1) + ' ' + prev.y.toFixed(1) + ' L' + pt.x.toFixed(1) + ' ' + pt.y.toFixed(1), stroke: col(v) }, trackG);
      sg.style.display = 'none'; segs.push(sg); prev = pt;
    }
    var DUR = { you: 46000, kasia: 34000, marek: 30000, tomek: 40000 }, OFF = { you: 0.06, kasia: 0.36, marek: 0.22, tomek: 0.58 };
    var clock = 0, last = 0, running = false, started = false, vis = true, shown = 0, lastF = 0, runs = 9, down = 1840, t0 = Date.now() - 4328000;
    var bike = false, CYCLE = 24000, fired = {}, pingUntil = 0, replyAt = 0, lastLbl = 0, pos = {};
    var EV = [[1500, 'n1', 'i-ekipa'], [6000, 'n2', 'i-gdzie'], [10500, 'n3', 'i-zbiorka'], [15000, 'swap'], [17200, 'hc4', 'e-hoshi'], [21000, 'swap'], [23800, 'reset']];
    function note(key, icon) {
      islT.textContent = t(key + '_t').replace(/ /g, ' '); islS.textContent = t(key + '_s').replace(/ /g, ' ');
      islUse.setAttribute('href', '#' + icon); isl.classList.add('is-x');
      setTimeout(function () { isl.classList.remove('is-x'); }, 2900);
    }
    function swap() {
      var to = !bike;
      curtain.classList.remove('is-run', 'to-ski', 'to-bike'); void curtain.offsetWidth;
      curtain.classList.add(to ? 'to-bike' : 'to-ski', 'is-run');
      setTimeout(function () { bike = to; scr.setAttribute('data-mode', bike ? 'bike' : 'ski'); }, 640);
      setTimeout(function () { curtain.classList.remove('is-run'); }, 1350);
    }
    function fire(e) {
      if (e[1] === 'swap') swap();
      else if (e[1] === 'reset') { pin.classList.remove('is-on'); }
      else {
        note(e[1], e[2]);
        if (e[1] === 'n2') { pingUntil = clock + 4200; replyAt = clock + 1400; who.kasia.classList.remove('is-ping'); void who.kasia.offsetWidth; who.kasia.classList.add('is-ping'); }
        if (e[1] === 'n3') { pin.classList.remove('is-on'); void pin.offsetWidth; pin.classList.add('is-on'); }
      }
    }
    function stats() {
      var s = Math.floor((Date.now() - t0) / 1000), hm = Math.floor(s / 3600) + ':' + pad(Math.floor(s % 3600 / 60));
      elIslTime.textContent = hm; elStart.textContent = hm;
    }
    function frame(now) {
      var dt = last ? Math.min(64, now - last) : 16; last = now;
      if (running) clock += dt;
      var c = clock;
      for (var k in DUR) {
        var f = RM ? 0.45 : ((c / DUR[k]) + OFF[k]) % 1, p = P[k].getPointAtLength(L[k] * f); pos[k] = p; put(k, p.x, p.y);
        if (k === 'you') {
          if (f < lastF) { runs++; elRuns.textContent = runs; segs.forEach(function (s) { s.style.display = 'none'; }); shown = 0; }
          lastF = f;
          var idx = Math.min(N - 1, Math.floor(f * N));
          while (shown <= idx) { segs[shown].style.display = ''; shown++; }
          var v = spd[idx] * (bike ? 0.62 : 1);
          down += v / 18 * dt / 1000 * (running ? 1 : 0);
          var vs = String(Math.round(v)); if (elSpeed.textContent !== vs) { elSpeed.textContent = vs; elIslSpeed.textContent = vs; }
          var ds = String(Math.round(down)); if (elDown.textContent !== ds) elDown.textContent = ds;
        }
      }
      if (c < pingUntil) {
        arrow.setAttribute('d', 'M' + pos.you.x.toFixed(1) + ' ' + pos.you.y.toFixed(1) + ' L' + pos.kasia.x.toFixed(1) + ' ' + pos.kasia.y.toFixed(1));
        arrow.style.opacity = 1; arrow.style.strokeDashoffset = (-(now / 35) % 14);
      } else arrow.style.opacity = 0;
      if (now - lastLbl > 500) {
        lastLbl = now;
        if (c < pingUntil && c > replyAt) kLbl.textContent = t('map_kasia2');
        else kLbl.textContent = t('map_kasia_d', { d: Math.max(10, Math.round(Math.hypot(pos.you.x - pos.kasia.x, pos.you.y - pos.kasia.y) * 2.2 / 10) * 10) });
      }
      if (running) {
        var cyc = c % CYCLE, round = Math.floor(c / CYCLE);
        EV.forEach(function (e, n) { var id = round + ':' + n; if (cyc >= e[0] && !fired[id]) { fired[id] = 1; fire(e); } });
        requestAnimationFrame(frame);
      }
    }
    function sync() {
      var go = started && vis && !D.hidden && !RM;
      if (go && !running) { running = true; last = 0; requestAnimationFrame(frame); }
      if (!go) running = false;
    }
    frame(performance.now()); stats(); setInterval(stats, 1000);
    watch(ph, function () { vis = true; sync(); }, function () { vis = false; sync(); }, 0.1);
    D.addEventListener('visibilitychange', sync);
    deckStart = function () { started = true; sync(); };
    renders.push(function () { lastLbl = 0; if (!running) frame(performance.now()); });
  })();

  /* ---------- intro: wiatr składa się w znak Kaze, logo leci do nagłówka ---------- */
  (function () {
    var ov = $('[data-intro]');
    function heroIn() { if (band) band.classList.add('is-in'); deckStart(); }
    if (!H.classList.contains('intro') || !ov) { heroIn(); return; }
    try { sessionStorage.setItem('kaze-intro', '1'); } catch (e) {}
    var logo = $('[data-introlo]', ov), done = false, prev = D.body.style.overflow;
    D.body.style.overflow = 'hidden';
    var timer = setTimeout(exit, 2300);
    function exit() {
      if (done) return; done = true; clearTimeout(timer);
      update();
      var target = $$('.top__logo').filter(function (im) { return im.offsetWidth > 0; })[0];
      var r1 = $('svg', logo).getBoundingClientRect(), r2 = target ? target.getBoundingClientRect() : null;
      if (r2 && r2.width && r1.width) {
        logo.style.transition = 'transform 780ms cubic-bezier(0.65, 0, 0.25, 1)';
        logo.style.transform = 'translate(' + (r2.left - r1.left).toFixed(1) + 'px,' + (r2.top - r1.top).toFixed(1) + 'px) scale(' + (r2.width / r1.width).toFixed(4) + ')';
      }
      ov.classList.add('is-out');
      setTimeout(heroIn, 120);
      setTimeout(function () { H.classList.remove('intro'); D.body.style.overflow = prev; }, 820);
    }
    ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(function (ev) { addEventListener(ev, function () { exit(); }, { once: true, passive: true }); });
  })();

  /* ---------- start języka ---------- */
  var startLang = 'pl';
  try { startLang = localStorage.getItem('kaze-lang') || ''; } catch (e) { startLang = ''; }
  if (!startLang) { var nl = (navigator.language || 'pl').slice(0, 2).toLowerCase(); startLang = T[nl] ? nl : nl === 'cz' ? 'cs' : 'pl'; }
  apply(startLang);
  measure();
  if (D.fonts && D.fonts.ready) D.fonts.ready.then(measure);

  /* ---------- licznik miejsc i zapis ---------- */
  var API = /kazeapp\.pl$/.test(location.hostname) ? 'https://bragoholding.pl/kaze-api/' : '/api/';
  fetch(API + 'licznik.php', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; })
    .then(function (j) { if (j && typeof j.left === 'number') setLeft(j.left); }).catch(function () {});
  var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  $$('[data-join]').forEach(function (f) {
    var input = $('input[type="email"]', f), btn = $('button[type="submit"]', f), box = $('input[name="zgoda"]', f), msg = $('.join__msg', f);
    function say(kind, text) { msg.setAttribute('data-kind', kind); msg.textContent = text; }
    input.addEventListener('input', function () { input.removeAttribute('aria-invalid'); if (msg.getAttribute('data-kind') === 'error') say('', ''); });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = input.value.trim();
      if (!EMAIL.test(v)) { input.setAttribute('aria-invalid', 'true'); say('error', t('m_invalid')); input.focus(); return; }
      if (!box.checked) { say('error', t('m_consent')); box.focus(); return; }
      var label = btn.innerHTML; btn.disabled = true; btn.textContent = t('m_load');
      var fd = new FormData(f); fd.set('email', v); fd.set('lang', lang);
      fetch(API + 'zapis.php', { method: 'POST', body: fd }).then(function (r) { return r.json(); }).then(function (j) {
        if (j && j.ok) {
          say('ok', j.free ? t('m_ok', { n: j.spot }) : t('m_full'));
          if (typeof j.left === 'number') setLeft(j.left);
          input.value = ''; box.checked = false;
        } else if (j && j.error === 'dup') { say('error', t('m_dup')); }
        else if (j && j.error === 'invalid') { input.setAttribute('aria-invalid', 'true'); say('error', t('m_invalid')); }
        else { say('error', t('m_net')); }
      }).catch(function () { say('error', t('m_net')); }).then(function () { btn.disabled = false; btn.innerHTML = label; });
    });
  });

  /* ---------- znak K na końcu: ślady ekipy schodzą się w punkt zbiórki ---------- */
  (function () {
    var hero = $('[data-hero]');
    if (!hero || RM || !$('path', hero).getTotalLength) return;
    var tracks = $$('.hm-track', hero), crew = $$('.hm-crew', hero), replay = $('[data-replay]', hero);
    var lens = tracks.map(function (p) { return p.getTotalLength(); });
    var DUR = 2100, STAG = [0, 160, 320, 480];
    function play() {
      replay.hidden = true;
      hero.classList.remove('is-done', 'is-met');
      tracks.forEach(function (p, i) { p.style.strokeDasharray = lens[i]; p.style.strokeDashoffset = lens[i]; });
      var t0 = null;
      function frame(ts) {
        if (t0 === null) t0 = ts;
        var all = true;
        tracks.forEach(function (p, i) {
          var x = clamp((ts - t0 - STAG[i]) / DUR, 0, 1); if (x < 1) all = false;
          var L = lens[i] * ease(x), pt = p.getPointAtLength(L);
          p.style.strokeDashoffset = lens[i] - L;
          crew[i].setAttribute('cx', pt.x); crew[i].setAttribute('cy', pt.y);
        });
        if (!all) { requestAnimationFrame(frame); return; }
        setTimeout(function () { hero.classList.add('is-met'); }, 120);
        setTimeout(function () { hero.classList.add('is-done'); replay.hidden = false; }, 420);
      }
      requestAnimationFrame(frame);
    }
    replay.addEventListener('click', play);
    once(hero, function () { setTimeout(play, 200); }, 0.5);
  })();
})();
