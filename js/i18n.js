/* Language switch: English is in the HTML, Russian comes from js/i18n-ru.js.
   The page stays at the same address; the choice is remembered. */
(function () {
  var RU = window.I18N_RU || [];
  var els = document.querySelectorAll('*');
  var KEY = 'lang';

  // Remember the English version of everything we may change.
  var items = RU.map(function (e) {
    var el = els[e.i];
    if (!el) return null;
    var item = { el: el, ru: e };
    if (e.t) item.enT = textNodes(el).map(function (n) { return n.nodeValue; });
    if (e.a) {
      item.enA = {};
      Object.keys(e.a).forEach(function (k) { item.enA[k] = el.getAttribute(k); });
    }
    return item;
  }).filter(Boolean);

  // Other scripts may replace an element's text, so look the nodes up each time.
  function textNodes(el) {
    var out = [];
    el.childNodes.forEach(function (n) { if (n.nodeType === 3) out.push(n); });
    return out;
  }

  function apply(lang) {
    var toRu = lang === 'ru';
    items.forEach(function (it) {
      if (it.ru.t) {
        var src = toRu ? it.ru.t : it.enT;
        textNodes(it.el).forEach(function (n, k) { n.nodeValue = k < src.length ? src[k] : ''; });
      }
      if (it.ru.a) {
        var attrs = toRu ? it.ru.a : it.enA;
        Object.keys(attrs).forEach(function (k) {
          if (attrs[k] === null) it.el.removeAttribute(k); else it.el.setAttribute(k, attrs[k]);
        });
      }
    });
    document.documentElement.lang = toRu ? 'ru' : 'en';
    document.querySelectorAll('[data-lang]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-lang') === lang));
    });
    document.dispatchEvent(new CustomEvent('langchange', { detail: lang }));
  }

  var stored = null;
  try { stored = localStorage.getItem(KEY); } catch (e) {}
  var q = /[?&]lang=(en|ru)\b/.exec(location.search);
  var lang = q ? q[1] : (stored === 'ru' ? 'ru' : 'en');
  if (lang === 'ru') apply('ru');

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-lang]');
    if (!b) return;
    var next = b.getAttribute('data-lang');
    if (next === document.documentElement.lang) return;
    apply(next);
    try { localStorage.setItem(KEY, next); } catch (err) {}
  });
})();
