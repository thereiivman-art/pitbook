// Tests des règles Firestore (firestore.rules) sur l'émulateur Firebase.
// Lancés par GitHub Actions avant chaque publication (voir publier.yml) :
//   npx firebase-tools emulators:exec --only firestore --project demo-pitbook \
//     "node --test _banc-de-test/regles/"
// Chaque test vérifie qu'une personne lit ou écrit seulement ce qu'elle doit.
import { test, before, after, beforeEach } from 'node:test';
import fs from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection, query, where, getDocs, deleteField } from 'firebase/firestore';

const ADMIN = 'PHBkRpkSSGeDFFb3uSxmeP7XvPc2';
let env;
const ctx = (uid, verified = true) => env.authenticatedContext(uid, { email_verified: verified, firebase: { sign_in_provider: 'password' } }).firestore();
const anon = () => env.unauthenticatedContext().firestore();

before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-pitbook', firestore: { rules: fs.readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 } });
});
after(async () => { if (env) await env.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore(), s = (p, d) => setDoc(doc(db, p), d);
    await s('users/' + ADMIN, { name: 'Xav', role: 'pilote' });
    await s('users/lead', { name: 'Lea', role: 'organisateur' });
    await s('users/memb', { name: 'Mo', role: 'pilote' });
    await s('users/rider', { name: 'Rik', role: 'pilote' });
    await s('users/other', { name: 'Oto', role: 'pilote' });
    await s('userPrivate/rider', { email: 'rik@example.com' });
    await s('teams/t1', { id: 't1', name: 'Team Un', createdBy: 'Lea', memberCount: 2 });
    await s('teamMembers/t1_Lea', { teamId: 't1', name: 'Lea', role: 'leader', uid: 'lead' });
    await s('teamMembers/t1_Mo', { teamId: 't1', name: 'Mo', role: 'member', uid: 'memb' });
    await s('events/e1', { id: 'e1', circuit: 'Mugello', dateStart: '2026-12-01', dateEnd: '2026-12-01', teamId: 't1', riders: ['Mo'], eventVisibility: 'membre' });
    await s('eventJoinRequests/e1_Rik', { eventId: 'e1', teamId: 't1', circuit: 'Mugello', from: 'Rik', fromUid: 'rider', status: 'pending' });
    await s('teamJoinRequests/t1_Rik', { teamId: 't1', teamName: 'Team Un', from: 'Rik', kind: 'member', status: 'pending', uid: 'rider' });
    await s('teamInvites/t1_Rik', { teamId: 't1', teamName: 'Team Un', from: 'Lea', fromUid: 'lead', to: 'Rik', toUid: 'rider', status: 'pending' });
    await s('coachRequests/c1', { from: 'Rik', fromUid: 'rider', to: 'Lea', toUid: 'lead', status: 'pending', type: 'coaching' });
    await s('eventDecisions/d1', { eventId: 'e1', teamId: 't1', circuit: 'Mugello', dateStart: '2026-12-01', to: 'Rik', toUid: 'rider', from: 'Lea', fromUid: 'lead', decision: 'refused', createdAt: 1 });
    await s('wallPosts/p1', { author: 'Rik', authorUid: 'rider', audience: 'friends', visibleTo: ['memb'], text: 'entre amis', createdAt: 1 });
    await s('directMessages/m1', { convId: 'rider_memb', members: ['rider', 'memb'], from: 'rider', fromName: 'Rik', toName: 'Mo', text: 'salut', createdAt: 1 });
    await s('teamFeed/f1', { id: 'f1', teamId: 't1', author: 'Lea', authorUid: 'lead', photoURL: 'data:image/jpeg;base64,xx', createdAt: 1 });
    await s('serviceStatus/mail', { okToday: 1 });
    await s('usageStats/chrono', { count: 3 });
    await s('directory/s0', { u: { rider: { name: 'Rik' } } });
  });
});

// ---- Accès de base ----
test('sans compte : rien de lisible', async () => {
  await assertFails(getDoc(doc(anon(), 'users/rider')));
  await assertFails(getDoc(doc(anon(), 'events/e1')));
});
test('adresse non confirmée : seulement sa propre fiche', async () => {
  await assertSucceeds(getDoc(doc(ctx('rider', false), 'users/rider')));
  await assertFails(getDoc(doc(ctx('rider', false), 'users/other')));
});
test('compte confirmé : lit les profils', async () => {
  await assertSucceeds(getDoc(doc(ctx('other'), 'users/rider')));
});

