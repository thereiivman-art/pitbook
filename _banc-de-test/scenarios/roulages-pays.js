// Roulages › Tous : barre de recherche et bouton Filtres ; le panneau range
// Catégorie et Pays (ceux des roulages listés, avec leur nombre) ; un pays
// choisi ne garde que ses circuits et compte sur le bouton ; « Tous » revient.
// Teams › Découvrir : même barre (nom, pays…) et mêmes filtres rangés.
const { chromium, BASE } = require('../lib');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const fail = (m) => { console.log('ÉCHEC', m); process.exitCode = 1; };
  const p = await b.newPage({ viewport: { width: 390, height: 900 }, deviceScaleFactor: 2 }); p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => {
    let v; Object.defineProperty(window, '__MOCK_DATA', { configurable: true, get() { return v; }, set(x) {
      x.teams = x.teams || {}; x.events = x.events || {};
      x.teams.tpa = { id: 'tpa', name: 'Pistes Sud', teamPro: true, visibility: 'all', discipline: 'moto', memberCount: 1 };
      const ev = (id, circuit, d) => { x.events[id] = { id, teamId: 'tpa', circuit, dateStart: d, dateEnd: d, riders: [], eventVisibility: 'public', discipline: 'moto' }; };
      ev('pa1', 'Jerez', '2027-02-10'); ev('pa2', 'Valence', '2027-03-04'); ev('pa3', 'Lédenon', '2027-04-01'); ev('pa4', 'Mugello', '2027-05-12'); ev('pa5', 'Almería II', '2027-02-20');
      v = x;
    } });
  });
  await p.goto(BASE + 'index.html#lang=fr'); await p.waitForTimeout(2500);
  await p.click('.bottom-nav-btn:nth-child(1)'); await p.waitForTimeout(300);
  await p.click('.subnav-btn[data-view="carnet"]').catch(() => {}); await p.waitForTimeout(300);
  await p.click('.pill-btn[data-cards-mode="tous"]'); await p.waitForTimeout(700);
  if (await p.$('[data-td-country]')) fail('pays rangés tant que Filtres est fermé');
  await p.click('[data-search-filters="roulages"]'); await p.waitForTimeout(300);
  const pills = await p.$$eval('[data-td-country]', e => e.map(x => x.innerText.trim()));
  console.log('pays:', pills.join(' | '));
  if (!pills.length || !/^Tous \d+/.test(pills[0]) || !pills.some(x => /^Espagne \d+/.test(x)) || !pills.some(x => /^Italie \d+/.test(x))) fail('rangée des pays');
  const rows = async () => p.$$eval('.outings-card .event-row, .outings-card .outing-row', e => e.map(x => x.innerText.replace(/\n+/g, ' ')).join(' ; '));
  await p.click('[data-td-country="ES"]'); await p.waitForTimeout(400);
  const badge = await p.$eval('[data-search-filters="roulages"] .search-filter-count', e => e.innerText).catch(() => '');
  console.log('filtres actifs:', badge); if (badge !== '1') fail('nombre de filtres actifs sur le bouton');
  const es = await rows(); console.log('Espagne:', es.slice(0, 220));
  if (!/Jerez/.test(es) || !/Almería II/.test(es) || /Lédenon|Mugello/.test(es)) fail('seulement l\'Espagne');
  await p.screenshot({ path: __dirname + '/../.sortie/roulages-pays.png' });
  await p.click('[data-td-country=""]'); await p.waitForTimeout(400);
  const all = await rows(); if (!/Lédenon/.test(all) || !/Mugello/.test(all)) fail('Tous revient');
  // Teams › Découvrir : recherche par nom, filtre par pays.
  await p.evaluate(() => { const c = firebase.firestore().collection('teams'); c.doc('tes').set({ id: 'tes', name: 'Tandas Sol', teamPro: true, visibility: 'all', discipline: 'moto', country: 'ES', memberCount: 1 }); c.doc('tit').set({ id: 'tit', name: 'Pista Nord', teamPro: true, visibility: 'all', discipline: 'moto', country: 'IT', memberCount: 1 }); }); await p.waitForTimeout(400);
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.click('.subnav-btn[data-view="team"]'); await p.waitForTimeout(500);
  await p.click('[data-pill-group="teams"][data-pill="discover"]').catch(() => {}); await p.waitForTimeout(500);
  const tiles = () => p.$$eval('.team-tile-grid', e => e.map(x => x.innerText.replace(/\n+/g, ' ')).join(' ; '));
  if (!(await p.$('#team-search'))) fail('barre de recherche dans Découvrir');
  await p.fill('#team-search', 'tandas'); await p.waitForTimeout(500);
  const t1 = await tiles(); console.log('recherche « tandas »:', t1.slice(0, 120));
  if (!/Tandas Sol/.test(t1) || /Pista Nord/.test(t1)) fail('recherche par nom');
  await p.fill('#team-search', ''); await p.waitForTimeout(400);
  await p.click('[data-search-filters="teams"]'); await p.waitForTimeout(300);
  await p.click('[data-team-country="IT"]'); await p.waitForTimeout(400);
  const t2 = await tiles(); console.log('Italie:', t2.slice(0, 120));
  if (!/Pista Nord/.test(t2) || /Tandas Sol/.test(t2)) fail('filtre pays des teams');
  await p.screenshot({ path: __dirname + '/../.sortie/teams-recherche.png' });
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  await b.close();
})();
