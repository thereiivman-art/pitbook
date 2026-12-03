// Moi › Entretien : vidange notée avec « tous les N jours de piste »,
// jours de piste comptés depuis, « À prévoir » une fois le seuil atteint,
// rappel dans Ma prépa ; « Fait » relance le compteur ; Autre avec un nom.
const { chromium, BASE } = require('../lib');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const fail = (m) => { console.log('ÉCHEC', m); process.exitCode = 1; };
  const p = await b.newPage({ viewport: { width: 390, height: 900 } }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html#lang=fr'); await p.waitForTimeout(1500);
  await p.click('#header-me'); await p.waitForTimeout(400); await p.click('.subnav-btn[data-view="stats"]'); await p.waitForTimeout(400);
  const pills = await p.$$eval('[data-pill-group="moi"]', e => e.map(x => x.innerText).join(' / ')); console.log('onglets:', pills);
  if (!/Entretien/.test(pills)) fail('onglet Entretien');
  await p.click('[data-pill-group="moi"][data-pill="entretien"]'); await p.waitForTimeout(500);
  const card = () => p.$eval('.maint-card', e => e.innerText.replace(/\n+/g, ' | ')).catch(() => 'absent');
  console.log('vide:', await card());
  // Vidange il y a longtemps, à refaire tous les 1 jour de piste : à prévoir.
  await p.click('[data-maint-new]'); await p.waitForTimeout(300);
  await p.selectOption('#maint-kind', 'vidange'); await p.fill('#maint-date', '2025-01-01'); await p.fill('#maint-every', '1');
  await p.click('[data-maint-save]'); await p.waitForTimeout(600);
  const c1 = await card(); console.log('vidange:', c1);
  if (!/Vidange/.test(c1) || !/jours? de piste depuis/.test(c1)) fail('vidange et jours de piste');
  if (!/À prévoir/i.test(c1)) fail('À prévoir quand le seuil est atteint');
  // Autre : nom obligatoire.
  await p.click('[data-maint-new]'); await p.waitForTimeout(300);
  await p.selectOption('#maint-kind', 'autre'); await p.click('[data-maint-save]'); await p.waitForTimeout(300);
  if (!(await p.$('#mini-sheet'))) fail('Autre sans nom refusé');
  await p.fill('#maint-label', 'Bougies'); await p.fill('#maint-date', '2099-01-01'); await p.click('[data-maint-save]'); await p.waitForTimeout(600);
  const c2 = await card(); console.log('autre:', c2);
  if (!/Bougies/.test(c2)) fail('Autre : Bougies');
  await p.screenshot({ path: require('path').join(__dirname, '..', '.sortie', 'entretien.png'), fullPage: true });
  const saved = await p.evaluate(() => JSON.stringify(Object.values(window.__MOCK_DATA.userPrivate || {}).map(x => x.maintenance).filter(Boolean)));
  console.log('enregistré:', saved); if (!/vidange/.test(saved) || !/Bougies/.test(saved)) fail('enregistrement privé');
  // Rappel dans Ma prépa.
  await p.click('.bottom-nav-btn.bottom-nav-main'); await p.waitForTimeout(400); await p.click('#root [data-view="planning"]'); await p.waitForTimeout(500);
  await p.click('[data-cpill-group="planning"][data-cpill="prepa"]').catch(() => {}); await p.waitForTimeout(300);
  await p.click('[data-cpill-group="prepsub"][data-cpill="moto"]').catch(() => {}); await p.waitForTimeout(300);
  const due = await p.$eval('.maint-due', e => e.innerText.replace(/\s+/g, ' ')).catch(() => 'absent'); console.log('ma prépa:', due);
  if (!/Entretien à prévoir.*Vidange/.test(due)) fail('rappel dans Ma prépa');
  await p.click('.maint-due [data-moi-go]'); await p.waitForTimeout(600);
  if (!(await p.$('.maint-card'))) fail('Voir ouvre Entretien');
  // Fait : nouvelle vidange aujourd'hui, le seuil est repris, plus à prévoir.
  await p.click('.maint-is-due [data-maint-done]'); await p.waitForTimeout(300);
  console.log('seuil repris:', await p.$eval('#maint-every', e => e.value));
  if (await p.$eval('#maint-every', e => e.value) !== '1') fail('seuil repris');
  await p.click('[data-maint-save]'); await p.waitForTimeout(600);
  const c3 = await card(); console.log('après Fait:', c3);
  if (/À prévoir/i.test(c3)) fail('plus à prévoir après Fait');
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  await b.close();
})();
