// Courses › + Championnat : un team leader amateur crée un championnat entre amis (visible de ses membres),
// puis y ajoute une course pré-remplie. L'admin voit aussi le bouton.
const { chromium, BASE } = require('../lib');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const fail = (m) => { console.log('ÉCHEC', m); process.exitCode = 1; };
  const p = await b.newPage({ viewport: { width: 390, height: 900 }, deviceScaleFactor: 2 }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html#lang=fr'); await p.waitForTimeout(1500);
  await p.click('.bottom-nav-btn:nth-child(1)'); await p.waitForTimeout(300);
  await p.click('.subnav-btn:has-text("Courses")'); await p.waitForTimeout(500);
  await p.click('[data-pill-group="courses"][data-pill="championnats"]'); await p.waitForTimeout(400);
  if (!(await p.$('[data-champ-new]'))) { fail('pas de bouton + Championnat (team leader)'); }
  await p.evaluate(() => firebase.firestore().collection('events').doc('e1').set({ teamId: 't1' }, { merge: true })); await p.waitForTimeout(300);
  const y1 = await p.evaluate(() => window.__MOCK_DATA.events.e1.dateStart.slice(0, 4));
  await p.click('[data-champ-new]'); await p.waitForTimeout(300);
  await p.fill('#ch-year', y1); await p.dispatchEvent('#ch-year', 'change'); await p.waitForTimeout(200);
  const sugg = await p.$$eval('.ch-rou-item', e => e.map(x => x.innerText.trim())); console.log('roulages proposés:', sugg.join(' ; '));
  if (!sugg.some(x => /Barcelone/.test(x))) fail('roulages du team proposés');
  await p.check('[data-ch-ev="e1"]');
  const kind = await p.$eval('.ch-kind', e => e.innerText); console.log('type:', kind);
  await p.fill('#ch-name', 'Coupe des potes'); await p.fill('#ch-cat', '600'); 
  await p.click('[data-ch-save]'); await p.waitForTimeout(600);
  const saved = await p.evaluate(() => JSON.stringify(Object.values(window.__MOCK_DATA.teams).map(t => t.championships).filter(Boolean)));
  console.log('enregistré:', saved); if (!/Coupe des potes/.test(saved) || !/"kind":"(amis|pro)"/.test(saved)) fail('championnat enregistré dans le team');
  const head = await p.$eval('.champ-head', e => e.innerText.replace(/\n+/g, ' | ')).catch(() => 'absent'); console.log('page:', head);
  if (!/Coupe des potes/i.test(head)) fail('page du championnat');
  const man = await p.$$eval('.card .race-card[data-outing-event]', e => e.map(x => x.innerText.replace(/\n+/g, ' '))); console.log('manches:', man.join(' ; '));
  if (!man.some(x => /Barcelone/i.test(x))) fail('manche affichée');
  await p.screenshot({ path: __dirname + '/../.sortie/championnat-creer.png', fullPage: true });
  await p.click('[data-race-champ]'); await p.waitForTimeout(300);
  const pre = await p.evaluate(() => [document.querySelector('#rc-champ').value, document.querySelector('#rc-cat').value].join(' / ')); console.log('course pré-remplie:', pre);
  if (pre !== 'Coupe des potes / 600') fail('course pré-remplie');
  const srch = await p.$eval('#rc-circuit', e => e.tagName + ':' + e.type + ':' + (e.list ? e.list.options.length : 0)); console.log('circuit:', srch);
  if (!/^INPUT:search:\d+/.test(srch) || /:0$/.test(srch)) fail('circuit en barre de recherche');
  // Admin : bouton présent aussi.
  const a = await b.newPage({ viewport: { width: 390, height: 900 } }); a.on('pageerror', e => errs.push(e.message));
  await a.goto(BASE + 'index.html#lang=fr&admin=1'); await a.waitForTimeout(1800);
  await a.click('.bottom-nav-btn:nth-child(1)'); await a.waitForTimeout(300); await a.click('.subnav-btn:has-text("Courses")'); await a.waitForTimeout(500);
  await a.click('[data-pill-group="courses"][data-pill="championnats"]').catch(() => {}); await a.waitForTimeout(400);
  const ad = !!(await a.$('[data-champ-new]')); console.log('admin bouton:', ad); if (!ad) fail('admin sans bouton');
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  await b.close();
})();
