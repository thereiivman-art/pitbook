// Barre du bas : cachée en descendant ; une petite remontée (30 px) ne la fait pas revenir,
// une vraie remontée (100 px) oui, et en haut de page aussi.
const { chromium, BASE } = require('../lib');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const fail = (m) => { console.log('ÉCHEC', m); process.exitCode = 1; };
  const p = await b.newPage({ viewport: { width: 390, height: 700 }, hasTouch: true }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html#lang=fr'); await p.waitForTimeout(1500);
  await p.click('.bottom-nav-btn:nth-child(3)'); await p.waitForTimeout(700);
  const mini = () => p.evaluate(() => document.documentElement.classList.contains('nav-mini'));
  const by = async (dy) => { const steps = Math.ceil(Math.abs(dy) / 10); for (let i = 0; i < steps; i++) { await p.evaluate((d) => window.scrollBy(0, d), Math.sign(dy) * 10); await p.waitForTimeout(25); } await p.waitForTimeout(150); };
  await by(600); const a = await mini(); console.log('après descente:', a); if (!a) fail('cachée en descendant');
  await by(-30); const c = await mini(); console.log('après petite remontée:', c); if (!c) fail('revient au moindre geste');
  await by(-100); const d = await mini(); console.log('après vraie remontée:', d); if (d) fail('ne revient pas');
  await by(200); await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(200); const e = await mini(); console.log('en haut:', e); if (e) fail('en haut de page');
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  await b.close();
})();
