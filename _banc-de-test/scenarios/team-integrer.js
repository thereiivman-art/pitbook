// Team PRO : son responsable a « Intégrer » sur la page du team, qui donne
// le code iframe du calendrier (fonction « calendrier »). Team non PRO : pas
// de bouton (ses roulages ne sont pas ouverts à tous).
const { chromium, BASE } = require('../lib');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const fail = (m) => { console.log('ÉCHEC', m); process.exitCode = 1; };
  const p = await b.newPage({ viewport: { width: 390, height: 900 } }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html#lang=fr'); await p.waitForTimeout(1600);
  const open = async () => {
    await p.click('.bottom-nav-btn:nth-child(1)'); await p.waitForTimeout(400);
    await p.click('.subnav-btn[data-view="team"]'); await p.waitForTimeout(400);
    await p.click('[data-action="team-tile-open"][data-team="t1"]'); await p.waitForTimeout(700);
  };
  await open();
  console.log('non PRO, bouton:', !!(await p.$('[data-team-embed]')));
  if (await p.$('[data-team-embed]')) fail('pas de bouton pour un team non PRO');
  await p.evaluate(() => firebase.firestore().collection('teams').doc('t1').set({ teamPro: true }, { merge: true }));
  await p.waitForTimeout(600); await open();
  console.log('PRO, bouton:', !!(await p.$('[data-team-embed]')));
  if (!(await p.$('[data-team-embed]'))) fail('bouton Intégrer pour le responsable d\'un team PRO');
  await p.click('[data-team-embed]'); await p.waitForTimeout(300);
  const code = await p.$eval('.embed-code', e => e.value).catch(() => '');
  console.log('code:', code);
  if (!/^<iframe src="https:\/\/europe-west1-carnetpiste\.cloudfunctions\.net\/calendrier\/t1"/.test(code)) fail('code iframe');
  await p.screenshot({ path: require('path').join(__dirname, '..', '.sortie', 'team-integrer.png') });
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  await b.close();
})();
