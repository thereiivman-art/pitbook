// Orga : « Importer une liste » (export Superlaps, Billetweb, Excel…).
// Pilotes Pitbook reconnus par leur prénom + nom : déjà inscrits, rangés
// dans leur groupe ; pas encore inscrits, invités. Les autres : groupe gardé
// sous forme d'empreinte (importedGroups), sans nom en clair.
const { chromium, BASE } = require('../lib');
const fs = require('fs'), path = require('path');
(async () => { const b = await chromium.launch(); const errs = [];
  const fail = (m) => { console.log('ÉCHEC', m); process.exitCode = 1; };
  const o = await b.newPage({ viewport: { width: 390, height: 900 } }); o.on('pageerror', e => errs.push(e.message));
  await o.goto(BASE + 'index.html#lang=fr&role=orga'); await o.waitForTimeout(1500);
  await o.evaluate(() => { const d = new Date(Date.now() + 9 * 864e5), k = d.toISOString().slice(0, 10), db = firebase.firestore();
    const uid = (n) => Object.keys(window.__MOCK_DATA.users).find(id => window.__MOCK_DATA.users[id].name === n);
    db.collection('users').doc(uid('Sam')).set({ firstName: 'Samuel', lastName: 'Martin' }, { merge: true });
    db.collection('users').doc(uid('Luca')).set({ firstName: 'Luca', lastName: 'Rossi' }, { merge: true });
    db.collection('events').doc('evi').set({ id: 'evi', circuit: 'Mugello', dateStart: k, dateEnd: k, teamId: 't1', riders: ['Sam'], eventVisibility: 'membre' }); });
  await o.waitForTimeout(600);
  await o.click('.bottom-nav-btn:nth-child(1)'); await o.waitForTimeout(300);
  await o.click('.subnav-btn[data-view="orgaev"]').catch(() => {}); await o.waitForTimeout(400);
  await o.click('.orga-ev-row [data-action="orga-manage"][data-id="evi"]'); await o.waitForTimeout(600);
  const file = path.join(__dirname, '..', '.sortie', 'inscrits-superlaps.csv');
  fs.writeFileSync(file, '﻿Nom;Prénom;Email;Groupe\nMartin;Samuel;s@x.fr;B\nRossi;Luca;l@x.fr;Groupe C\nDupont;Paul;p@x.fr;A\nDurand;Léa;d@x.fr;Violet\n');
  const [fc] = await Promise.all([o.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null), o.click('[data-action="event-riders-import"]')]);
  if (!fc) { fail('bouton Importer une liste'); await b.close(); return; }
  await fc.setFiles(file); await o.waitForTimeout(800);
  const sheet = await o.$eval('#mini-sheet', e => e.innerText.replace(/\s+/g, ' ')).catch(() => 'absent');
  console.log('aperçu:', sheet);
  if (!/4 lignes · 2 sur Pitbook · 2 autres/.test(sheet)) fail('aperçu : 4 lignes, 2 reconnus');
  if (!/Groupes inconnus de ce roulage : Violet/.test(sheet)) fail('groupe inconnu signalé');
  await o.screenshot({ path: path.join(__dirname, '..', '.sortie', 'import-inscrits.png') });
  await o.click('[data-imp-go]'); await o.waitForTimeout(800);
  const r = await o.evaluate(() => { const e = window.__MOCK_DATA.events.evi, inv = window.__MOCK_DATA.eventInvites || {};
    return { sam: JSON.stringify((e.riderGroups || {}).Sam || {}), keys: Object.keys(e.importedGroups || {}).length, plain: /Dupont|Paul|Rossi/.test(JSON.stringify(e.importedGroups || {})),
      vals: Object.values(e.importedGroups || {}).sort().join(','), luca: !!inv.evi_Luca, riders: (e.riders || []).join(',') }; });
  console.log('après import:', JSON.stringify(r));
  if (!/"am":"B"/.test(r.sam)) fail('Sam (inscrit) rangé en B');
  if (!r.luca || /Luca/.test(r.riders)) fail('Luca invité, pas inscrit d\'office');
  if (r.keys !== 3 || r.vals !== 'A,B,C' || r.plain) fail('groupes gardés en empreintes, sans nom en clair');
  // Même liste en Excel (.xlsx, lu sans bibliothèque) : même aperçu.
  await o.evaluate(() => { const s = document.getElementById('mini-sheet'); if (s) s.remove(); });
  const [fx] = await Promise.all([o.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null), o.click('[data-action="event-riders-import"]')]);
  if (fx) { await fx.setFiles(path.join(__dirname, '..', 'fichiers', 'inscrits.xlsx')); await o.waitForTimeout(800); }
  const sx = await o.$eval('#mini-sheet', e => e.innerText.replace(/\s+/g, ' ')).catch(() => 'absent');
  console.log('aperçu xlsx:', sx);
  if (!/4 lignes · 2 sur Pitbook · 2 autres/.test(sx)) fail('lecture du fichier Excel');
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1; await b.close(); })();