// ---- Profils ----
test('on ne modifie pas la fiche d\'un autre ; l\'admin oui', async () => {
  await assertFails(updateDoc(doc(ctx('other'), 'users/rider'), { bike: 'R1' }));
  await assertSucceeds(updateDoc(doc(ctx(ADMIN), 'users/rider'), { bike: 'R1' }));
});
test('on ne se donne pas soi-même un badge ou Pitbook+', async () => {
  for (const k of ['certified', 'pro', 'plus', 'organizer', 'coach']) await assertFails(updateDoc(doc(ctx('rider'), 'users/rider'), { [k]: true }));
});
test('fiche privée (adresse) : le titulaire et l\'admin seulement', async () => {
  await assertSucceeds(getDoc(doc(ctx('rider'), 'userPrivate/rider')));
  await assertFails(getDoc(doc(ctx('other'), 'userPrivate/rider')));
  await assertSucceeds(getDoc(doc(ctx(ADMIN), 'userPrivate/rider')));
});

// ---- Demandes et invitations (privées depuis le 14/11) ----
test('demande pour un roulage : le demandeur et le Team Leader, pas les autres', async () => {
  await assertSucceeds(getDoc(doc(ctx('rider'), 'eventJoinRequests/e1_Rik')));
  await assertSucceeds(getDoc(doc(ctx('lead'), 'eventJoinRequests/e1_Rik')));
  await assertFails(getDoc(doc(ctx('memb'), 'eventJoinRequests/e1_Rik')));
  await assertFails(getDoc(doc(ctx('other'), 'eventJoinRequests/e1_Rik')));
});
test('lectures de l\'appli : mes demandes, et celles de mon team pour le Team Leader', async () => {
  await assertSucceeds(getDocs(query(collection(ctx('rider'), 'eventJoinRequests'), where('from', '==', 'Rik'))));
  await assertSucceeds(getDocs(query(collection(ctx('lead'), 'eventJoinRequests'), where('teamId', '==', 't1'))));
  await assertSucceeds(getDocs(query(collection(ctx('lead'), 'teamJoinRequests'), where('teamId', '==', 't1'))));
  await assertFails(getDocs(query(collection(ctx('memb'), 'eventJoinRequests'), where('teamId', '==', 't1'))));
});
test('mise en attente : par le Team Leader, pas par le demandeur', async () => {
  await assertFails(updateDoc(doc(ctx('rider'), 'eventJoinRequests/e1_Rik'), { status: 'waiting' }));
  await assertSucceeds(updateDoc(doc(ctx('lead'), 'eventJoinRequests/e1_Rik'), { status: 'waiting' }));
  await assertFails(updateDoc(doc(ctx('lead'), 'eventJoinRequests/e1_Rik'), { status: 'waiting', from: 'Oto' }));
});
test('demande pour un team, invitation, coaching : seulement les concernés', async () => {
  await assertSucceeds(getDoc(doc(ctx('rider'), 'teamJoinRequests/t1_Rik')));
  await assertFails(getDoc(doc(ctx('other'), 'teamJoinRequests/t1_Rik')));
  await assertSucceeds(getDoc(doc(ctx('rider'), 'teamInvites/t1_Rik')));
  await assertSucceeds(getDoc(doc(ctx('lead'), 'teamInvites/t1_Rik')));
  await assertFails(getDoc(doc(ctx('other'), 'teamInvites/t1_Rik')));
  await assertSucceeds(getDoc(doc(ctx('lead'), 'coachRequests/c1')));
  await assertFails(getDoc(doc(ctx('other'), 'coachRequests/c1')));
  await assertSucceeds(getDocs(query(collection(ctx('rider'), 'teamInvites'), where('to', '==', 'Rik'))));
  await assertSucceeds(getDocs(query(collection(ctx('rider'), 'coachRequests'), where('from', '==', 'Rik'))));
});

// ---- Décisions de l'orga ----
test('décision : envoyée par le Team Leader, lue et effacée par l\'inscrit', async () => {
  const d = { eventId: 'e1', teamId: 't1', circuit: 'Mugello', dateStart: '2026-12-01', to: 'Rik', toUid: 'rider', decision: 'accepted', createdAt: 2 };
  await assertSucceeds(addDoc(collection(ctx('lead'), 'eventDecisions'), Object.assign({ from: 'Lea', fromUid: 'lead' }, d)));
  await assertFails(addDoc(collection(ctx('other'), 'eventDecisions'), Object.assign({ from: 'Oto', fromUid: 'other' }, d)));
  // Roulage annulé par l'orga : les inscrits sont prévenus ; une décision inconnue est refusée.
  await assertSucceeds(addDoc(collection(ctx('lead'), 'eventDecisions'), Object.assign({ from: 'Lea', fromUid: 'lead' }, d, { decision: 'cancelled' })));
  await assertFails(addDoc(collection(ctx('lead'), 'eventDecisions'), Object.assign({ from: 'Lea', fromUid: 'lead' }, d, { decision: 'bidon' })));
  await assertSucceeds(getDoc(doc(ctx('rider'), 'eventDecisions/d1')));
  await assertFails(getDoc(doc(ctx('other'), 'eventDecisions/d1')));
  await assertSucceeds(getDocs(query(collection(ctx('rider'), 'eventDecisions'), where('toUid', '==', 'rider'))));
  await assertSucceeds(deleteDoc(doc(ctx('rider'), 'eventDecisions/d1')));
});

