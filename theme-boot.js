// Applied before the stylesheet paints, so a saved Light/Dark choice never
// flashes the system theme first. "system" (no saved choice) leaves the
// attribute unset, letting the CSS media query decide as before.
(function () {
  // Pitbook ne s'affiche pas dans le cadre d'un autre site (piège au clic :
  // une page qui superpose ses boutons à ceux de Pitbook). La page s'ouvre
  // alors en plein écran à la place. GitHub Pages ne permet pas l'en-tête
  // frame-ancestors, d'où ce garde-fou.
  if (window.top !== window.self) {
    document.documentElement.style.display = 'none';
    try { window.top.location.replace(window.location.href); } catch (e) {}
  }
  try {
    var t = localStorage.getItem('carnet-de-piste-theme');
    if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
    // Mode simple (Réglages) : appliqué avant l'affichage.
    if (localStorage.getItem('cdp-simple') === '1') document.documentElement.classList.add('simple-mode');
  } catch (e) {}
  // Barres du téléphone (Android : état et navigation) à la couleur du
  // thème : celui de l'appareil, ou le choix fait dans l'appli.
  window.__syncBarsColor = function () {
    var forced = document.documentElement.dataset.theme;
    document.querySelectorAll('meta[name="theme-color"]').forEach(function (m) {
      if (!m.dataset.media) m.dataset.media = m.getAttribute('media') || '';
      if (forced) { m.setAttribute('content', forced === 'dark' ? '#10151b' : '#f4f3ef'); m.removeAttribute('media'); }
      else { m.setAttribute('content', /dark/.test(m.dataset.media) ? '#10151b' : '#f4f3ef'); if (m.dataset.media) m.setAttribute('media', m.dataset.media); }
    });
    var cs = document.querySelector('meta[name="color-scheme"]');
    if (cs) cs.setAttribute('content', forced || 'light dark');
  };
  window.__syncBarsColor();
})();
