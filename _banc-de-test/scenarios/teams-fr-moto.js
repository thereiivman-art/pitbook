// Étape 1 : les 21 organisateurs moto français validés sont créés depuis la
// session admin (team PRO, discipline moto, site, admin Team Leader), une
// seule fois ; une team du même nom déjà créée par quelqu'un n'est pas doublée.
const { chromium, BASE } = require('../lib');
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
  // Teams › Découvrir les montre.
  await p.click('.bottom-nav-btn:nth-child(1)'); await p.waitForTimeout(300);
  await p.click('.subnav-btn[data-view="team"]'); await p.waitForTimeout(500);
  const txt = await p.evaluate(() => document.body.innerText);
  console.log('Teams montre H2S:', /H2S Moto/.test(txt));
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  await b.close();
})();
