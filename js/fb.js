// חיבור ל-Firebase: כניסה עם Google, הרשאות, תוכן ומסמכים.
import { FIREBASE_CONFIG } from './config.js';
import { stripPublic, PUBLIC_V } from './shared.js';

const V = '10.12.2';
const BASE = `https://www.gstatic.com/firebasejs/${V}/`;
let mods = null;

export const enabled = !!FIREBASE_CONFIG;
export const emailKey = e => String(e || '').trim().toLowerCase();

export async function fb() {
  if (!enabled) return null;
  if (mods) return mods;
  const [appM, authM, fsM, stM] = await Promise.all([
    import(BASE + 'firebase-app.js'),
    import(BASE + 'firebase-auth.js'),
    import(BASE + 'firebase-firestore.js'),
    import(BASE + 'firebase-storage.js'),
  ]);
  const app = appM.initializeApp(FIREBASE_CONFIG);
  mods = {
    app, authM, fsM, stM,
    auth: authM.getAuth(app),
    db: fsM.getFirestore(app),
    st: stM.getStorage(app),
  };
  return mods;
}

export async function signIn() {
  const m = await fb();
  const p = new m.authM.GoogleAuthProvider();
  p.setCustomParameters({ prompt: 'select_account' });
  try {
    return await m.authM.signInWithPopup(m.auth, p);
  } catch (e) {
    if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') {
      return m.authM.signInWithRedirect(m.auth, p);
    }
    throw e;
  }
}

export async function signOutUser() {
  const m = await fb();
  if (m) await m.authM.signOut(m.auth);
}

export async function onUser(cb) {
  const m = await fb();
  if (!m) return cb(null);
  m.authM.onAuthStateChanged(m.auth, cb);
}

// 'admin' | 'approved' | 'pending'
export async function accessOf(user) {
  const m = await fb();
  const { doc, getDoc } = m.fsM;
  const e = emailKey(user.email);
  const a = await getDoc(doc(m.db, 'admins', e)).catch(() => null);
  if (a && a.exists()) return 'admin';
  const ok = await getDoc(doc(m.db, 'allowed', e)).catch(() => null);
  if (ok && ok.exists()) return 'approved';
  return 'pending';
}

export async function requestAccess(user) {
  const m = await fb();
  const { doc, setDoc, serverTimestamp } = m.fsM;
  await setDoc(doc(m.db, 'requests', user.uid), {
    email: user.email, name: user.displayName || '', at: serverTimestamp(),
  });
}

// הודעה מהכרטיס "יש לך משהו להוסיף?". who: המשתמש, רק אם אישר שיחזרו אליו.
export async function sendFeedback(kind, text, who) {
  const m = await fb();
  const { collection, addDoc, serverTimestamp } = m.fsM;
  await addDoc(collection(m.db, 'feedback'), {
    kind, text, at: serverTimestamp(),
    ...(who ? { email: who.email, ...(who.displayName ? { name: who.displayName.slice(0, 120) } : {}) } : {}),
  });
}
// מנהלת בלבד: כל ההודעות, מהחדשה לישנה
export async function listFeedback() {
  const m = await fb();
  const { collection, getDocs } = m.fsM;
  const s = await getDocs(collection(m.db, 'feedback'));
  return s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.at?.seconds || 0) - (a.at?.seconds || 0));
}

async function readJsonDoc(id) {
  const m = await fb();
  const { doc, getDoc } = m.fsM;
  const s = await getDoc(doc(m.db, 'content', id));
  if (!s.exists()) return null;
  return JSON.parse(s.data().json);
}

export const loadFull = () => readJsonDoc('main');
export const loadText = () => readJsonDoc('text').catch(() => ({}));
export const loadPublicFromDb = () => readJsonDoc('public');
// מנהלת בלבד: אם הגרסה לאורחים נשמרה לפי כללים ישנים, שומרים אותה מחדש מתוך התוכן המלא השמור
export async function refreshPublic(full) {
  const cur = await readJsonDoc('public');
  if (!full || (cur && cur.pv === PUBLIC_V)) return false;
  const m = await fb(), { doc, setDoc } = m.fsM;
  await setDoc(doc(m.db, 'content', 'public'), { json: JSON.stringify(stripPublic(full)) });
  return true;
}

const urlCache = {};
export async function docUrl(name) {
  if (urlCache[name]) return urlCache[name];
  const m = await fb();
  const u = await m.stM.getDownloadURL(m.stM.ref(m.st, 'docs/' + name));
  urlCache[name] = u;
  return u;
}
