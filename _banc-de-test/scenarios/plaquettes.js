// Mon garage › Freins : plaquettes avant / arrière (sessions, tours, km depuis le montage) ;
// Budget : ligne « Plaquettes de frein » dans le détail d'un roulage.
const { chromium, BASE } = require('../lib');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const fail = (m) => { console.log('ÉCHEC', m); process.exitCode = 1; };
  const p = await b.newPage({ viewport: { width: 390, height: 900 }, deviceScaleFactor: 2 }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html#lang=fr'); await p.waitForTimeout(1500);
  await p.click('#header-me'); await p.waitForTimeout(400); await p.click('.subnav-btn[data-view="stats"]'); await p.waitForTimeout(400);
  const pills = await p.$$eval('[data-pill-group="moi"]', e => e.map(x => x.innerText).join(' / ')); console.log('onglets:', pills);
  if (!/Entretien/.test(pills) || /Freins|Pneus/.test(pills)) fail('freins et pneus dans Entretien');
  await p.click('[data-pill-group="moi"][data-pill="entretien"]'); await p.waitForTimeout(500);
  await p.click('[data-pad-new="av"]'); await p.waitForTimeout(300);
  await p.fill('#pad-label', 'Brembo Z04'); await p.fill('#pad-since', '2026-08-01');
  await p.click('[data-pad-save]'); await p.waitForTimeout(600);
  const card = await p.$eval('.pad-card', e => e.innerText.replace(/\n+/g, ' | ')).catch(() => 'absent'); console.log('avant:', card);
  if (!/Brembo Z04/.test(card) || !/session/.test(card) || !/tour/.test(card)) fail('plaquettes avant et usure');
  const saved = await p.evaluate(() => JSON.stringify(Object.values(window.__MOCK_DATA.userPrivate || {}).map(x => x.padSets).filter(Boolean)));
  console.log('enregistré:', saved); if (!/Brembo Z04/.test(saved)) fail('enregistrement privé');
  await p.screenshot({ path: __dirname + '/../.sortie/plaquettes.png' });
  await p.click('[data-pill-group="moi"][data-pill="budget"]'); await p.waitForTimeout(500);
  await p.click('[data-pill-group="budget"][data-pill="mine"]').catch(() => {}); await p.waitForTimeout(300);
  const has = await p.evaluate(() => [...document.querySelectorAll('[data-k="brakes"]')].length); console.log('champs plaquettes dans le budget:', has);
  if (!has) fail('ligne plaquettes dans le budget');
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  await b.close();
})();
