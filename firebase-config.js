// Not a secret: Firebase web config is meant to be public. Access control
// lives in Firestore's own security rules (see firestore.rules in this
// repo), not in hiding this file.
var firebaseConfig = {
  apiKey: "AIzaSyAL4aSZAMvVUUYakgxXfHeslcO0h89Vb2k",
  authDomain: "carnetpiste.firebaseapp.com",
  projectId: "carnetpiste",
  storageBucket: "carnetpiste.firebasestorage.app",
  messagingSenderId: "479200716688",
  appId: "1:479200716688:web:24641f978aa1683d15f515"
};
firebase.initializeApp(firebaseConfig);

// Compte admin de Pitbook : l'identifiant de son compte (aléatoire, il ne
// permet ni de se connecter ni de joindre la personne). Le même que dans
// firestore.rules (isAdmin).
var PITBOOK_ADMIN_UID = 'PHBkRpkSSGeDFFb3uSxmeP7XvPc2';

// App Check (Fraud Defense, ex reCAPTCHA Enterprise) : prouve à Firebase
// que les requêtes viennent bien de Pitbook, et pas d'un script qui
// réutiliserait la clé ci-dessus. Clé de site publique, la même que dans
// Firebase › App Check › Apps (fournisseur et clé doivent correspondre :
// l'ancienne clé reCAPTCHA v3 donnait 100 % de jetons invalides).
// Vide = App Check éteint.
var APPCHECK_SITE_KEY = '6LdcvB8uAAAAAKjZPCFGsfPLxscH7h9Yk2Bn-NaQ';
if (APPCHECK_SITE_KEY && firebase.appCheck && /(^|\.)pitbook\.fr$|firebaseapp\.com$/.test(location.hostname)) {
  try { firebase.appCheck().activate(new firebase.appCheck.ReCaptchaEnterpriseProvider(APPCHECK_SITE_KEY), true); } catch (e) {}
}

// Notifications push : clé publique « Web Push » (VAPID) du projet, publique
// elle aussi (Firebase › Paramètres du projet › Cloud Messaging › Certificats
// Web Push). Vide = le bouton « Activer » n'apparaît pas.
var PUSH_VAPID_KEY = 'BFqlMCwWqMdB5oTuDxUGt5PmHicWEpW9ZPZmuykJRJVunMaUn2agsTrXk_nYekl0U8i4ED37GUcX3tW62ux0x5Y';
