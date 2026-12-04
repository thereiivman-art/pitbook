// Notifications push de Pitbook.
// Chaque fonction se déclenche quand un document arrive dans Firestore
// (message, commentaire, abonnement, annonce de roulage) et envoie une
// notification aux appareils du destinataire via Firebase Cloud Messaging.
// Les jetons des appareils et les choix de chacun sont dans
// userPrivate/{uid}.push : { tokens: { <clé>: { token, at, ua } }, types: { messages, comments, follows, roulages }, lang }.
// Fonctions 1re génération : pas besoin que leur région corresponde à celle de Firestore.
const functions = require('firebase-functions/v1');
const admin = require('firebase-admin');

admin.initializeApp();
const db = admin.firestore();
const fn = functions.region('europe-west1').runWith({ memory: '256MB', timeoutSeconds: 30, maxInstances: 10 });

const cut = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const T = (lang, fr, en) => (lang === 'en' ? en : fr);

async function uidByName(name) {
  if (!name) return null;
  const s = await db.collection('users').where('name', '==', name).limit(1).get();
  return s.empty ? null : s.docs[0].id;
}

// État du service, lu par la carte admin « État de Pitbook » :
// serviceStatus/{mail|push} = { day, okToday, errToday, lastOkAt, lastErrAt, lastErr }.
async function serviceLog(kind, okN, errN, errText) {
  if (!okN && !errN) return;
  const ref = db.collection('serviceStatus').doc(kind), day = new Date().toISOString().slice(0, 10);
  try {
    await db.runTransaction(async (tx) => {
      const d = await tx.get(ref), v = d.exists ? d.data() : {}, same = v.day === day;
      const upd = { day, okToday: (same ? v.okToday || 0 : 0) + okN, errToday: (same ? v.errToday || 0 : 0) + errN };
      if (okN) upd.lastOkAt = Date.now();
      if (errN) { upd.lastErrAt = Date.now(); upd.lastErr = String(errText || '').slice(0, 300); }
      tx.set(ref, upd, { merge: true });
    });
  } catch (e) { console.error('serviceLog', e); }
}

// Envoie à tous les appareils d'un compte, si ce type de notification est activé.
// build(lang) renvoie { title, body, go, tag }.
async function sendTo(uid, type, build) {
  if (!uid) return { sent: 0 };
  const snap = await db.collection('userPrivate').doc(uid).get();
  const push = snap.exists ? snap.data().push : null;
  if (!push || !push.tokens) return { sent: 0 };
  if (push.types && push.types[type] === false) return { sent: 0, off: true };
  const entries = Object.entries(push.tokens).filter(([, v]) => v && typeof v.token === 'string');
  if (!entries.length) return { sent: 0 };
  const m = build(push.lang || 'fr');
  const res = await admin.messaging().sendEachForMulticast({
    tokens: entries.map(([, v]) => v.token),
    // Message « data » seulement : c'est sw.js qui affiche la notification
    // (et ne l'affiche pas si Pitbook est déjà ouvert devant les yeux).
    data: { title: cut(m.title, 80), body: cut(m.body, 180), go: m.go || '', tag: m.tag || type },
    webpush: { headers: { Urgency: 'high', TTL: '86400' } }
  });
  // Appareils désinscrits (appli supprimée, autorisation retirée) : on les oublie.
  const dead = {};
  res.responses.forEach((r, i) => {
    const code = (r.error && r.error.code) || '';
    if (!r.success && /registration-token-not-registered|invalid-registration-token|invalid-argument/.test(code)) {
      dead['push.tokens.' + entries[i][0]] = admin.firestore.FieldValue.delete();
    }
  });
  if (Object.keys(dead).length) await db.collection('userPrivate').doc(uid).update(dead).catch(() => {});
  const firstErr = res.responses.find((r) => !r.success);
  // Un appareil désinscrit n'est pas une panne : seules les vraies erreurs comptent.
  const realErr = res.responses.filter((r) => !r.success && !/registration-token-not-registered|invalid-registration-token/.test((r.error && r.error.code) || '')).length;
  await serviceLog('push', res.successCount, realErr, firstErr && firstErr.error ? firstErr.error.code + ' ' + firstErr.error.message : '');
  return { sent: res.successCount };
}

// Message privé.
exports.pushDirectMessage = fn.firestore.document('directMessages/{id}').onCreate(async (snap) => {
  const d = snap.data();
  const to = (d.members || []).filter((u) => u !== d.from);
  await Promise.all(to.map((uid) => sendTo(uid, 'messages', () => ({
    title: d.fromName, body: d.text, go: 'dm:' + d.fromName, tag: 'dm:' + d.convId
  }))));
});

// Message dans un groupe (amis, team, discussion d'un roulage).
exports.pushGroupMessage = fn.firestore.document('groupChats/{gid}/messages/{mid}').onCreate(async (snap, ctx) => {
  const d = snap.data();
  const g = await db.collection('groupChats').doc(ctx.params.gid).get();
  if (!g.exists) return;
  const grp = g.data();
  const to = (grp.members || []).filter((u) => u !== d.from);
  await Promise.all(to.map((uid) => sendTo(uid, 'messages', () => ({
    title: grp.name || 'Groupe', body: d.fromName + ' : ' + d.text, go: 'dm:grp:' + ctx.params.gid, tag: 'grp:' + ctx.params.gid
  }))));
});

// Message à un team : au pilote quand le team répond, aux Team Leaders sinon.
exports.pushTeamMessage = fn.firestore.document('teamMessages/{id}').onCreate(async (snap) => {
  const d = snap.data();
  if (d.asTeam) {
    if (d.userUid === d.from) return;
    await sendTo(d.userUid, 'messages', () => ({ title: d.teamName, body: d.text, go: 'dm:team:' + d.teamId, tag: 'tm:' + d.convId }));
    return;
  }
  const leaders = await db.collection('teamMembers').where('teamId', '==', d.teamId).where('role', '==', 'leader').get();
  const uids = await Promise.all(leaders.docs.map((x) => uidByName(x.data().name)));
  await Promise.all([...new Set(uids)].filter((u) => u && u !== d.from).map((uid) => sendTo(uid, 'messages', (lang) => ({
    title: d.userName + T(lang, ' à ', ' to ') + d.teamName, body: d.text, go: 'dm:tu:' + d.convId, tag: 'tm:' + d.convId
  }))));
});

// Commentaire sur mon post, ou réponse à mon commentaire.
exports.pushComment = fn.firestore.document('postComments/{id}').onCreate(async (snap) => {
  const c = snap.data();
  const post = await db.collection('wallPosts').doc(String(c.postId || '')).get();
  const ownerUid = post.exists ? post.data().authorUid : null;
  const sent = new Set([c.authorUid]);
  if (ownerUid && !sent.has(ownerUid)) {
    sent.add(ownerUid);
    await sendTo(ownerUid, 'comments', (lang) => ({
      title: c.author + T(lang, ' a commenté ton post', ' commented on your post'), body: c.text, go: 'post:' + c.postId, tag: 'post:' + c.postId
    }));
  }
  if (c.replyTo) {
    const r = await uidByName(c.replyTo);
    if (r && !sent.has(r)) await sendTo(r, 'comments', (lang) => ({
      title: c.author + T(lang, ' t\'a répondu', ' replied to you'), body: c.text, go: 'post:' + c.postId, tag: 'post:' + c.postId
    }));
  }
});

// Nouvel abonné (ou nouvel ami, s'il me suivait déjà).
exports.pushFollow = fn.firestore.document('follows/{id}').onCreate(async (snap) => {
  const f = snap.data();
  if ((f.followeeType || 'user') !== 'user' || !f.followee || f.followee === f.follower) return;
  const uid = f.followeeUid || await uidByName(f.followee);
  if (!uid) return;
  const back = await db.collection('follows').where('follower', '==', f.followee).where('followee', '==', f.follower).limit(1).get();
  await sendTo(uid, 'follows', (lang) => ({
    title: back.empty ? T(lang, 'Nouvel abonné', 'New follower') : T(lang, 'Nouvel ami', 'New friend'),
    body: f.follower + (back.empty ? T(lang, ' s\'est abonné à toi', ' followed you') : T(lang, ' te suit aussi : vous êtes amis', ' follows you back: you\'re friends')),
    go: 'person:' + f.follower, tag: 'follow'
  }));
});

