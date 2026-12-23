// INTERSTELLAR — page interactions: loader, menu, chapter tracking, reveals, counters, dialogs, demo.
(function () {
  var root = document.documentElement;
  root.classList.remove('no-js');
  root.classList.add('js');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(pointer: fine)').matches;

  /* ---------- loader ---------- */
  var loader = document.getElementById('loader');
  var loaderDone = false;
  function hideLoader() {
    if (loaderDone) return;
    loaderDone = true;
    loader.classList.add('is-done');
    loader.setAttribute('aria-hidden', 'true');
    revealHero();
  }
  window.addEventListener('universe:ready', function () { setTimeout(hideLoader, reduce ? 0 : 500); });
  // Never keep visitors waiting: show the page after 6 s even if 3D is still loading.
  setTimeout(hideLoader, 6000);
  // If the 3D script itself fails to load, fall back to the static sky.
  var uScript = document.querySelector('script[src*="universe"]');
  if (uScript) uScript.addEventListener('error', function () { root.classList.add('no-webgl'); hideLoader(); });

  /* ---------- menu ---------- */
  var menuBtn = document.getElementById('menuBtn');
  function isRU() { return document.documentElement.lang === 'ru'; }
  var menu = document.getElementById('menu');
  var menuLabel = menuBtn.querySelector('.menu-btn__label');
  function openMenu() {
    menu.hidden = false;
    requestAnimationFrame(function () { menu.classList.add('is-open'); });
    menuBtn.setAttribute('aria-expanded', 'true');
    menuLabel.textContent = isRU() ? 'Закрыть' : 'Close';
    document.body.classList.add('menu-open');
    var first = menu.querySelector('a');
    if (first) first.focus();
  }
  function closeMenu(returnFocus) {
    menu.classList.remove('is-open');
    menuBtn.setAttribute('aria-expanded', 'false');
    menuLabel.textContent = isRU() ? 'Меню' : 'Menu';
    document.body.classList.remove('menu-open');
    setTimeout(function () { if (menuBtn.getAttribute('aria-expanded') === 'false') menu.hidden = true; }, reduce ? 0 : 400);
    if (returnFocus) menuBtn.focus();
  }
  menuBtn.addEventListener('click', function () {
    menuBtn.getAttribute('aria-expanded') === 'true' ? closeMenu(true) : openMenu();
  });
  menu.addEventListener('click', function (e) { if (e.target.closest('a')) closeMenu(false); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && menuBtn.getAttribute('aria-expanded') === 'true') closeMenu(true);
    // Keep focus inside the open menu
    if (e.key === 'Tab' && menuBtn.getAttribute('aria-expanded') === 'true') {
      var items = [menuBtn].concat(Array.prototype.slice.call(menu.querySelectorAll('a')));
      var i = items.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); items[items.length - 1].focus(); }
      else if (!e.shiftKey && i === items.length - 1) { e.preventDefault(); items[0].focus(); }
    }
  });

  /* ---------- active chapter ---------- */
  var chapters = Array.prototype.slice.call(document.querySelectorAll('.chapter'));
  var navLinks = Array.prototype.slice.call(document.querySelectorAll('.sidenav a, .menu a'));
  var chapterNum = document.getElementById('chapterNum');
  var chapterName = document.getElementById('chapterName');
  var current = '';
  function updateActive() {
    var mid = window.scrollY + window.innerHeight * 0.45;
    var active = chapters[0];
    chapters.forEach(function (c) { if (c.offsetTop <= mid) active = c; });
    if (active.id === current) return;
    current = active.id;
    navLinks.forEach(function (a) {
      var on = a.getAttribute('href') === '#' + current;
      if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
    chapterNum.textContent = active.getAttribute('data-num');
    chapterName.textContent = active.getAttribute('data-name');
  }
  window.addEventListener('scroll', updateActive, { passive: true });
  window.addEventListener('resize', updateActive);
  updateActive();

  /* ---------- reveals ---------- */
  var reveals = Array.prototype.slice.call(document.querySelectorAll('.reveal'));
  // Stagger siblings slightly
  reveals.forEach(function (el) {
    var sibs = Array.prototype.slice.call(el.parentNode.children).filter(function (n) { return n.classList.contains('reveal'); });
    var i = sibs.indexOf(el);
    if (i > 0) el.style.setProperty('--d', Math.min(i * 0.08, 0.5) + 's');
  });
  function revealHero() {
    document.querySelectorAll('.hero .reveal').forEach(function (el) { el.classList.add('is-in'); });
  }
  if (reduce || !('IntersectionObserver' in window)) {
    reveals.forEach(function (el) { el.classList.add('is-in'); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting && !e.target.closest('.hero')) { e.target.classList.add('is-in'); io.unobserve(e.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
    reveals.forEach(function (el) { io.observe(el); });
  }

  /* ---------- counters ---------- */
  var counters = document.querySelectorAll('[data-count]');
  function runCount(el) {
    var target = parseInt(el.getAttribute('data-count'), 10);
    if (reduce) { el.textContent = target.toLocaleString(isRU() ? 'ru-RU' : 'en-US'); el.dataset.done = '1'; return; }
    var start = performance.now(), dur = 1600;
    (function step(now) {
      var p = Math.min((now - start) / dur, 1);
      el.textContent = Math.round(target * (1 - Math.pow(1 - p, 4))).toLocaleString(isRU() ? 'ru-RU' : 'en-US');
      if (p < 1) requestAnimationFrame(step); else el.dataset.done = '1';
    })(start);
  }
  if ('IntersectionObserver' in window) {
    var cio = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { runCount(e.target); cio.unobserve(e.target); } });
    }, { threshold: 0.6 });
    counters.forEach(function (c) { cio.observe(c); });
  }

  /* ---------- magnetic buttons (fine pointers only, subtle) ---------- */
  if (finePointer && !reduce) {
    document.querySelectorAll('.magnetic').forEach(function (btn) {
      btn.addEventListener('pointermove', function (e) {
        var r = btn.getBoundingClientRect();
        var x = (e.clientX - r.left - r.width / 2) * 0.18;
        var y = (e.clientY - r.top - r.height / 2) * 0.28;
        btn.style.transform = 'translate(' + x + 'px,' + y + 'px)';
      });
      btn.addEventListener('pointerleave', function () { btn.style.transform = ''; });
    });
  }

  /* ---------- project dialogs ---------- */
  var lastOpener = null;
  document.querySelectorAll('[data-open]').forEach(function (b) {
    b.addEventListener('click', function () {
      var d = document.getElementById(b.getAttribute('data-open'));
      if (!d) return;
      lastOpener = b;
      if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
      document.body.classList.add('menu-open');
    });
  });
  document.querySelectorAll('dialog.dlg').forEach(function (d) {
    d.addEventListener('close', function () {
      document.body.classList.remove('menu-open');
      if (lastOpener) lastOpener.focus();
    });
    d.addEventListener('click', function (e) {
      if (e.target === d || e.target.closest('[data-close]')) d.close();
    });
  });

  /* ---------- Kalkan demo ---------- */
  var LEVERS = [
    { n: ['Fear', 'Страх'], re: /stolen|steal|block|police|fine|arrest|списыва|украд|блок|полици|штраф|арест/i },
    { n: ['Urgency', 'Срочность'], re: /right now|immediately|urgent|hurry|прямо сейчас|срочно|немедленно/i },
    { n: ['Secrecy', 'Секретность'], re: /don.?t tell|secret|no one|никому|секрет/i },
    { n: ['Asks for a code', 'Просит код'], re: /code|digits|password|pin|код|пароль|цифр/i }
  ];
  document.querySelectorAll('[data-demo]').forEach(function (box) {
    var out = box.querySelector('.demo__out');
    var btns = box.querySelectorAll('button[data-msg]');
    btns.forEach(function (b) {
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', function () {
        btns.forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        var msg = b.getAttribute('data-msg');
        var hits = LEVERS.map(function (l) { return l.re.test(msg); });
        var n = hits.filter(Boolean).length;
        var lvl = (hits[3] && n >= 2) || n >= 3
          ? { t: isRU() ? 'Высокий риск' : 'High risk', c: '#ff8a66', bg: 'rgba(228,87,46,.18)' }
          : n >= 1 ? { t: isRU() ? 'Есть тревожные признаки' : 'Some warning signs', c: '#eeb44b', bg: 'rgba(238,180,75,.16)' }
          : { t: isRU() ? 'Похоже на обычное' : 'Looks ordinary', c: '#4fc38a', bg: 'rgba(79,195,138,.14)' };
        out.innerHTML = '';
        var q = document.createElement('p'); q.className = 'demo__quote'; q.textContent = '“' + msg + '”';
        var badge = document.createElement('span'); badge.className = 'demo__badge'; badge.textContent = lvl.t;
        badge.style.color = lvl.c; badge.style.background = lvl.bg;
        var chips = document.createElement('div'); chips.className = 'demo__chips';
        LEVERS.forEach(function (l, i) {
          var c = document.createElement('span'); c.textContent = l.n[isRU() ? 1 : 0]; chips.appendChild(c);
          if (hits[i]) setTimeout(function () { c.classList.add('on'); }, reduce ? 0 : 150 + i * 180);
        });
        out.appendChild(q); out.appendChild(badge); out.appendChild(chips);
      });
    });
  });

  /* ---------- language switch (see i18n.js) ---------- */
  document.addEventListener('langchange', function () {
    menuLabel.textContent = menuBtn.getAttribute('aria-expanded') === 'true'
      ? (isRU() ? 'Закрыть' : 'Close') : (isRU() ? 'Меню' : 'Menu');
    current = '';
    updateActive();
    document.querySelectorAll('[data-count]').forEach(function (el) {
      var t = parseInt(el.getAttribute('data-count'), 10);
      el.textContent = t.toLocaleString(isRU() ? 'ru-RU' : 'en-US');
    });
    document.querySelectorAll('[data-demo]').forEach(function (box) {
      box.querySelector('.demo__out').innerHTML = '';
      box.querySelectorAll('button[data-msg]').forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
    });
  });

  document.getElementById('year').textContent = new Date().getFullYear();
})();
