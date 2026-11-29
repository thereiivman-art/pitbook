// Gérer › Course : session « format course » (5 tours, tour de lancement chronométré non compté).
// Avant : ordre de départ au meilleur chrono. Après : classement au temps cumulé.
// Exemple : 5 × 2'07"000 = 10'35"000 bat 2'06"000 + 4 × 2'08"000 = 10'38"000.
const { chromium, BASE } = require('../lib');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const fail = (m) => { console.log('ÉCHEC', m); process.exitCode = 1; };
  const p = await b.newPage({ viewport: { width: 390, height: 900 }, deviceScaleFactor: 2 }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html#lang=fr&bcn=1'); await p.waitForTimeout(1800);
  await p.click('.bottom-nav-btn:nth-child(1)'); await p.waitForTimeout(400);
  await p.click('[data-outing-event="eBcn"]'); await p.waitForTimeout(600);
  await p.click('[data-action="manage-from-outing"]'); await p.waitForTimeout(500);
  await p.click('[data-pill-group="evmanage"][data-pill="course"]'); await p.waitForTimeout(400);
  await p.fill('#rf-label', 'Course 600'); await p.selectOption('#rf-day', '2026-11-26'); await p.fill('#rf-time', '16h10'); await p.fill('#rf-laps', '5');
  await p.click('[data-rf-add="eBcn"]'); await p.waitForTimeout(500);
  const rf = await p.evaluate(() => JSON.stringify(window.__MOCK_DATA.events.eBcn.raceFormats)); console.log('enregistré:', rf);
  if (!/"time":"16h10"/.test(rf) || !/"laps":5/.test(rf) || !/"launchLap":true/.test(rf)) fail('session course enregistrée');
  const fiche = async () => {
    await p.evaluate(() => window.scrollTo(0, 0)); await p.click('.bottom-nav-btn:nth-child(1)'); await p.waitForTimeout(400);
    await p.click('.subnav-btn:has-text("Roulages")').catch(() => {}); await p.waitForTimeout(300);
    await p.evaluate(() => { const r = document.querySelector('.outing-row[data-outing-event="eBcn"]'); if (r) r.click(); }); await p.waitForTimeout(700);
    await p.click('[data-hor-day="2026-11-26"]').catch(() => {}); await p.waitForTimeout(300);
    return p.$eval('.rf-card', e => e.innerText.replace(/\n+/g, ' | ')).catch(() => 'absent');
  };
  const before = await fiche(); console.log('avant:', before);
  if (!/Ordre de départ/i.test(before)) fail('ordre de départ');
  await p.evaluate(() => { const db = firebase.firestore();
    db.collection('sessions').doc('rfA').set({ id: 'rfA', rider: 'Alex', circuit: 'Barcelone', date: '2026-11-26', slotStart: 970, slotEnd: 990, laps: [140, 127, 127, 127, 127, 127], eventId: 'eBcn' });
    db.collection('sessions').doc('rfS').set({ id: 'rfS', rider: 'Sam', circuit: 'Barcelone', date: '2026-11-26', slotStart: 970, slotEnd: 990, laps: [140, 126, 128, 128, 128, 128], eventId: 'eBcn' }); });
  await p.waitForTimeout(600);
  const after = await fiche(); console.log('après:', after);
  if (!/1 \| Alex \| 10.35.000/.test(after) || !/2 \| Sam \| 10.38.000 \| \+3/.test(after)) fail('classement au temps cumulé');
  await p.evaluate(() => { const x = document.querySelector('.rf-card'); if (x) x.scrollIntoView({ block: 'center' }); });
  await p.screenshot({ path: __dirname + '/../.sortie/format-course.png' });
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  await b.close();
})();
