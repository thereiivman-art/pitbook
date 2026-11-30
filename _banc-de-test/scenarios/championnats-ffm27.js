// Étape 2 : les championnats de France de vitesse et d'endurance 2027 (FFM)
// sont créés une fois depuis la session admin, une course par manche, et
// apparaissent dans Courses › Championnats.
const { chromium, BASE } = require('../lib');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const fail = (m) => { console.log('ÉCHEC', m); process.exitCode = 1; };
  const p = await b.newPage({ viewport: { width: 390, height: 900 } }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html#lang=fr&admin=1'); await p.waitForTimeout(3000);
  await p.waitForFunction(() => localStorage.getItem('cdp-seed-ffm27-races-2026-11-30') === '1', null, { timeout: 30000 }).catch(() => {});
  const r = await p.evaluate(() => { const e = Object.values(window.__MOCK_DATA.events).filter(x => /^ffm27-/.test(x.id)); const by = {}; e.forEach(x => { by[x.championship] = (by[x.championship] || 0) + 1; }); return { n: e.length, by, ok: e.every(x => x.kind === 'course' && x.organizer && /FFM/.test(x.practicalInfo)) }; });
  console.log('manches:', r.n, JSON.stringify(r.by)); if (r.n !== 33 || !r.ok) fail('33 manches FFM');
  await p.waitForFunction(() => localStorage.getItem('cdp-seed-intl27-races-2026-11-30') === '1', null, { timeout: 30000 }).catch(() => {});
  const idm = await p.evaluate(() => Object.values(window.__MOCK_DATA.events).filter(x => /^idm27-/.test(x.id)).map(x => x.circuit + ' ' + x.dateStart));
  console.log('IDM:', idm.length, idm.join(', ')); if (idm.length !== 7) fail('7 manches IDM');
  await p.waitForFunction(() => localStorage.getItem('cdp-seed-civ27-races-2026-11-30') === '1', null, { timeout: 30000 }).catch(() => {});
  const civ = await p.evaluate(() => Object.values(window.__MOCK_DATA.events).filter(x => /^civ27-/.test(x.id)).length);
  console.log('CIV:', civ); if (civ !== 6) fail('6 manches CIV');
  await p.waitForFunction(() => localStorage.getItem('cdp-seed-bsb27-races-2026-11-30') === '1', null, { timeout: 30000 }).catch(() => {});
  const bsb = await p.evaluate(() => Object.values(window.__MOCK_DATA.events).filter(x => /^bsb27-/.test(x.id)).length);
  console.log('BSB:', bsb); if (bsb !== 11) fail('11 manches BSB');
  await p.click('.bottom-nav-btn:nth-child(1)'); await p.waitForTimeout(300);
  await p.click('.subnav-btn[data-view="courses"]'); await p.waitForTimeout(500);
  await p.click('[data-pill-group="courses"][data-pill="championnats"]').catch(() => {}); await p.waitForTimeout(500);
  await p.screenshot({ path: __dirname + '/../.sortie/champ-ffm27.png', fullPage: true });
  const txt = await p.evaluate(() => document.body.innerText);
  const seen = ['FSBK', 'Promosport', 'Endurance 25', 'Classic', 'Féminin', 'PMR', 'd\'Endurance', 'IDM', 'CIV', 'BSB'].filter(k => txt.toLowerCase().indexOf(k.toLowerCase()) !== -1);
  console.log('dans Championnats:', seen.join(', ')); if (seen.length < 10) fail('championnats visibles');
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  await b.close();
})();