// Annonce de l'orga sur un roulage : à tous ses inscrits.
exports.pushEventAnnouncement = fn.firestore.document('eventAnnouncements/{id}').onCreate(async (snap) => {
  const a = snap.data();
  const ev = await db.collection('events').doc(String(a.eventId || '')).get();
  if (!ev.exists) return;
  const e = ev.data();
  const uids = await Promise.all((e.riders || []).filter((n) => n !== a.from).slice(0, 200).map(uidByName));
  await Promise.all([...new Set(uids)].filter((u) => u && u !== a.fromUid).map((uid) => sendTo(uid, 'roulages', (lang) => ({
    title: T(lang, 'Roulage ', 'Trackday ') + (e.circuit || ''), body: a.text, go: 'ev:' + a.eventId, tag: 'ev:' + a.eventId
  }))));
});

// ---- Mails Pitbook (confirmation d'adresse, mot de passe oublié) ----
// Envoyés depuis l'adresse @pitbook.fr, par le serveur d'envoi d'OVH, à la
// place des mails de Firebase (dont le texte n'est pas modifiable).
// Secrets (jamais dans le code) : SMTP_USER (l'adresse) et SMTP_PASS (son
// mot de passe), posés avec « firebase functions:secrets:set ».
const crypto = require('crypto');
const nodemailer = require('nodemailer');
// App Check (19/11) : seules les requêtes venues de l'appli pitbook.fr passent.
// Sans jeton valide, l'appli retombe sur le mail standard de Firebase.
const mailFn = functions.region('europe-west1').runWith({ memory: '256MB', timeoutSeconds: 30, maxInstances: 5, secrets: ['SMTP_USER', 'SMTP_PASS'], enforceAppCheck: true });
const CONTINUE_URL = 'https://pitbook.fr/?verifie=1';

