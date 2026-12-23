(function () {
  document.documentElement.classList.remove("no-js");
  var nav = document.querySelector('.nav');
  var toggle = document.querySelector('.nav__toggle');
  var menu = document.getElementById('menu');

  // Mobile menu
  toggle.addEventListener('click', function () {
    var open = menu.classList.toggle('is-open');
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  });
  menu.addEventListener('click', function (e) {
    if (e.target.tagName === 'A') {
      menu.classList.remove('is-open');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', 'Open menu');
    }
  });

  // Border under nav on scroll
  var onScroll = function () { nav.classList.toggle('is-scrolled', window.scrollY > 8); };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Year
  document.getElementById('year').textContent = new Date().getFullYear();

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Starfield background: twinkling stars with gentle scroll parallax and rare shooting stars
  (function () {
    var c = document.getElementById('stars');
    if (!c) return;
    var g = c.getContext('2d');
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var stars = [], W = 0, H = 0, shoot = null, last = 0;
    function build() {
      W = window.innerWidth; H = window.innerHeight;
      c.width = W * dpr; c.height = H * dpr;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      var n = Math.round(W * H / 4200);
      stars = [];
      for (var i = 0; i < n; i++) {
        stars.push({ x: Math.random() * W, y: Math.random() * H * 1.5, r: Math.random() * 1.2 + 0.2,
          d: Math.random() * 0.6 + 0.1, p: Math.random() * Math.PI * 2, s: Math.random() * 1.5 + 0.5,
          hue: Math.random() < 0.15 ? 'rgba(242,196,109,' : Math.random() < 0.3 ? 'rgba(125,227,255,' : 'rgba(236,238,254,' });
      }
    }
    function draw(t) {
      g.clearRect(0, 0, W, H);
      var sy = window.scrollY;
      for (var i = 0; i < stars.length; i++) {
        var st = stars[i];
        var y = ((st.y - sy * st.d * 0.3) % (H * 1.5) + H * 1.5) % (H * 1.5);
        if (y > H) continue;
        var a = reduce ? 0.7 : 0.45 + 0.45 * Math.sin(t * 0.001 * st.s + st.p);
        g.fillStyle = st.hue + a.toFixed(2) + ')';
        g.beginPath(); g.arc(st.x, y, st.r, 0, Math.PI * 2); g.fill();
      }
      if (!reduce) {
        if (!shoot && t - last > 5000 && Math.random() < 0.01) {
          shoot = { x: Math.random() * W * 0.7 + W * 0.2, y: Math.random() * H * 0.4, l: 0 }; last = t;
        }
        if (shoot) {
          shoot.l += 14;
          var x2 = shoot.x - shoot.l, y2 = shoot.y + shoot.l * 0.45;
          var grd = g.createLinearGradient(x2, y2, x2 + 120, y2 - 54);
          grd.addColorStop(0, 'rgba(255,255,255,0.9)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
          g.strokeStyle = grd; g.lineWidth = 1.4;
          g.beginPath(); g.moveTo(x2, y2); g.lineTo(x2 + 120, y2 - 54); g.stroke();
          if (shoot.l > W * 0.6) shoot = null;
        }
      }
      if (!reduce) requestAnimationFrame(draw);
    }
    build();
    window.addEventListener('resize', function () { build(); if (reduce) draw(0); });
    if (reduce) { draw(0); window.addEventListener('scroll', function () { draw(0); }, { passive: true }); }
    else requestAnimationFrame(draw);
  })();

  // Kalkan demo: simple rule-based check of a sample message
  var LEVERS = [
    { n: 'Fear', re: /stolen|steal|block|police|fine|arrest/i },
    { n: 'Urgency', re: /right now|immediately|urgent|hurry/i },
    { n: 'Secrecy', re: /don.?t tell|secret|no one/i },
    { n: 'Asks for a code', re: /code|digits|password|pin/i }
  ];
  document.querySelectorAll('[data-demo]').forEach(function (box) {
    var out = box.querySelector('.demo__out');
    var btns = box.querySelectorAll('button[data-msg]');
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        btns.forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        var msg = b.getAttribute('data-msg');
        var hits = LEVERS.map(function (l) { return l.re.test(msg); });
        var n = hits.filter(Boolean).length;
        var lvl = (hits[3] && n >= 2) || n >= 3
          ? { t: 'High risk', c: '#e4572e', bg: 'rgba(228,87,46,.18)' }
          : n >= 1 ? { t: 'Some warning signs', c: '#eeb44b', bg: 'rgba(238,180,75,.16)' }
          : { t: 'Looks ordinary', c: '#4fc38a', bg: 'rgba(79,195,138,.14)' };
        out.innerHTML = '';
        var q = document.createElement('p'); q.className = 'demo__quote'; q.textContent = '“' + msg + '”';
        var badge = document.createElement('span'); badge.className = 'demo__badge'; badge.textContent = lvl.t;
        badge.style.color = lvl.c; badge.style.background = lvl.bg;
        var chips = document.createElement('div'); chips.className = 'demo__chips';
        LEVERS.forEach(function (l, i) {
          var c = document.createElement('span'); c.textContent = l.n; chips.appendChild(c);
          if (hits[i]) setTimeout(function () { c.classList.add('on'); }, reduce ? 0 : 150 + i * 180);
        });
        out.appendChild(q); out.appendChild(badge); out.appendChild(chips);
      });
    });
  });
  var reveals = document.querySelectorAll('.reveal');

  if (!('IntersectionObserver' in window) || reduce) {
    reveals.forEach(function (el) { el.classList.add('is-visible'); });
    return;
  }

  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        io.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  reveals.forEach(function (el) { io.observe(el); });

  // Count-up for hero stats
  var counters = document.querySelectorAll('[data-count]');
  var countIO = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      var el = entry.target;
      var target = parseInt(el.getAttribute('data-count'), 10);
      var start = performance.now();
      var dur = 1200;
      var step = function (now) {
        var p = Math.min((now - start) / dur, 1);
        var eased = 1 - Math.pow(1 - p, 3);
        el.textContent = Math.round(target * eased).toLocaleString('en-US');
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
      countIO.unobserve(el);
    });
  }, { threshold: 0.5 });
  counters.forEach(function (el) { countIO.observe(el); });
})();
