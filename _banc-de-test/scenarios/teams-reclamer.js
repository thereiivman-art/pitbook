// « Réclamer » : l'organisateur d'un team géré par l'admin le réclame
// depuis sa fiche (court message) ; l'admin valide depuis ses
// notifications : le demandeur devient Team Leader, l'admin quitte le team.
const { chromium, BASE } = require('../lib');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const fail = (m) => { console.log('ÉCHEC', m); process.exitCode = 1; };
  const held = (extra) => {
    let v; Object.defineProperty(window, '__MOCK_DATA', { configurable: true, get() { return v; }, set(x) {
      x.teams = x.teams || {}; x.teamMembers = x.teamMembers || {}; x.teamJoinRequests = x.teamJoinRequests || {};
      x.teams.cr1 = { id: 'cr1', name: 'Club Repris', createdBy: 'Xav', memberCount: 1, teamPro: true, heldForOrganizer: true, visibility: 'all', discipline: 'moto' };
      if (extra === 'admin') {
        x.teamMembers.cr1_Alex = { teamId: 'cr1', name: 'Alex', role: 'leader', uid: 'u1' };
        x.teamJoinRequests.cr1_claim_Sam = { teamId: 'cr1', teamName: 'Club Repris', from: 'Sam', kind: 'claim', status: 'pending', uid: 'u2', note: 'Je suis le président du club', createdAt: 1 };
      } else x.teamMembers.cr1_Xav = { teamId: 'cr1', name: 'Xav', role: 'leader', uid: 'ux' };
      v = x;
    } });
  };
  // Pilote : réclame depuis la fiche du team.
  const p = await b.newPage({ viewport: { width: 390, height: 900 } }); p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(held, 'pilote');
  await p.goto(BASE + 'index.html#lang=fr'); await p.waitForTimeout(2500);
  await p.click('.bottom-nav-btn:nth-child(1)'); await p.waitForTimeout(300);
  await p.click('.subnav-btn[data-view="team"]'); await p.waitForTimeout(500);
  await p.click('[data-pill-group="teams"][data-pill="discover"]').catch(() => {}); await p.waitForTimeout(500);
  await p.getByText('Club Repris').first().click(); await p.waitForTimeout(800);
  const btn = await p.$('[data-action="team-claim"]'); console.log('bouton Réclamer:', !!btn);
  if (!btn) fail('bouton Réclamer sur la fiche');
  else {
    await btn.click(); await p.waitForTimeout(300);
    await p.fill('#claim-note', 'Gérant du Club Repris, 06 00 00 00 00'); await p.click('[data-claim-send]'); await p.waitForTimeout(600);
    const r = await p.evaluate(() => window.__MOCK_DATA.teamJoinRequests.cr1_claim_Alex || null);
    console.log('demande:', JSON.stringify(r && { kind: r.kind, note: r.note, uid: r.uid }));
    if (!r || r.kind !== 'claim' || !/Gérant/.test(r.note) || r.uid !== 'u1') fail('demande de reprise enregistrée');
    const after = await p.$$eval('#root button', e => e.filter(x => /Réclam|Rejoindre|Suivre/.test(x.innerText)).map(x => x.innerText.trim() + (x.disabled ? ' (inactif)' : '')).join(' | '));
    console.log('ensuite:', after); if (!/Réclamé \(inactif\)/.test(after)) fail('Réclamé grisé');
  }
  // Admin : valide depuis ses notifications.
  const a = await b.newPage({ viewport: { width: 390, height: 900 } }); a.on('pageerror', e => errs.push('admin: ' + e.message));
  await a.addInitScript(held, 'admin');
  await a.addInitScript(() => { ['cdp-access-fix-2026-12-01', 'cdp-access-fix2-2026-12-01'].forEach(k => localStorage.setItem(k, '1')); });
  await a.goto(BASE + 'index.html#lang=fr&admin=1'); await a.waitForTimeout(3000);
  await a.click('#notifications-toggle'); await a.waitForTimeout(600);
  const row = await a.evaluate(() => { const r = document.querySelector('[data-action="team-claim-accept"]'); return r ? r.closest('.team-join-request-row').innerText.replace(/\n+/g, ' ') : ''; });
  console.log('notification admin:', row);
  if (!/réclame Club Repris/.test(row) || !/président/.test(row)) fail('réclamation dans les notifications de l\'admin');
  await a.click('[data-action="team-claim-accept"]'); await a.waitForTimeout(800);
  const st = await a.evaluate(() => { const d = window.__MOCK_DATA; return { sam: (d.teamMembers.cr1_Sam || {}).role, alex: !!d.teamMembers.cr1_Alex, held: d.teams.cr1.heldForOrganizer, req: !!d.teamJoinRequests.cr1_claim_Sam }; });
  console.log('après Valider:', JSON.stringify(st));
  if (st.sam !== 'leader' || st.alex || st.held !== false || st.req) fail('Sam Team Leader, admin parti, team repris');
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  await b.close();
})();
