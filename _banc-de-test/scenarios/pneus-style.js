// Mes pneus › Style : chaque cadre de photo et de bannière se voit (Carbone,
// Or, Flammes, Néon : la règle « has-look » ne les efface plus) ; feuille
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
  const nCovers = await p.$$eval('[data-pneus-set="cover"]', e => e.length); console.log('bannières à choisir:', nCovers);
  if (nCovers < 20) fail('bannières (dont hommages) dans Mes pneus');
  await p.click('[data-pneus-set="cover"][data-val="h-93"]'); await p.waitForTimeout(300);
  if ((await p.$eval('.pneus-prev-banner', e => e.getAttribute('data-cover'))) !== 'h-93') fail('aperçu de la bannière');
  const res = {};
  for (const f of ['carbone', 'or', 'damier', 'flamme']) {
    await p.click('[data-pneus-set="frame"][data-val="' + f + '"]'); await p.waitForTimeout(300);
    res['photo ' + f] = await p.$eval('.pneus-prev-av .mini-avatar', e => { const c = getComputedStyle(e); return c.boxShadow !== 'none' && c.boxShadow.split('px').length > 6 || c.outlineStyle === 'dashed'; });
  }
  for (const f of ['carbone', 'or', 'damier', 'neon']) {
    await p.click('[data-pneus-set="bannerFrame"][data-val="' + f + '"]'); await p.waitForTimeout(300);
    res['bannière ' + f] = await p.$eval('.pneus-prev-banner', e => { const c = getComputedStyle(e); return parseFloat(c.borderTopWidth) >= 3 || c.outlineStyle === 'dashed'; });
  }
  await p.click('[data-pneus-set="frame"][data-val="or"]'); await p.waitForTimeout(300);
  await p.click('[data-pneus-set="bannerFrame"][data-val="or"]'); await p.waitForTimeout(300);
  await p.screenshot({ path: require('path').join(__dirname, '..', '.sortie', 'pneus-style.png') });
  console.log('cadres visibles:', JSON.stringify(res));
  if (Object.values(res).some(v => !v)) fail('tous les cadres visibles');
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1; await b.close(); })();
