/* Kaze, kazeapp.pl: języki, animacja w hero, licznik miejsc, zapis na listę. */
(function () {
  'use strict';
  var LAUNCH = Date.UTC(2027, 0, 18);
  var T = {
    en: {
      _title: 'Kaze: your whole crew on one map',
      hero_h1: 'Your whole crew on one map.',
      hero_lead: 'Kaze records your runs and shows where the rest of the crew is.',
      hero_alt: 'Four friends’ tracks meet at the meeting point and form the Kaze mark.',
      join_label: 'Your email', join_ph: 'you@email.com', join_btn: 'Save my spot',
      join_consent: 'I agree to receive emails about the Kaze launch. <a href="/prywatnosc.html">Privacy policy</a>',
      seats: 'Free Premium spots left: <b class="num" data-left>500</b> of 500.',
      replay: 'Play again',
      m_ok: 'You’re on the list. Your spot: {n} of 500. We’ll email you before launch.', m_full: 'All 500 free spots are taken. We’ve added you to the list anyway.',
      m_dup: 'This email is already on the list.', m_invalid: 'Check your email address.', m_consent: 'Tick the box to agree to the launch email.',
      m_net: 'Something went wrong. Try again in a moment.', m_load: 'Saving…',
      launch: 'Launch on 18 January 2027, in {d} days. iPhone and Android.', launch1: 'Launch tomorrow, 18 January 2027. iPhone and Android.', launch0: 'Kaze is out. iPhone and Android.',
      s2_h: 'You know where Kasia is.', s2_p: 'Everyone in your crew is a dot on the resort map. Tap “Where are you?” and your friend gets a ping, you get an arrow to them.',
      s2_l1: 'Kasia, 400 m', s2_l2: 'Marek', s2_l3: 'Ola, 6 min ago', s2_you: 'You', s2_ping: 'Where are you?',
      s3_h: 'Meet up without calling.', s3_p: 'Set a meeting point and the crew sees it on the map, with the time to get there. Before the lifts close, Kaze reminds everyone about the last run.',
      meet_t: 'Meet-up in 8 min', meet_s: 'Kaniówka lower station, 4 of 6 on the way', meet_b: 'Guide me',
      a1_tag: 'Last run', a1_t: 'Lifts close at 4:00 pm', a1_s: 'Meet at the bottom in 20 min, by the ticket office.', a1_b1: 'Guide me', a1_b2: 'Later',
      s4_h: 'Every day ends with a stamp.', s4_p: 'Runs, vertical metres and top speed land on a card for Insta or TikTok. Collect a stamp from every resort, like a hiker’s passport.',
      st_over: 'Stamp of the day', st_l1: 'runs', st_l2: 'm down', st_l3: 'km/h max', rk_h: 'Fastest in the crew today', rk_you: 'You',
      s5_h: 'A camp you can keep track of.', s5_p: 'Instructors see each group separately. When someone stands still too long or leaves the pistes, they get an alert with the spot on the map.',
      s5_mail: 'Running a camp or a ski school? Write to us: <a href="mailto:kontakt@scootino.pl">kontakt@scootino.pl</a>',
      a2_tag: 'Camp alert', a2_t: 'Zosia hasn’t moved for 6 min', a2_s: 'Run 3, 300 m below Kaniówka.', a2_b1: 'Show', a2_b2: 'Call',
      s6_h: 'Skis in winter, bike in summer.', s6_p: 'The same tracker works in the bike park: runs, lifts, crew and stamps all year round.',
      ski_h: 'Skiing and snowboarding', ski_p: 'Two tracks, one slope, the whole crew on the map.', bike_h: 'Bike park', bike_p: 'Lift up, trail down, the same stamp.',
      final_h: 'Grab your spot before launch.',
      q1: 'How much does it cost?', a1: 'The basic features are free. The first 500 people on the list also get Kaze Premium free.',
      q2: 'Which phones?', a2: 'iPhone and Android. At launch in Polish, English, Czech, Slovak and German.',
      q3: 'Who can see me?', a3: 'Only your crew, and only inside a resort. Ghost mode hides you with one tap.',
      foot_by: 'Kaze is a BRAGO Brajan Goryl project.', foot_priv: 'Privacy policy', foot_contact: 'Contact'
    },
    cs: {
      _title: 'Kaze: celá parta na jedné mapě',
      hero_h1: 'Celá parta na jedné mapě.',
      hero_lead: 'Kaze nahrává tvoje jízdy a ukazuje, kde je zbytek party.',
      hero_alt: 'Stopy čtyř kamarádů se sbíhají v místě srazu a skládají znak Kaze.',
      join_label: 'Tvůj e-mail', join_ph: 'tvuj@email.cz', join_btn: 'Zapsat se',
      join_consent: 'Souhlasím s e-maily o spuštění Kaze. <a href="/prywatnosc.html">Ochrana soukromí</a>',
      seats: 'Volná místa s Premium zdarma: <b class="num" data-left>500</b> z 500.',
      replay: 'Přehrát znovu',
      m_ok: 'Jsi na seznamu. Tvoje místo: {n} z 500. Před spuštěním ti napíšeme.', m_full: 'Všech 500 míst zdarma je obsazeno. Na seznam jsme tě i tak přidali.',
      m_dup: 'Tento e-mail už na seznamu je.', m_invalid: 'Zkontroluj e-mailovou adresu.', m_consent: 'Zaškrtni souhlas s e-mailem o spuštění.',
      m_net: 'Něco se pokazilo. Zkus to za chvíli.', m_load: 'Ukládám…',
      launch: 'Spuštění 18. ledna 2027, za {d} dní. iPhone i Android.', launch1: 'Spuštění zítra, 18. ledna 2027. iPhone i Android.', launch0: 'Kaze je venku. iPhone i Android.',
      s2_h: 'Víš, kde je Kasia.', s2_p: 'Každý z party je tečka na mapě střediska. Jedno ťuknutí na „Kde jsi?“ a kamarád dostane signál, ty šipku k němu.',
      s2_l1: 'Kasia, 400 m', s2_l2: 'Marek', s2_l3: 'Ola, před 6 min', s2_you: 'Ty', s2_ping: 'Kde jsi?',
      s3_h: 'Sraz bez volání.', s3_p: 'Nastavíš místo srazu a parta ho vidí na mapě i s časem cesty. Před zavřením vleků Kaze sám připomene poslední jízdu.',
      meet_t: 'Sraz za 8 min', meet_s: 'Dolní stanice Kaniówka, 4 z 6 na cestě', meet_b: 'Naviguj',
      a1_tag: 'Poslední jízda', a1_t: 'Vleky zavírají v 16:00', a1_s: 'Sraz dole za 20 min, u pokladen.', a1_b1: 'Naviguj', a1_b2: 'Později',
      s4_h: 'Každý den končí razítkem.', s4_p: 'Jízdy, metry dolů a maximální rychlost se objeví na kartě pro Insta nebo TikTok. Z každého střediska sbíráš razítko jako do turistického deníku.',
      st_over: 'Razítko dne', st_l1: 'jízd', st_l2: 'm dolů', st_l3: 'km/h max', rk_h: 'Nejrychlejší dnes v partě', rk_you: 'Ty',
      s5_h: 'Tábor pod kontrolou.', s5_p: 'Instruktor vidí každou skupinu zvlášť. Když někdo stojí příliš dlouho na místě nebo sjede mimo sjezdovky, dostane upozornění s místem na mapě.',
      s5_mail: 'Pořádáš tábor nebo lyžařskou školu? Napiš nám: <a href="mailto:kontakt@scootino.pl">kontakt@scootino.pl</a>',
      a2_tag: 'Poplach tábora', a2_t: 'Zosia stojí na místě 6 min', a2_s: 'Sjezdovka 3, 300 m pod Kaniówkou.', a2_b1: 'Ukázat', a2_b2: 'Zavolat',
      s6_h: 'V zimě lyže, v létě kolo.', s6_p: 'Stejný tracker funguje i v bikeparku: jízdy, vleky, parta a razítka po celý rok.',
      ski_h: 'Lyže a snowboard', ski_p: 'Dvě stopy, jeden svah, celá parta na mapě.', bike_h: 'Bikepark', bike_p: 'Lanovkou nahoru, trailem dolů, stejné razítko.',
      final_h: 'Zajisti si místo před spuštěním.',
      q1: 'Kolik to stojí?', a1: 'Základní funkce jsou zdarma. Prvních 500 lidí ze seznamu dostane i Kaze Premium zdarma.',
      q2: 'Na jaké telefony?', a2: 'iPhone a Android. Při spuštění v polštině, angličtině, češtině, slovenštině a němčině.',
      q3: 'Kdo mě vidí?', a3: 'Jen tvoje parta a jen ve středisku. Režim ducha tě jedním ťuknutím schová.',
      foot_by: 'Kaze je projekt BRAGO Brajan Goryl.', foot_priv: 'Ochrana soukromí', foot_contact: 'Kontakt'
    },
    sk: {
      _title: 'Kaze: celá partia na jednej mape',
      hero_h1: 'Celá partia na jednej mape.',
      hero_lead: 'Kaze nahráva tvoje jazdy a ukazuje, kde je zvyšok partie.',
      hero_alt: 'Stopy štyroch kamarátov sa zbiehajú v mieste zrazu a skladajú znak Kaze.',
      join_label: 'Tvoj e-mail', join_ph: 'tvoj@email.sk', join_btn: 'Zapísať sa',
      join_consent: 'Súhlasím s e-mailmi o spustení Kaze. <a href="/prywatnosc.html">Ochrana súkromia</a>',
      seats: 'Voľné miesta s Premium zadarmo: <b class="num" data-left>500</b> z 500.',
      replay: 'Prehrať znova',
      m_ok: 'Si na zozname. Tvoje miesto: {n} z 500. Pred spustením ti napíšeme.', m_full: 'Všetkých 500 miest zadarmo je obsadených. Na zoznam sme ťa aj tak pridali.',
      m_dup: 'Tento e-mail už je na zozname.', m_invalid: 'Skontroluj e-mailovú adresu.', m_consent: 'Zaškrtni súhlas s e-mailom o spustení.',
      m_net: 'Niečo sa pokazilo. Skús to o chvíľu.', m_load: 'Ukladám…',
      launch: 'Spustenie 18. januára 2027, o {d} dní. iPhone aj Android.', launch1: 'Spustenie zajtra, 18. januára 2027. iPhone aj Android.', launch0: 'Kaze je vonku. iPhone aj Android.',
      s2_h: 'Vieš, kde je Kasia.', s2_p: 'Každý z partie je bodka na mape strediska. Jedno ťuknutie na „Kde si?“ a kamarát dostane signál, ty šípku k nemu.',
      s2_l1: 'Kasia, 400 m', s2_l2: 'Marek', s2_l3: 'Ola, pred 6 min', s2_you: 'Ty', s2_ping: 'Kde si?',
      s3_h: 'Zraz bez volania.', s3_p: 'Nastavíš miesto zrazu a partia ho vidí na mape aj s časom cesty. Pred zatvorením vlekov Kaze sám pripomenie poslednú jazdu.',
      meet_t: 'Zraz o 8 min', meet_s: 'Dolná stanica Kaniówka, 4 zo 6 na ceste', meet_b: 'Naviguj',
      a1_tag: 'Posledná jazda', a1_t: 'Vleky zatvárajú o 16:00', a1_s: 'Zraz dole o 20 min, pri pokladniach.', a1_b1: 'Naviguj', a1_b2: 'Neskôr',
      s4_h: 'Každý deň končí pečiatkou.', s4_p: 'Jazdy, metre dolu a maximálna rýchlosť sa objavia na karte pre Insta alebo TikTok. Z každého strediska zbieraš pečiatku ako do turistického denníka.',
      st_over: 'Pečiatka dňa', st_l1: 'jázd', st_l2: 'm dolu', st_l3: 'km/h max', rk_h: 'Najrýchlejší dnes v partii', rk_you: 'Ty',
      s5_h: 'Tábor pod kontrolou.', s5_p: 'Inštruktor vidí každú skupinu zvlášť. Keď niekto stojí príliš dlho na mieste alebo zíde mimo zjazdoviek, dostane upozornenie s miestom na mape.',
      s5_mail: 'Organizuješ tábor alebo lyžiarsku školu? Napíš nám: <a href="mailto:kontakt@scootino.pl">kontakt@scootino.pl</a>',
      a2_tag: 'Poplach tábora', a2_t: 'Zosia stojí na mieste 6 min', a2_s: 'Zjazdovka 3, 300 m pod Kaniówkou.', a2_b1: 'Ukázať', a2_b2: 'Zavolať',
      s6_h: 'V zime lyže, v lete bicykel.', s6_p: 'Ten istý tracker funguje aj v bikeparku: jazdy, vleky, partia a pečiatky celý rok.',
      ski_h: 'Lyže a snowboard', ski_p: 'Dve stopy, jeden svah, celá partia na mape.', bike_h: 'Bikepark', bike_p: 'Lanovkou hore, trailom dolu, rovnaká pečiatka.',
      final_h: 'Zaisti si miesto pred spustením.',
      q1: 'Koľko to stojí?', a1: 'Základné funkcie sú zadarmo. Prvých 500 ľudí zo zoznamu dostane aj Kaze Premium zadarmo.',
      q2: 'Na aké telefóny?', a2: 'iPhone a Android. Pri spustení po poľsky, anglicky, česky, slovensky a nemecky.',
      q3: 'Kto ma vidí?', a3: 'Len tvoja partia a len v stredisku. Režim ducha ťa jedným ťuknutím skryje.',
      foot_by: 'Kaze je projekt BRAGO Brajan Goryl.', foot_priv: 'Ochrana súkromia', foot_contact: 'Kontakt'
    },
    de: {
      _title: 'Kaze: deine ganze Crew auf einer Karte',
      hero_h1: 'Deine ganze Crew auf einer Karte.',
      hero_lead: 'Kaze zeichnet deine Abfahrten auf und zeigt, wo der Rest der Crew ist.',
      hero_alt: 'Die Spuren von vier Freunden treffen sich am Treffpunkt und bilden das Kaze-Zeichen.',
      join_label: 'Deine E-Mail', join_ph: 'du@email.de', join_btn: 'Platz sichern',
      join_consent: 'Ich bin mit E-Mails zum Start von Kaze einverstanden. <a href="/prywatnosc.html">Datenschutz</a>',
      seats: 'Freie Premium-Plätze: <b class="num" data-left>500</b> von 500.',
      replay: 'Nochmal abspielen',
      m_ok: 'Du bist auf der Liste. Dein Platz: {n} von 500. Wir schreiben dir vor dem Start.', m_full: 'Alle 500 Gratisplätze sind vergeben. Wir haben dich trotzdem eingetragen.',
      m_dup: 'Diese E-Mail ist schon auf der Liste.', m_invalid: 'Prüf deine E-Mail-Adresse.', m_consent: 'Bitte stimme der E-Mail zum Start zu.',
      m_net: 'Etwas ist schiefgelaufen. Versuch es gleich noch einmal.', m_load: 'Speichere…',
      launch: 'Start am 18. Januar 2027, in {d} Tagen. iPhone und Android.', launch1: 'Start morgen, am 18. Januar 2027. iPhone und Android.', launch0: 'Kaze ist da. iPhone und Android.',
      s2_h: 'Du weißt, wo Kasia ist.', s2_p: 'Jeder aus deiner Crew ist ein Punkt auf der Pistenkarte. Ein Tipp auf „Wo bist du?“ und dein Freund bekommt ein Signal, du einen Pfeil zu ihm.',
      s2_l1: 'Kasia, 400 m', s2_l2: 'Marek', s2_l3: 'Ola, vor 6 Min.', s2_you: 'Du', s2_ping: 'Wo bist du?',
      s3_h: 'Treffpunkt ohne Anrufe.', s3_p: 'Du setzt einen Treffpunkt und die Crew sieht ihn auf der Karte mit der Wegzeit. Bevor die Lifte schließen, erinnert Kaze an die letzte Abfahrt.',
      meet_t: 'Treffen in 8 Min.', meet_s: 'Talstation Kaniówka, 4 von 6 unterwegs', meet_b: 'Navigieren',
      a1_tag: 'Letzte Abfahrt', a1_t: 'Lifte schließen um 16:00', a1_s: 'Treffen unten in 20 Min., an den Kassen.', a1_b1: 'Navigieren', a1_b2: 'Später',
      s4_h: 'Jeder Tag endet mit einem Stempel.', s4_p: 'Abfahrten, Höhenmeter und Topspeed landen auf einer Karte für Insta oder TikTok. In jedem Skigebiet sammelst du einen Stempel wie im Wanderpass.',
      st_over: 'Stempel des Tages', st_l1: 'Abfahrten', st_l2: 'Hm runter', st_l3: 'km/h max', rk_h: 'Heute am schnellsten in der Crew', rk_you: 'Du',
      s5_h: 'Das Skilager im Blick.', s5_p: 'Skilehrer sehen jede Gruppe einzeln. Steht jemand zu lange still oder fährt abseits der Pisten, kommt ein Alarm mit dem Ort auf der Karte.',
      s5_mail: 'Du organisierst ein Skilager oder eine Skischule? Schreib uns: <a href="mailto:kontakt@scootino.pl">kontakt@scootino.pl</a>',
      a2_tag: 'Lageralarm', a2_t: 'Zosia steht seit 6 Min. still', a2_s: 'Piste 3, 300 m unterhalb von Kaniówka.', a2_b1: 'Zeigen', a2_b2: 'Anrufen',
      s6_h: 'Im Winter Ski, im Sommer Bike.', s6_p: 'Derselbe Tracker funktioniert im Bikepark: Abfahrten, Lifte, Crew und Stempel das ganze Jahr.',
      ski_h: 'Ski und Snowboard', ski_p: 'Zwei Spuren, ein Hang, die ganze Crew auf der Karte.', bike_h: 'Bikepark', bike_p: 'Mit dem Lift hoch, über den Trail runter, derselbe Stempel.',
      final_h: 'Sichere dir deinen Platz vor dem Start.',
      q1: 'Was kostet das?', a1: 'Die Grundfunktionen sind kostenlos. Die ersten 500 auf der Liste bekommen auch Kaze Premium gratis.',
      q2: 'Für welche Handys?', a2: 'iPhone und Android. Zum Start auf Polnisch, Englisch, Tschechisch, Slowakisch und Deutsch.',
      q3: 'Wer sieht mich?', a3: 'Nur deine Crew und nur im Skigebiet. Der Geistmodus versteckt dich mit einem Tipp.',
      foot_by: 'Kaze ist ein Projekt von BRAGO Brajan Goryl.', foot_priv: 'Datenschutz', foot_contact: 'Kontakt'
    }
  };
  T.pl = {
    _title: document.title,
    m_ok: 'Jesteś na liście. Twoje miejsce: {n} z 500. Napiszemy przed premierą.', m_full: 'Wszystkie 500 darmowych miejsc jest zajęte. Dopisaliśmy cię do listy.',
    m_dup: 'Ten mail już jest na liście.', m_invalid: 'Sprawdź adres e-mail.', m_consent: 'Zaznacz zgodę na maila o premierze.',
    m_net: 'Coś poszło nie tak. Spróbuj za chwilę.', m_load: 'Zapisuję…',
    launch: 'Premiera 18 stycznia 2027, za {d} dni. iPhone i Android.', launch1: 'Premiera jutro, 18 stycznia 2027. iPhone i Android.', launch0: 'Kaze już jest. iPhone i Android.'
  };
  var nodes = Array.prototype.slice.call(document.querySelectorAll('[data-i18n]'));
  nodes.forEach(function (n) { var k = n.getAttribute('data-i18n'); if (!(k in T.pl)) T.pl[k] = n.innerHTML; });
  var phs = Array.prototype.slice.call(document.querySelectorAll('[data-i18n-ph]'));
  phs.forEach(function (n) { T.pl[n.getAttribute('data-i18n-ph')] = n.getAttribute('placeholder'); });

  var lang = 'pl', left = null;
  function t(k) { return (T[lang] && T[lang][k] != null) ? T[lang][k] : T.pl[k]; }
  function setLeft(n) {
    if (typeof n !== 'number' || isNaN(n)) return;
    left = Math.max(0, n);
    document.querySelectorAll('[data-left]').forEach(function (b) { b.textContent = String(left); });
  }
  function launch() {
    var d = Math.ceil((LAUNCH - Date.now()) / 86400000);
    var s = d > 1 ? t('launch').replace('{d}', d) : d === 1 ? t('launch1') : t('launch0');
    document.querySelectorAll('[data-launch]').forEach(function (el) { el.textContent = s; });
  }
  function apply(l) {
    lang = T[l] ? l : 'pl';
    document.documentElement.lang = lang;
    document.title = t('_title');
    nodes.forEach(function (n) { n.innerHTML = t(n.getAttribute('data-i18n')); });
    phs.forEach(function (n) { n.setAttribute('placeholder', t(n.getAttribute('data-i18n-ph'))); });
    document.querySelectorAll('[data-lang]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-lang') === lang ? 'true' : 'false'); });
    if (left !== null) setLeft(left);
    launch();
    try { localStorage.setItem('kaze-lang', lang); } catch (e) {}
  }
  document.querySelectorAll('[data-lang]').forEach(function (b) {
    b.addEventListener('click', function () { apply(b.getAttribute('data-lang')); });
  });
  var start = 'pl';
  try { start = localStorage.getItem('kaze-lang') || ''; } catch (e) { start = ''; }
  if (!start) { var nl = (navigator.language || 'pl').slice(0, 2).toLowerCase(); start = T[nl] ? nl : 'pl'; }
  apply(start);

  // API listy leży na serwerze BRAGO (kazeapp.pl stoi na GitHub Pages)
  var API = /kazeapp\.pl$/.test(location.hostname) ? 'https://bragoholding.pl/kaze-api/' : '/api/';

  // licznik miejsc
  fetch(API + 'licznik.php', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; })
    .then(function (j) { if (j && typeof j.left === 'number') setLeft(j.left); }).catch(function () {});

  // zapis
  var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  document.querySelectorAll('[data-join]').forEach(function (f) {
    var input = f.querySelector('input[type="email"]'), btn = f.querySelector('button[type="submit"]'),
        box = f.querySelector('input[name="zgoda"]'), msg = f.querySelector('.join__msg');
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
          say('ok', j.free ? t('m_ok').replace('{n}', j.spot) : t('m_full'));
          if (typeof j.left === 'number') setLeft(j.left);
          input.value = ''; box.checked = false;
        } else if (j && j.error === 'dup') { say('error', t('m_dup')); }
        else if (j && j.error === 'invalid') { input.setAttribute('aria-invalid', 'true'); say('error', t('m_invalid')); }
        else { say('error', t('m_net')); }
      }).catch(function () { say('error', t('m_net')); }).then(function () { btn.disabled = false; btn.innerHTML = label; });
    });
  });

  // „Gdzie jesteś?” w sekcji 2
  var ping = document.querySelector('[data-ping]');
  if (ping) ping.addEventListener('click', function () {
    var k = document.querySelector('.crewmap .kz-dot[aria-label="Kasia"]');
    if (!k) return; k.classList.remove('is-pinged'); void k.offsetWidth; k.classList.add('is-pinged');
  });

  // animacja w hero: ślady ekipy schodzą się w znak K
  var hero = document.querySelector('[data-hero]');
  var reduce = false; try { reduce = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
  if (!hero || reduce || !hero.querySelector('path').getTotalLength) return;
  var tracks = Array.prototype.slice.call(hero.querySelectorAll('.hm-track'));
  var crew = Array.prototype.slice.call(hero.querySelectorAll('.hm-crew'));
  var replay = hero.querySelector('[data-replay]');
  var lens = tracks.map(function (p) { return p.getTotalLength(); });
  var DUR = 2100, STAG = [0, 160, 320, 480];
  function ease(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function play() {
    replay.hidden = true;
    hero.classList.remove('is-done', 'is-met');
    tracks.forEach(function (p, i) { p.style.strokeDasharray = lens[i]; p.style.strokeDashoffset = lens[i]; });
    var t0 = null;
    function frame(ts) {
      if (t0 === null) t0 = ts;
      var all = true;
      tracks.forEach(function (p, i) {
        var x = Math.min(1, Math.max(0, (ts - t0 - STAG[i]) / DUR)); if (x < 1) all = false;
        var e = ease(x), L = lens[i] * e, pt = p.getPointAtLength(L);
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
  var go = function () { setTimeout(play, 350); };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(go); else go();
})();