function esc(s) { return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function mailHtml(lang, kind, name, link, email) {
  const fr = lang !== 'en';
  const t = kind === 'verify'
    ? (fr ? { h: 'Bienvenue sur Pitbook !', a: 'Ton carnet de bord de la piste est prêt : tes chronos, tes roulages, tes records par circuit et le podium entre potes.', b: 'Il reste une étape : confirme ton adresse e-mail.', btn: 'Confirmer mon adresse', no: 'Tu n\'as pas créé de compte Pitbook ? Ignore ce message.' }
          : { h: 'Welcome to Pitbook!', a: 'Your track logbook is ready: your lap times, trackdays, records per circuit and the podium with your mates.', b: 'One last step: confirm your email address.', btn: 'Confirm my email', no: 'Didn\'t create a Pitbook account? Just ignore this email.' })
    : (fr ? { h: 'Nouveau mot de passe', a: 'Tu as demandé à changer le mot de passe de ton compte Pitbook (' + email + ').', b: '', btn: 'Choisir un mot de passe', no: 'Ce n\'est pas toi ? Ignore ce message : ton mot de passe ne change pas.' }
          : { h: 'New password', a: 'You asked to change the password of your Pitbook account (' + email + ').', b: '', btn: 'Choose a password', no: 'Not you? Just ignore this email: your password stays the same.' });
  const hi = fr ? 'Salut' : 'Hi', fallback = fr ? 'Le bouton ne marche pas ? Copie ce lien dans ton navigateur :' : 'Button not working? Paste this link into your browser:';
  const sign = fr ? 'À bientôt en piste,<br><strong>L\'équipe Pitbook</strong>' : 'See you on track,<br><strong>The Pitbook team</strong>';
  return '<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;color:#14161a;line-height:1.5;">' +
    '<p style="font-size:22px;font-weight:bold;margin:0 0 16px;">' + esc(t.h) + '</p>' +
    '<p>' + hi + (name ? ' ' + esc(name) : '') + ',</p><p>' + esc(t.a) + '</p>' + (t.b ? '<p>' + esc(t.b) + '</p>' : '') +
    '<p style="margin:24px 0;"><a href="' + esc(link) + '" style="background:#c8261f;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:10px;display:inline-block;">' + esc(t.btn) + '</a></p>' +
    '<p style="font-size:13px;color:#6a6e76;">' + fallback + '<br>' + esc(link) + '</p>' +
    '<p style="font-size:13px;color:#6a6e76;">' + esc(t.no) + '</p>' +
    '<p style="margin-top:24px;">' + sign + '<br><a href="https://pitbook.fr" style="color:#c8261f;">pitbook.fr</a></p></div>';
}
function mailText(lang, kind, name, link) {
  const fr = lang !== 'en';
  return (fr ? 'Salut' : 'Hi') + (name ? ' ' + name : '') + ',\n\n' +
    (kind === 'verify' ? (fr ? 'Confirme ton adresse e-mail pour finir ton inscription sur Pitbook :' : 'Confirm your email address to finish signing up to Pitbook:')
      : (fr ? 'Choisis un nouveau mot de passe pour ton compte Pitbook :' : 'Choose a new password for your Pitbook account:')) +
    '\n' + link + '\n\n' + (fr ? 'L\'équipe Pitbook · pitbook.fr' : 'The Pitbook team · pitbook.fr');
}
async function sendMail(to, subject, html, text) {
  const user = process.env.SMTP_USER, pass = process.env.SMTP_PASS;
  const t = nodemailer.createTransport({ host: 'ssl0.ovh.net', port: 465, secure: true, auth: { user, pass } });
  await t.sendMail({ from: { name: 'Pitbook', address: user }, to, subject, html, text });
}
// Anti-abus, seuls les mails vraiment partis comptent (un échec ne bloque pas) :
// - par adresse : 1 toutes les 30 s, 10 par jour (3 pour « mot de passe oublié ») ;
// - par connexion (adresse IP) : 10 par heure ;
// - pour tout Pitbook : 300 par jour (garde la boîte contact@pitbook.fr hors des listes de spam).
const MAIL_GLOBAL_DAY = 300, MAIL_IP_HOUR = 10;
async function mailAllowed(key, ip, perDay) {
  const now = Date.now(), day = new Date().toISOString().slice(0, 10), hour = new Date().toISOString().slice(0, 13);
  const [a, b, g] = await Promise.all([db.collection('mailLimits').doc(key).get(), db.collection('mailLimits').doc('ip_' + hashKey(ip || '?')).get(), db.collection('mailLimits').doc('_global').get()]);
  const va = a.exists ? a.data() : {}, vb = b.exists ? b.data() : {}, vg = g.exists ? g.data() : {};
  if ((va.last && now - va.last < 30000) || (va.day === day ? va.n || 0 : 0) >= (perDay || 10)) return 'adresse';
  if ((vb.hour === hour ? vb.n || 0 : 0) >= MAIL_IP_HOUR) return 'connexion';
  if ((vg.day === day ? vg.n || 0 : 0) >= MAIL_GLOBAL_DAY) return 'plafond du jour';
  return '';
}
async function mailCounted(key, ip) {
  const day = new Date().toISOString().slice(0, 10), hour = new Date().toISOString().slice(0, 13), inc = admin.firestore.FieldValue.increment(1);
  await db.runTransaction(async (tx) => {
    const ra = db.collection('mailLimits').doc(key), rb = db.collection('mailLimits').doc('ip_' + hashKey(ip || '?')), rg = db.collection('mailLimits').doc('_global');
    const [a, b, g] = await Promise.all([tx.get(ra), tx.get(rb), tx.get(rg)]);
    const va = a.exists ? a.data() : {}, vb = b.exists ? b.data() : {}, vg = g.exists ? g.data() : {};
    tx.set(ra, { day, n: (va.day === day ? va.n || 0 : 0) + 1, last: Date.now() });
    tx.set(rb, { hour, n: (vb.hour === hour ? vb.n || 0 : 0) + 1 });
    tx.set(rg, { day, n: (vg.day === day ? vg.n || 0 : 0) + 1 });
  });
  await serviceLog('mail', 1, 0);
}
// Erreur d'envoi : écrite dans les journaux et dans la carte « État de Pitbook ».
async function mailFailed(step, e) {
  const why = ((e && (e.code || e.responseCode)) || '') + ' ' + ((e && e.message) || e);
  console.error('Mail Pitbook, échec à l\'étape « ' + step + ' » :', why);
  await serviceLog('mail', 0, 1, step + ' : ' + why);
  throw new functions.https.HttpsError('internal', 'Envoi impossible (' + step + ')');
}
const ipOf = (ctx) => { const r = ctx && ctx.rawRequest; return (r && ((r.headers && String(r.headers['x-forwarded-for'] || '').split(',')[0].trim()) || r.ip)) || ''; };
const hashKey = (s) => crypto.createHash('sha256').update(String(s).toLowerCase()).digest('hex').slice(0, 40);
async function pseudoOf(uid) { const u = await db.collection('users').doc(uid).get(); return u.exists ? u.data().name || '' : ''; }

// Les liens des mails ouvrent pitbook.fr/action.html (et plus la page de
// Firebase sur carnetpiste.firebaseapp.com) : même code, page à nos couleurs.
function pitbookLink(link, lang) {
  try {
    const u = new URL(link), mode = u.searchParams.get('mode'), code = u.searchParams.get('oobCode');
    if (!mode || !code) return link;
    return 'https://pitbook.fr/action.html?mode=' + encodeURIComponent(mode) + '&oobCode=' + encodeURIComponent(code) + '&lang=' + lang;
  } catch (e) { return link; }
}

// Confirmation d'adresse : pour le compte connecté qui l'appelle.
exports.sendVerificationMail = mailFn.https.onCall(async (data, ctx) => {
  if (!ctx.auth) throw new functions.https.HttpsError('unauthenticated', 'Connexion requise');
  const rec = await admin.auth().getUser(ctx.auth.uid);
  if (!rec.email) throw new functions.https.HttpsError('failed-precondition', 'Pas d\'adresse');
  if (rec.emailVerified) return { ok: true, already: true };
  const key = 'v_' + hashKey(rec.email), ip = ipOf(ctx);
  const blocked = await mailAllowed(key, ip, 10);
  if (blocked) throw new functions.https.HttpsError('resource-exhausted', 'Trop de mails (' + blocked + ')');
  const lang = data && data.lang === 'en' ? 'en' : 'fr';
  let link;
  try { link = await admin.auth().generateEmailVerificationLink(rec.email, { url: CONTINUE_URL }); } catch (e) { await mailFailed('lien de confirmation', e); }
  link = pitbookLink(link, lang);
  const name = await pseudoOf(ctx.auth.uid);
  try {
    await sendMail(rec.email, lang === 'en' ? 'Welcome to Pitbook: confirm your email' : 'Bienvenue sur Pitbook : confirme ton adresse',
      mailHtml(lang, 'verify', name, link), mailText(lang, 'verify', name, link));
  } catch (e) { await mailFailed('envoi par le serveur OVH', e); }
  await mailCounted(key, ip);
  console.log('Mail de bienvenue envoyé.');
  return { ok: true };
});

// Mot de passe oublié : on répond pareil que l'adresse ait un compte ou non
// (personne ne peut savoir qui est inscrit).
exports.sendResetMail = mailFn.https.onCall(async (data, ctx) => {
  const email = String((data && data.email) || '').trim().slice(0, 200);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new functions.https.HttpsError('invalid-argument', 'Adresse invalide');
  const key = 'r_' + hashKey(email), ip = ipOf(ctx);
  if (await mailAllowed(key, ip, 3)) return { ok: true };
  const lang = data && data.lang === 'en' ? 'en' : 'fr';
  let rec = null;
  try { rec = await admin.auth().getUserByEmail(email); } catch (e) { return { ok: true }; }
  let link;
  try { link = await admin.auth().generatePasswordResetLink(email, { url: 'https://pitbook.fr/' }); } catch (e) { await mailFailed('lien de mot de passe', e); }
  link = pitbookLink(link, lang);
  const name = await pseudoOf(rec.uid);
  try {
    await sendMail(email, lang === 'en' ? 'Pitbook: choose a new password' : 'Pitbook : choisis un nouveau mot de passe',
      mailHtml(lang, 'reset', name, link, email), mailText(lang, 'reset', name, link));
  } catch (e) { await mailFailed('envoi par le serveur OVH', e); }
  await mailCounted(key, ip);
  return { ok: true };
});

// ---- Sauvegarde automatique ----
// Chaque lundi à 4 h (heure de Paris) : export complet de Firestore dans le
// bucket gs://carnetpiste-sauvegardes (restaurable avec « gcloud firestore
// import »). Les anciens exports sont effacés par le bucket lui-même
// (règle de cycle de vie, 60 jours).
const BACKUP_BUCKET = 'gs://carnetpiste-sauvegardes';
exports.weeklyBackup = functions.region('europe-west1').runWith({ timeoutSeconds: 300, memory: '256MB' })
  .pubsub.schedule('every monday 04:00').timeZone('Europe/Paris').onRun(async () => {
    const client = new admin.firestore.v1.FirestoreAdminClient();
    const projectId = process.env.GCLOUD_PROJECT || JSON.parse(process.env.FIREBASE_CONFIG || '{}').projectId;
    const day = new Date().toISOString().slice(0, 10);
    try {
      const [op] = await client.exportDocuments({ name: client.databasePath(projectId, '(default)'), outputUriPrefix: BACKUP_BUCKET + '/' + day, collectionIds: [] });
      console.log('Sauvegarde lancée :', op.name);
      await serviceLog('backup', 1, 0);
    } catch (e) {
      console.error('Sauvegarde impossible :', e.message || e);
      await serviceLog('backup', 0, 1, (e && e.message) || String(e));
    }
  });

// ---- Comptes supprimés : copie de secours 30 jours ----
// Quand un compte est supprimé (par son pilote ou par l'admin), sa fiche
// publique et ses données privées sont copiées dans deletedAccounts/{uid}
// (lisible par l'admin seulement), puis effacées pour de bon au bout de
// 30 jours. Permet de rendre des pneus ou des réglages après une erreur.
exports.keepDeletedUser = fn.firestore.document('users/{uid}').onDelete(async (snap, ctx) => {
  const d = snap.data() || {};
  await db.collection('deletedAccounts').doc(ctx.params.uid).set({ name: d.name || '', user: d, deletedAt: Date.now() }, { merge: true });
});
exports.keepDeletedPrivate = fn.firestore.document('userPrivate/{uid}').onDelete(async (snap, ctx) => {
  const d = snap.data() || {};
  delete d.push; // les jetons d'appareils ne servent plus à rien
  await db.collection('deletedAccounts').doc(ctx.params.uid).set({ private: d, deletedAt: Date.now() }, { merge: true });
});
exports.purgeDeletedAccounts = functions.region('europe-west1').runWith({ timeoutSeconds: 120, memory: '256MB' })
  .pubsub.schedule('every day 03:30').timeZone('Europe/Paris').onRun(async () => {
    const old = await db.collection('deletedAccounts').where('deletedAt', '<', Date.now() - 30 * 86400000).limit(200).get();
    await Promise.all(old.docs.map((d) => d.ref.delete()));
    if (old.size) console.log('Comptes supprimés effacés pour de bon :', old.size);
    // Erreurs de l'appli de plus de 30 jours.
    const errs = await db.collection('clientErrors').where('at', '<', Date.now() - 30 * 86400000).limit(400).get();
    await Promise.all(errs.docs.map((d) => d.ref.delete()));
  });

// ---- Changement de pseudo : les fiches des autres comptes suivent ----
// Les règles empêchent un compte de modifier la fiche d'un autre : quand
// « Patrick » devient « Patno777 », ses suiveurs gardaient « Patrick »
// dans leurs pilotes suivis. Cette fonction met à jour, côté serveur :
// pilotes suivis, amis mis en avant, parrain, et pilotes mis en avant
// d'un team.
async function renameRefs(oldName, newName) {
  if (!oldName || !newName || oldName === newName) return 0;
  const swap = (arr) => (arr || []).map((n) => (n === oldName ? newName : n)).filter((n, i, a) => a.indexOf(n) === i);
  const [fr, ff, fu, rb, tr] = await Promise.all([
    db.collection('users').where('followedRiders', 'array-contains', oldName).get(),
    db.collection('users').where('look.favFriends', 'array-contains', oldName).get(),
    db.collection('users').where('look.favRiders', 'array-contains', oldName).get(),
    db.collection('users').where('referredBy', '==', oldName).get(),
    db.collection('teams').where('look.favRiders', 'array-contains', oldName).get()
  ]);
  const updates = new Map();
  const add = (ref, k, v) => { const u = updates.get(ref.path) || { ref, data: {} }; u.data[k] = v; updates.set(ref.path, u); };
  fr.docs.forEach((d) => add(d.ref, 'followedRiders', swap(d.data().followedRiders)));
  ff.docs.forEach((d) => add(d.ref, 'look.favFriends', swap((d.data().look || {}).favFriends)));
  fu.docs.forEach((d) => add(d.ref, 'look.favRiders', swap((d.data().look || {}).favRiders)));
  rb.docs.forEach((d) => add(d.ref, 'referredBy', newName));
  tr.docs.forEach((d) => add(d.ref, 'look.favRiders', swap((d.data().look || {}).favRiders)));
  const list = [...updates.values()];
  for (let i = 0; i < list.length; i += 400) {
    const batch = db.batch();
    list.slice(i, i + 400).forEach((u) => batch.update(u.ref, u.data));
    await batch.commit();
  }
  return list.length;
}
exports.renameEverywhere = fn.firestore.document('users/{uid}').onUpdate(async (change) => {
  const before = change.before.data() || {}, after = change.after.data() || {};
  if (!before.name || !after.name || before.name === after.name) return;
  const n = await renameRefs(before.name, after.name);
  console.log('Pseudo « ' + before.name + ' » → « ' + after.name + ' » : ' + n + ' fiche(s) mise(s) à jour.');
});


// ---- Annuaire léger des profils ----
// directory/s0..s7 : { u: { <uid>: profil sans photo ni champs qui bougent
// sans cesse } }, lu par l'appli à la place de toute la collection users.
// directory/meta.live dit à l'appli que l'annuaire est tenu à jour ;
// meta.complete est posé par l'admin (reconstruction depuis l'écran Admin).
// userLightOf et dirShardOf : identiques dans app.js.
const DIR_SHARDS = 8;
const DIR_SKIP = { photoURL: 1, lastSeen: 1, loginStreak: 1, notifSeenAt: 1, tutorialSeen: 1, chronoTargets: 1 };
function dirShardOf(uid) { let h = 0; for (let i = 0; i < uid.length; i++) h = (h * 31 + uid.charCodeAt(i)) >>> 0; return 's' + (h % DIR_SHARDS); }
function userLightOf(d) {
  const o = {};
  Object.keys(d || {}).forEach((k) => { const v = d[k]; if (DIR_SKIP[k] || (typeof v === 'string' && v.length > 1500)) return; o[k] = v; });
  if (o.look && typeof o.look === 'object') {
    const lk = {}; Object.keys(o.look).forEach((k) => { const v = o.look[k]; if (k === 'coverPhoto' || (typeof v === 'string' && v.length > 1500)) return; lk[k] = v; }); o.look = lk;
  }
  if (d && typeof d.photoURL === 'string' && d.photoURL) o.hasPhoto = d.photoURL.length;
  if (d && (d.loginStreak || d.lastSeen)) o.seen = 1;
  return o;
}
// JSON aux clés triées : deux versions égales donnent le même texte.
function stableJson(v) {
  if (Array.isArray(v)) return '[' + v.map(stableJson).join(',') + ']';
  if (v && typeof v === 'object' && !(v instanceof admin.firestore.Timestamp)) return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + stableJson(v[k])).join(',') + '}';
  return JSON.stringify(v === undefined ? null : v);
}
// meta.live : posé dès le premier passage (même sans changement), une fois par instance.
let dirLiveSet = false;
async function markDirLive() {
  if (dirLiveSet) return;
  const meta = db.collection('directory').doc('meta'), m = await meta.get();
  if (!m.exists || !m.data().live) await meta.set({ live: true, liveAt: Date.now() }, { merge: true });
  dirLiveSet = true;
}
exports.syncDirectory = fn.firestore.document('users/{uid}').onWrite(async (change, ctx) => {
  await markDirLive();
  const uid = ctx.params.uid, ref = db.collection('directory').doc(dirShardOf(uid));
  const before = change.before.exists ? userLightOf(change.before.data()) : null;
  const after = change.after.exists ? userLightOf(change.after.data()) : null;
  // La présence (toutes les 2 min) et la série de connexions ne changent rien ici.
  if (before && after && stableJson(before) === stableJson(after)) return null;
  if (after) {
    await ref.set({ at: Date.now() }, { merge: true });
    await ref.update(new admin.firestore.FieldPath('u', uid), after);
  } else {
    await ref.set({ u: { [uid]: admin.firestore.FieldValue.delete() }, at: Date.now() }, { merge: true });
  }
  return null;
});

