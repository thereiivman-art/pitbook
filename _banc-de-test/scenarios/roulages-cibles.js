// Étape 0 : un pilote ne lit en direct que les roulages qui le concernent
// (les siens, ses teams, ses amis). Les autres arrivent à la demande :
// la loupe (à venir), un lien direct. L'admin aussi ; il lit tout
// seulement en ouvrant son écran admin.
const { chromium, BASE, openAdmin } = require('../lib');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const fail = (m) => { console.log('ÉCHEC', m); process.exitCode = 1; };
  const extra = () => {
    let v; Object.defineProperty(window, '__MOCK_DATA', { configurable: true, get() { return v; }, set(x) {
      const d = (o) => { const t = new Date(); t.setDate(t.getDate() + o); return t.toISOString().slice(0, 10); };
      x.events = x.events || {};
      x.events.xPast = { id: 'xPast', circuit: 'Spa', dateStart: d(-50), dateEnd: d(-50), riders: ['Zed'], note: '' };
      x.events.xUp = { id: 'xUp', circuit: 'Assen', dateStart: d(25), dateEnd: d(26), riders: ['Zed'], note: '' };
      x.events.xDeep = { id: 'xDeep', circuit: 'Brno', dateStart: d(-80), dateEnd: d(-80), riders: ['Zed'], note: '' };
      for (let i = 0; i < 40; i++) x.events['xn' + i] = { id: 'xn' + i, circuit: 'Spa', dateStart: d(-100 - i), dateEnd: d(-100 - i), riders: ['Zed' + i], note: '' };
      v = x;
    } });
  };
  const reads = (p) => p.evaluate(() => Object.keys((window.__mockReads || {}).events || {}));
  // Pilote
  const p = await b.newPage({ viewport: { width: 390, height: 900 } }); p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(extra);
  await p.goto(BASE + 'index.html#lang=fr'); await p.waitForTimeout(4500);
  const r0 = await reads(p); const foreign = r0.filter(id => /^x/.test(id));
  console.log('lus au démarrage:', r0.length, 'étrangers:', foreign.join(',') || 'aucun');
  if (foreign.length) fail('roulages étrangers lus au démarrage');
  for (const id of ['e1', 'e2', 'e9']) if (r0.indexOf(id) === -1) fail('roulage utile manquant: ' + id);
  // Mes roulages à venir s'affichent.
  await p.click('.bottom-nav-btn:nth-child(1)'); await p.waitForTimeout(400);
  await p.click('.subnav-btn[data-view="carnet"]'); await p.waitForTimeout(500);
  const list = await p.evaluate(() => document.body.innerText);
  if (!/Misano/.test(list)) fail('roulage à venir d\'Alex visible');
  // La loupe charge les roulages à venir : Assen (Zed) est trouvable.
  await p.evaluate(() => window.scrollTo(0, 0)); await p.locator('#search-toggle:visible').first().click(); await p.waitForSelector('#gsearch-q');
  await p.fill('#gsearch-q', 'Assen'); await p.waitForTimeout(700);
  const g = await p.$$eval('.gsearch-row', e => e.map(x => x.innerText.replace(/\n+/g, ' ')).join(' ; ')); console.log('loupe Assen:', g);
  if (!/Assen/.test(g)) fail('à venir trouvable dans la loupe');
  const r1 = await reads(p); if (r1.indexOf('xPast') !== -1) fail('passé étranger lu par la loupe');
  console.log('lus après loupe:', r1.length);
  if (r1.filter(id => /^xn/.test(id)).length) fail('passés étrangers lus');
  // Lien direct vers un roulage non chargé : lu à la demande, puis ouvert.
  await p.keyboard.press('Escape').catch(() => {}); await p.evaluate(() => { const o = document.getElementById('mini-sheet'); if (o) o.remove(); });
  await p.evaluate(() => { const a = document.createElement('a'); a.setAttribute('data-dm-roulage', 'xDeep'); a.id = 'lien-test'; a.textContent = 'x'; document.body.appendChild(a); });
  await p.click('#lien-test'); await p.waitForTimeout(900);
  const deep = await p.evaluate(() => document.body.innerText); const okDeep = /Brno/i.test(deep);
  console.log('lien direct Brno:', okDeep); if (!okDeep) fail('roulage ouvert par lien direct');
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  // Admin : ciblé au démarrage, tout dans l'écran admin.
  const a = await b.newPage({ viewport: { width: 390, height: 900 } }); a.on('pageerror', e => errs.push('admin: ' + e.message));
  await a.addInitScript(extra);
  // Appareil où les scripts d'initialisation ont déjà tourné (celui de Xav).
  await a.addInitScript(() => { const d = new Date(), z = (n) => (n < 10 ? '0' : '') + n; localStorage.setItem('cdp-cat-rebuild', d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate())); ['cdp-access-fix-2026-12-01', 'cdp-likecount-2026-12-02', 'cdp-import-maj-2026-12-04', 'cdp-seed-new-orgs-2026-12-04', 'cdp-import-new-orgs-2026-12-04', 'cdp-moves-maj-2026-12-04', 'cdp-seed-bcn-briefing-815-2026-11-25', 'cdp-seed-events-2026-11-09d', 'cdp-seed-mt95-billetweb-2026-11-21', 'cdp-seed-bcn-coorg-2026-11-20', 'cdp-seed-nico-2027-2026-11-21', 'cdp-seed-mt95-magny-2027-2026-11-24', 'cdp-seed-mt95-orphelins-2026-11-15'].forEach(k => { try { localStorage.setItem(k, '1'); } catch (e) {} }); });
  await a.goto(BASE + 'index.html#lang=fr&admin=1'); await a.waitForTimeout(4500);
  const ra0 = await reads(a); console.log('admin au démarrage:', ra0.length, 'étrangers:', ra0.filter(id => /^x/.test(id)).length);
  if (ra0.some(id => /^x/.test(id))) fail('admin : étrangers lus au démarrage');
  await openAdmin(a); await a.waitForTimeout(800);
  const ra = await reads(a); console.log('admin après écran admin:', ra.length); if (ra.indexOf('xPast') === -1 || ra.indexOf('xn39') === -1) fail('écran admin : tout lu');
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  // Appareil neuf : une lecture complète pour les scripts, une fois par jour.
  const n = await b.newPage({ viewport: { width: 390, height: 900 } });
  await n.addInitScript(extra);
  await n.goto(BASE + 'index.html#lang=fr&admin=1'); await n.waitForTimeout(4500);
  const rn = await reads(n); console.log('admin appareil neuf:', rn.length); if (rn.indexOf('xn39') === -1) fail('appareil neuf : scripts sur la liste complète');
  await n.reload(); await n.waitForTimeout(4500);
  const rn2 = await reads(n); console.log('admin rouvert le même jour, étrangers:', rn2.filter(id => /^x/.test(id)).length); if (rn2.some(id => /^x/.test(id))) fail('pas de 2e lecture complète le même jour');
  await b.close();
})();
