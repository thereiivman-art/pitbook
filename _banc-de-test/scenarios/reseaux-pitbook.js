// Réseaux de Pitbook : carte « Suivre Pitbook » dans Aide › À propos
// (clair et sombre, mobile) et logos en bas de la colonne de droite sur PC.
const { chromium, BASE } = require('../lib');
const OUT = __dirname + '/../.sortie/';
const URLS = ['https://www.instagram.com/pitbook.fr', 'https://www.tiktok.com/@pitbook.fr', 'https://www.youtube.com/@pitbookfr'];
(async () => { const b = await chromium.launch(); const errs = [];
  for (const scheme of ['light', 'dark']) {
    const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: scheme }); p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + 'index.html#lang=' + (process.argv[2] || 'fr')); await p.waitForTimeout(1500);
    await p.click('#header-me').then(() => p.waitForTimeout(300)).then(() => p.click('#settings-side')); await p.waitForTimeout(400);
    await p.evaluate(() => { const d = document.querySelector('details.set-more'); if (d) d.open = true; });
    await p.click('[data-settings-go="@aide"]').catch(() => {}); await p.waitForTimeout(500);
    const urls = await p.$$eval('.socials-card [data-action="open-external-url"]', l => l.map(x => x.getAttribute('data-url')));
    console.log(scheme, 'carte réseaux:', JSON.stringify(urls)); if (JSON.stringify(urls) !== JSON.stringify(URLS)) process.exitCode = 1;
    const opened = []; await p.exposeFunction('__opened', u => opened.push(u)); await p.evaluate(() => { window.open = u => { window.__opened(u); return null; }; });
    await p.click('.socials-card .ph-link >> nth=0'); await p.waitForTimeout(200); console.log('clic Instagram ouvre :', opened[0]); if (opened[0] !== URLS[0]) process.exitCode = 1;
    const card = await p.$('.socials-card'); await card.scrollIntoViewIfNeeded(); await p.evaluate(() => { const c = document.querySelector('.socials-card').getBoundingClientRect(); window.scrollBy(0, c.top - 230); }); await p.waitForTimeout(200);
    await p.screenshot({ path: OUT + 'reseaux-mobile-' + (scheme === 'light' ? 'clair' : 'sombre') + '.png' });
    await p.close();
  }
  const p = await b.newPage({ viewport: { width: 1400, height: 900 }, colorScheme: 'light' }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html#lang=fr'); await p.waitForTimeout(1800);
  const n = await p.$$eval('.side-rail .socials-mini-btn', l => l.map(x => x.getAttribute('data-url')));
  console.log('PC colonne de droite :', JSON.stringify(n)); if (JSON.stringify(n) !== JSON.stringify(URLS)) process.exitCode = 1;
  await p.evaluate(() => { const r = document.querySelector('.side-rail'); if (r) r.scrollTop = r.scrollHeight; });
  await p.screenshot({ path: OUT + 'reseaux-pc.png' });
  const foot = await p.$('.rail-foot'); if (foot) await foot.screenshot({ path: OUT + 'reseaux-pc-pied.png' });
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1; await b.close(); })();