// ---- Posts et messages ----
test('post « amis » : visible des destinataires seulement', async () => {
  await assertSucceeds(getDoc(doc(ctx('memb'), 'wallPosts/p1')));
  await assertFails(getDoc(doc(ctx('other'), 'wallPosts/p1')));
});
test('message privé : ses deux participants seulement', async () => {
  await assertSucceeds(getDoc(doc(ctx('memb'), 'directMessages/m1')));
  await assertFails(getDoc(doc(ctx('other'), 'directMessages/m1')));
});
test('post de team : son auteur range la photo à part, personne d\'autre', async () => {
  await assertFails(updateDoc(doc(ctx('other'), 'teamFeed/f1'), { photoMedia: 'f1', photoURL: deleteField() }));
  await assertSucceeds(updateDoc(doc(ctx('lead'), 'teamFeed/f1'), { photoMedia: 'f1', photoURL: deleteField() }));
});

// ---- Images rangées à part ----
const img = 'data:image/jpeg;base64,AAAA';
test('bannière de team : le Team Leader, pas un membre', async () => {
  await assertSucceeds(setDoc(doc(ctx('lead'), 'teamMedia/t1'), { cover: img, updatedAt: 1 }));
  await assertFails(setDoc(doc(ctx('memb'), 'teamMedia/t1'), { cover: img, updatedAt: 1 }));
  await assertSucceeds(getDoc(doc(ctx('other'), 'teamMedia/t1')));
});
test('photo des horaires : le Team Leader du roulage, pas les autres', async () => {
  await assertSucceeds(setDoc(doc(ctx('lead'), 'eventMedia/e1'), { photo: img, updatedAt: 1 }));
  await assertFails(setDoc(doc(ctx('memb'), 'eventMedia/e1'), { photo: img, updatedAt: 1 }));
});
test('bannière de profil : son propriétaire et l\'admin', async () => {
  await assertSucceeds(setDoc(doc(ctx('rider'), 'userMedia/rider'), { cover: img, updatedAt: 1 }));
  await assertFails(setDoc(doc(ctx('other'), 'userMedia/rider'), { cover: img, updatedAt: 1 }));
  await assertSucceeds(setDoc(doc(ctx(ADMIN), 'userMedia/rider'), { cover: img, updatedAt: 1 }));
  await assertFails(setDoc(doc(ctx('rider'), 'userMedia/rider'), { cover: 'pas une image', updatedAt: 1 }));
});

// ---- Admin et technique ----
test('état de Pitbook, réglages des stats : admin seulement', async () => {
  await assertFails(getDoc(doc(ctx('other'), 'serviceStatus/mail')));
  await assertSucceeds(getDoc(doc(ctx(ADMIN), 'serviceStatus/mail')));
  await assertFails(setDoc(doc(ctx('other'), 'settings/adminStats'), { ignoredUids: [] }));
  await assertSucceeds(setDoc(doc(ctx(ADMIN), 'settings/adminStats'), { ignoredUids: [] }));
});
test('erreurs de l\'appli : tout compte connecté écrit, l\'admin seul lit', async () => {
  const e = { msg: 'oups', src: '/app.js', line: 1, col: 2, stack: '', ver: '2026110318', device: 'iPhone Safari/17', at: 1 };
  await assertSucceeds(addDoc(collection(ctx('other'), 'clientErrors'), e));
  await assertFails(addDoc(collection(ctx('other'), 'clientErrors'), Object.assign({ uid: 'other' }, e)));
  await assertFails(addDoc(collection(anon(), 'clientErrors'), e));
  await assertFails(getDocs(collection(ctx('other'), 'clientErrors')));
  await assertSucceeds(getDocs(collection(ctx(ADMIN), 'clientErrors')));
});
test('compteurs d\'usage : +1 seulement, lus par l\'admin', async () => {
  const n = new Date(), mk = 'm' + n.getUTCFullYear() + '_' + (n.getUTCMonth() + 1);
  await assertSucceeds(updateDoc(doc(ctx('other'), 'usageStats/chrono'), { count: 4, [mk]: 1 }));
  await assertFails(updateDoc(doc(ctx('other'), 'usageStats/chrono'), { count: 50, [mk]: 1 }));
  await assertFails(getDoc(doc(ctx('other'), 'usageStats/chrono')));
});
test('avis et suggestions : chacun les siens, l\'admin tout', async () => {
  await assertSucceeds(addDoc(collection(ctx('rider'), 'feedback'), { text: 'top', author: 'Rik', authorUid: 'rider', createdAt: 1, rating: 5, kind: 'avis' }));
  await assertFails(addDoc(collection(ctx('rider'), 'feedback'), { text: 'faux', author: 'Oto', authorUid: 'other', createdAt: 1 }));
  await assertFails(getDocs(collection(ctx('rider'), 'feedback')));
  await assertSucceeds(getDocs(collection(ctx(ADMIN), 'feedback')));
});