// ---- Rappel le soir d'un roulage ----
// Chaque soir à 20 h (Paris) : les inscrits d'un roulage du jour qui n'ont
// encore saisi aucun chrono ce jour-là reçoivent « Saisis tes chronos ».
// Pas les accompagnants. Type de notification : « roulages ».
function parisDay(d) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d || new Date());
}
async function trackdayReminders(today) {
  const week = parisDay(new Date(Date.parse(today + 'T12:00:00Z') - 7 * 86400000));
  const evs = await db.collection('events').where('dateStart', '>=', week).where('dateStart', '<=', today).get();
  let sent = 0;
  for (const doc of evs.docs) {
    const e = doc.data();
    if ((e.dateEnd || e.dateStart) < today) continue;
    const roles = e.riderRoles || {};
    const riders = (e.riders || []).filter((n) => roles[n] !== 'accompagnant').slice(0, 300);
    for (const name of riders) {
      const s = await db.collection('sessions').where('rider', '==', name).where('date', '==', today).limit(1).get();
      if (!s.empty) continue;
      const uid = await uidByName(name);
      if (!uid) continue;
      await notifyOrMail(uid, 'roulages', (lang) => ({
        title: T(lang, 'Roulage ', 'Trackday ') + (e.circuit || ''),
        body: T(lang, 'Saisis tes chronos du jour tant que tu t\'en souviens.', 'Log today\'s lap times while you still remember them.'),
        go: 'ev:' + doc.id, tag: 'rappel:' + doc.id
      }), (lang) => ({
        subject: T(lang, 'Tes chronos de ', 'Your lap times at ') + (e.circuit || ''),
        title: T(lang, 'Alors, ce roulage ?', 'So, how was the trackday?'),
        body: T(lang, 'Saisis tes chronos du jour à ' + (e.circuit || '') + ' tant que tu t\'en souviens : une photo de la feuille de temps suffit.', 'Log today\'s lap times at ' + (e.circuit || '') + ' while you still remember them: a photo of the timesheet is enough.'),
        cta: T(lang, 'Saisir mes chronos', 'Log my lap times'), go: 'ev:' + doc.id
      }));
      sent++;
    }
  }
  return sent;
}
exports.trackdayReminder = functions.region('europe-west1').runWith({ memory: '256MB', timeoutSeconds: 300, secrets: ['SMTP_USER', 'SMTP_PASS'] })
  .pubsub.schedule('0 20 * * *').timeZone('Europe/Paris').onRun(async () => {
    mailBudget = 150;
    const n = await trackdayReminders(parisDay());
    console.log('Rappels de roulage envoyés : ' + n);
  });

// Décision de l'orga sur une inscription : prévient l'inscrit.
exports.pushEventDecision = mailFn.firestore.document('eventDecisions/{id}').onCreate(async (snap) => {
  const d = snap.data();
  if (!d.toUid || d.toUid === d.fromUid) return;
  const msg = {
    accepted: ['Ta demande est acceptée : tu es inscrit.', 'Your request is accepted: you\'re in.'],
    waiting: ['Tu es sur liste d\'attente : tu seras prévenu si une place se libère.', 'You\'re on the waiting list: you\'ll be told if a spot opens up.'],
    refused: ['Ta demande est refusée.', 'Your request was declined.'],
    removed: ['L\'organisateur t\'a retiré de la liste des inscrits.', 'The organiser removed you from the rider list.'],
    cancelled: ['L\'organisateur a annulé ce roulage.', 'The organiser cancelled this trackday.']
  }[d.decision];
  if (!msg) return;
  // Roulage annulé : il n'existe plus, le lien ouvre Pitbook.
  const gone = d.decision === 'cancelled', go = gone ? '' : 'ev:' + d.eventId;
  await notifyOrMail(d.toUid, 'roulages', (lang) => ({
    title: T(lang, 'Roulage ', 'Trackday ') + (d.circuit || ''), body: T(lang, msg[0], msg[1]), go: go, tag: 'evd:' + d.eventId
  }), (lang) => ({
    subject: T(lang, 'Roulage ', 'Trackday ') + (d.circuit || '') + ' : ' + T(lang, msg[0], msg[1]).replace(/[.:].*$/, '').toLowerCase(),
    title: T(lang, 'Roulage ', 'Trackday ') + (d.circuit || ''), body: T(lang, msg[0], msg[1]),
    cta: gone ? T(lang, 'Ouvrir Pitbook', 'Open Pitbook') : T(lang, 'Voir le roulage', 'See the trackday'), go: go
  }));
});


