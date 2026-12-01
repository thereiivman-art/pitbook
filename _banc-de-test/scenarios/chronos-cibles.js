// Chronos des autres : au démarrage, seulement les 12 derniers mois (ceux
// d'un ami de 2024 ne sont pas lus) ; sa page charge tout son historique ;
// les miens restent tous chargés.
const { chromium, BASE } = require('../lib');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const fail = (m) => { console.log('ÉCHEC', m); process.exitCode = 1; };
  const p = await b.newPage({ viewport: { width: 390, height: 900 } }); p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => {
    let v; Object.defineProperty(window, '__MOCK_DATA', { configurable: true, get() { return v; }, set(x) {
      x.sessions = x.sessions || {};
      const s = (id, rider, date) => { x.sessions[id] = { id, rider, date, circuit: 'Carole', laps: [62.5, 61.9], createdAt: 1 }; };
      s('zOldSam', 'Sam', '2024-05-01'); s('zNewSam', 'Sam', '2026-10-01'); s('zOldMe', 'Alex', '2023-04-02');
      v = x;
    } });
  });
  await p.goto(BASE + 'index.html#lang=fr'); await p.waitForTimeout(3000);
  const reads = () => p.evaluate(() => Object.keys((window.__mockReads || {}).sessions || {}));
  const r0 = await reads(); console.log('au démarrage:', r0.filter(id => /^z/.test(id)).join(', '));
  if (!r0.includes('zNewSam')) fail('chrono récent d\'un ami lu');
  if (!r0.includes('zOldMe')) fail('tous mes chronos lus');
  if (r0.includes('zOldSam')) fail('ancien chrono d\'un ami pas lu au démarrage');
  await p.click('.bottom-nav-btn:nth-child(3)'); await p.waitForTimeout(600);
  await p.evaluate(() => { const a = document.createElement('span'); a.setAttribute('data-person-link', 'Sam'); a.id = 'go-sam'; a.textContent = 'Sam'; (document.querySelector('#root .card') || document.getElementById('root')).appendChild(a); });
  await p.click('#go-sam');
  await p.waitForTimeout(1200);
  console.log('page ouverte:', await p.$eval('.person-name', e => e.innerText).catch(() => '?'));
  const r1 = await reads(); console.log('après sa page:', r1.filter(id => /^z/.test(id)).join(', '));
  if (!r1.includes('zOldSam')) fail('historique complet de Sam sur sa page');
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  await b.close();
})();
