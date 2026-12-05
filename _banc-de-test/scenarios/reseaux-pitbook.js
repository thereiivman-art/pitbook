// Mon compte : groupe « Suivre Pitbook » (Instagram, TikTok, YouTube et
// Partenaires et remerciements) entre Admin et Connexion ; Aide ne les a
// plus. Logos aussi en bas de la colonne de droite sur PC.
const { chromium, BASE } = require('../lib');
const OUT = __dirname + '/../.sortie/';
const URLS = ['https://www.instagram.com/pitbook.fr', 'https://www.tiktok.com/@pitbook.fr', 'https://www.youtube.com/@pitbookfr'];
(async () => { const b = await chromium.launch(); const errs = []; const bad = m => { console.log('ÉCHEC', m); process.exitCode = 1; };
  for (const scheme of ['light', 'dark']) {
    const nom = scheme === 'light' ? 'clair' : 'sombre';
    const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: scheme }); p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + 'index.html#lang=' + (process.argv[2] || 'fr') + '&admin=1'); await p.waitForTimeout(1500);
    await p.click('#header-me').then(() => p.waitForTimeout(300)).then(() => p.click('#settings-side')); await p.waitForTimeout(400);
    await p.evaluate(() => { const d = document.querySelector('details.set-more'); if (d) d.open = true; });
    const titres = await p.$$eval('.set-group-title', l => l.map(x => x.textContent));
    console.log(nom, 'groupes :', titres.join(' | '));
    const iS = titres.indexOf('Suivre Pitbook');
    if (iS < 0 || titres[iS - 1] !== 'Admin' || titres[iS + 1] !== 'Connexion') bad('Suivre Pitbook pas entre Admin et Connexion');
    const urls = await p.$$eval('.set-social', l => l.map(x => x.getAttribute('data-url')));
    if (JSON.stringify(urls) !== JSON.stringify(URLS)) bad('liens ' + JSON.stringify(urls));
    const opened = []; await p.exposeFunction('__opened', u => opened.push(u)); await p.evaluate(() => { window.open = u => { window.__opened(u); return null; }; });
    await p.click('.set-social >> nth=2'); await p.mouse.move(0, 0); await p.evaluate(() => document.activeElement && document.activeElement.blur()); await p.waitForTimeout(200); console.log('clic YouTube ouvre :', opened[0]); if (opened[0] !== URLS[2]) bad('clic');
    await p.evaluate(() => { const g = [...document.querySelectorAll('.set-group')].find(x => x.textContent.includes('Suivre Pitbook')); window.scrollBy(0, g.getBoundingClientRect().top - 300); }); await p.waitForTimeout(200);
    await p.screenshot({ path: OUT + 'mon-compte-' + nom + '.png' });
    await p.click('[data-settings-go="@merci"]'); await p.waitForTimeout(500);
    if (!(await p.$('.partners-card')) || !(await p.$('.credits-card'))) bad('page Partenaires et remerciements');
    await p.screenshot({ path: OUT + 'merci-' + nom + '.png' });
    await p.click('.settings-back'); await p.waitForTimeout(300);
    await p.click('[data-settings-go="@aide"]'); await p.waitForTimeout(500);
    const resteAide = await p.evaluate(() => !!document.querySelector('.profile-tab-body .partners-card, .profile-tab-body .credits-card, .profile-tab-body .set-social'));
    console.log('Aide garde partenaires/réseaux :', resteAide); if (resteAide) bad('Aide pas vidée');
    if (nom === 'clair') await p.screenshot({ path: OUT + 'aide-' + nom + '.png' });
    await p.close();
  }
  const p = await b.newPage({ viewport: { width: 1400, height: 900 }, colorScheme: 'light' }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html#lang=fr'); await p.waitForTimeout(1800);
  const n = await p.$$eval('.side-rail .socials-mini-btn', l => l.map(x => x.getAttribute('data-url')));
  console.log('PC colonne de droite :', JSON.stringify(n)); if (JSON.stringify(n) !== JSON.stringify(URLS)) bad('rail');
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1; await b.close(); })();
