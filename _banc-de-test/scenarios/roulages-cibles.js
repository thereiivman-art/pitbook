// Étape 0 : un pilote ne lit en direct que les roulages qui le concernent
// (les siens, ses teams, ses amis). Les autres arrivent à la demande :
// la loupe (à venir), un lien direct. L'admin lit tout.
const { chromium, BASE } = require('../lib');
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
  // Admin : tout.
  const a = await b.newPage({ viewport: { width: 390, height: 900 } });
  await a.addInitScript(extra);
  await a.goto(BASE + 'index.html#lang=fr&admin=1'); await a.waitForTimeout(4500);
  const ra = await reads(a); console.log('admin lus:', ra.length); if (ra.indexOf('xPast') === -1 || ra.indexOf('xn39') === -1) fail('admin lit tout');
  await b.close();
})();
