// Cadres de photo vibreur : ma page avec un cadre, le menu Mon profil
// (Cadre photo), la galerie des 5 circuits en 3 tailles. Clair et sombre.
// node _banc-de-test/lancer.js cadres-photo [fr|en] [clair|sombre]
const { chromium, BASE } = require('../lib');
const PHOTO = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fb2e5"/><stop offset="1" stop-color="#d9e6f2"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/><path d="M18 100c0-22 14-34 32-34s32 12 32 34z" fill="#2a2d33"/><path d="M26 52c0-20 11-34 27-34 15 0 24 12 24 28v10H30z" fill="#c8261f"/><path d="M44 36h33v14H48c-3 0-5-2-5-5z" fill="#14161a"/><path d="M26 52h51v6c0 4-3 6-6 6H32c-4 0-6-3-6-6z" fill="#f4f3ef"/><text x="36" y="49" font-family="Arial" font-weight="900" font-size="10" fill="#fff">27</text></svg>');
(async () => {
  const lang = process.argv[2] || 'fr', theme = process.argv[3] || 'clair';
  const dark = theme === 'sombre';
  const b = await chromium.launch(); const errs = [];
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(([photo, dark]) => {
    try { localStorage.setItem('carnet-de-piste-theme', dark ? 'dark' : 'light'); } catch (e) {}
    let v; Object.defineProperty(window, '__MOCK_DATA', { configurable: true, get: () => v, set: (x) => {
      v = x; const us = x && x.users; if (!us || !us.u1) return;
      us.u1.photoURL = photo; us.u1.look = Object.assign({ cover: 'vibreur', color: '#1f4fb8', plate: 'course' }, us.u1.look || {}, { frame: 'k-ricard', bannerFrame: 'k-ricard' });
    } });
  }, [PHOTO, dark]);
  await p.goto(BASE + 'index.html#lang=' + lang + '&tout=1'); await p.waitForTimeout(2200);
  const out = (n) => __dirname + '/../.sortie/cadres-photo-' + n + '-' + theme + '.png';
  // 1. Ma page : cadre de fiche Paul Ricard + cadre photo Paul Ricard.
  await p.click('#header-me'); await p.waitForTimeout(800);
  const cls = await p.$eval('.person-hero .ph-avatar .mini-avatar', e => e.className).catch(() => 'absent');
  console.log('avatar de ma page :', cls); if (!/frame-k-ricard/.test(cls)) { console.log('ÉCHEC cadre absent'); process.exitCode = 1; }
  await p.screenshot({ path: out('1-ma-page'), clip: { x: 0, y: 0, width: 390, height: 520 } });
  // 2. Menu Mon profil (toucher la bannière) : la ligne Cadre photo.
  await p.click('.ph-cover[data-own-cover]'); await p.waitForTimeout(500);
  const opts = await p.$$eval('select[data-look-pick="frame"] option', o => o.map(x => x.textContent).join(',')).catch(() => '');
  console.log('Cadre photo :', opts || 'absent'); if (!opts) process.exitCode = 1;
  await p.selectOption('select[data-look-pick="frame"]', 'k-misano'); await p.waitForTimeout(250);
  await p.screenshot({ path: out('2-menu-profil') });
  await p.click('[data-mini-close]').catch(() => {}); await p.waitForTimeout(300);
  // 3. Galerie : 5 circuits, 2 variantes, 3 tailles (page, liste, commentaire).
  await p.evaluate((photo) => {
    const ks = [['k-classique', 'Vibreur classique'], ['k-lemans', 'Le Mans'], ['k-mugello', 'Mugello'], ['k-ricard', 'Paul Ricard'], ['k-misano', 'Misano']];
    const av = (k, v, s) => '<span class="mini-avatar frame-' + k + '" style="width:' + s + 'px;height:' + s + 'px"><img src="' + photo + '" alt=""></span>';
    const col = (v, t) => '<div style="flex:1"><div style="font-weight:800;margin:0 0 .5rem;font-family:Barlow Condensed,sans-serif;text-transform:uppercase;font-size:1.05rem">' + t + '</div>' +
      ks.map(k => '<div style="display:flex;align-items:center;gap:1rem;margin:1rem 0 1rem .4rem">' + av(k[0], v, 64) + av(k[0], v, 40) + av(k[0], v, 26) + '<span style="font-size:.78rem;color:var(--text-muted)">' + k[1] + '</span></div>').join('') + '</div>';
    document.body.innerHTML = '<div style="padding:1rem;background:var(--bg);color:var(--text);min-height:100vh;font-family:inherit">' +
      '<h2 class="section-title" style="margin:0 0 .3rem">Cadres de photo</h2><p class="help-text" style="margin:0 0 .8rem">Tailles : ma page, listes, commentaires.</p>' +
      '<div style="display:flex;gap:.8rem">' + col(false, 'Anneau complet') + '</div></div>';
  }, PHOTO);
  await p.waitForTimeout(300);
  await p.screenshot({ path: out('3-galerie'), fullPage: true });
  console.log(errs.length ? 'Erreurs : ' + errs.join(' | ') : 'Aucune erreur de page.');
  await b.close();
})();
