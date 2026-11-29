// Gérer › Groupes : groupes au nom libre (Barcelone : A–D le matin, puis 1–4 dès 11h40),
// sens « 1er = le plus lent » (Espagne), groupe invité (Pros FSBK) dans les horaires seulement.
const { chromium, BASE } = require('../lib');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const fail = (m) => { console.log('ÉCHEC', m); process.exitCode = 1; };
  const p = await b.newPage({ viewport: { width: 390, height: 900 }, deviceScaleFactor: 2 }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html#lang=fr&bcn=1'); await p.waitForTimeout(1800);
  await p.click('.bottom-nav-btn:nth-child(1)'); await p.waitForTimeout(400);
  await p.click('[data-outing-event="eBcn"]'); await p.waitForTimeout(600);
  await p.click('[data-action="manage-from-outing"]'); await p.waitForTimeout(500);
  await p.click('[data-pill-group="evmanage"][data-pill="groupes"]'); await p.waitForTimeout(400);
  await p.click('.gsx-card summary'); await p.waitForTimeout(200);
  await p.fill('#gsx-main-eBcn', 'A, B, C, D');
  await p.selectOption('#gsx-fast-eBcn', '0');
  await p.fill('#gsx-sw-eBcn', '11h40'); await p.fill('#gsx-second-eBcn', '1, 2, 3, 4');
  await p.fill('#gsx-guests-eBcn', 'Pros FSBK');
  await p.screenshot({ path: __dirname + '/../.sortie/groupes-libres-editeur.png', fullPage: true });
  await p.click('[data-gsx-save="eBcn"]'); await p.waitForTimeout(500);
  const gs = await p.evaluate(() => JSON.stringify(window.__MOCK_DATA.events.eBcn.groupSets)); console.log('groupSets:', gs);
  if (!/"main":\["A","B","C","D"\]/.test(gs) || !/"second":\["1","2","3","4"\]/.test(gs) || !/"switchAt":"11h40"/.test(gs) || !/"fastFirst":false/.test(gs) || !/Pros FSBK/.test(gs)) fail('groupes enregistrés');
  const tabs = await p.$$eval('[data-cpill-group="evgroups"]', e => e.map(x => x.innerText.trim()).join(' / ')); console.log('groupes du tableau:', tabs);
  if (!/\b1 \(/.test(tabs) || /Pros/.test(tabs)) fail('1–4 dans le tableau, pas les invités');
  // Alex : A le matin, 1 dès 11h40.
  const add = async (g) => { await p.evaluate((g) => { const f = document.querySelector('form[data-group="' + g + '"]'); f.querySelector('[data-event-group-add-input]').value = 'Alex'; f.requestSubmit(); }, g); await p.waitForTimeout(600); };
  await add('A'); await add('1');
  const rg = await p.evaluate(() => JSON.stringify(window.__MOCK_DATA.events.eBcn.riderGroups.Alex)); console.log('Alex:', rg);
  if (!/"am":"A","pm":"1"/.test(rg)) fail('A le matin, 1 ensuite');
  const lab = await p.$eval('[data-cpill-group="evgroups"][data-cpill="A"]', e => e.innerText).catch(() => ''); 
  const colTitle = await p.$$eval('.group-col-title', e => e.map(x => x.innerText).join(' | ')); console.log('titres:', colTitle);
  if (!/Groupe A · lent/.test(colTitle) && !/A · lent/i.test(colTitle)) fail('A = lent (Espagne)');
  // Horaires : les champs suivent les groupes du roulage.
  await p.click('[data-pill-group="evmanage"][data-pill="horaires"]'); await p.waitForTimeout(400);
  await p.click('[data-evm-day="2026-11-26"]'); await p.waitForTimeout(300);
  const fields = await p.$$eval('[id^="evm-horaires-"]', e => e.map(x => x.id.replace('evm-horaires-', ''))); console.log('champs horaires:', fields.join(', '));
  if (!fields.includes('group1') || !fields.includes('guest_prosfsbk')) fail('champs 1–4 et invités');
  await p.fill('#evm-horaires-groupA', '9h00-9h15, 10h00-10h20');
  await p.fill('#evm-horaires-group1', '11h40-12h00, 13h00-13h20');
  await p.fill('#evm-horaires-guest_prosfsbk', '12h30-13h00');
  await p.click('[data-action="evm-horaires-save"]'); await p.waitForTimeout(500);
  // Fiche : mes créneaux = A le matin puis 1.
  const slots = await p.evaluate(() => { const ev = window.__MOCK_DATA.events.eBcn; return JSON.stringify((window.__pbDebug && window.__pbDebug.slots) || null); });
  await p.click('[data-action="manage-back"], .back-link, [data-team-back]').catch(() => {});
  await p.evaluate(() => window.scrollTo(0, 0)); await p.click('.bottom-nav-btn:nth-child(1)'); await p.waitForTimeout(400);
  await p.click('.subnav-btn:has-text("Roulages")').catch(() => {}); await p.waitForTimeout(300);
  await p.evaluate(() => { const r = document.querySelector('.outing-row[data-outing-event="eBcn"]'); if (r) r.click(); }); await p.waitForTimeout(700);
  await p.click('[data-hor-day="2026-11-26"]').catch(() => {}); await p.waitForTimeout(300);
  const hor = await p.$eval('.today-schedule-card, .outing-horaires, .card', e => e.innerText.replace(/\n+/g, ' | ')).catch(() => '');
  const all = await p.evaluate(() => document.body.innerText);
  const showGuest = /Pros FSBK/i.test(all), show1 = await p.$$eval('.today-schedule-group-label .grp-1', e => e.length) > 0; console.log('fiche : Pros FSBK', showGuest, '· Groupe 1', show1);
  if (!showGuest || !show1) fail('horaires sur la fiche');
  await p.screenshot({ path: __dirname + '/../.sortie/groupes-libres-fiche.png', fullPage: true });
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  await b.close();
})();
