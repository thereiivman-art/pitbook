// Chrono : « Prochain roulage » = un roulage où je suis inscrit, même en admin / team leader
// (Cartagena du team affiché alors que le pilote n'y va pas).
const { chromium, BASE } = require('../lib');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const fail = (m) => { console.log('ÉCHEC', m); process.exitCode = 1; };
  const p = await b.newPage({ viewport: { width: 390, height: 900 } }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html#lang=fr&admin=1'); await p.waitForTimeout(1500);
  await p.evaluate(() => { const d = new Date(Date.now() + 3 * 86400000), k = d.toISOString().slice(0, 10);
    firebase.firestore().collection('events').doc('eCart').set({ id: 'eCart', teamId: 't1', circuit: 'Cartagena', dateStart: k, dateEnd: k, riders: ['Sam'] }); });
  await p.waitForTimeout(500);
  await p.click('.bottom-nav-btn:nth-child(2)'); await p.waitForTimeout(700);
  const nx = await p.$eval('.chrono-next-circuit', e => e.innerText).catch(() => 'aucun'); console.log('prochain roulage:', nx);
  if (/Cartagena/i.test(nx)) fail('roulage du team où je ne suis pas inscrit');
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  await b.close();
})();
