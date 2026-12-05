// Mes pneus › Débloquer : cadres de fiche et de photo (vibreurs), bulles ; bannières retirées ;
// sobre : solde, récolte, barème en pastilles, sans longs textes.
const { chromium, BASE } = require('../lib');
(async () => { const b = await chromium.launch(); const errs = [];
  const fail = (m) => { console.log('ÉCHEC', m); process.exitCode = 1; };
  const p = await b.newPage({ viewport: { width: 390, height: 900 } }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html#lang=fr&admin=1'); await p.waitForTimeout(2500);
  await p.evaluate(() => firebase.firestore().collection('users').doc(firebase.auth().currentUser.uid).set({ look: { color: '#1d4fb6' } }, { merge: true }));
  await p.waitForTimeout(500);
  await p.evaluate(() => document.querySelector('[data-action="pneus-open"]').click()); await p.waitForTimeout(500);
  const txt = await p.$eval('.pneus-sheet', e => e.innerText.replace(/\s+/g, ' ')).catch(() => '');
  console.log('feuille:', txt.slice(0, 220));
  if (/À quoi servent|gagnés au total|Comment gagner/.test(txt)) fail('textes longs retirés');
  if (!(await p.$('.pneus-earn'))) fail('barème en pastilles');
  if (!(await p.$('.pneus-style[open]'))) fail('Débloquer ouvert d\'office');
  // Décors retirés pour l'instant (4 décembre) : il ne reste que les bulles.
  const nDeco = await p.$$eval('[data-pneus-set="cover"],[data-pneus-buy^="cover:"]', e => e.length);
  // Cadres de photo (5 décembre) : les 5 vibreurs de circuit, avec leur pastille ronde.
  const pf = await p.$$eval('.pneus-style [data-pneus-buy^="frame:k-"], .pneus-style [data-pneus-set="frame"][data-val^="k-"]', e => e.length);
  console.log('cadres photo:', pf); if (pf !== 5) fail('cadres photo');
  // Cadres de la fiche : les 5 vibreurs de circuit (dans les virages), avec leur pastille.
  const kerbs = await p.$$eval('.pneus-style [data-pneus-buy^="bannerFrame:k-"], .pneus-style [data-pneus-set="bannerFrame"][data-val^="k-"]', e => e.length);
  const sw = await p.$$eval('.pneus-style .kerb-sw', e => e.filter(x => getComputedStyle(x).borderTopWidth === '4px').length);
  console.log('cadres vibreur:', kerbs, '| pastilles dessinées:', sw); if (kerbs !== 5 || sw !== 5) fail('cadres vibreur');
  const nBulles = await p.$$eval('.pneus-style [data-pneus-set="bubble"], .pneus-style [data-pneus-buy^="bubble:"]', e => e.length);
  console.log('décors:', nDeco, '| bulles:', nBulles);
  if (nDeco) fail('décors retirés'); if (nBulles < 5) fail('bulles');
  await p.screenshot({ path: require('path').join(__dirname, '..', '.sortie', 'pneus-style.png') });
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1; await b.close(); })();