// ---- Compte confirmé (suggestions d'amis) ----
test('emailOk : posé seulement par un compte à l\'adresse confirmée', async () => {
  await assertFails(updateDoc(doc(ctx('rider', false), 'users/rider'), { emailOk: true }));
  await assertSucceeds(updateDoc(doc(ctx('rider'), 'users/rider'), { emailOk: true }));
});

// ---- Annuaire des profils ----
test('annuaire : lu par un compte confirmé, écrit par l\'admin seulement', async () => {
  await assertFails(getDoc(doc(anon(), 'directory/s0')));
  await assertFails(getDoc(doc(ctx('rider', false), 'directory/s0')));
  await assertSucceeds(getDoc(doc(ctx('rider'), 'directory/s0')));
  await assertFails(setDoc(doc(ctx('rider'), 'directory/s0'), { u: { rider: { name: 'Rik', pro: true } } }));
  await assertSucceeds(setDoc(doc(ctx(ADMIN), 'directory/meta'), { complete: true }));
});

// ---- Accès réservés (1er décembre 2026) : roulages, abonnements, posts de team ----
// tp : Team PRO (Lea leader, Mo membre) ; Rik abonné, Ada adhérente, Oto rien.
const reserved = () => env.withSecurityRulesDisabled(async (c) => {
  const db = c.firestore(), s = (p, d) => setDoc(doc(db, p), d);
  await s('users/adh', { name: 'Ada', role: 'pilote' });
  await s('users/inv', { name: 'Ivo', role: 'pilote' });
  await s('teams/tp', { id: 'tp', name: 'Team Pro', createdBy: 'Lea', teamPro: true, memberCount: 2 });
  await s('teamMembers/tp_Lea', { teamId: 'tp', name: 'Lea', role: 'leader', uid: 'lead' });
  await s('teamMembers/tp_Mo', { teamId: 'tp', name: 'Mo', role: 'member', uid: 'memb' });
  await s('follows/tp__rider', { follower: 'Rik', followee: 'tp', followeeType: 'team', followerUid: 'rider' });
  await s('follows/tp__adh', { follower: 'Ada', followee: 'tp', followeeType: 'team', followerUid: 'adh', tier: 'adherent' });
  const ev = (id, d) => s('events/' + id, Object.assign({ id, circuit: 'Mugello', dateStart: '2027-03-01', dateEnd: '2027-03-01', riders: [] }, d));
  await ev('ep', { teamId: 'tp', eventVisibility: 'ouvert', aud: 'pub' });
  await ev('ef', { teamId: 'tp', eventVisibility: 'follower', aud: 'follower' });
  await ev('ea', { teamId: 'tp', eventVisibility: 'adherent', aud: 'adherent' });
  await ev('em', { teamId: 'tp', eventVisibility: 'membre', aud: 'membre', coTeamIds: ['t1'] });
  await ev('er', { teamId: 'tp', eventVisibility: 'membre', aud: 'membre', riders: ['Oto'] });
  await ev('eperso', { aud: 'pub', riders: ['Rik'] });
  await ev('ec', { teamId: 'tp', eventVisibility: 'public', aud: 'pub', coTeamIds: ['t1'], organizer: 'Oto' });
  await s('eventInvites/em_Ivo', { eventId: 'em', teamId: 'tp', from: 'Lea', to: 'Ivo', status: 'pending' });
  await s('teamFeed/fa', { id: 'fa', teamId: 'tp', author: 'Lea', authorUid: 'lead', text: 'à tous', aud: 'all', createdAt: 1 });
  await s('teamFeed/fadh', { id: 'fadh', teamId: 'tp', author: 'Lea', authorUid: 'lead', text: 'adhérents', audience: 'adherents', aud: 'adherents', createdAt: 2 });
});
const canRead = async (uid, p, ok) => { try { await (ok ? assertSucceeds(getDoc(doc(ctx(uid), p))) : assertFails(getDoc(doc(ctx(uid), p)))); } catch (e) { throw new Error(uid + ' ' + p + (ok ? ' devrait lire' : ' ne devrait pas lire')); } };
test('roulage réservé : lu selon l\'audience, l\'inscription ou l\'invitation', async () => {
  await reserved();
  for (const [uid, ok] of [['other', ['ep', 'eperso']], ['rider', ['ep', 'eperso', 'ef']], ['adh', ['ep', 'ef', 'ea', 'eperso']], ['memb', ['ep', 'ef', 'ea', 'em', 'er', 'eperso']]]) {
    for (const id of ['ep', 'ef', 'ea', 'em', 'eperso']) await canRead(uid, 'events/' + id, ok.includes(id));
  }
  await canRead('other', 'events/er', true); // inscrit
  await canRead('inv', 'events/em', true); // invité
  await canRead('inv', 'events/ef', false);
  await canRead('rider', 'events/em', false);
  await canRead('lead', 'events/em', true); // Team Leader
  await canRead(ADMIN, 'events/em', true);
  await canRead('other', 'events/e1', false); // team amateur, ancien roulage sans aud
});
test('roulages : les requêtes de l\'appli passent, une requête trop large est refusée', async () => {
  await reserved();
  const ev = (uid) => collection(ctx(uid), 'events');
  await assertSucceeds(getDocs(query(ev('other'), where('aud', '==', 'pub'))));
  await assertSucceeds(getDocs(query(ev('other'), where('aud', '==', 'pub'), where('dateStart', '>=', '2026-11-24'))));
  await assertFails(getDocs(ev('other')));
  await assertFails(getDocs(query(ev('other'), where('dateStart', '>=', '2026-11-24'))));
  await assertSucceeds(getDocs(query(ev('rider'), where('riders', 'array-contains', 'Rik'))));
  await assertSucceeds(getDocs(query(ev('rider'), where('riders', 'array-contains-any', ['Mo', 'Oto']), where('aud', '==', 'pub'))));
  await assertFails(getDocs(query(ev('rider'), where('riders', 'array-contains-any', ['Mo', 'Oto']))));
  await assertSucceeds(getDocs(query(ev('other'), where('organizer', '==', 'Oto'))));
  await assertSucceeds(getDocs(query(ev('memb'), where('teamId', 'in', ['tp', 't1']))));
  await assertFails(getDocs(query(ev('rider'), where('teamId', 'in', ['tp']))));
  await assertSucceeds(getDocs(query(ev('rider'), where('teamId', 'in', ['tp']), where('aud', 'in', ['pub', 'follower']))));
  await assertFails(getDocs(query(ev('rider'), where('teamId', 'in', ['tp']), where('aud', 'in', ['pub', 'follower', 'adherent']))));
  await assertSucceeds(getDocs(query(ev('adh'), where('teamId', 'in', ['tp']), where('aud', 'in', ['pub', 'follower', 'adherent']))));
  await assertSucceeds(getDocs(query(ev('adh'), where('teamId', '==', 'tp'), where('aud', 'in', ['pub', 'follower', 'adherent']))));
  await assertSucceeds(getDocs(query(ev('other'), where('teamId', '==', 'tp'), where('aud', 'in', ['pub']))));
  await assertSucceeds(getDocs(query(ev('memb'), where('coTeamIds', 'array-contains-any', ['t1']), where('aud', '==', 'pub'))));
  await assertFails(getDocs(query(ev('rider'), where('coTeamIds', 'array-contains-any', ['t1']))));
  await assertSucceeds(getDocs(query(ev('other'), where('kind', '==', 'course'), where('aud', '==', 'pub'))));
  await assertSucceeds(getDocs(ev(ADMIN)));
});
test('roulage : l\'audience suit le team et la visibilité', async () => {
  await reserved();
  const base = { circuit: 'Lédenon', dateStart: '2027-04-01', dateEnd: '2027-04-01', riders: [] };
  await assertSucceeds(setDoc(doc(ctx('lead'), 'events/n1'), Object.assign({ id: 'n1', teamId: 't1', aud: 'membre' }, base)));
  await assertFails(setDoc(doc(ctx('lead'), 'events/n2'), Object.assign({ id: 'n2', teamId: 't1', eventVisibility: 'public', aud: 'pub' }, base)));
  await assertSucceeds(setDoc(doc(ctx('lead'), 'events/n3'), Object.assign({ id: 'n3', teamId: 'tp', eventVisibility: 'public', aud: 'pub' }, base)));
  await assertFails(setDoc(doc(ctx('lead'), 'events/n4'), Object.assign({ id: 'n4', teamId: 'tp', eventVisibility: 'membre', aud: 'pub' }, base)));
  await assertSucceeds(setDoc(doc(ctx('rider'), 'events/n5'), Object.assign({ id: 'n5', aud: 'pub' }, base, { riders: ['Rik'] })));
  await assertFails(setDoc(doc(ctx('rider'), 'events/n6'), Object.assign({ id: 'n6' }, base, { riders: ['Rik'] })));
  await assertSucceeds(updateDoc(doc(ctx('lead'), 'events/em'), { eventVisibility: 'public', aud: 'pub' }));
  await assertFails(updateDoc(doc(ctx('lead'), 'events/ef'), { eventVisibility: 'public' }));
  await assertFails(updateDoc(doc(ctx('lead'), 'events/ef'), { aud: 'pub' }));
  await assertSucceeds(updateDoc(doc(ctx('other'), 'events/ep'), { riders: ['Oto'] })); // ouvert : je m'inscris
  await assertSucceeds(updateDoc(doc(ctx(ADMIN), 'events/e1'), { aud: 'membre' }));
});
test('abonnement à un team : identifiant team__uid, adhérent par le Team Leader ou l\'admin', async () => {
  await reserved();
  const f = (data) => Object.assign({ follower: 'Oto', followee: 'tp', followeeType: 'team', followerUid: 'other' }, data);
  await assertSucceeds(setDoc(doc(ctx('other'), 'follows/tp__other'), f({})));
  await assertFails(addDoc(collection(ctx('other'), 'follows'), f({})));
  await assertFails(setDoc(doc(ctx('other'), 'follows/tp__x'), f({ followerUid: 'x' })));
  await assertFails(setDoc(doc(ctx('other'), 'follows/tp__other'), f({ tier: 'adherent' })));
  await assertSucceeds(setDoc(doc(ctx('lead'), 'follows/tp__memb'), f({ follower: 'Mo', followerUid: 'memb' })));
  await assertSucceeds(setDoc(doc(ctx(ADMIN), 'follows/tp__other'), f({ tier: 'adherent' })));
  await assertSucceeds(addDoc(collection(ctx('other'), 'follows'), { follower: 'Oto', followee: 'Rik', followerUid: 'other', createdAt: 1 }));
});
test('posts de team : ceux des adhérents restent entre membres et adhérents', async () => {
  await reserved();
  await canRead('other', 'teamFeed/fa', true);
  await canRead('other', 'teamFeed/fadh', false);
  await canRead('rider', 'teamFeed/fadh', false);
  await canRead('adh', 'teamFeed/fadh', true);
  await canRead('memb', 'teamFeed/fadh', true);
  const tf = (uid) => collection(ctx(uid), 'teamFeed');
  await assertSucceeds(getDocs(query(tf('rider'), where('teamId', 'in', ['tp']), where('aud', '==', 'all'))));
  await assertFails(getDocs(query(tf('rider'), where('teamId', 'in', ['tp']))));
  await assertSucceeds(getDocs(query(tf('adh'), where('teamId', 'in', ['tp']))));
  await assertSucceeds(getDocs(query(tf('memb'), where('teamId', 'in', ['tp', 't1']))));
  const post = (id, d) => Object.assign({ id, teamId: 'tp', author: 'Lea', authorUid: 'lead', text: 'x', createdAt: 3 }, d);
  await assertSucceeds(setDoc(doc(ctx('lead'), 'teamFeed/p1'), post('p1', { aud: 'all' })));
  await assertSucceeds(setDoc(doc(ctx('lead'), 'teamFeed/p2'), post('p2', { audience: 'adherents', aud: 'adherents' })));
  await assertFails(setDoc(doc(ctx('lead'), 'teamFeed/p3'), post('p3', { audience: 'adherents', aud: 'all' })));
  await assertFails(setDoc(doc(ctx('lead'), 'teamFeed/p4'), post('p4', {})));
  await assertFails(updateDoc(doc(ctx('lead'), 'teamFeed/fadh'), { aud: 'all' }));
  await assertSucceeds(updateDoc(doc(ctx(ADMIN), 'teamFeed/f1'), { aud: 'all' }));
});
test('annonces et photo des horaires : seulement pour ceux qui voient le roulage', async () => {
  await reserved();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore(), s = (p, d) => setDoc(doc(db, p), d);
    await s('eventAnnouncements/a1', { eventId: 'em', teamId: 'tp', from: 'Lea', text: 'briefing 8h', createdAt: 1 });
    await s('eventAnnouncements/a2', { eventId: 'er', teamId: 'tp', from: 'Lea', text: 'paddock B', createdAt: 2 });
    for (const id of ['em', 'er', 'ep']) await s('eventMedia/' + id, { photo: 'data:image/png;base64,xx', updatedAt: 1 });
  });
  await canRead('memb', 'eventAnnouncements/a1', true);
  await canRead('other', 'eventAnnouncements/a2', true); // inscrit
  await canRead('other', 'eventAnnouncements/a1', false);
  await canRead('rider', 'eventAnnouncements/a1', false); // abonné, pas inscrit
  const an = (uid) => collection(ctx(uid), 'eventAnnouncements');
  await assertSucceeds(getDocs(query(an('memb'), where('teamId', 'in', ['tp', 't1']))));
  await assertSucceeds(getDocs(query(an('other'), where('eventId', 'in', ['er']))));
  await assertFails(getDocs(query(an('rider'), where('teamId', 'in', ['tp']))));
  await assertFails(getDocs(query(an('other'), where('eventId', 'in', ['er', 'em']))));
  await canRead('rider', 'eventMedia/em', false);
  await canRead('memb', 'eventMedia/em', true);
  await canRead('other', 'eventMedia/er', true);
  await canRead('other', 'eventMedia/ep', true);
  await canRead('inv', 'eventMedia/em', true);
  await assertSucceeds(updateDoc(doc(ctx(ADMIN), 'teamFeed/fadh'), { photoURL: 'data:image/jpeg;base64,yy', photoMedia: deleteField() }));
  await assertFails(updateDoc(doc(ctx('lead'), 'teamFeed/fadh'), { photoURL: 'data:image/jpeg;base64,zz' }));
});
test('réclamer un team : demande à son nom, lue par l\'admin, validée par lui', async () => {
  await reserved();
  const req = (d) => Object.assign({ teamId: 'tp', teamName: 'Team Pro', from: 'Oto', kind: 'claim', status: 'pending', uid: 'other', note: 'Je suis le gérant', createdAt: 1 }, d);
  await assertSucceeds(setDoc(doc(ctx('other'), 'teamJoinRequests/tp_claim_Oto'), req({})));
  await assertFails(setDoc(doc(ctx('other'), 'teamJoinRequests/tp_claim_Rik'), req({ from: 'Rik', uid: 'rider' })));
  await assertFails(setDoc(doc(ctx('other'), 'teamJoinRequests/tp_claim_Oto2'), req({ note: 'x'.repeat(301) })));
  await assertFails(setDoc(doc(ctx('other'), 'teamJoinRequests/zz_claim_Oto'), req({ teamId: 'zz' })));
  await assertSucceeds(getDocs(query(collection(ctx(ADMIN), 'teamJoinRequests'), where('kind', '==', 'claim'))));
  await assertFails(getDocs(query(collection(ctx('rider'), 'teamJoinRequests'), where('kind', '==', 'claim'))));
  // Validation : nouveau Team Leader, team repris, l'admin s'en va.
  await env.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), 'teamMembers/tp_Xav'), { teamId: 'tp', name: 'Xav', role: 'leader', uid: ADMIN }); });
  const a = ctx(ADMIN);
  await assertSucceeds(setDoc(doc(a, 'teamMembers/tp_Oto'), { teamId: 'tp', name: 'Oto', role: 'leader', joinedAt: 1, uid: 'other' }, { merge: true }));
  await assertSucceeds(setDoc(doc(a, 'teams/tp'), { heldForOrganizer: false }, { merge: true }));
  await assertSucceeds(deleteDoc(doc(a, 'teamMembers/tp_Xav')));
  await assertSucceeds(deleteDoc(doc(a, 'teamJoinRequests/tp_claim_Oto')));
});
test('J\'aime d\'un team : compteur +1 / -1, jamais négatif', async () => {
  await reserved();
  await env.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), 'teams/tp'), { id: 'tp', name: 'Team Pro', createdBy: 'Lea', teamPro: true, memberCount: 2, likeCount: 3 }); });
  await assertSucceeds(updateDoc(doc(ctx('other'), 'teams/tp'), { likeCount: 4 }));
  await assertSucceeds(updateDoc(doc(ctx('other'), 'teams/tp'), { likeCount: 3 }));
  await assertFails(updateDoc(doc(ctx('other'), 'teams/tp'), { likeCount: 10 }));
  await assertFails(updateDoc(doc(ctx('other'), 'teams/tp'), { likeCount: 3, name: 'Volé' }));
  await assertSucceeds(getDocs(query(collection(ctx('other'), 'teamLikes'), where('name', '==', 'Oto'))));
  await assertSucceeds(getDocs(query(collection(ctx('other'), 'riders'), where('name', '==', 'Oto'))));
});
test('requêtes ciblées : commentaires et réactions des messages affichés, chronos récents', async () => {
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore(), s = (p, d) => setDoc(doc(db, p), d);
    await s('postComments/c1', { id: 'c1', postId: 'p9', author: 'Mo', authorUid: 'memb', text: 'top', createdAt: 1, public: true });
    await s('postComments/c2', { id: 'c2', postId: 'p9', author: 'Mo', authorUid: 'memb', text: 'entre amis', createdAt: 2, visibleTo: ['rider'] });
    await s('postReactions/memb__p9', { postId: 'p9', author: 'Mo', authorUid: 'memb', emoji: '🔥', createdAt: 1 });
    await s('sessions/s1', { id: 's1', rider: 'Mo', date: '2026-10-01', circuit: 'Carole', laps: [61] });
  });
  const pc = collection(ctx('rider'), 'postComments');
  await assertSucceeds(getDocs(query(pc, where('public', '==', true), where('postId', 'in', ['p9', 'p8']))));
  await assertSucceeds(getDocs(query(pc, where('visibleTo', 'array-contains', 'rider'), where('postId', 'in', ['p9', 'p8']))));
  await assertFails(getDocs(query(pc, where('postId', 'in', ['p9']))));
  await assertSucceeds(getDocs(query(collection(ctx('rider'), 'postReactions'), where('postId', 'in', ['p9', 'p8']))));
  await assertSucceeds(getDocs(query(collection(ctx('rider'), 'sessions'), where('rider', 'in', ['Mo', 'Oto']), where('date', '>=', '2025-12-02'))));
});
test('catalogue et records : lus par un compte confirmé, écrits par l\'admin seulement', async () => {
  await env.withSecurityRulesDisabled(async (c) => { const db = c.firestore(); await setDoc(doc(db, 'catalog/teams'), { t: {}, l: {} }); await setDoc(doc(db, 'records/carole__moto'), { b: {} }); });
  await assertSucceeds(getDoc(doc(ctx('rider'), 'catalog/teams')));
  await assertSucceeds(getDocs(collection(ctx('rider'), 'records')));
  await assertFails(getDoc(doc(ctx('rider', false), 'catalog/teams')));
  await assertFails(setDoc(doc(ctx('rider'), 'catalog/teams'), { t: { x: { name: 'Faux' } } }));
  await assertFails(setDoc(doc(ctx('rider'), 'records/carole__moto'), { b: { Rik: { best: 1 } } }));
  await assertSucceeds(setDoc(doc(ctx(ADMIN), 'catalog/meta'), { complete: true }));
});

