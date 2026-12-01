// Tracés des circuits des roulages importés (OpenStreetMap) : chaque image se
// charge, et la page Circuits › Plan montre le tracé du circuit choisi.
const { chromium, BASE } = require('../lib');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const fail = (m) => { console.log('ÉCHEC', m); process.exitCode = 1; };
  const p = await b.newPage({ viewport: { width: 390, height: 900 } }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html#lang=fr'); await p.waitForTimeout(3000);
  const files = ['Mirecourt', 'Vaison Piste', 'Le Luc', 'Les Ecuyers', 'Circuits de Vendee', 'Andalucia', 'Issoire', 'Bourbonnais', 'Fay-de-Bretagne', 'Folembray', 'Magny Cours Club', 'Paul Ricard Driving Center', 'Anneau du Rhin', 'Chenevieres', 'La Ferte-Gaucher', 'Monteblanco', 'Marcillat-en-Combraille', 'Paray-sous-Briailles', 'Pers', 'Escource', 'Oschersleben', 'Lausitzring', 'Oulton Park', 'Knockhill', 'Snetterton', 'Thruxton', 'Cadwell Park', 'Almeria II', 'Sevilla', 'Aspar Circuit', 'Fuente Alamo'];
  const ok = await p.evaluate((fs) => Promise.all(fs.map(f => new Promise(r => { const i = new Image(); i.onload = () => r(i.naturalWidth === 1920 && i.naturalHeight === 1080); i.onerror = () => r(false); i.src = 'circuit-outlines/' + encodeURIComponent(f) + '.png'; }))), files);
  console.log('images:', ok.filter(Boolean).length + '/' + files.length, ok.some(x => !x) ? 'manquantes : ' + files.filter((f, i) => !ok[i]).join(', ') : ''); if (ok.some(x => !x)) fail('image de tracé introuvable');
  await p.click('.bottom-nav-btn:nth-child(1)'); await p.waitForTimeout(300);
  await p.click('.subnav-btn[data-view="circuit"]'); await p.waitForTimeout(500);
  const pick = async () => {
    await p.waitForSelector('#circuit-find', { timeout: 10000 }).catch(() => {});
    await p.fill('#circuit-find', 'Mirecourt'); await p.press('#circuit-find', 'Enter');
    return p.waitForFunction(() => (document.getElementById('f-filter-circuit') || {}).value === 'Mirecourt', null, { timeout: 8000 }).then(() => true, () => false);
  };
  if (!(await pick())) { console.log('2e essai du choix du circuit'); await p.waitForTimeout(1500); await pick(); }
  const chosen = await p.$eval('#f-filter-circuit', e => e.value).catch(() => '?');
  await p.keyboard.press('Escape').catch(() => {}); await p.mouse.click(5, 880); await p.waitForTimeout(300);
  await p.waitForFunction(() => /Mirecourt\.png/.test(document.body.innerHTML), null, { timeout: 8000 }).catch(() => {});
  const src = await p.evaluate(() => (document.body.innerHTML.match(/Mirecourt\.png/g) || []).length);
  await p.screenshot({ path: __dirname + '/../.sortie/traces-osm.png' });
  console.log('circuit choisi:', chosen, '| tracé affiché:', src > 0);
  if (chosen !== 'Mirecourt' || !src) fail('tracé de Mirecourt sur la page Circuits');
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  await b.close();
})();
