// Catalogue compact (#cat=1 : fonctions simulées) : à l'ouverture, ni la
// collection teams, ni tous les Team Leaders, ni tous les circuits ; Teams
// › Découvrir et Roulages › Tous viennent du catalogue ; un roulage ouvert
// se lit en entier ; le podium « Tous les membres » vient des records.
const { chromium, BASE } = require('../lib');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const fail = (m) => { console.log('ÉCHEC', m); process.exitCode = 1; };
  const p = await b.newPage({ viewport: { width: 390, height: 900 } }); p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => {
    let v; Object.defineProperty(window, '__MOCK_DATA', { configurable: true, get() { return v; }, set(x) {
      x.teams = x.teams || {}; x.events = x.events || {}; x.sessions = x.sessions || {};
      x.teams.cpro = { id: 'cpro', logoURL: 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#c8261f"/><!--' + 'x'.repeat(2000) + '--></svg>'), name: 'Catalogue Pro', teamPro: true, visibility: 'all', discipline: 'moto', country: 'ES', memberCount: 1 };
      x.events.cev = { id: 'cev', teamId: 'cpro', circuit: 'Jerez', dateStart: '2027-03-10', dateEnd: '2027-03-11', riders: [], eventVisibility: 'public', discipline: 'moto', practicalInfo: 'Accueil 7h, paddock B' };
      x.sessions.crec = { id: 'crec', rider: 'Sam', date: '2026-10-02', circuit: 'Carole', laps: [58.4, 57.9], certifiedBy: 'Lea', createdAt: 1 };
      v = x;
    } });
  });
  await p.goto(BASE + 'index.html#lang=fr&cat=1'); await p.waitForTimeout(3000);
  const reads = () => p.evaluate(() => { const r = window.__mockReads || {}; return { teams: Object.keys(r.teams || {}), tm: Object.keys(r.teamMembers || {}), circuits: Object.keys(r.circuits || {}) }; });
  const r0 = await reads(); console.log('au démarrage : teams', r0.teams.length, '| teamMembers', r0.tm.length, '| circuits', r0.circuits.length);
  if (r0.teams.includes('cpro')) fail('collection teams pas lue en entier');
  if (r0.circuits.length) fail('circuits pas lus en entier');
  await p.click('.bottom-nav-btn:nth-child(1)'); await p.waitForTimeout(300);
  await p.click('.subnav-btn[data-view="team"]'); await p.waitForTimeout(500);
  await p.click('[data-pill-group="teams"][data-pill="discover"]').catch(() => {}); await p.waitForTimeout(500);
  const disc = await p.evaluate(() => document.body.innerText); console.log('Découvrir : Catalogue Pro', /Catalogue Pro/.test(disc));
  if (!/Catalogue Pro/.test(disc)) fail('team du catalogue dans Découvrir');
  // Logo trop lourd pour le catalogue : lu à part au premier affichage, puis gardé sur l'appareil.
  await p.waitForTimeout(600);
  const logo = await p.evaluate(() => [...document.querySelectorAll('img')].some(i => /^data:image\/svg/.test(i.src) && i.offsetParent));
  const logoGets = await p.evaluate(() => (window.__mockDocGets || {})['teams/cpro'] || 0);
  const cached = await p.evaluate(() => !!localStorage.getItem('pb-timg-cpro'));
  console.log('logo du team affiché:', logo, '| lu à part:', logoGets, '| gardé:', cached);
  if (!logo || !logoGets || !cached) fail('logo des teams du catalogue');
  await p.click('.subnav-btn[data-view="carnet"]').catch(() => {}); await p.waitForTimeout(300);
  await p.click('.pill-btn[data-cards-mode="tous"]'); await p.waitForTimeout(800);
  const tous = await p.$$eval('.outings-card .event-row', e => e.map(x => x.innerText.replace(/\n+/g, ' ')).join(' ; ')); console.log('Tous :', tous.slice(0, 120));
  if (!/Jerez/.test(tous)) fail('roulage public du catalogue dans Tous');
  await p.locator('.outings-card .event-row', { hasText: 'Jerez' }).first().click(); await p.waitForTimeout(1200);
  const got = await p.evaluate(() => (window.__mockDocGets || {})['events/cev'] || 0);
  console.log('roulage ouvert, version complète lue :', got > 0);
  if (!got) fail('version complète lue à l\'ouverture');
  // Podium « Tous les membres » : depuis les records, sans relire tous les chronos.
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.click('.bottom-nav-btn:nth-child(1)'); await p.waitForTimeout(400);
  await p.click('#header-me'); await p.waitForTimeout(700);
  await p.click('.mp-tabs [data-mp-tab="perfs"]').catch(() => {}); await p.waitForTimeout(500);
  await p.click('[data-podium-scope="tous"]').catch(() => {}); await p.waitForTimeout(800);
  const podium = await p.$$eval('#moi-podium .podium-card', e => e.map(x => x.innerText.replace(/\s+/g, ' ').slice(0, 90)).join(' | '));
  const sessAll = await p.evaluate(() => Object.keys(((window.__mockReads || {}).sessions) || {}).length);
  const zone = await p.evaluate(() => { const z = document.querySelector('.podium-scope'); return z ? z.parentElement.innerText : 'pas de podium'; });
  console.log('podium tous :', podium, '| chronos lus :', sessAll, '|', zone.replace(/\n+/g, ' ').slice(0, 300));
  if (!/Sam/.test(podium)) fail('podium Tous depuis les records');
  const st = await p.evaluate(() => { const e = (window.__MOCK_DATA.events || {}).cev; return e && e.practicalInfo; }); if (!/paddock/.test(st || '')) fail('infos pratiques intactes');
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  await b.close();
})();