// ---- Rappels : notification, ou mail quand elles ne sont pas activées ----
// Le mail ne part que si : aucun appareil n'a reçu la notification, la
// personne n'a pas coupé ce type de notification, son adresse est
// confirmée, et elle n'a pas coupé les mails de rappel (Réglages ›
// Notifications). 150 mails de rappel au plus par passage.
let mailBudget = 150;
function reminderHtml(lang, name, m) {
  const fr = lang !== 'en', url = 'https://pitbook.fr/?go=' + encodeURIComponent(m.go || '');
  return '<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;color:#14161a;line-height:1.5;">' +
    '<p style="font-size:22px;font-weight:bold;margin:0 0 16px;">' + esc(m.title) + '</p>' +
    '<p>' + (fr ? 'Salut' : 'Hi') + (name ? ' ' + esc(name) : '') + ',</p><p>' + esc(m.body) + '</p>' +
    '<p style="margin:24px 0;"><a href="' + esc(url) + '" style="background:#c8261f;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:10px;display:inline-block;">' + esc(m.cta) + '</a></p>' +
    '<p style="font-size:13px;color:#6a6e76;">' + (fr ? 'Tu reçois ce mail parce que les notifications de Pitbook ne sont pas activées sur ton téléphone. Active-les, ou coupe ces mails : ' : 'You get this email because Pitbook notifications are off on your phone. Turn them on, or stop these emails: ') +
    '<a href="https://pitbook.fr/?go=notifs:1" style="color:#c8261f;">' + (fr ? 'Réglages › Notifications' : 'Settings › Notifications') + '</a>.</p>' +
    '<p style="margin-top:24px;">' + (fr ? 'À bientôt en piste,<br><strong>L\'équipe Pitbook</strong>' : 'See you on track,<br><strong>The Pitbook team</strong>') + '<br><a href="https://pitbook.fr" style="color:#c8261f;">pitbook.fr</a></p></div>';
}
async function notifyOrMail(uid, type, build, mailBuild) {
  if (!uid) return 'none';
  const r = (await sendTo(uid, type, build)) || {};
  if (r.sent) return 'push';
  if (r.off || mailBudget <= 0) return 'none';
  const [priv, pub] = await Promise.all([db.collection('userPrivate').doc(uid).get(), db.collection('users').doc(uid).get()]);
  const d = priv.exists ? priv.data() : {}, u = pub.exists ? pub.data() : {};
  if (!d.email || d.mailReminders === false) return 'none';
  try { const rec = await admin.auth().getUser(uid); if (!rec.emailVerified) return 'none'; } catch (e) { return 'none'; }
  const lang = (d.push && d.push.lang) || (u.lang === 'en' ? 'en' : 'fr'), m = mailBuild(lang);
  const text = (lang === 'en' ? 'Hi' : 'Salut') + (u.name ? ' ' + u.name : '') + ',\n\n' + m.body + '\nhttps://pitbook.fr/?go=' + (m.go || '') + '\n\n' + (lang === 'en' ? 'The Pitbook team' : 'L\'équipe Pitbook');
  try {
    mailBudget--;
    await sendMail(d.email, m.subject, reminderHtml(lang, u.name, m), text);
    await serviceLog('mail', 1, 0, '');
    return 'mail';
  } catch (e) { await serviceLog('mail', 0, 1, 'rappel : ' + ((e && e.message) || e)); return 'none'; }
}

// ---- Rappel la veille d'un roulage, à 19 h (Paris) ----
// « Demain : Mugello. Groupe B, 1re session à 9h30. » Le groupe vient du
// roulage (riderGroups), les horaires du roulage ou du circuit.
// Météo du lendemain sur le circuit (Open-Meteo, sans clé) : une ligne
// courte dans le rappel. Coordonnées recopiées de app.js
// (functions/circuit-coords.json, voir _banc-de-test/outils-coords.js).
const CIRCUIT_COORDS = require('./circuit-coords.json');
function coordsOf(circuit) {
  const k = circuitKeyRaw(circuit);
  const name = Object.keys(CIRCUIT_COORDS).find((n) => circuitKeyRaw(n) === k);
  return name ? CIRCUIT_COORDS[name] : null;
}
function wmoText(c, lang) {
  const t = (fr, en) => T(lang, fr, en);
  if (c === 0) return t('Ensoleillé', 'Sunny'); if (c <= 2) return t('Éclaircies', 'Partly cloudy'); if (c === 3) return t('Couvert', 'Overcast');
  if (c === 45 || c === 48) return t('Brouillard', 'Fog'); if (c >= 51 && c <= 57) return t('Bruine', 'Drizzle'); if (c >= 61 && c <= 67) return t('Pluie', 'Rain');
  if (c >= 71 && c <= 77) return t('Neige', 'Snow'); if (c >= 80 && c <= 82) return t('Averses', 'Showers'); if (c >= 85 && c <= 86) return t('Averses de neige', 'Snow showers');
  if (c >= 95) return t('Orage', 'Thunderstorm'); return '';
}
async function forecastDay(circuit, day) {
  const co = coordsOf(circuit);
  if (!co) return null;
  try {
    const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + co[0] + '&longitude=' + co[1] +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&start_date=' + day + '&end_date=' + day;
    const r = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) return null;
    const d = (await r.json()).daily || {};
    const v = (k) => (Array.isArray(d[k]) && typeof d[k][0] === 'number' ? d[k][0] : null);
    const w = { code: v('weather_code'), max: v('temperature_2m_max'), min: v('temperature_2m_min'), rain: v('precipitation_probability_max') };
    return w.max === null || w.min === null ? null : w;
  } catch (e) { return null; }
}
// « Averses, 6 à 12 °C, pluie 70 %. »
function wxLine(w, lang) {
  if (!w) return '';
  const desc = w.code !== null ? wmoText(w.code, lang) : '';
  return (desc ? desc + ', ' : '') + Math.round(w.min) + T(lang, ' à ', ' to ') + Math.round(w.max) + ' °C' +
    (w.rain !== null ? T(lang, ', pluie ', ', rain ') + Math.round(w.rain) + ' %' : '') + '. ';
}
function firstSlot(txt) { const m = String(txt || '').match(/(\d{1,2})h(\d{2})/); return m ? m[1] + 'h' + m[2] : ''; }
async function eveReminders(today) {
  const tomorrow = parisDay(new Date(Date.parse(today + 'T12:00:00Z') + 86400000));
  const evs = await db.collection('events').where('dateStart', '==', tomorrow).get();
  const circ = {}, wx = {};
  let n = 0;
  for (const doc of evs.docs) {
    const e = doc.data();
    if (wx[e.circuit] === undefined) wx[e.circuit] = await forecastDay(e.circuit, tomorrow);
    const w = wx[e.circuit];
    if (circ[e.circuit] === undefined) {
      const c = await db.collection('circuits').where('name', '==', e.circuit || '').limit(1).get();
      circ[e.circuit] = c.empty ? {} : (c.docs[0].data().horaires || {});
    }
    for (const name of (e.riders || []).slice(0, 300)) {
      const uid = await uidByName(name);
      if (!uid) continue;
      const g = (((e.riderGroups || {})[name] || {})[tomorrow] || {});
      const grp = g.am || g.pm || '';
      const hor = grp ? (((e.horairesByDate || {})[tomorrow] || {})['group' + grp] || (e.horairesOverride || {})['group' + grp] || circ[e.circuit]['group' + grp] || '') : '';
      const at = firstSlot(hor), comp = (e.riderRoles || {})[name] === 'accompagnant';
      const line = (lang) => wxLine(w, lang) + (comp ? T(lang, 'Tes pilotes, leurs horaires et le plan : tout est dans Pitbook.', 'Your riders, their schedule and the map: it\'s all in Pitbook.')
        : grp ? T(lang, 'Groupe ' + grp + (at ? ', 1re session à ' + at : '') + '. ', 'Group ' + grp + (at ? ', first session at ' + at : '') + '. ') + T(lang, 'Ouvre Pitbook au paddock : tes horaires et tes chronos.', 'Open Pitbook at the paddock: your schedule and lap times.')
          : T(lang, 'Ouvre Pitbook au paddock : ton groupe, tes horaires et tes chronos.', 'Open Pitbook at the paddock: your group, schedule and lap times.'));
      const res = await notifyOrMail(uid, 'roulages', (lang) => ({
        title: T(lang, 'Demain : ', 'Tomorrow: ') + (e.circuit || ''), body: line(lang), go: 'ev:' + doc.id, tag: 'veille:' + doc.id
      }), (lang) => ({
        subject: T(lang, 'Demain : ', 'Tomorrow: ') + (e.circuit || ''), title: T(lang, 'Demain, tu roules à ', 'Tomorrow you ride at ') + (e.circuit || ''),
        body: line(lang), cta: T(lang, 'Voir mon roulage', 'See my trackday'), go: 'ev:' + doc.id
      }));
      if (res !== 'none') n++;
    }
  }
  return n;
}
exports.eveReminder = functions.region('europe-west1').runWith({ memory: '256MB', timeoutSeconds: 300, secrets: ['SMTP_USER', 'SMTP_PASS'] })
  .pubsub.schedule('0 19 * * *').timeZone('Europe/Paris').onRun(async () => {
    mailBudget = 150;
    const n = await eveReminders(parisDay());
    console.log('Rappels de la veille : ' + n);
  });

