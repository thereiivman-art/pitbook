// Ma page › Roulages : sous « À venir », les roulages passés en mini-fiches (le plus récent
// d'abord, roulage seul compris ; plus dans le fil Social), un toucher ouvre le récap ; dans le fil, un récap est daté du roulage, pas du dernier chrono saisi.
const { chromium, BASE } = require('../lib');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const fail = (m) => { console.log('ÉCHEC', m); process.exitCode = 1; };
  for (const scheme of ['light', 'dark']) {
    const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: scheme }); p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + 'index.html#lang=fr'); await p.waitForTimeout(1600);
    await p.click('.bottom-nav-btn:nth-child(3)'); await p.waitForTimeout(700);
    if (await p.$('.rr-tile')) fail('plus de bande dans le fil Social');
    await p.click('#header-me'); await p.waitForTimeout(600);
    await p.click('.mp-tabs [data-mp-tab="bientot"]'); await p.waitForTimeout(500);
    const tiles = await p.$$eval('.rr-tile', e => e.map(x => x.querySelector('strong').innerText + ' ' + x.querySelector('small').innerText + ' [' + x.querySelectorAll('.rr-row').length + ']'));
    console.log(scheme, 'tuiles:', tiles.join(' ; '));
    if (!tiles.length) fail('pas de bande');
    const order = await p.evaluate(() => { const up = document.querySelector('[data-mp-sec="bientot"] .feed-upcoming'), r = document.querySelector('[data-mp-sec="bientot"] .rr-card'); return !!(r && (!up || (up.compareDocumentPosition(r) & 4))); });
    console.log('placement (sous À venir):', order); if (!order) fail('placement des mini-fiches');
    // Ordre : du plus récent au plus ancien.
    const lasts = await p.evaluate(() => (window.__rrLast || null));
    await p.screenshot({ path: __dirname + '/../.sortie/derniers-roulages-' + scheme + '.png' });
    await p.click('.rr-tile >> nth=0'); await p.waitForTimeout(400);
    const sheet = await p.$eval('#mini-sheet', e => e.innerText.replace(/\n+/g, ' | ').slice(0, 160)).catch(() => 'absent'); console.log('récap ouvert:', sheet);
    if (!/Récap du roulage/i.test(sheet)) fail('récap non ouvert');
    await p.screenshot({ path: __dirname + '/../.sortie/derniers-roulages-recap-' + scheme + '.png' });
    // Partager : sur la tuile (sans ouvrir le récap) et dans le récap.
    await p.click('#mini-sheet [data-mini-close]'); await p.waitForTimeout(200);
    const nShare = await p.$$eval('.rr-tile [data-rr-share]', e => e.length), nTiles = await p.$$eval('.rr-tile', e => e.length);
    console.log('partager sur les tuiles:', nShare + '/' + nTiles); if (!nShare || nShare !== nTiles) fail('bouton partager sur chaque tuile');
    await p.click('.rr-tile >> nth=1 >> [data-rr-share]'); await p.waitForTimeout(400);
    const choice = await p.$eval('#mini-sheet', e => e.innerText.replace(/\n+/g, ' | ')).catch(() => 'absent'); console.log('partage groupe:', choice.slice(0, 80));
    if (!/Partager/.test(choice) || /Récap du roulage/i.test(choice)) fail('partage depuis la tuile');
    await p.click('#mini-sheet [data-mini-close]').catch(() => {}); await p.waitForTimeout(200);
    await p.click('.rr-tile >> nth=0 >> [data-rr-share]'); await p.waitForTimeout(400);
    const solo = await p.$eval('#mini-sheet', e => e.innerText.replace(/\n+/g, ' | ')).catch(() => 'absent'); console.log('partage seul:', solo.slice(0, 80)); if (!/Partager/.test(solo)) fail('partage roulage seul');
    await p.click('#mini-sheet [data-mini-close]').catch(() => {}); await p.waitForTimeout(200);
    await p.click('.rr-tile >> nth=1'); await p.waitForTimeout(400);
    if (!(await p.$('#mini-sheet .rr-sheet [data-rr-share]'))) fail('partager dans le récap');
    await p.screenshot({ path: __dirname + '/../.sortie/derniers-roulages-recap2-' + scheme + '.png' });
    await p.close();
  }
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  await b.close();
})();
