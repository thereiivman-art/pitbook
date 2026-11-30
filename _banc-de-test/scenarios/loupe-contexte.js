// La loupe s'ouvre sur le filtre de la page : Courses → Courses (liste complète sans taper),
// Teams → Teams, Social et ailleurs : Tout. Les courses ne sont plus mêlées aux roulages.
const { chromium, BASE } = require('../lib');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const fail = (m) => { console.log('ÉCHEC', m); process.exitCode = 1; };
  const p = await b.newPage({ viewport: { width: 390, height: 900 }, deviceScaleFactor: 2 }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html#lang=fr&admin=1'); await p.waitForTimeout(4500);
  const open = async () => { await p.evaluate(() => window.scrollTo(0, 0)); await p.locator('#search-toggle:visible').first().click(); await p.waitForSelector('#gsearch-q', { timeout: 3000 }); await p.waitForTimeout(200); };
  const close = async () => { await p.keyboard.press('Escape').catch(() => {}); await p.evaluate(() => { const o = document.getElementById('mini-sheet'); if (o) o.remove(); }); };
  const state = () => p.evaluate(() => { const on = document.querySelector('[data-gs-type].on'); return (on ? on.getAttribute('data-gs-type') : '-') + ' | ' + [...document.querySelectorAll('.gsearch-title')].map(x => x.innerText).join(', ') + ' | ' + document.querySelectorAll('.gsearch-row').length; });
  await p.click('.bottom-nav-btn:nth-child(1)'); await p.waitForTimeout(400);
  await p.click('.subnav-btn[data-view="courses"]'); await p.waitForTimeout(500);
  await open(); const c = await state(); console.log('depuis Courses:', c);
  if (!/^course \| Courses \| \d+/i.test(c) || /\| 0$/.test(c)) fail('filtre Courses, liste sans taper');
  await p.screenshot({ path: __dirname + '/../.sortie/loupe-courses.png' });
  // Le champ reste à la même place quel que soit le filtre (fenêtre de hauteur fixe).
  const top = () => p.evaluate(() => Math.round(document.getElementById('gsearch-q').getBoundingClientRect().top));
  const t0 = await top(); const tops = [];
  for (const f of ['all', 'person', 'photo', 'event', 'course']) { await p.click('[data-gs-type="' + f + '"]'); await p.waitForTimeout(200); tops.push(await top()); }
  console.log('champ fixe:', t0, tops.join(',')); if (tops.some(x => Math.abs(x - t0) > 1)) fail('le champ bouge avec les filtres');
  await p.fill('#gsearch-q', 'Nogaro'); await p.waitForTimeout(300);
  const n = await p.$$eval('.gsearch-row', e => e.map(x => x.innerText.replace(/\n+/g, ' ')).join(' ; ')); console.log('Nogaro:', n); if (!/Nogaro/i.test(n)) fail('course trouvée');
  await p.click('.gsearch-row'); await p.waitForTimeout(500);
  const pg = await p.$eval('.race-hero, .champ-title', e => e.innerText).catch(() => 'absent'); console.log('ouvert:', pg.replace(/\n+/g, ' ').slice(0, 60));
  await p.click('.subnav-btn[data-view="team"]'); await p.waitForTimeout(500);
  await open(); const t = await state(); console.log('depuis Teams:', t); if (!/^team/.test(t)) fail('filtre Teams'); await close();
  await p.click('.bottom-nav-btn:nth-child(3)'); await p.waitForTimeout(600);
  await open(); const s = await state(); console.log('depuis Social:', s); if (!/^(all|-) /.test(s)) fail('Social : Tout'); await close();
  // Roulages : pas de course mêlée.
  await p.click('.bottom-nav-btn:nth-child(1)'); await p.waitForTimeout(400); await p.click('.subnav-btn[data-view="carnet"]'); await p.waitForTimeout(400);
  await open(); await p.fill('#gsearch-q', 'Nogaro'); await p.waitForTimeout(300);
  const r = await state(); console.log('Roulages, Nogaro:', r); if (!/^event/.test(r) || /Roulages/.test(r.split('|')[1])) fail('pas de course dans Roulages');
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  await b.close();
})();