// ---- Catalogue compact et records (lecture légère à grande échelle) ----
// catalog/teams { t: { id: team léger }, l: { teamId: [Team Leaders] } },
// catalog/circuits { c: { docId: circuit léger } }, catalog/ev-AAAA-MM
// { e: { id: roulage public léger } } : quelques documents au lieu de
// centaines lus à chaque ouverture. records/<circuit>__<moto|auto>
// { circuit, discipline, b: { pilote: { rider, best, date } } } : meilleur
// tour validé de chaque pilote par circuit (podium « Tous les membres »).
// L'admin reconstruit tout depuis l'appli (catalog/meta.complete) ; ces
// fonctions tiennent à jour (meta.live). Mêmes calculs que dans app.js.
const FP = admin.firestore.FieldPath;
const EV_HEAVY = ['importedGroups', 'horairesByDate', 'pitlaneByDate', 'groupSets', 'raceFormats', 'results', 'riderGroups', 'riderBikeNumbers', 'personalMediaLinks', 'reactions', 'riderRoles', 'practicalInfo', 'specialActivities', 'rentalMotos', 'rentalEquipement', 'horairesPhotoURL', 'briefing', 'bets'];
function lightOf(d, drop) {
  const o = {};
  Object.keys(d || {}).forEach((k) => { const v = d[k]; if ((drop && drop.indexOf(k) !== -1) || (typeof v === 'string' && v.length > 1500)) return; o[k] = v; });
  // Logo et photo trop lourds : leur taille reste (l'appli lit l'image à part).
  if (d && typeof d.logoURL === 'string' && d.logoURL.length > 1500) o.hasLogo = d.logoURL.length;
  if (d && typeof d.photoURL === 'string' && d.photoURL.length > 1500) o.hasPhoto = d.photoURL.length;
  if (o.look && typeof o.look === 'object') { const lk = {}; Object.keys(o.look).forEach((k) => { const v = o.look[k]; if (k === 'coverPhoto' || (typeof v === 'string' && v.length > 1500)) return; lk[k] = v; }); o.look = lk; }
  return o;
}
let catLiveSet = false;
async function markCatalogLive() {
  if (catLiveSet) return;
  for (const c of ['catalog', 'records']) {
    const meta = db.collection(c).doc('meta'), m = await meta.get();
    if (!m.exists || !m.data().live) await meta.set({ live: true, liveAt: Date.now() }, { merge: true });
  }
  catLiveSet = true;
}
async function setOrDelete(ref, field, key, value) {
  if (value) { await ref.set({ at: Date.now() }, { merge: true }); await ref.update(new FP(field, key), value); }
  else await ref.set({ [field]: { [key]: admin.firestore.FieldValue.delete() }, at: Date.now() }, { merge: true });
}
exports.syncCatalogTeams = fn.firestore.document('teams/{id}').onWrite(async (change, ctx) => {
  await markCatalogLive();
  const b = change.before.exists ? Object.assign(lightOf(change.before.data()), { imgv: 1 }) : null, a = change.after.exists ? Object.assign(lightOf(change.after.data()), { imgv: 1 }) : null;
  if (b && a && stableJson(b) === stableJson(a)) return null;
  await setOrDelete(db.collection('catalog').doc('teams'), 't', ctx.params.id, a);
  return null;
});
exports.syncCatalogLeaders = fn.firestore.document('teamMembers/{id}').onWrite(async (change) => {
  const b = change.before.exists ? change.before.data() : {}, a = change.after.exists ? change.after.data() : {};
  if ((b.role === 'leader') === (a.role === 'leader') && (b.role !== 'leader' || b.name === a.name)) return null;
  const teamId = a.teamId || b.teamId; if (!teamId) return null;
  await markCatalogLive();
  const q = await db.collection('teamMembers').where('teamId', '==', teamId).where('role', '==', 'leader').get();
  const names = q.docs.map((d) => d.data().name).filter(Boolean).sort();
  await setOrDelete(db.collection('catalog').doc('teams'), 'l', teamId, names.length ? names : null);
  return null;
});
exports.syncCatalogCircuits = fn.firestore.document('circuits/{id}').onWrite(async (change, ctx) => {
  await markCatalogLive();
  const b = change.before.exists ? lightOf(change.before.data()) : null, a = change.after.exists ? lightOf(change.after.data()) : null;
  if (b && a && stableJson(b) === stableJson(a)) return null;
  await setOrDelete(db.collection('catalog').doc('circuits'), 'c', ctx.params.id, a);
  return null;
});
const evMonthOf = (e) => (e && e.aud === 'pub' && /^\d{4}-\d{2}/.test(e.dateStart || '') ? String(e.dateStart).slice(0, 7) : null);
exports.syncCatalogEvents = fn.firestore.document('events/{id}').onWrite(async (change, ctx) => {
  await markCatalogLive();
  const b = change.before.exists ? change.before.data() : null, a = change.after.exists ? change.after.data() : null;
  const bm = evMonthOf(b), am = evMonthOf(a), lb = bm ? lightOf(b, EV_HEAVY) : null, la = am ? lightOf(a, EV_HEAVY) : null;
  if (bm === am && stableJson(lb) === stableJson(la)) return null;
  if (bm && bm !== am) await setOrDelete(db.collection('catalog').doc('ev-' + bm), 'e', ctx.params.id, null);
  if (am) await setOrDelete(db.collection('catalog').doc('ev-' + am), 'e', ctx.params.id, la);
  return null;
});
function circuitKeyRaw(c) {
  return String(c || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\b(circuit|circuito|autodromo|autodrome|international|internazionale|world|ring|de|del|di|du|the|la|le)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}
const recDisc = (s) => ((s && s.discipline) || 'moto') === 'auto' ? 'auto' : 'moto';
const recKeyOf = (circuit, disc) => (circuitKeyRaw(circuit).replace(/ /g, '-') || 'x') + '__' + disc;
const recOk = (s) => s && s.rider && s.circuit && s.certifiedBy && Array.isArray(s.laps) && s.laps.length;
exports.syncRecords = fn.firestore.document('sessions/{id}').onWrite(async (change) => {
  const b = change.before.exists ? change.before.data() : null, a = change.after.exists ? change.after.data() : null;
  if (!recOk(b) && !recOk(a)) return null;
  await markCatalogLive();
  const todo = {};
  [b, a].forEach((s) => { if (recOk(s)) todo[s.rider + '\u0000' + recKeyOf(s.circuit, recDisc(s))] = { rider: s.rider, circuit: s.circuit, disc: recDisc(s) }; });
  for (const k of Object.keys(todo)) {
    const t = todo[k], key = recKeyOf(t.circuit, t.disc);
    const q = await db.collection('sessions').where('rider', '==', t.rider).get();
    let best = null;
    q.docs.forEach((d) => { const s = d.data(); if (!recOk(s) || recDisc(s) !== t.disc || recKeyOf(s.circuit, t.disc) !== key) return; const m = Math.min.apply(null, s.laps); if (!best || m < best.best) best = { rider: t.rider, best: m, date: s.date || '' }; });
    const ref = db.collection('records').doc(key);
    if (best) { await ref.set({ circuit: t.circuit, discipline: t.disc, at: Date.now() }, { merge: true }); await ref.update(new FP('b', t.rider), best); }
    else await ref.set({ b: { [t.rider]: admin.firestore.FieldValue.delete() }, at: Date.now() }, { merge: true });
  }
  return null;
});

// ---- Abonnement agenda ----
// GET /agenda/<jeton>.ics : tous les roulages où le pilote est inscrit
// (depuis 60 jours), avec ses sessions quand son groupe est connu.
// Le jeton (userPrivate/{uid}.calToken) est secret : il remplace la
// connexion, que les agendas ne savent pas faire. Changer de jeton coupe
// l'ancien lien. Les agendas relisent ce lien d'eux-mêmes (Google : toutes
// les quelques heures ; iPhone : selon le réglage du téléphone).
function icsEsc(t) { return String(t || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
function icsDay(d) { return String(d).replace(/-/g, ''); }
function dayAfter(d) { const x = new Date(Date.parse(d + 'T12:00:00Z') + 86400000); return x.toISOString().slice(0, 10); }
function daysBetween(a, b) { const out = []; let d = a; for (let i = 0; d <= b && i < 14; i++) { out.push(d); d = dayAfter(d); } return out; }
function horSlots(line) {
  return String(line || '').split(/[\n,]+/).map((s) => s.trim()).filter(Boolean).map((tok) => {
    const m = tok.match(/^(\d{1,2})h(\d{2})?\s*(?:[-–à]\s*(\d{1,2})h(\d{2})?)?$/i);
    if (!m) return null;
    const start = parseInt(m[1], 10) * 60 + (m[2] ? parseInt(m[2], 10) : 0);
    return { start, end: m[3] != null ? parseInt(m[3], 10) * 60 + (m[4] ? parseInt(m[4], 10) : 0) : start + 20 };
  }).filter(Boolean);
}
const hhmm = (n) => String(Math.floor(n / 60)).padStart(2, '0') + String(n % 60).padStart(2, '0') + '00';
function foldIcs(line) {
  // Lignes de 75 octets au plus (RFC 5545), coupées sans casser un caractère.
  const out = []; let cur = '', bytes = 0;
  for (const ch of line) {
    const n = Buffer.byteLength(ch);
    if (bytes + n > (out.length ? 74 : 75)) { out.push(cur); cur = ''; bytes = 0; }
    cur += ch; bytes += n;
  }
  out.push(cur);
  return out.join('\r\n ');
}
async function agendaIcs(name, lang) {
  const since = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10);
  const snap = await db.collection('events').where('riders', 'array-contains', name).get();
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const circ = {};
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Pitbook//Agenda//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:Pitbook', 'X-WR-TIMEZONE:Europe/Paris', 'REFRESH-INTERVAL;VALUE=DURATION:PT6H', 'X-PUBLISHED-TTL:PT6H'];
  for (const doc of snap.docs) {
    const e = doc.data(), start = e.dateStart, end = e.dateEnd || e.dateStart;
    if (!start || end < since) continue;
    const comp = (e.riderRoles || {})[name] === 'accompagnant';
    const link = 'https://pitbook.fr/?roulage=' + encodeURIComponent(doc.id);
    L.push('BEGIN:VEVENT', 'UID:' + doc.id + '@pitbook', 'DTSTAMP:' + stamp,
      'DTSTART;VALUE=DATE:' + icsDay(start), 'DTEND;VALUE=DATE:' + icsDay(dayAfter(end)),
      'SUMMARY:' + icsEsc(T(lang, comp ? 'Accompagnant – ' : 'Roulage – ', comp ? 'Companion – ' : 'Trackday – ') + (e.circuit || '')),
      'LOCATION:' + icsEsc(e.circuit || ''), 'URL:' + link,
      'DESCRIPTION:' + icsEsc(T(lang, 'Horaires et infos : ', 'Schedule and info: ') + link), 'TRANSP:TRANSPARENT', 'END:VEVENT');
    if (comp) continue;
    for (const d of daysBetween(start, end)) {
      const g = (((e.riderGroups || {})[name] || {})[d] || {}), grp = g.am || g.pm || '';
      if (!grp) continue;
      let line = (((e.horairesByDate || {})[d] || {})['group' + grp]) || (e.horairesOverride || {})['group' + grp];
      if (!line) {
        if (circ[e.circuit] === undefined) {
          const c = await db.collection('circuits').where('name', '==', e.circuit || '').limit(1).get();
          circ[e.circuit] = c.empty ? {} : (c.docs[0].data().horaires || {});
        }
        line = circ[e.circuit]['group' + grp];
      }
      horSlots(line).forEach((sl, i) => {
        L.push('BEGIN:VEVENT', 'UID:' + doc.id + '-' + d + '-' + i + '@pitbook', 'DTSTAMP:' + stamp,
          'DTSTART:' + icsDay(d) + 'T' + hhmm(sl.start), 'DTEND:' + icsDay(d) + 'T' + hhmm(sl.end > sl.start ? sl.end : sl.start + 20),
          'SUMMARY:' + icsEsc(T(lang, 'Session groupe ', 'Session group ') + grp + ' – ' + (e.circuit || '')), 'LOCATION:' + icsEsc(e.circuit || ''),
          'BEGIN:VALARM', 'TRIGGER:-PT20M', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc(T(lang, 'Session dans 20 min', 'Session in 20 min')), 'END:VALARM', 'END:VEVENT');
      });
    }
  }
  L.push('END:VCALENDAR');
  return L.map(foldIcs).join('\r\n') + '\r\n';
}
exports.agenda = fn.https.onRequest(async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(405).send('');
  const m = String(req.path || '').match(/([A-Za-z0-9_-]{24,64})(?:\.ics)?$/) || String(req.query.t || '').match(/^([A-Za-z0-9_-]{24,64})$/);
  if (!m) return res.status(404).send('');
  try {
    const p = await db.collection('userPrivate').where('calToken', '==', m[1]).limit(1).get();
    if (p.empty) return res.status(404).send('');
    const uid = p.docs[0].id, u = await db.collection('users').doc(uid).get();
    const name = u.exists ? u.data().name : '';
    if (!name) return res.status(404).send('');
    const ics = await agendaIcs(name, (p.docs[0].data().push || {}).lang || 'fr');
    res.set('Content-Type', 'text/calendar; charset=utf-8');
    res.set('Content-Disposition', 'inline; filename="pitbook.ics"');
    res.set('Cache-Control', 'private, max-age=1800');
    return res.status(200).send(ics);
  } catch (e) {
    console.error('agenda', e);
    return res.status(500).send('');
  }
});

// ---- Liste d'attente : une place se libère ----
// Un roulage perd un inscrit (désinscription, retrait par l'orga) alors que
// des demandes sont « en attente » (l'orga les y a mises, roulage complet) :
// le premier en attente (demande la plus ancienne) est prévenu, et les
// Team Leaders du team avec son nom. Un pilote déjà prévenu ne l'est pas
// deux fois (notifiedAt) ; deux places libérées, deux pilotes prévenus.
// Un changement de pseudo garde le même nombre d'inscrits : rien.
const reqAt = (doc) => {
  const d = doc.data();
  return typeof d.createdAt === 'number' ? d.createdAt : (doc.createTime ? doc.createTime.toMillis() : 0);
};
exports.waitlistSpotFreed = mailFn.firestore.document('events/{id}').onUpdate(async (change, ctx) => {
  const b = change.before.data() || {}, a = change.after.data() || {};
  const freed = (b.riders || []).length - (a.riders || []).length;
  if (freed <= 0) return null;
  if ((a.dateEnd || a.dateStart || '') < parisDay()) return null;
  const snap = await db.collection('eventJoinRequests').where('eventId', '==', ctx.params.id).where('status', '==', 'waiting').get();
  const next = snap.docs.filter((d) => !d.data().notifiedAt && (a.riders || []).indexOf(d.data().from) === -1)
    .sort((x, y) => reqAt(x) - reqAt(y)).slice(0, Math.min(freed, 3));
  if (!next.length) return null;
  const circuit = a.circuit || '', go = 'ev:' + ctx.params.id;
  const leaders = a.teamId ? await db.collection('teamMembers').where('teamId', '==', a.teamId).where('role', '==', 'leader').get() : { docs: [] };
  const leaderUids = [...new Set(await Promise.all(leaders.docs.map((x) => x.data().uid || uidByName(x.data().name))))].filter(Boolean);
  for (const r of next) {
    const name = r.data().from;
    await r.ref.update({ notifiedAt: Date.now() });
    const uid = r.data().fromUid || await uidByName(name);
    await notifyOrMail(uid, 'roulages', (lang) => ({
      title: T(lang, 'Une place s\'est libérée', 'A spot opened up'),
      body: circuit + T(lang, ' : tu es en tête de la liste d\'attente. L\'organisateur va confirmer.', ': you\'re at the top of the waiting list. The organiser will confirm.'),
      go, tag: 'wl:' + ctx.params.id
    }), (lang) => ({
      subject: T(lang, 'Une place s\'est libérée à ', 'A spot opened up at ') + circuit,
      title: T(lang, 'Une place s\'est libérée', 'A spot opened up'),
      body: circuit + T(lang, ' : tu es en tête de la liste d\'attente. L\'organisateur va confirmer.', ': you\'re at the top of the waiting list. The organiser will confirm.'),
      cta: T(lang, 'Voir le roulage', 'See the trackday'), go
    }));
    await Promise.all(leaderUids.filter((u) => u !== uid).map((lu) => sendTo(lu, 'roulages', (lang) => ({
      title: T(lang, 'Place libérée : ', 'Spot freed: ') + circuit,
      body: name + T(lang, ' est en tête de la liste d\'attente. Accepte sa demande dans Pitbook.', ' is at the top of the waiting list. Accept the request in Pitbook.'),
      go, tag: 'wlo:' + ctx.params.id
    }))));
  }
  return null;
});

// ---- Nouveau roulage d'un Team PRO ----
// Ses abonnés (roulage ouvert ou réservé aux abonnés) ou ses adhérents
// (roulage réservé aux adhérents) sont prévenus, sauf s'ils ont décoché
// Réglages › « Nouveau roulage organisé par un Team PRO… »
// (users.notifyProOutings === false). Roulage réservé aux membres, passé,
// ou team non PRO : rien. Anti-rafale : une notification par team toutes
// les 6 h au plus (un import de dates ne fait pas sonner 30 fois), même tag
// pour qu'une nouvelle remplace la précédente.
function frDay(d, lang) {
  const x = new Date(String(d) + 'T12:00:00Z'), sameYear = String(d).slice(0, 4) === parisDay().slice(0, 4);
  const out = new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'long', year: sameYear ? undefined : 'numeric', timeZone: 'UTC' }).format(x);
  return lang === 'en' ? out : out.replace(/^1 /, '1er ');
}
exports.pushNewTeamEvent = fn.firestore.document('events/{id}').onCreate(async (snap, ctx) => {
  const e = snap.data() || {};
  if (!e.teamId || !e.dateStart || (e.dateEnd || e.dateStart) < parisDay()) return null;
  const aud = e.aud || 'pub';
  if (aud === 'membre') return null;
  const t = await db.collection('teams').doc(e.teamId).get();
  if (!t.exists || !t.data().teamPro) return null;
  const team = t.data();
  const thr = db.collection('notifyThrottle').doc('newev__' + e.teamId), now = Date.now();
  const go = await db.runTransaction(async (tx) => {
    const d = await tx.get(thr);
    if (d.exists && now - (d.data().at || 0) < 6 * 3600 * 1000) return false;
    tx.set(thr, { at: now });
    return true;
  });
  if (!go) return null;
  const fs = await db.collection('follows').where('followee', '==', e.teamId).where('followeeType', '==', 'team').limit(1000).get();
  const subs = fs.docs.map((d) => d.data()).filter((f) => aud !== 'adherent' || f.tier === 'adherent');
  const uids = [...new Set(await Promise.all(subs.map((f) => f.followerUid || uidByName(f.follower))))].filter(Boolean).slice(0, 500);
  let sent = 0;
  for (let i = 0; i < uids.length; i += 50) {
    const chunk = uids.slice(i, i + 50);
    const users = await db.getAll(...chunk.map((u) => db.collection('users').doc(u)));
    await Promise.all(users.map(async (u) => {
      if (!u.exists || u.data().notifyProOutings === false) return;
      const r = await sendTo(u.id, 'roulages', (lang) => ({
        title: team.name || 'Pitbook',
        body: T(lang, 'Nouveau roulage : ', 'New trackday: ') + (e.circuit || '') + ', ' + frDay(e.dateStart, lang),
        go: 'ev:' + ctx.params.id, tag: 'newev:' + e.teamId
      }));
      sent += (r && r.sent) ? 1 : 0;
    }));
  }
  console.log('Nouveau roulage ' + ctx.params.id + ' : ' + sent + ' abonnés prévenus');
  return null;
});

