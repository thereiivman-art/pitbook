// Saisons › récap : 4 cadres de plus (courses, podiums, victoires, classement)
// sous « circuits » et « records battus », et Perfs › Résultats du pilote.
const { chromium, BASE } = require('../lib');
(async () => {
  const lang = process.argv[2] || 'fr';
  const b = await chromium.launch(); const errs = [];
  const fail = (m) => { console.log('ÉCHEC', m); process.exitCode = 1; };
  const shot = async (p, sel, file) => { await p.evaluate((s) => { const x = document.querySelector(s); if (x) x.scrollIntoView({ block: 'start' }); window.scrollBy(0, -70); }, sel); await p.waitForTimeout(200); await p.screenshot({ path: __dirname + '/../.sortie/' + file }); };
  for (const [vw, tag] of [[{ width: 390, height: 900 }, 'mobile'], [{ width: 1280, height: 900 }, 'pc']]) {
    const p = await b.newPage({ viewport: vw, deviceScaleFactor: 2 }); p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + 'index.html#lang=' + lang); await p.waitForTimeout(1600);
    await p.evaluate(() => { const db = firebase.firestore();
      const race = (id, d, c, res) => db.collection('events').doc(id).set({ id, kind: 'course', teamId: 't1', circuit: c, dateStart: d, dateEnd: d, championship: 'Coupe Pitbook', category: '600 Supersport', raceSessions: ['Q', 'C1', 'C2'], riders: ['Sam', 'Théo', 'Alex', 'Tom'], eventVisibility: 'ouvert', results: res });
      race('rc1', '2026-04-12', 'Jerez', { Q: ['Alex', 'Sam', 'Théo', 'Tom'], C1: ['Alex', 'Sam', 'Théo', 'Tom'], C2: ['Sam', 'Alex', 'Tom', 'Théo'] });
      race('rc2', '2026-06-07', 'Le Mans', { Q: ['Sam', 'Alex', 'Théo', 'Tom'], C1: ['Sam', 'Théo', 'Alex', 'Tom'], C2: ['Théo', 'Tom', 'Sam', 'Alex'] });
      // Un roulage cette année pour que la saison 2026 ait son récap.
      db.collection('events').doc('rl1').set({ id: 'rl1', circuit: 'Carole', dateStart: '2026-03-02', dateEnd: '2026-03-02', riders: ['Alex'] });
      db.collection('sessions').doc('rls1').set({ id: 'rls1', rider: 'Alex', circuit: 'Carole', date: '2026-03-02', laps: [62.1, 61.4], eventId: 'rl1' }); });
    await p.waitForTimeout(700);
    await p.evaluate(() => window.scrollTo(0, 0)); await p.click('#header-me'); await p.waitForTimeout(700);
    await p.click('.mp-tabs [data-mp-tab="saisons"]').catch(() => {}); await p.waitForTimeout(400);
    await p.click('[data-season-year="2026"]').catch(() => {}); await p.waitForTimeout(300);
    const st = await p.$$eval('.season-hero .season-stats > div', e => e.map(x => x.innerText.replace(/\n+/g, ' ')));
    console.log(tag, 'récap 2026:', st.join(' | '));
    if (st.length !== 8) fail('8 cadres attendus');
    // Alex : C1 1er, C2 2e, C1 3e, C2 4e → 4 courses, 3 podiums, 1 victoire ; 2e du championnat derrière Sam.
    if (!/4 courses/.test(st[4] || '') || !/3 podiums/.test(st[5] || '') || !/1 victoire/.test(st[6] || '') || !/2e\/4/.test(st[7] || '')) fail('chiffres des courses');
    await shot(p, '.season-hero', 'saison-courses-' + tag + '.png');
    await p.click('.mp-tabs [data-mp-tab="perfs"]').catch(() => {}); await p.waitForTimeout(400);
    await p.click('[data-pill-group="perfs"][data-pill="resultats"]').catch(() => {}); await p.waitForTimeout(500);
    const rr = await p.$$eval('.rr-card .rr-head', e => e.map(x => x.innerText.replace(/\n+/g, ' ')).join(' / ') || 'rien');
    console.log(tag, 'Perfs › Résultats:', rr); if (rr === 'rien') fail('Perfs › Résultats vide');
    await shot(p, '.rr-card', 'perfs-resultats-' + tag + '.png');
    await p.close();
  }
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  await b.close();
})();