test('sauvegarde admin : tracés, propositions et vues lisibles, messages privés non', async () => {
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, 'circuitDrawings/rider__x'), { uid: 'rider', visibility: 'private' });
    await setDoc(doc(db, 'chronoProposals/cp1'), { from: 'Rik', to: 'Mo' });
    await setDoc(doc(db, 'postViews/v1'), { owner: 'Rik', viewer: 'Mo' });
    await setDoc(doc(db, 'profileViews/v1'), { owner: 'Rik', viewer: 'Mo' });
  });
  const a = ctx(ADMIN);
  for (const n of ['circuitDrawings', 'chronoProposals', 'postViews', 'profileViews']) await assertSucceeds(getDocs(collection(a, n)));
  await assertFails(getDocs(collection(a, 'directMessages')));
  await assertFails(getDocs(collection(ctx('other'), 'circuitDrawings')));
});

test('liste d\'attente : la demande porte sa date (ordre d\'attente), le Team Leader la met en attente', async () => {
  await assertSucceeds(setDoc(doc(ctx('other'), 'eventJoinRequests/e1_Oto'), { eventId: 'e1', teamId: 't1', circuit: 'Mugello', from: 'Oto', status: 'pending', createdAt: 123 }));
  await assertSucceeds(updateDoc(doc(ctx('lead'), 'eventJoinRequests/e1_Oto'), { status: 'waiting' }));
  await assertFails(updateDoc(doc(ctx('lead'), 'eventJoinRequests/e1_Oto'), { createdAt: 1 }));
});

