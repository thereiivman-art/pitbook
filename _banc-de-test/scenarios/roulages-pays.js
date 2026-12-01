// Roulages › Tous : une rangée de pays (ceux des roulages listés, avec leur
// nombre) ; un pays choisi ne garde que ses circuits ; « Tous » revient.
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
  const pills = await p.$$eval('[data-td-country]', e => e.map(x => x.innerText.trim()));
  console.log('pays:', pills.join(' | '));
  if (!pills.length || !/^Tous \d+/.test(pills[0]) || !pills.some(x => /^Espagne \d+/.test(x)) || !pills.some(x => /^Italie \d+/.test(x))) fail('rangée des pays');
  const rows = async () => p.$$eval('.outings-card .event-row, .outings-card .outing-row', e => e.map(x => x.innerText.replace(/\n+/g, ' ')).join(' ; '));
  await p.click('[data-td-country="ES"]'); await p.waitForTimeout(400);
  const es = await rows(); console.log('Espagne:', es.slice(0, 220));
  if (!/Jerez/.test(es) || !/Almería II/.test(es) || /Lédenon|Mugello/.test(es)) fail('seulement l\'Espagne');
  await p.screenshot({ path: __dirname + '/../.sortie/roulages-pays.png' });
  await p.click('[data-td-country=""]'); await p.waitForTimeout(400);
  const all = await rows(); if (!/Lédenon/.test(all) || !/Mugello/.test(all)) fail('Tous revient');
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  await b.close();
})();
