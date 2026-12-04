// Page « Installer Pitbook » : langue (?lang=en ou celle du téléphone) et
// onglet de l'appareil ouvert d'office.
(function () {
  var q = new URLSearchParams(location.search);
  var lang = q.get('lang') || ((navigator.language || 'fr').toLowerCase().indexOf('fr') === 0 ? 'fr' : 'en');
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-fr]').forEach(function (el) { el.innerHTML = el.getAttribute('data-' + lang) || el.getAttribute('data-fr'); });
  var t = document.querySelector('title');
  if (lang === 'en' && t && t.getAttribute('data-en')) document.title = t.getAttribute('data-en');
  // Guides : choix FR / EN en haut, retour au menu des guides, et la
  // langue choisie suit d'une page à l'autre.
  var withLang = function (href, lg) { var u = new URL(href, location.href); u.searchParams.set('lang', lg); return u.pathname.split('/').pop() + u.search + u.hash; };
  var st = document.createElement('style');
  st.textContent = '.langs{margin-left:auto;display:flex;gap:4px}.langs a{font:700 .95rem "Barlow Condensed",sans-serif;padding:6px 10px;border-radius:8px;border:1px solid var(--line);color:var(--ink);text-decoration:none}.langs a.on{background:var(--ink);color:var(--bg);border-color:var(--ink)}.top-back{display:grid;place-items:center;width:36px;height:36px;margin-right:2px;border-radius:10px;border:1px solid var(--line);color:var(--ink);text-decoration:none;flex:none}.brand-home{display:flex;align-items:center;gap:10px;color:var(--ink);text-decoration:none}';
  document.head.appendChild(st);
  // Thème clair ou sombre : celui de l'appareil par défaut, puis le choix
  // fait ici (gardé d'une page à l'autre).
  var th = document.createElement('style');
  th.textContent = 'html[data-theme="light"]{color-scheme:light;--bg:#f4f3ef;--ink:#14161a;--red:#c8261f;--muted:#5b5f66;--card:#fff;--line:#e2e0d9}' +
    'html[data-theme="dark"]{color-scheme:dark;--bg:#14161a;--ink:#f4f3ef;--muted:#a9adb4;--card:#1d2026;--line:#2c3038;--red:#f0544a}' +
    '.theme-btn{display:grid;place-items:center;width:34px;height:31px;border-radius:8px;border:1px solid var(--line);background:transparent;color:var(--ink);cursor:pointer;padding:0}.theme-btn svg{width:18px;height:18px}';
  document.head.appendChild(th);
  var savedTheme = null; try { savedTheme = localStorage.getItem('pb-guide-theme'); } catch (e) {}
  if (savedTheme === 'light' || savedTheme === 'dark') document.documentElement.setAttribute('data-theme', savedTheme);
  var isDark = function () { var t = document.documentElement.getAttribute('data-theme'); return t ? t === 'dark' : !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches); };
  var SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  var MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
  var brand = document.querySelector('.brand');
  if (brand) {
    var box = document.createElement('span'); box.className = 'langs';
    var tb = document.createElement('button'); tb.type = 'button'; tb.className = 'theme-btn';
    var paintBtn = function () { var d = isDark(); tb.innerHTML = d ? SUN : MOON; tb.setAttribute('aria-label', d ? (lang === 'en' ? 'Light mode' : 'Mode clair') : (lang === 'en' ? 'Dark mode' : 'Mode sombre')); tb.title = tb.getAttribute('aria-label'); };
    tb.addEventListener('click', function () { var next = isDark() ? 'light' : 'dark'; document.documentElement.setAttribute('data-theme', next); try { localStorage.setItem('pb-guide-theme', next); } catch (e) {} paintBtn(); });
    paintBtn(); box.appendChild(tb);
    ['fr', 'en'].forEach(function (lg) { var a = document.createElement('a'); a.href = withLang(location.href, lg); a.textContent = lg.toUpperCase(); if (lg === lang) a.className = 'on'; a.setAttribute('aria-current', lg === lang ? 'true' : 'false'); box.appendChild(a); });
    brand.appendChild(box);
    // Retour en haut à gauche (page précédente, sinon le menu des guides ou
    // Pitbook) ; le logo ramène à l'accueil de Pitbook.
    var hub = document.body.hasAttribute('data-hub');
    var back = document.createElement('a'); back.className = 'top-back';
    back.href = hub ? './' : 'guide.html?lang=' + lang;
    back.setAttribute('aria-label', lang === 'en' ? 'Back' : 'Retour');
    back.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
    back.addEventListener('click', function (e) {
      var same = false; try { same = !!document.referrer && new URL(document.referrer).origin === location.origin; } catch (x) {}
      if (same && history.length > 1) { e.preventDefault(); history.back(); }
    });
    brand.insertBefore(back, brand.firstChild);
    var home = document.createElement('a'); home.className = 'brand-home'; home.href = './'; home.setAttribute('aria-label', 'Pitbook');
    Array.prototype.slice.call(brand.querySelectorAll('img, strong')).forEach(function (el) { home.appendChild(el); });
    brand.insertBefore(home, back.nextSibling);
  }
  document.querySelectorAll('a[href]').forEach(function (a) {
    var h = a.getAttribute('href');
    if (/^[\w-]+\.html/.test(h) && !a.closest('.langs')) a.setAttribute('href', withLang(h, lang));
  });
  var ua = navigator.userAgent;
  var ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var show = function (id) {
    document.querySelectorAll('section').forEach(function (s) { s.hidden = s.id !== id; });
    document.querySelectorAll('[data-tab]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === id); });
  };
  document.querySelectorAll('[data-tab]').forEach(function (b) { b.addEventListener('click', function () { show(b.getAttribute('data-tab')); }); });
  if (document.querySelector('[data-tab]')) show(ios ? 'ios' : /Android/.test(ua) ? 'android' : 'pc');
})();
