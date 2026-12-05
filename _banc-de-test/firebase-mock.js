// In-memory stand-in for the Firebase compat SDK, enough to render the app.
(function () {
  var DATA = window.__MOCK_DATA || {};
  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  // #cat=1 : catalogue et records déjà construits et tenus à jour (fonctions
  // syncCatalog*/syncRecords simulées à la première lecture).
  var catBuilt = false;
  function ensureCat() {
    if (catBuilt || !/cat=1/.test(location.hash)) return; catBuilt = true;
    fillAud('events'); fillAud('teams');
    var t = {}, l = {}, c = {}, ev = {}, rec = {};
    Object.keys(DATA.teams || {}).forEach(function (id) {
      // Comme syncCatalogTeams : images lourdes retirées, leur taille gardée.
      var x = clone(DATA.teams[id]), o = { imgv: 1 };
      Object.keys(x).forEach(function (k) { var v = x[k]; if (typeof v === 'string' && v.length > 1500) { if (k === 'logoURL') o.hasLogo = v.length; if (k === 'photoURL') o.hasPhoto = v.length; return; } o[k] = v; });
      t[id] = o;
    });
    Object.keys(DATA.teamMembers || {}).forEach(function (id) { var m = DATA.teamMembers[id]; if (m && m.role === 'leader' && m.teamId) (l[m.teamId] = l[m.teamId] || []).push(m.name); });
    Object.keys(DATA.circuits || {}).forEach(function (id) { c[id] = clone(DATA.circuits[id]); });
    Object.keys(DATA.events || {}).forEach(function (id) { var e = DATA.events[id]; if (!e || e.aud !== 'pub' || !e.dateStart) return; var k = 'ev-' + e.dateStart.slice(0, 7); (ev[k] = ev[k] || { e: {} }).e[id] = clone(e); });
    Object.keys(DATA.sessions || {}).forEach(function (id) { var x = DATA.sessions[id]; if (!x || !x.certifiedBy || !x.laps || !x.laps.length) return; var disc = x.discipline === 'auto' ? 'auto' : 'moto', k = String(x.circuit).toLowerCase().replace(/[^a-z0-9]+/g, '-') + '__' + disc, m = Math.min.apply(null, x.laps); var R = rec[k] = rec[k] || { circuit: x.circuit, discipline: disc, b: {} }; if (!R.b[x.rider] || m < R.b[x.rider].best) R.b[x.rider] = { rider: x.rider, best: m, date: x.date }; });
    DATA.catalog = Object.assign({ meta: { complete: true, live: true, builtAt: Date.now() }, teams: { t: t, l: l }, circuits: { c: c } }, ev);
    DATA.records = Object.assign({ meta: { complete: true, live: true, builtAt: Date.now() } }, rec);
  }
  function docSnap(coll, id) {
    ensureCat();
    var d = (DATA[coll] || {})[id];
    // metadata.hasPendingWrites : un doc marqué __pending simule un chrono pas encore envoyé.
    return { id: id, exists: !!d, data: function () { var c = clone(d); if (c) delete c.__pending; return c; }, metadata: { hasPendingWrites: !!(d && d.__pending) }, ref: docRef(coll, id), get: function (k) { return d && d[k]; } };
  }
  var listeners = [];
  var muted = false, pending = null;
  function notify() { if (muted) return; if (pending) return; pending = setTimeout(function () { pending = null; listeners.forEach(function (l) { try { l(); } catch (e) { console.error(e); } }); }, 0); }
  // Annuaire des profils (directory) : la fonction syncDirectory est simulée
  // ici, recalculé depuis users à chaque lecture. #nodir=1 : pas d'annuaire.
  function directoryData() {
    if (/nodir=1/.test(location.hash) || !window.__pitbookUserLight) return {};
    var out = { meta: { complete: true, live: true } }, users = DATA.users || {};
    for (var i = 0; i < 8; i++) out['s' + i] = { u: {} };
    Object.keys(users).forEach(function (uid) {
      var h = 0; for (var j = 0; j < uid.length; j++) h = (h * 31 + uid.charCodeAt(j)) >>> 0;
      if (users[uid] && users[uid].name) out['s' + (h % 8)].u[uid] = window.__pitbookUserLight(clone(users[uid]));
    });
    return out;
  }
  // Base déjà migrée (accès réservés) : audience calculée comme l'appli
  // (eventAudOf) pour les roulages et posts de team écrits sans aud.
  function fillAud(coll) {
    var all = DATA[coll] || {}, teams = DATA.teams || {};
    if (coll === 'events') Object.keys(all).forEach(function (id) {
      var e = all[id]; if (!e || e.aud !== undefined) return;
      var t = e.teamId && teams[e.teamId], v = e.eventVisibility || 'membre';
      e.aud = !e.teamId ? 'pub' : !(t && t.teamPro) ? 'membre' : (v === 'public' || v === 'ouvert') ? 'pub' : (v === 'follower' || v === 'adherent') ? v : 'membre';
    });
    if (coll === 'teamFeed') Object.keys(all).forEach(function (id) { var f = all[id]; if (f && f.aud === undefined) f.aud = f.audience === 'adherents' ? 'adherents' : 'all'; });
    // Nombre de J'aime porté par le team (likeCount), d'après teamLikes.
    if (coll === 'teams') { var lk = {}; Object.keys(DATA.teamLikes || {}).forEach(function (id) { var t = (DATA.teamLikes[id] || {}).teamId; if (t) lk[t] = (lk[t] || 0) + 1; });
      Object.keys(all).forEach(function (id) { var t = all[id]; if (t && t.likeCount === undefined && lk[id]) t.likeCount = lk[id]; }); }
  }
  function querySnap(coll, filters, lim) {
    if (coll === 'directory') {
      var dd = directoryData();
      var dk = Object.keys(dd).map(function (id) { return { id: id, exists: true, data: function () { return clone(dd[id]); }, metadata: { hasPendingWrites: false } }; });
      var rd0 = (window.__mockReads = window.__mockReads || {}); rd0.directory = rd0.directory || {}; dk.forEach(function (x) { rd0.directory[x.id] = (rd0.directory[x.id] || 0) + 1; });
      return { docs: dk, size: dk.length, empty: !dk.length, forEach: function (f) { dk.forEach(f); }, docChanges: function () { return []; } };
    }
    ensureCat();
    var all = DATA[coll] || {};
    fillAud(coll);
    var docs = Object.keys(all).filter(function (id) {
      return filters.every(function (f) {
        var v = String(f[0]).split('.').reduce(function (o, k) { return o == null ? o : o[k]; }, all[id]);
        if (f[1] === '==') return v === f[2];
        if (f[1] === 'in') return f[2].indexOf(v) !== -1;
        if (f[1] === 'array-contains') return Array.isArray(v) && v.indexOf(f[2]) !== -1;
        if (f[1] === 'array-contains-any') return Array.isArray(v) && v.some(function (x) { return f[2].indexOf(x) !== -1; });
        if (f[1] === '>=') return v >= f[2];
        if (f[1] === '<=') return v <= f[2];
        if (f[1] === '<') return v < f[2];
        if (f[1] === '>') return v > f[2];
        return true;
      });
    }).map(function (id) { return docSnap(coll, id); });
    if (lim) docs = docs.slice(0, lim);
    // Documents lus, par collection (mesure du chargement ciblé).
    var rd = (window.__mockReads = window.__mockReads || {}); rd[coll] = rd[coll] || {}; docs.forEach(function (x) { rd[coll][x.id] = (rd[coll][x.id] || 0) + 1; });
    return { docs: docs, size: docs.length, empty: !docs.length, forEach: function (f) { docs.forEach(f); }, docChanges: function () { return docs.map(function (d) { return { type: 'added', doc: d }; }); } };
  }
  function query(coll, filters, lim) {
    var q = {
      where: function (a, op, b) { return query(coll, filters.concat([[a, op, b]]), lim); },
      orderBy: function () { return q; }, limit: function (n) { return query(coll, filters, n); }, limitToLast: function (n) { return query(coll, filters, n); },
      startAfter: function () { return q; }, endBefore: function () { return q; }, startAt: function () { return q; },
      get: function () { return Promise.resolve(querySnap(coll, filters, lim)); },
      onSnapshot: function (a, b) { var cb = typeof a === 'function' ? a : b; var l = function () { cb(querySnap(coll, filters, lim)); }; listeners.push(l); setTimeout(l, 0); return function () {}; },
      doc: function (id) { return docRef(coll, id || ('auto' + Math.random().toString(36).slice(2))); },
      add: function (data) { var id = 'auto' + Math.random().toString(36).slice(2); (DATA[coll] = DATA[coll] || {})[id] = clone(data); notify(); return Promise.resolve(docRef(coll, id)); }
    };
    return q;
  }
  // FieldValue.increment(n) : ajoute n à la valeur en place (0 si absente).
  function incs(d, cur) {
    Object.keys(d || {}).forEach(function (k) { var v = d[k]; if (v && typeof v === 'object' && typeof v.__inc === 'number') d[k] = (typeof cur[k] === 'number' ? cur[k] : 0) + v.__inc; });
    return d;
  }
  function docRef(coll, id) {
    return {
      id: id, path: coll + '/' + id,
      get: function () { var g = (window.__mockDocGets = window.__mockDocGets || {}); g[coll + '/' + id] = (g[coll + '/' + id] || 0) + 1; return Promise.resolve(docSnap(coll, id)); },
      set: function (data, opt) { DATA[coll] = DATA[coll] || {}; var before = DATA[coll][id] || {}, d = incs(clone(data), opt && (opt.merge || opt.mergeFields) ? before : {}); DATA[coll][id] = opt && (opt.merge || opt.mergeFields) ? Object.assign({}, before, d) : d; notify(); return Promise.resolve(); },
      update: function (data) {
        DATA[coll] = DATA[coll] || {};
        var cur = Object.assign({}, DATA[coll][id]), d = incs(clone(data), cur);
        // Chemins « a.b » (comme Firestore) ; null = FieldValue.delete().
        Object.keys(d).forEach(function (k) {
          if (k.indexOf('.') === -1) { cur[k] = d[k]; return; }
          var parts = k.split('.'), o = cur;
          for (var i = 0; i < parts.length - 1; i++) { o[parts[i]] = Object.assign({}, o[parts[i]] || {}); o = o[parts[i]]; }
          if (d[k] === null) delete o[parts[parts.length - 1]]; else o[parts[parts.length - 1]] = d[k];
        });
        DATA[coll][id] = cur; notify(); return Promise.resolve();
      },
      delete: function () { if (DATA[coll]) delete DATA[coll][id]; notify(); return Promise.resolve(); },
      onSnapshot: function (cb) { var l = function () { cb(docSnap(coll, id)); }; listeners.push(l); setTimeout(l, 0); return function () {}; },
      collection: function (sub) { return query(coll + '/' + id + '/' + sub, []); }
    };
  }
  var db = {
    collection: function (c) { return query(c, []); },
    doc: function (path) { var p = path.split('/'); return docRef(p[0], p[1]); },
    batch: function () { var ops = []; return { set: function (r, d, o) { ops.push(function () { return r.set(d, o); }); }, update: function (r, d) { ops.push(function () { return r.update(d); }); }, delete: function (r) { ops.push(function () { return r.delete(); }); }, commit: function () { muted = true; ops.forEach(function (f) { f(); }); muted = false; notify(); return Promise.resolve(); } }; },
    runTransaction: function (fn) { return fn({ get: function (r) { return r.get(); }, set: function (r, d, o) { return r.set(d, o); }, update: function (r, d) { return r.update(d); } }); },
    enablePersistence: function () { return Promise.resolve(); }, settings: function () {}
  };
  var user = window.__MOCK_USER, authCbs = [];
  var auth = {
    currentUser: user,
    onAuthStateChanged: function (cb) { authCbs.push(cb); setTimeout(function () { cb(user); }, 0); return function () {}; },
    setPersistence: function () { return Promise.resolve(); },
    // Déconnexion : l'appli repasse sur l'accueil (connexion).
    signOut: function () { auth.currentUser = null; authCbs.forEach(function (cb) { setTimeout(function () { cb(null); }, 0); }); return Promise.resolve(); },
    signInWithEmailAndPassword: function () { return Promise.resolve(); },
    // Inscription (#…&nouveau=1) : compte créé, email pas encore vérifié.
    createUserWithEmailAndPassword: function (email) {
      var u = { uid: 'unew', email: email, emailVerified: false, isAnonymous: false, displayName: null,
        getIdToken: function () { return Promise.resolve('x'); }, sendEmailVerification: function () { return Promise.resolve(); }, reload: function () { return Promise.resolve(); } };
      auth.currentUser = u;
      return Promise.resolve({ user: u });
    }
  };
  var firestoreFn = function () { return db; };
  firestoreFn.FieldValue = { serverTimestamp: function () { return new Date().toISOString(); }, arrayUnion: function () { return [].slice.call(arguments); }, arrayRemove: function () { return []; }, increment: function (n) { return { __inc: n }; }, delete: function () { return null; } };
  firestoreFn.Timestamp = { now: function () { return { toMillis: function () { return Date.now(); }, toDate: function () { return new Date(); } }; }, fromDate: function (d) { return { toDate: function () { return d; }, toMillis: function () { return +d; } }; } };
  var authFn = function () { return auth; };
  authFn.Auth = { Persistence: { LOCAL: 'local', SESSION: 'session', NONE: 'none' } };
  authFn.EmailAuthProvider = { credential: function () { return {}; } };
  window.firebase = { initializeApp: function () { return { auth: authFn, firestore: firestoreFn, delete: function () { return Promise.resolve(); } }; }, auth: authFn, firestore: firestoreFn, apps: [] };
})();
