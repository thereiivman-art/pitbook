// Ma page › Saisons : un roulage peut compter plusieurs jours de piste.
// Barcelone 2 jours = 1 roulage ; Jerez 3 jours (chronos sur 2) = 1 roulage de 3 jours ;
// Portimão 2 jours puis Jerez 2 jours = 2 roulages.
const { chromium, BASE } = require('../lib');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const fail = (m) => { console.log('ÉCHEC', m); process.exitCode = 1; };
  const p = await b.newPage({ viewport: { width: 390, height: 900 }, deviceScaleFactor: 2 }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html#lang=fr'); await p.waitForTimeout(1500);
  const stats = async () => {
    await p.evaluate(() => window.scrollTo(0, 0)); await p.click('#header-me'); await p.waitForTimeout(600);
    await p.click('.mp-tabs [data-mp-tab="saisons"]').catch(() => {}); await p.waitForTimeout(400);
    await p.click('[data-season-year="2025"]').catch(() => {}); await p.waitForTimeout(300);
    return p.$eval('.season-hero .season-stats', e => e.innerText.replace(/\n+/g, ' ')).catch(() => 'absent');
  };
  const nums = (t) => (t.match(/(\d+)\s*jours? de piste\s*(\d+)\s*roulages?/) || []).slice(1).map(Number);
  const s0 = await stats(); console.log('avant:', s0); const [d0, r0] = nums(s0).length ? nums(s0) : [0, 0];
  await p.evaluate(() => { const db = firebase.firestore();
    const ev = (id, c, a, z) => db.collection('events').doc(id).set({ id, circuit: c, dateStart: a, dateEnd: z, riders: ['Alex'] });
    const se = (id, c, d, e) => db.collection('sessions').doc(id).set({ id, rider: 'Alex', circuit: c, date: d, laps: [110, 109], eventId: e });
    ev('sB', 'Barcelone', '2025-03-10', '2025-03-11'); se('sB1', 'Barcelone', '2025-03-10', 'sB'); se('sB2', 'Barcelone', '2025-03-11', 'sB');
    ev('sJ', 'Jerez', '2025-04-14', '2025-04-16'); se('sJ1', 'Jerez', '2025-04-14', 'sJ'); se('sJ2', 'Jerez', '2025-04-16', 'sJ');
    ev('sP', 'Portimão', '2025-09-20', '2025-09-21'); se('sP1', 'Portimão', '2025-09-20', 'sP'); se('sP2', 'Portimão', '2025-09-21', 'sP');
    ev('sK', 'Jerez', '2025-09-23', '2025-09-24'); se('sK1', 'Jerez', '2025-09-23', 'sK'); se('sK2', 'Jerez', '2025-09-24', 'sK');
    // Sans événement : 2 jours d'affilée au Mans = 1 roulage.
    se('sL1', 'Le Mans', '2025-06-02', null); se('sL2', 'Le Mans', '2025-06-03', null); });
  await p.waitForTimeout(600);
  const s = await stats(); console.log('saison 2025:', s);
  const [d1, r1] = nums(s); console.log('ajoutés :', (d1 - d0) + ' jours,', (r1 - r0) + ' roulages');
  if (d1 - d0 !== 11 || r1 - r0 !== 5) fail('+11 jours de piste, +5 roulages');
  const tiles = await p.$$eval('.season-tile', e => e.map(x => x.innerText.replace(/\n+/g, ' '))); console.log('roulages:', tiles.join(' ; '));
  if (!tiles.some(x => /Jerez.*3\sjours/.test(x))) fail('Jerez : 3 jours');
  await p.evaluate(() => { const x = document.querySelector('.season-hero'); if (x) x.scrollIntoView({ block: 'start' }); });
  await p.screenshot({ path: __dirname + '/../.sortie/saison-roulages.png' });
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  await b.close();
})();
