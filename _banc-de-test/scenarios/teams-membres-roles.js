// Membres d'un team : visibles même pour un team qu'on n'a pas rejoint
// (chargés à l'ouverture). Rôles de l'admin rétablis une fois : leader de
// Motop et Mototeam95, membre de Photographes amateurs.
const { chromium, BASE } = require('../lib');
(async () => { const b = await chromium.launch(); const errs = [];
  const fail = (m) => { console.log('ÉCHEC', m); process.exitCode = 1; };
  const p = await b.newPage({ viewport: { width: 390, height: 860 } }); p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { let v; Object.defineProperty(window, '__MOCK_DATA', { configurable: true, get() { return v; }, set(x) {
    x.teams = x.teams || {}; x.teamMembers = x.teamMembers || {};
    x.teams.tmotop = { id: 'tmotop', name: 'Motop', memberCount: 0, visibility: 'all' };
    x.teams.tphoto = { id: 'tphoto', name: 'Photographes amateurs', memberCount: 0, visibility: 'all' };
    ['Lea', 'Theo', 'Zoe'].forEach((n, i) => { x.teamMembers['m95' + i] = { teamId: 't2', name: n, role: i ? 'membre' : 'leader' }; });
    v = x; } }); });
  await p.goto(BASE + 'index.html#lang=fr&admin=1'); await p.waitForTimeout(6000);
  const roles = await p.evaluate(() => { const me = firebase.auth().currentUser.uid, tm = window.__MOCK_DATA.teamMembers || {}; return ['tmotop', 't2', 'tphoto'].map(t => t + ':' + (Object.values(tm).filter(m => m.teamId === t && m.uid === me).map(m => m.role).join() || '-')).join(' '); });
  console.log('rôles admin:', roles); if (roles !== 'tmotop:leader t2:leader tphoto:member') fail('rôles admin');
  // Membre de plus de 10 teams (12 autres avant lui) : ses membres se voient quand même.
  const p2 = await b.newPage({ viewport: { width: 390, height: 860 } }); p2.on('pageerror', e => errs.push(e.message));
  await p2.addInitScript(() => { let v; Object.defineProperty(window, '__MOCK_DATA', { configurable: true, get() { return v; }, set(x) {
    for (let i = 0; i < 12; i++) { x.teams['tx' + i] = { id: 'tx' + i, name: 'Autre ' + i, visibility: 'all' }; x.teamMembers['mx' + i] = { teamId: 'tx' + i, name: 'Alex', role: 'leader' }; }
    ['Lea', 'Theo', 'Zoe'].forEach((n, i) => { x.teamMembers['m95' + i] = { teamId: 't2', name: n, role: 'membre' }; });
    x.teamMembers.m95me = { teamId: 't2', name: 'Alex', role: 'leader' };
    v = x; } }); });
  await p2.goto(BASE + 'index.html#lang=fr'); await p2.waitForTimeout(2000);
  await p2.evaluate(() => { const s = document.createElement('button'); s.setAttribute('data-team-link', 't2'); s.id = 'go95'; document.querySelector('#root').appendChild(s); });
  await p2.click('#go95'); await p2.waitForTimeout(900);
  await p2.click('[data-team-tab="membres"]').catch(() => {}); await p2.waitForTimeout(800);
  const txt = await p2.evaluate(() => document.querySelector('#root').innerText);
  const seen = ['Lea', 'Theo', 'Zoe'].filter(n => txt.indexOf(n) !== -1);
  console.log('membres visibles:', seen.join(', ')); if (seen.length !== 3) fail('membres du team');
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1; await b.close(); })();
