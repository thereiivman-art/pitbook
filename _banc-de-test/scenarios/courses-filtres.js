// Courses : rangée de filtres (Tous, Vitesse, Endurance, Classic, Inscrit)
// sur Championnats et Calendrier ; les compteurs suivent le filtre.
const { chromium, BASE } = require('../lib');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const fail = (m) => { console.log('ÉCHEC', m); process.exitCode = 1; };
  const p = await b.newPage({ viewport: { width: 390, height: 900 }, deviceScaleFactor: 2 }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html#lang=fr&admin=1'); await p.waitForTimeout(3000);
  await p.waitForFunction(() => localStorage.getItem('cdp-seed-ffm27-races-2026-11-30') === '1', null, { timeout: 30000 }).catch(() => {});
  await p.click('.bottom-nav-btn:nth-child(1)'); await p.waitForTimeout(300);
  await p.click('.subnav-btn[data-view="courses"]'); await p.waitForTimeout(400);
  await p.click('[data-pill-group="courses"][data-pill="championnats"]'); await p.waitForTimeout(400);
  const champs = () => p.$$eval('.champ-card', e => e.map(x => x.innerText.replace(/\n+/g, ' ')));
  const chips = await p.$$eval('[data-cf]', e => e.map(x => x.innerText).join(' / ')); console.log('filtres:', chips);
  if (!/Toutes \/ Vitesse \/ Endurance \/ Classic/.test(chips)) fail('rangée de filtres');
  const nAll = (await champs()).length;
  await p.click('[data-cf="endurance"]'); await p.waitForTimeout(300);
  const endu = await champs(); console.log('Endurance:', endu.length, endu.map(t => t.replace(/^\d+ COURSES /i, '').slice(0, 45)).join(' | '));
  await p.screenshot({ path: __dirname + '/../.sortie/courses-filtres.png' });
  if (endu.length !== 2 || endu.some(t => !/endurance/i.test(t))) fail('Endurance : 2 championnats');
  await p.click('[data-cf="classic"]'); await p.waitForTimeout(300);
  const cl = await champs(); console.log('Classic:', cl.length); if (cl.length !== 1) fail('Classic : 1 championnat');
  await p.click('[data-cf="vitesse"]'); await p.waitForTimeout(300);
  const vi = await champs(); console.log('Vitesse:', vi.length, '| tous:', nAll); if (vi.length !== nAll - 3) fail('Vitesse : le reste');
  // Ouvrir un championnat filtré : toutes ses courses.
  await p.click('[data-cf="endurance"]'); await p.waitForTimeout(300);
  await p.locator('.champ-card', { hasText: /25 POWER/i }).first().click(); await p.waitForTimeout(400);
  const n25 = await p.$$eval('.race-card', e => e.length); console.log('Endurance 25 Power, courses:', n25); if (n25 !== 6) fail('6 courses');
  await p.click('[data-champ-close]'); await p.waitForTimeout(300);
  // Calendrier filtré.
  await p.click('[data-pill-group="courses"][data-pill="calendrier"]'); await p.waitForTimeout(400);
  const cal = await p.$$eval('.race-card', e => e.map(x => x.innerText.replace(/\n+/g, ' ')));
  const when = await p.$$eval('[data-pill-group="courseswhen"]', e => e.map(x => x.innerText).join(' / '));
  console.log('Calendrier Endurance:', cal.length, '| ', when); if (cal.length !== 10 || !/À venir \(10\)/.test(when)) fail('calendrier filtré (10 manches d\'endurance)');
  await p.click('[data-cf="mes"]'); await p.waitForTimeout(300);
  const mes = await p.$$eval('.race-card', e => e.length); console.log('Inscrit:', mes);
  await p.click('[data-cf="tous"]'); await p.waitForTimeout(300);
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  await b.close();
})();
