// Orga : les demandes en attente sont rangées dans l'ordre d'arrivée, avec
// leur rang (« en attente · 1er », « 2e »…) ; c'est le 1er que la fonction
// waitlistSpotFreed prévient quand une place se libère.
// Et les coordonnées des circuits recopiées pour la météo du rappel
// (functions/circuit-coords.json) sont celles de app.js.
const { chromium, BASE } = require('../lib');
const { coordsOfApp } = require('../outils-coords');
(async () => { const b = await chromium.launch(); const errs = [];
  const fail = (m) => { console.log('ÉCHEC', m); process.exitCode = 1; };
  const same = JSON.stringify(coordsOfApp()) === JSON.stringify(require('../../functions/circuit-coords.json'));
  console.log('coordonnées des fonctions à jour:', same);
  if (!same) fail('lancer : node _banc-de-test/outils-coords.js');
  const o = await b.newPage({ viewport: { width: 390, height: 900 } }); o.on('pageerror', e => errs.push(e.message));
  await o.goto(BASE + 'index.html#lang=fr&role=orga'); await o.waitForTimeout(1500);
  await o.evaluate(() => { const d = new Date(Date.now() + 5 * 864e5), k = d.toISOString().slice(0, 10), db = firebase.firestore();
    db.collection('events').doc('evw').set({ id: 'evw', circuit: 'Mugello', dateStart: k, dateEnd: k, teamId: 't1', riders: ['Sam'], eventVisibility: 'membre' });
    const r = (n, st, at) => db.collection('eventJoinRequests').doc('evw_' + n).set({ eventId: 'evw', teamId: 't1', circuit: 'Mugello', from: n, status: st, createdAt: at });
    r('Tard', 'waiting', 300); r('Tot', 'waiting', 100); r('Neuf', 'pending', 50); r('Milieu', 'waiting', 200); });
  await o.waitForTimeout(500);
  await o.click('.bottom-nav-btn:nth-child(1)'); await o.waitForTimeout(300);
  await o.click('.subnav-btn[data-view="orgaev"]').catch(() => {}); await o.waitForTimeout(400);
  await o.click('.orga-ev-row [data-action="orga-manage"][data-id="evw"]'); await o.waitForTimeout(600);
  const rows = await o.$$eval('[data-action="event-join-request-accept"]', bs => bs.map(b => b.closest('.friend-row').innerText.replace(/\s+/g, ' ').replace(/ Accepter.*$/, '')));
  console.log('demandes:', JSON.stringify(rows));
  const order = rows.map(r => r.split(' ')[1]).join(',');
  if (order !== 'Neuf,Tot,Milieu,Tard') fail('ordre : nouvelles demandes puis attente par ancienneté');
  if (!/Tot.*en attente · 1er/.test(rows[1] || '') || !/en attente · 2e/.test(rows[2] || '') || !/en attente · 3e/.test(rows[3] || '')) fail('rang dans la liste d\'attente');
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1; await b.close(); })();
