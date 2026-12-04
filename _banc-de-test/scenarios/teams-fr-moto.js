// Étape 1 : les 21 organisateurs moto français validés sont créés depuis la
// session admin (team PRO, discipline moto, site, admin Team Leader), une
// seule fois ; une team du même nom déjà créée par quelqu'un n'est pas doublée.
const { chromium, BASE, openAdmin } = require('../lib');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const fail = (m) => { console.log('ÉCHEC', m); process.exitCode = 1; };
  const p = await b.newPage({ viewport: { width: 390, height: 900 } }); p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => {
    let v; Object.defineProperty(window, '__MOCK_DATA', { configurable: true, get() { return v; }, set(x) {
      x.teams = x.teams || {}; x.teams.pl = { id: 'pl', name: 'Piste libre', createdBy: 'Sam', memberCount: 1 }; v = x;
    } });
  });
  await p.addInitScript(() => { window.__newOrgIds = ['slider-endurance', 'moto-ain', 'born-to-run', 'tbo', 'mc-airbus-nantes', 'action-racing-team', 'activbike', 'racing-team-experience', 'envie2rouler', 'paddock-academy', 'aspi-racing', 'grt-days', 'jl-racing', 'sunday-ride-classic']; });
  await p.goto(BASE + 'index.html#lang=fr&admin=1'); await p.waitForTimeout(6000);
  const r = await p.evaluate(() => {
    const t = window.__MOCK_DATA.teams, m = window.__MOCK_DATA.teamMembers || {};
    const ids = ['acces-piste-moto', 'team-lh-racing', 'h2s-moto', 'team-18-sapeurs-pompiers', 'tt-superpole'];
    return { n: Object.keys(t).filter(k => t[k].country === 'FR' && t[k].discipline === 'moto' && !(window.__newOrgIds || []).includes(k)).length,
      ok: ids.every(id => t[id] && t[id].teamPro === true && /^https:/.test(t[id].website || '') && t[id].visibility === 'all'),
      leader: !!m['h2s-moto_' + (Object.values(window.__MOCK_DATA.users).find(u => u.email === 'admin@example.com') || {}).name] || Object.values(m).some(x => x.teamId === 'h2s-moto' && x.role === 'leader'),
      dup: !!t['piste-libre'], lock: localStorage.getItem('cdp-seed-fr-moto-teams-2026-11-30') };
  });
  console.log('teams moto FR:', JSON.stringify(r));
  if (r.n !== 20) fail('20 teams créés (Piste Libre existe déjà sous un autre identifiant)');
  if (!r.ok) fail('team PRO, site, visibilité');
  if (!r.leader) fail('admin Team Leader');
  if (r.dup) fail('Piste Libre doublée');
  if (r.lock !== '1') fail('verrou posé');
  // Teams étrangers (Benelux, Suisse, Autriche, Allemagne, Espagne, Italie, Pologne, Andorre, Royaume-Uni).
  await p.waitForFunction(() => localStorage.getItem('cdp-seed-int-moto-teams-2026-11-30') === '1' && localStorage.getItem('cdp-seed-es-it-moto-teams-2026-12-01') === '1', null, { timeout: 30000 }).catch(() => {});
  const intl = await p.evaluate(() => { const t = Object.values(window.__MOCK_DATA.teams).filter(x => x.country && x.country !== 'FR' && !['art-motor', 'apm-organisation', 'jmr-racing-events'].includes(x.id)); const by = {}; t.forEach(x => { by[x.country] = (by[x.country] || 0) + 1; }); return { n: t.length, by, pro: t.every(x => x.teamPro && x.heldForOrganizer && /^https?:/.test(x.website || '')) }; });
  console.log('teams étrangers:', intl.n, JSON.stringify(intl.by), '| PRO + site:', intl.pro);
  if (intl.n !== 49 || !intl.pro) fail('49 teams étrangers (26 + 23 Espagne et Italie)');
  if (intl.by.ES !== 16 || intl.by.IT !== 10) fail('Espagne 16, Italie 10');
  // Mes teams : sans les teams gérés pour un organisateur ; Découvrir : avec.
  await p.click('.bottom-nav-btn:nth-child(1)'); await p.waitForTimeout(300);
  await p.click('.subnav-btn[data-view="team"]'); await p.waitForTimeout(500);
  const mine = await p.evaluate(() => [...document.querySelectorAll('[data-pill-group="teams"]')].map(b => b.innerText).join(' / ') + ' | ' + ([...document.querySelectorAll('.team-tile-grid')][0] || {}).innerText);
  console.log('Mes teams:', mine.replace(/\n+/g, ' ').slice(0, 200));
  if (/H2S|Piste Libre|Team 18/.test(mine.split('|')[1])) fail('teams importés hors de Mes teams');
  if (!/Mes teams \(\d+\)/.test(mine) || /Mes teams \((2\d)\)/.test(mine)) fail('compteur Mes teams');
  await p.click('[data-pill-group="teams"][data-pill="discover"]'); await p.waitForTimeout(500);
  const disc = await p.evaluate(() => document.body.innerText);
  if (!/H2S Moto/.test(disc) || !/No Limits Trackdays/.test(disc)) fail('H2S et No Limits dans Découvrir');
  // Ouvert depuis Découvrir : fiche de gestion (l'admin en reste Team Leader).
  await p.getByText('H2S Moto').first().click(); await p.waitForTimeout(800);
  const fiche = await p.evaluate(() => document.body.innerText);
  const gere = /Ajouter un roulage|Réglages|Inviter/.test(fiche);
  console.log('fiche H2S gérable:', gere); if (!gere) fail('fiche de gestion depuis Découvrir');
  // Dates 2027 : importées d'office depuis la session admin (une fois).
  await p.waitForFunction(() => localStorage.getItem('cdp-import-fr27-2026-11-30') === '1', null, { timeout: 30000 }).catch(() => {});
  const imp = await p.evaluate(() => { const e = Object.values(window.__MOCK_DATA.events); const by = {}; e.forEach(x => { if (x.teamId) by[x.teamId] = (by[x.teamId] || 0) + 1; }); return { by, h2s: e.filter(x => x.teamId === 'h2s-moto'), lock: localStorage.getItem('cdp-import-fr27-2026-11-30') }; });
  const tot = Object.keys(imp.by).filter(k => k !== 't1' && k !== 't2').reduce((n, k) => n + imp.by[k], 0);
  console.log('import 2027:', imp.lock, '| roulages:', tot, '| H2S:', imp.h2s.length, '| Piste Libre (team existant pl):', imp.by.pl || 0);
  if (imp.lock !== '1' || imp.h2s.length !== 13 || tot < 413) fail('import direct des calendriers');
  if (imp.h2s.some(e => e.eventVisibility !== 'public' || !e.bookingUrl)) fail('roulages publics avec lien');
  if (!(imp.by.pl > 0)) fail('Piste Libre rattaché au team existant du même nom');
  await p.waitForFunction(() => localStorage.getItem('cdp-import-int27-2026-11-30') === '1', null, { timeout: 30000 }).catch(() => {});
  const ii = await p.evaluate(() => { const e = Object.values(window.__MOCK_DATA.events); return { tb: e.filter(x => x.teamId === 'trackdays-be').length, lux: e.filter(x => x.teamId === 'lux-racing-club').length, lock: localStorage.getItem('cdp-import-int27-2026-11-30') }; });
  console.log('import étranger:', JSON.stringify(ii)); if (ii.lock !== '1' || ii.tb !== 19 || ii.lux !== 15) fail('dates des teams étrangers');
  // Espagne et Italie : teams nouveaux et déjà là (Motor Extremo, MotoRRaid).
  await p.waitForFunction(() => localStorage.getItem('cdp-import-esit27-2026-12-01') === '1', null, { timeout: 30000 }).catch(() => {});
  const es = await p.evaluate(() => { const e = Object.values(window.__MOCK_DATA.events), n = id => e.filter(x => x.teamId === id).length; return { me: n('motor-extremo'), mrr: n('motorraid'), rs: n('riderspirit'), pr: n('promo-racing'), sev: e.some(x => x.teamId === 'motor-extremo' && x.circuit === 'Sevilla'), lock: localStorage.getItem('cdp-import-esit27-2026-12-01') }; });
  console.log('import Espagne et Italie:', JSON.stringify(es));
  if (es.lock !== '1' || (es.me !== 45 && es.me !== 47) || es.mrr !== 6 || es.rs !== 2 || es.pr !== 2 || !es.sev) fail('dates Espagne et Italie');
  // Mise à jour du 4 décembre : nouvelles dates des teams présents, et deux
  // dates de Denis Bouan Sport à Lédenon avancées (pas d'inscrit).
  await p.waitForFunction(() => localStorage.getItem('cdp-import-maj-2026-12-04') === '1', null, { timeout: 30000 }).catch(() => {});
  const maj = await p.evaluate(() => { const e = Object.values(window.__MOCK_DATA.events), n = id => e.filter(x => x.teamId === id).length;
    const db = e.filter(x => x.teamId === 'denis-bouan-sport' && /denon/.test(x.circuit) && x.dateStart >= '2027-10-01').map(x => x.dateStart).sort();
    return { d2rs: n('d2rs'), box: n('box23'), bp: n('bike-promotion'), db: db.join(','), lock: localStorage.getItem('cdp-import-maj-2026-12-04'), moves: localStorage.getItem('cdp-moves-maj-2026-12-04') }; });
  console.log('mise à jour du 4 décembre:', JSON.stringify(maj));
  if (maj.lock !== '1' || maj.moves !== '1' || maj.d2rs !== 8 || maj.box !== 3 || maj.bp !== 3) fail('nouvelles dates importées');
  if (maj.db !== '2027-10-03,2027-10-04') fail('dates de Lédenon déplacées, sans doublon');
  // Nouveaux organisateurs du 4 décembre (18) et leurs dates.
  await p.waitForFunction(() => localStorage.getItem('cdp-import-new-orgs-2026-12-04') === '1', null, { timeout: 30000 }).catch(() => {});
  const no = await p.evaluate(() => { const t = window.__MOCK_DATA.teams, e = Object.values(window.__MOCK_DATA.events), n = id => e.filter(x => x.teamId === id).length;
    const ids = ['slider-endurance', 'moto-ain', 'art-motor', 'born-to-run', 'tbo', 'apm-organisation', 'mc-airbus-nantes', 'action-racing-team', 'activbike', 'racing-team-experience', 'envie2rouler', 'paddock-academy', 'aspi-racing', 'grt-days', 'jl-racing', 'sunday-ride-classic', 'valentinos-trackdays', 'jmr-racing-events'];
    return { teams: ids.filter(id => t[id] && t[id].teamPro && t[id].heldForOrganizer).length, slider: n('slider-endurance'), ain: n('moto-ain'), total: ids.reduce((a, id) => a + n(id), 0),
      chatre: e.filter(x => x.circuit === 'La Châtre').length, lock: localStorage.getItem('cdp-import-new-orgs-2026-12-04') }; });
  console.log('nouveaux organisateurs:', JSON.stringify(no));
  if (no.teams !== 18 || no.lock !== '1' || no.slider !== 15 || no.ain !== 12 || no.total !== 66 || no.chatre !== 4) fail('18 organisateurs et 66 dates');
  // L'outil d'import les voit déjà là.
  await openAdmin(p); await p.waitForTimeout(500);
  await p.selectOption('#evimp-preset', 'fr27_h2s-moto'); await p.waitForTimeout(300);
  await p.click('[data-action="evimp-check"]'); await p.waitForTimeout(400);
  const again = await p.$$eval('.evimp-row.error', r => r.length); console.log('outil d\'import, déjà là:', again);
  if (again !== 13) fail('pas de doublon');
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  await b.close();
})();
