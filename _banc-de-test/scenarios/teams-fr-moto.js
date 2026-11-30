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
  await p.goto(BASE + 'index.html#lang=fr&admin=1'); await p.waitForTimeout(6000);
  const r = await p.evaluate(() => {
    const t = window.__MOCK_DATA.teams, m = window.__MOCK_DATA.teamMembers || {};
    const ids = ['acces-piste-moto', 'team-lh-racing', 'h2s-moto', 'team-18-sapeurs-pompiers', 'tt-superpole'];
    return { n: Object.keys(t).filter(k => t[k].country === 'FR' && t[k].discipline === 'moto').length,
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
  // Mes teams : sans les teams gérés pour un organisateur ; Découvrir : avec.
  await p.click('.bottom-nav-btn:nth-child(1)'); await p.waitForTimeout(300);
  await p.click('.subnav-btn[data-view="team"]'); await p.waitForTimeout(500);
  const mine = await p.evaluate(() => [...document.querySelectorAll('[data-pill-group="teams"]')].map(b => b.innerText).join(' / ') + ' | ' + ([...document.querySelectorAll('.team-tile-grid')][0] || {}).innerText);
  console.log('Mes teams:', mine.replace(/\n+/g, ' ').slice(0, 200));
  if (/H2S|Piste Libre|Team 18/.test(mine.split('|')[1])) fail('teams importés hors de Mes teams');
  if (!/Mes teams \(\d+\)/.test(mine) || /Mes teams \((2\d)\)/.test(mine)) fail('compteur Mes teams');
  await p.click('[data-pill-group="teams"][data-pill="discover"]'); await p.waitForTimeout(500);
  const disc = await p.evaluate(() => document.body.innerText);
  if (!/H2S Moto/.test(disc)) fail('H2S dans Découvrir');
  // Ouvert depuis Découvrir : fiche de gestion (l'admin en reste Team Leader).
  await p.getByText('H2S Moto').first().click(); await p.waitForTimeout(800);
  const fiche = await p.evaluate(() => document.body.innerText);
  const gere = /Ajouter un roulage|Réglages|Inviter/.test(fiche);
  console.log('fiche H2S gérable:', gere); if (!gere) fail('fiche de gestion depuis Découvrir');
  // Dates 2027 : calendrier prérempli par team dans l'outil d'import (Admin).
  await openAdmin(p); await p.waitForTimeout(500);
  await p.selectOption('#evimp-preset', 'fr27_h2s-moto'); await p.waitForTimeout(400);
  const teamSel = await p.$eval('#evimp-team', e => e.value).catch(() => '?');
  await p.click('[data-action="evimp-check"]'); await p.waitForTimeout(400);
  const prev = await p.$$eval('.evimp-row', r => r.length + ' lignes, ' + r.filter(x => x.classList.contains('error')).length + ' en erreur');
  console.log('aperçu H2S:', prev, '| team choisi:', teamSel);
  if (teamSel !== 'h2s-moto' || !/^13 lignes, 0 en erreur/.test(prev)) fail('aperçu du calendrier H2S');
  await p.click('[data-action="evimp-go"]'); await p.waitForTimeout(1200);
  const evs = await p.evaluate(() => Object.values(window.__MOCK_DATA.events).filter(e => e.teamId === 'h2s-moto'));
  console.log('roulages H2S créés:', evs.length, evs[0] && JSON.stringify({ c: evs[0].circuit, d: evs[0].dateStart, n: evs[0].note, v: evs[0].eventVisibility, u: !!evs[0].bookingUrl }));
  if (evs.length !== 13 || evs.some(e => e.eventVisibility !== 'public' || !e.bookingUrl)) fail('13 roulages publics avec lien');
  await p.selectOption('#evimp-preset', 'fr27_h2s-moto'); await p.waitForTimeout(300);
  await p.click('[data-action="evimp-check"]'); await p.waitForTimeout(400);
  const again = await p.$$eval('.evimp-row.error', r => r.length); console.log('2e vérification, déjà là:', again);
  if (again !== 13) fail('pas de doublon au 2e import');
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  await b.close();
})();
