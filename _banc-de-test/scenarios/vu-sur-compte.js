// Vu / lu gardé sur le compte (userPrivate) : une story vue et les
// notifications sans date (amis qui viennent, trophées) ne reviennent pas
// comme nouvelles sur un autre navigateur ou appareil.
const { chromium, BASE } = require('../lib');
(async () => { const b = await chromium.launch(); const errs = [];
  const fail = (m) => { console.log('ÉCHEC', m); process.exitCode = 1; };
  const open = async (priv) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 860 } }); const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    if (priv) await p.addInitScript((pv) => { let v; Object.defineProperty(window, '__MOCK_DATA', { configurable: true, get() { return v; }, set(x) { x.userPrivate = x.userPrivate || {}; x.userPrivate.u1 = Object.assign({}, x.userPrivate.u1 || {}, pv); v = x; } }); }, priv);
    await p.goto(BASE + 'index.html#lang=fr'); await p.waitForTimeout(2200); return p;
  };
  // Appareil 1 : je regarde la story de Sam et j'ouvre les notifications.
  let p = await open(null);
  const ring0 = await p.$eval('.stories-row .story-bubble:not(.story-me-btn):not(.story-add-friends)', e => e.className);
  await p.click('.stories-row .story-bubble:not(.story-me-btn):not(.story-add-friends)'); await p.waitForTimeout(800);
  await p.keyboard.press('Escape'); await p.click('.story-close, [data-story-close]').catch(() => {}); await p.waitForTimeout(300);
  await p.click('.story-close').catch(() => {}); await p.waitForTimeout(300); await p.click('#notifications-toggle'); await p.waitForTimeout(2500);
  const priv = await p.evaluate(() => { const x = (window.__MOCK_DATA.userPrivate || {}).u1 || {}; return { storySeen: x.storySeen || null, notifKeys: x.notifKeys || null }; });
  console.log('story avant:', ring0, '| sur le compte:', JSON.stringify(priv.storySeen), '| clés notif:', Object.keys(priv.notifKeys || {}).length);
  if (!priv.storySeen || !Object.keys(priv.storySeen).length) fail('story vue gardée sur le compte');
  await p.context().close();
  // Appareil 2 : rien en local, la story est déjà vue.
  p = await open(priv);
  await p.waitForTimeout(800);
  const who = Object.keys(priv.storySeen)[0];
  const seen = await p.evaluate((w) => [...document.querySelectorAll('.stories-row .story-bubble')].filter(x => (x.innerText || '').indexOf(w) !== -1).map(x => x.classList.contains('seen')).join(','), who);
  console.log('autre appareil, story de', who, 'vue:', seen); if (!/true/.test(seen)) fail('story vue sur l\'autre appareil');
  const local = await p.evaluate(() => { try { const k = Object.keys(localStorage).find(x => /^cdp-notif-seen-/.test(x)); return k ? Object.keys(JSON.parse(localStorage.getItem(k)).keys).filter(x => /^(going|troph):/.test(x)).length : 0; } catch (e) { return -1; } });
  console.log('clés notif reprises du compte:', local); if (priv.notifKeys && Object.keys(priv.notifKeys).length && !local) fail('clés notif reprises');
  console.log('errs', JSON.stringify(errs)); if (errs.length) process.exitCode = 1; await b.close(); })();
