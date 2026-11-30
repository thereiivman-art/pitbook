// Profils : un pilote lit l'annuaire léger (tous les comptes, sans photo) et
// les profils complets de son entourage seulement. Un inconnu se cherche par
// la loupe ; sa page (ou sa photo affichée) charge son profil complet à la demande.
// Sans annuaire (#nodir=1) : tout est lu, comme avant.
const { chromium, BASE } = require('../lib');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const fail = (m) => { console.log('ÉCHEC', m); process.exitCode = 1; };
  const extra = () => {
    let v; Object.defineProperty(window, '__MOCK_DATA', { configurable: true, get() { return v; }, set(x) {
      const px = 'data:image/png;base64,' + 'A'.repeat(4000);
      for (let i = 0; i < 40; i++) x.users['z' + i] = { name: 'Zed' + i, role: 'pilote', lang: 'fr', emailOk: true, country: 'FR', bike: 'KTM', photoURL: i < 5 ? px : null, lastSeen: Date.now() };
      v = x;
    } });
  };
  const reads = (p, c) => p.evaluate((c) => Object.keys((window.__mockReads || {})[c] || {}), c);
  const p = await b.newPage({ viewport: { width: 390, height: 900 } }); p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(extra);
  await p.goto(BASE + 'index.html#lang=fr'); await p.waitForTimeout(4500);
  const u0 = await reads(p, 'users'), z0 = u0.filter(id => /^z/.test(id));
  console.log('profils complets au démarrage:', u0.length, 'inconnus:', z0.length, '| annuaire:', (await reads(p, 'directory')).length);
  // Seuls des inconnus affichés avec leur photo (Zed0 à Zed4) peuvent être lus.
  if (z0.some(id => +id.slice(1) >= 5)) fail('profils inconnus sans photo lus en entier au démarrage');
  if (u0.indexOf('u1') === -1 || u0.indexOf('u2') === -1) fail('mon profil et celui de mon ami');
  // La loupe trouve un inconnu par l'annuaire, avec sa photo chargée à la demande.
  await p.evaluate(() => window.scrollTo(0, 0)); await p.locator('#search-toggle:visible').first().click(); await p.waitForSelector('#gsearch-q');
  await p.fill('#gsearch-q', 'Zed3'); await p.waitForTimeout(900);
  const g = await p.$$eval('.gsearch-row', e => e.map(x => x.innerText.replace(/\n+/g, ' ')).join(' ; ')); console.log('loupe Zed3:', g.slice(0, 120));
  if (!/Zed3/.test(g)) fail('inconnu trouvable');
  const u1 = await reads(p, 'users'); console.log('après loupe, inconnus complets:', u1.filter(id => /^z/.test(id)).join(','));
  if (u1.indexOf('z20') !== -1) fail('profil sans rapport lu');
  // Page d'un inconnu sans photo : profil complet lu à l'ouverture.
  await p.click('.gsearch-row'); await p.waitForTimeout(400);
  await p.keyboard.press('Escape').catch(() => {}); await p.evaluate(() => { const o = document.getElementById('mini-sheet'); if (o) o.remove(); });
  await p.evaluate(() => window.scrollTo(0, 0)); await p.locator('#search-toggle:visible').first().click(); await p.waitForSelector('#gsearch-q');
  await p.fill('#gsearch-q', 'Zed30'); await p.waitForTimeout(600);
  await p.click('.gsearch-row'); await p.waitForTimeout(900);
  const page = await p.evaluate(() => document.body.innerText); if (!/Zed30/.test(page)) fail('page de Zed30');
  const u2 = await reads(p, 'users'); console.log('page Zed30, lu:', u2.indexOf('z30') !== -1);
  if (u2.indexOf('z30') === -1) fail('profil complet lu sur sa page');
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  // Sans annuaire : tout est lu.
  const n = await b.newPage({ viewport: { width: 390, height: 900 } }); n.on('pageerror', e => errs.push('nodir: ' + e.message));
  await n.addInitScript(extra);
  await n.goto(BASE + 'index.html#lang=fr&nodir=1'); await n.waitForTimeout(4000);
  const un = await reads(n, 'users'); console.log('sans annuaire, profils lus:', un.length); if (un.length < 49) fail('repli : tout lire');
  const home = await n.evaluate(() => document.body.innerText.length); if (home < 200) fail('appli affichée sans annuaire');
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  // Repli côté admin : l'annuaire est reconstruit depuis la lecture complète.
  const a = await b.newPage({ viewport: { width: 390, height: 900 } }); a.on('pageerror', e => errs.push('admin: ' + e.message));
  await a.addInitScript(extra);
  await a.goto(BASE + 'index.html#lang=fr&admin=1&nodir=1'); await a.waitForTimeout(4000);
  const dir = await a.evaluate(() => { const d = window.__MOCK_DATA.directory || {}; let n = 0; Object.keys(d).forEach(k => { if (d[k].u) n += Object.keys(d[k].u).length; }); return { meta: d.meta || null, n, photo: JSON.stringify(d).indexOf('base64') !== -1, seen: JSON.stringify(d).indexOf('lastSeen') !== -1 }; });
  console.log('annuaire reconstruit:', JSON.stringify(dir));
  if (!dir.meta || !dir.meta.complete || dir.n < 49) fail('reconstruction de l\'annuaire');
  if (dir.photo || dir.seen) fail('photo ou présence dans l\'annuaire');
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  await b.close();
})();