test('liste importée : le Team Leader garde les groupes en empreintes, l\'inscrit pose ensuite son groupe (2 écritures)', async () => {
  await assertSucceeds(updateDoc(doc(ctx('lead'), 'events/e1'), { importedGroups: { kabc: 'B' } }));
  await assertFails(updateDoc(doc(ctx('other'), 'events/e1'), { importedGroups: { kabc: 'A' } }));
  await env.withSecurityRulesDisabled(async (c) => { await updateDoc(doc(c.firestore(), 'events/e1'), { eventVisibility: 'ouvert' }); });
  await assertFails(updateDoc(doc(ctx('rider'), 'events/e1'), { riders: ['Mo', 'Rik'], 'riderGroups.Rik': { '2026-12-01': { am: 'B', pm: 'B' } } }));
  await assertSucceeds(updateDoc(doc(ctx('rider'), 'events/e1'), { riders: ['Mo', 'Rik'] }));
  await assertSucceeds(updateDoc(doc(ctx('rider'), 'events/e1'), { 'riderGroups.Rik': { '2026-12-01': { am: 'B', pm: 'B' } } }));
  await assertFails(updateDoc(doc(ctx('rider'), 'events/e1'), { 'riderGroups.Mo': { '2026-12-01': { am: 'A', pm: 'A' } } }));
});