// ---- Calendrier à intégrer sur le site d'un organisateur ----
// GET /calendrier/<teamId>?lang=fr|en : une petite page (pour une iframe)
// avec les prochains roulages ouverts à tous (aud 'pub') du team, un lien
// vers chacun sur Pitbook, « Réserver » quand le team a mis son lien de
// réservation. Rien de réservé aux abonnés, adhérents ou membres. Mise en
// cache 30 min (une lecture par visiteur serait trop chère).
const CAL_MONTHS = { fr: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'], en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] };
function calRange(a, b, lang) {
  const m = CAL_MONTHS[lang], er = (n) => (lang === 'fr' && n === 1 ? '1er' : String(n));
  const da = er(+a.slice(8, 10)), db_ = er(+b.slice(8, 10)), ma = m[+a.slice(5, 7) - 1], mb = m[+b.slice(5, 7) - 1];
  if (a === b) return da + ' ' + ma;
  if (a.slice(0, 7) === b.slice(0, 7)) return da + '–' + db_ + ' ' + ma;
  return da + ' ' + ma + ' – ' + db_ + ' ' + mb;
}
exports.calendrier = fn.https.onRequest(async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(405).send('');
  const m = String(req.path || '').match(/([A-Za-z0-9_-]{1,80})\/?$/);
  const lang = req.query.lang === 'en' ? 'en' : 'fr';
  if (!m) return res.status(404).send('');
  try {
    const t = await db.collection('teams').doc(m[1]).get();
    if (!t.exists) return res.status(404).send('');
    const team = t.data(), today = parisDay();
    const snap = await db.collection('events').where('teamId', '==', m[1]).get();
    const evs = snap.docs.map((d) => Object.assign({ id: d.id }, d.data()))
      .filter((e) => e.aud === 'pub' && e.dateStart && (e.dateEnd || e.dateStart) >= today)
      .sort((a, b) => a.dateStart.localeCompare(b.dateStart)).slice(0, 12);
    const L = (fr, en) => (lang === 'en' ? en : fr);
    const teamUrl = 'https://pitbook.fr/?team=' + encodeURIComponent(m[1]);
    const rows = evs.map((e) => {
      const y = e.dateStart.slice(0, 4) !== today.slice(0, 4) ? ' ' + e.dateStart.slice(0, 4) : '';
      return '<li><a class="ev" href="https://pitbook.fr/?roulage=' + encodeURIComponent(e.id) + '" target="_blank" rel="noopener">' +
        '<span class="d">' + esc(calRange(e.dateStart, e.dateEnd || e.dateStart, lang) + y) + '</span>' +
        '<span class="c">' + esc(e.circuit || '') + '</span></a>' +
        (/^https?:\/\//.test(e.bookingUrl || '') ? '<a class="book" href="' + esc(e.bookingUrl) + '" target="_blank" rel="noopener">' + L('Réserver', 'Book') + '</a>' : '') + '</li>';
    }).join('');
    const html = '<!doctype html><html lang="' + lang + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>' + esc((team.name || 'Pitbook') + L(' · prochains roulages', ' · upcoming trackdays')) + '</title>' +
      '<link rel="preconnect" href="https://fonts.gstatic.com"><link href="https://fonts.googleapis.com/css2?family=Barlow:wght@500;600;700&family=Barlow+Condensed:ital,wght@1,800&display=swap" rel="stylesheet">' +
      '<style>*{box-sizing:border-box}body{margin:0;font:15px/1.35 Barlow,Arial,sans-serif;color:#14161a;background:#f4f3ef}' +
      '.w{padding:14px 14px 10px}h1{font:italic 800 22px/1.1 "Barlow Condensed",Arial,sans-serif;text-transform:uppercase;margin:0 0 10px}' +
      'ul{list-style:none;margin:0;padding:0}li{display:flex;align-items:center;gap:10px;background:#fff;border-radius:10px;margin:0 0 6px;padding:10px 12px}' +
      '.ev{flex:1;display:flex;gap:12px;align-items:baseline;color:inherit;text-decoration:none;min-width:0}.d{font-weight:700;white-space:nowrap;min-width:5.5em}' +
      '.c{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.book{background:#c8261f;color:#fff;font-weight:700;text-decoration:none;border-radius:8px;padding:6px 12px;font-size:14px}' +
      '.e{color:#6a6e76;margin:4px 0 10px}.f{display:flex;justify-content:space-between;align-items:center;margin-top:8px;font-size:13px}.f a{color:#c8261f;font-weight:700;text-decoration:none}' +
      '.f b{font-style:italic;font-weight:800;font-family:"Barlow Condensed",Arial,sans-serif;font-size:16px}</style></head><body><div class="w">' +
      '<h1>' + L('Prochains roulages', 'Upcoming trackdays') + '</h1>' +
      (rows ? '<ul>' + rows + '</ul>' : '<p class="e">' + L('Pas de date annoncée pour le moment.', 'No dates announced yet.') + '</p>') +
      '<div class="f"><a href="' + teamUrl + '" target="_blank" rel="noopener">' + L('Suivre sur Pitbook', 'Follow on Pitbook') + '</a><b>Pitbook</b></div>' +
      '</div></body></html>';
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.set('Cache-Control', 'public, max-age=1800, s-maxage=1800');
    return res.status(200).send(html);
  } catch (e) {
    console.error('calendrier', e);
    return res.status(500).send('');
  }
});
