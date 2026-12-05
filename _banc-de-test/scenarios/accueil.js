// Accueil (connexion, création de compte) : logo Pitbook, langue, clair /
// sombre, Guides. Se déconnecter : « Te reconnecter » au même compte (mot
// de passe seul) ; Changer de compte : formulaire vide.
const { chromium, BASE } = require('../lib');
(async () => { const b = await chromium.launch(); const errs = [];
  const fail = (m) => { console.log('ÉCHEC', m); process.exitCode = 1; };
  const goCompte = async (p) => {
    await p.click('#header-me'); await p.waitForTimeout(400); await p.click('#settings-side'); await p.waitForTimeout(400);
    await p.click('[data-settings-go="@compte"]').catch(() => {}); await p.waitForTimeout(400);
    await p.click('[data-cpill-group="profil"][data-cpill="identite"]').catch(() => {}); await p.waitForTimeout(300);
  };
  // 1. Déconnexion
  let p = await b.newPage({ viewport: { width: 390, height: 860 }, deviceScaleFactor: 2 }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html#lang=fr'); await p.waitForTimeout(1800);
  await goCompte(p); await p.click('#logout-btn'); await p.waitForTimeout(900);
  const head = await p.evaluate(() => ({ logo: !!document.querySelector('.auth-logo img.logo-light'), guides: (document.querySelector('.auth-guides') || {}).getAttribute ? document.querySelector('.auth-guides').getAttribute('href') : '', lang: document.querySelectorAll('[data-guest-lang]').length, theme: document.querySelectorAll('.auth-head [data-theme-choice]').length }));
  console.log('en-tête:', JSON.stringify(head)); if (!head.logo || !/^guide\.html/.test(head.guides) || head.lang !== 2 || head.theme !== 3) fail('en-tête de l\'accueil');
  const again = await p.evaluate(() => { const c = document.querySelector('.auth-card'); return c ? c.querySelector('.section-title').innerText + ' | ' + (c.querySelector('.auth-last') || {}).innerText + ' | mdp:' + !!c.querySelector('#au-password') : 'rien'; });
  console.log('après déconnexion:', again.replace(/\n/g, ' ')); if (!/Te reconnecter/.test(again) || !/Alex/.test(again) || !/mdp:true/.test(again)) fail('se reconnecter');
  await p.screenshot({ path: __dirname + '/../.sortie/accueil-reconnecter.png' });
  // Langue et thème
  await p.click('[data-guest-lang="en"]'); await p.waitForTimeout(300);
  const en = await p.$eval('.auth-card .section-title', e => e.innerText); console.log('en anglais:', en); if (!/Log back in/i.test(en)) fail('langue');
  await p.click('.auth-head [data-theme-choice="dark"]'); await p.waitForTimeout(300);
  const th = await p.evaluate(() => document.documentElement.dataset.theme); console.log('thème:', th); if (th !== 'dark') fail('thème');
  await p.screenshot({ path: __dirname + '/../.sortie/accueil-sombre-en.png' });
  await p.click('[data-guest-lang="fr"]'); await p.click('.auth-head [data-theme-choice="system"]'); await p.waitForTimeout(300);
  await p.click('#auth-other-account'); await p.waitForTimeout(300);
  const other = await p.evaluate(() => document.querySelector('.auth-card .section-title').innerText + ' | e-mail vide:' + (document.querySelector('#au-email').value === ''));
  await p.screenshot({ path: __dirname + '/../.sortie/accueil-connexion.png' });
  console.log('un autre compte:', other); if (!/Connexion \| e-mail vide:true/.test(other)) fail('un autre compte');
  await p.close();
  // 2. Changer de compte : rien de retenu
  p = await b.newPage({ viewport: { width: 390, height: 860 } }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html#lang=fr'); await p.waitForTimeout(1800);
  await goCompte(p); await p.click('#compte-switch-btn'); await p.waitForTimeout(900);
  const sw = await p.evaluate(() => document.querySelector('.auth-card .section-title').innerText + ' | retenu:' + !!localStorage.getItem('pb-last-account'));
  console.log('changer de compte:', sw); if (sw !== 'Connexion | retenu:false') fail('changer de compte');
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1; await b.close(); })();
