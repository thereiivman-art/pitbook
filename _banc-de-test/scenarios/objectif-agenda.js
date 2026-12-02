// Chrono cible : fixé sur la fiche du circuit, écart affiché, « Atteint »
// quand le record le bat, supprimé. Abonnement agenda : un lien secret
// créé une fois (userPrivate.calToken), réutilisé, changé par Réinitialiser.
const { chromium, BASE } = require('../lib');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const fail = (m) => { console.log('ÉCHEC', m); process.exitCode = 1; };
  const p = await b.newPage({ viewport: { width: 390, height: 900 } }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html#lang=fr'); await p.waitForTimeout(2500);
  // ---- Chrono cible ----
  await p.click('.bottom-nav-btn:nth-child(1)'); await p.waitForTimeout(300);
  await p.click('.subnav-btn[data-view="circuit"]'); await p.waitForTimeout(400);
  await p.locator('[data-pill-group="circuit"][data-pill="infos"]:visible').first().click(); await p.waitForTimeout(600);
  const row = () => p.$$eval('.info-row', rs => (rs.find(r => /Objectif/.test(r.innerText)) || {}).innerText || '').then(t => t.replace(/\s+/g, ' '));
  const rec = await p.$$eval('.info-row', rs => (rs.find(r => /Mon record/.test(r.innerText)) || {}).innerText || '');
  console.log('mon record:', rec.replace(/\s+/g, ' '), '| objectif:', await row());
  if (!/Fixer/.test(await row())) fail('bouton Fixer');
  await p.click('[data-chrono-target]'); await p.waitForTimeout(300);
  await p.screenshot({ path: require('path').join(__dirname, '..', '.sortie', 'objectif-feuille.png') }).catch(() => {});
  await p.fill('#chrono-target-input', 'abc'); await p.click('[data-ct-save]'); await p.waitForTimeout(300);
  if (!(await p.$('#mini-sheet'))) fail('temps invalide refusé');
  await p.fill('#chrono-target-input', '0:20.000'); await p.click('[data-ct-save]'); await p.waitForTimeout(600);
  const r1 = await row(); console.log('objectif dur:', r1);
  await p.locator('.circuit-info-card').first().screenshot({ path: require('path').join(__dirname, '..', '.sortie', 'objectif-fiche.png') }).catch(() => {});
  if (!/0:20|20”000|0’20/.test(r1) && !/20/.test(r1)) fail('objectif affiché');
  if (/Fixer/.test(r1)) fail('Modifier après enregistrement');
  if (/Mon record.*\d/.test(rec) && !/encore/.test(r1)) fail('écart restant affiché');
  const saved = await p.evaluate(() => (window.__MOCK_DATA.users[firebase.auth().currentUser.uid] || {}).chronoTargets);
  console.log('enregistré:', JSON.stringify(saved));
  if (!saved || !Object.values(saved).includes(20)) fail('chronoTargets enregistré dans le profil');
  await p.click('[data-chrono-target]'); await p.waitForTimeout(300);
  await p.fill('#chrono-target-input', '9:59.000'); await p.click('[data-ct-save]'); await p.waitForTimeout(600);
  const r2 = await row(); console.log('objectif facile:', r2);
  if (/Mon record.*\d/.test(rec) && !/Atteint/.test(r2)) fail('Atteint');
  await p.click('[data-chrono-target]'); await p.waitForTimeout(300);
  await p.click('[data-ct-del]'); await p.waitForTimeout(600);
  if (!/Fixer/.test(await row())) fail('objectif supprimé');
  const after = await p.evaluate(() => (window.__MOCK_DATA.users[firebase.auth().currentUser.uid] || {}).chronoTargets);
  if (after && Object.keys(after).length) fail('chronoTargets vidé');
  // ---- Abonnement agenda ----
  await p.click('.bottom-nav-btn.bottom-nav-main'); await p.waitForTimeout(400); await p.click('#root [data-view="planning"]'); await p.waitForTimeout(500);
  await p.click('[data-action="add-to-calendar"]'); await p.waitForTimeout(300);
  await p.click('[data-cal-sub]'); await p.waitForTimeout(600);
  await p.screenshot({ path: require('path').join(__dirname, '..', '.sortie', 'agenda-abonnement.png') }).catch(() => {});
  console.log('choix abonnement:', await p.$$eval('#mini-sheet .cal-choice strong', e => e.map(x => x.innerText).join(' / ')));
  const tok1 = await p.evaluate(() => (window.__MOCK_DATA.userPrivate[firebase.auth().currentUser.uid] || {}).calToken);
  console.log('jeton:', tok1 && tok1.length);
  if (!tok1 || !/^[A-Za-z0-9_-]{32}$/.test(tok1)) fail('jeton créé');
  await p.evaluate(() => { window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; }; });
  await p.click('[data-calsub="google"]'); await p.waitForTimeout(200);
  const g = await p.evaluate(() => window.__opened[0] || '');
  console.log('google:', g);
  if (g.indexOf('https://calendar.google.com/calendar/r?cid=' + encodeURIComponent('webcal://europe-west1-carnetpiste.cloudfunctions.net/agenda/' + tok1 + '.ics')) !== 0) fail('lien Google Agenda');
  // Réouvrir : même jeton.
  await p.keyboard.press('Escape'); await p.evaluate(() => { const s = document.getElementById('mini-sheet'); if (s) s.remove(); });
  await p.click('[data-action="add-to-calendar"]'); await p.waitForTimeout(300); await p.click('[data-cal-sub]'); await p.waitForTimeout(500);
  const tok1b = await p.evaluate(() => window.__MOCK_DATA.userPrivate[firebase.auth().currentUser.uid].calToken);
  if (tok1b !== tok1) fail('jeton réutilisé');
  await p.click('[data-calsub="renew"]'); await p.waitForTimeout(600);
  const tok2 = await p.evaluate(() => window.__MOCK_DATA.userPrivate[firebase.auth().currentUser.uid].calToken);
  console.log('nouveau jeton différent:', tok2 !== tok1);
  if (!tok2 || tok2 === tok1) fail('Réinitialiser change le jeton');
  if (!(await p.$('#mini-sheet [data-calsub]'))) fail('feuille rouverte après Réinitialiser');
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  await b.close();
})();
