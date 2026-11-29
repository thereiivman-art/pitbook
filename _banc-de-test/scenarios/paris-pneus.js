// Paris en pneus : avant le roulage, je mise (même sur moi) ; après, le pot va aux gagnants
// au prorata des mises (personne n'a trouvé : mises rendues).
const { chromium, BASE } = require('../lib');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const fail = (m) => { console.log('ÉCHEC', m); process.exitCode = 1; };
  // 1. Barcelone (à venir) : parier 30 pneus sur moi, 1er du podium.
  const p = await b.newPage({ viewport: { width: 390, height: 900 }, deviceScaleFactor: 2 }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html#lang=fr&bcn=1'); await p.waitForTimeout(1500);
  await p.evaluate(() => firebase.firestore().collection('users').doc('u1').set({ pneus: { bank: 500, spent: 0 } }, { merge: true })); await p.waitForTimeout(400);
  await p.click('.bottom-nav-btn:nth-child(1)'); await p.waitForTimeout(400);
  await p.click('[data-outing-event="eBcn"]'); await p.waitForTimeout(600);
  const card = await p.$eval('.bet-card', e => e.innerText.replace(/\n+/g, ' | ')).catch(() => 'absent'); console.log('carte:', card);
  if (!/Paris entre amis/i.test(card)) fail('carte des paris');
  await p.click('[data-bet-open="eBcn"]'); await p.waitForTimeout(300);
  await p.selectOption('#bet-q', 'podium'); await p.selectOption('#bet-pick', 'Alex'); await p.selectOption('#bet-pos', '1'); await p.selectOption('#bet-stake', '30');
  await p.click('[data-bet-save]'); await p.waitForTimeout(1500);
  const st = await p.evaluate(() => JSON.stringify({ bets: window.__MOCK_DATA.users.u1.bets, pneus: window.__MOCK_DATA.users.u1.pneus && window.__MOCK_DATA.users.u1.pneus.spent }));
  console.log('enregistré:', st); if (!/"q":"podium","pick":"Alex","stake":30/.test(st) || !/"pneus":30/.test(st)) fail('pari et mise débitée');
  await p.evaluate(() => { const x = document.querySelector('.bet-card'); if (x) x.scrollIntoView({ block: 'center' }); });
  await p.screenshot({ path: __dirname + '/../.sortie/paris-pneus.png' });
  // 2. Roulage fini il y a 5 jours : Alex le plus rapide ; Alex a misé 20 sur lui, Sam 30 sur lui.
  const q = await b.newPage({ viewport: { width: 390, height: 900 } }); q.on('pageerror', e => errs.push(e.message)); q.on('console', m => { if (/paris/.test(m.text())) console.log('console:', m.text()); });
  await q.goto(BASE + 'index.html#lang=fr'); await q.waitForTimeout(1200);
  await q.evaluate(() => { const db = firebase.firestore(), d = (n) => { const x = new Date(); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
    db.collection('events').doc('ePast').set({ id: 'ePast', circuit: 'Lédenon', dateStart: d(-5), dateEnd: d(-5), riders: ['Alex', 'Sam'] });
    db.collection('sessions').doc('pa').set({ id: 'pa', rider: 'Alex', circuit: 'Lédenon', date: d(-5), laps: [95.1, 94.2] });
    db.collection('sessions').doc('ps').set({ id: 'ps', rider: 'Sam', circuit: 'Lédenon', date: d(-5), laps: [96.3, 95.0] });
    db.collection('users').doc('u2').set({ bets: { ePast: { picks: [{ q: 'best', pick: 'Sam', stake: 30, at: 1 }], at: 1 } } }, { merge: true });
    db.collection('users').doc('u1').set({ pneus: { bank: 100, spent: 20 }, bets: { ePast: { picks: [{ q: 'best', pick: 'Alex', stake: 20, at: 1 }], at: 1 } } }, { merge: true }); });
  await q.waitForTimeout(13000);
  const res = await q.evaluate(() => JSON.stringify({ paid: (window.__MOCK_DATA.users.u1.bets.ePast || {}).paid, bank: window.__MOCK_DATA.users.u1.pneus.bank }));
console.log('règlement:', res); if (!/"paid":50/.test(res)) fail('pot de 50 pour Alex');
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  await b.close();
})();
