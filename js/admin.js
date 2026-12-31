// דף הניהול: אישור מתמחים, עריכת תוכן, העלאת מסמכים, ייבוא וגיבוי.
import * as FB from './fb.js';
import { FIREBASE_CONFIG } from './config.js';
import { stripPublic, esc, newId, TINTS, KINDS, pendingUpdates, applyContentUpdate } from './shared.js';
import { mdHtml, parseMdFile } from './md.js';

const app = document.getElementById('app');
const $ = id => document.getElementById(id);
let M = null;           // firebase modules
let W = null;           // working copy of the full content
let TX = {};            // document text for search
let dirty = false, txDirty = false;
const TAB_KEYS = ['users', 'feedback', 'content', 'questions', 'import', 'advanced'];
const hashTab = () => { const h = decodeURIComponent(location.hash.slice(1)); return TAB_KEYS.includes(h) ? h : null; };
let tab = hashTab() || 'users';   // the open tab is kept in the address (#users etc.) so a refresh stays put
let firstRun = false;
let UPD = [];           // content updates that ship with the site

const TINT_NAMES = { sun: 'צהוב', sky: 'תכלת', green: 'ירוק', peach: 'אפרסק', mint: 'מנטה', indigo: 'סגלגל' };

function loadScript(src) {
  return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });
}
function msg(html) { app.innerHTML = `<section class="panel gate">${html}</section>`; }
function setDirty(v = true) {
  dirty = v;
  $('saveBar').hidden = !(tab === 'content' || tab === 'questions' || tab === 'advanced');
  $('saveBtn').disabled = !dirty;
  $('dirty').textContent = dirty ? 'יש שינויים שלא נשמרו' : 'הכול שמור';
}
addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

/* ---------- boot ---------- */
async function boot() {
  if (!FB.enabled) return msg('<h2>דף הניהול</h2><p>Firebase עדיין לא הוגדר. ראי את המדריך SETUP.md במאגר.</p><a class="btn" href="./">חזרה לאתר</a>');
  M = await FB.fb();
  FB.onUser(async u => {
    if (!u) {
      msg('<h2>דף הניהול</h2><p class="muted">כניסה עם חשבון המנהלת.</p><button class="btn" id="in" type="button">כניסה עם Google</button><a class="ghost" href="./">חזרה לאתר</a>');
      $('in').onclick = () => FB.signIn().catch(e => alert('הכניסה לא הצליחה: ' + (e.code || e.message)));
      return;
    }
    const role = await FB.accessOf(u).catch(() => 'pending');
    if (role !== 'admin') return msg(`<h2>אין הרשאת ניהול</h2><p>החשבון <b dir="ltr">${esc(u.email)}</b> אינו מוגדר כמנהל.</p><a class="btn" href="./">חזרה לאתר</a>`);
    try {
      W = await FB.loadFull();
      TX = (await FB.loadText()) || {};
    } catch (e) { W = null; }
    if (W) FB.refreshPublic(JSON.parse(JSON.stringify(W))).catch(() => {});
    try { UPD = await (await fetch('content/updates/updates.json', { cache: 'no-cache' })).json(); } catch (e) { UPD = []; }
    if (!W) {
      // first run: start from the public demo content so the structure is there
      W = await (await fetch('content/public.json', { cache: 'no-cache' })).json();
      delete W.isPublic; delete W.pv;
      firstRun = true;
      if (!hashTab()) tab = 'import';   // only on a fresh visit; a refresh keeps the tab you were on
    }
    render();
  });
}

function render() {
  const T = { users: 'מתמחים', feedback: 'הודעות', content: 'תוכן', questions: 'שאלות יומיות', import: 'ייבוא וגיבוי', advanced: 'עריכה מתקדמת' };
  app.innerHTML = `<div class="top"><a class="back" href="./">לאתר</a><h1 class="small">ניהול מרכז הידע</h1></div>
   <nav class="tabs">${Object.entries(T).map(([k, v]) => `<button class="tab ${tab === k ? 'on' : ''}" data-t="${k}" type="button">${v}</button>`).join('')}</nav>
   ${firstRun && tab !== 'import' ? '<p class="muted">התוכן המלא עוד לא נשמר במסד הנתונים. אפשר לייבא אותו בלשונית "ייבוא וגיבוי".</p>' : ''}
   <div id="updBox"></div>
   <div id="pane" class="sec"></div>`;
  app.querySelectorAll('.tab').forEach(b => b.onclick = () => { tab = b.dataset.t; history.replaceState(null, '', '#' + tab); render(); });
  ({ users: paneUsers, feedback: paneFeedback, content: paneContent, questions: paneQuestions, import: paneImport, advanced: paneAdvanced }[tab])();
  setDirty(dirty);
  renderUpdates();
  if (tab !== 'feedback') FB.listFeedback().then(countFeedback).catch(() => {});
}

/* ---------- content updates that ship with the site: one tap adds them to the saved content ---------- */
function renderUpdates(done) {
  const box = $('updBox'), list = firstRun ? [] : pendingUpdates(W, UPD);
  if (done) { box.innerHTML = `<p class="note">${esc(done)}</p>`; return; }
  if (!list.length) { box.innerHTML = ''; return; }
  box.innerHTML = `<section class="card2"><h2>עדכון תוכן מוכן</h2>${list.map(u => `<p>${esc(u.t)}</p>`).join('')}
    <p class="muted">העדכון מוסיף רק את הפריטים האלה, ושאר התוכן לא משתנה.</p>
    <button class="btn" id="updGo" type="button">הוספה לאתר</button><span class="prog" id="updProg"></span></section>`;
  $('updGo').onclick = async () => {
    const b = $('updGo'), prev = W;
    if (dirty) { $('updProg').textContent = 'יש שינויים שלא נשמרו. שמרי אותם קודם.'; return; }
    b.disabled = true; $('updProg').textContent = 'שומר…';
    try {
      const next = JSON.parse(JSON.stringify(W)); list.forEach(u => applyContentUpdate(next, u));
      W = next; await save(); render(); renderUpdates('העדכון נוסף לאתר.');
    } catch (e) { W = prev; b.disabled = false; $('updProg').textContent = 'העדכון לא נוסף: ' + (e.code || e.message); }
  };
}

/* ---------- users ---------- */
async function paneUsers() {
  const p = $('pane');
  p.innerHTML = '<div class="spin"></div>';
  const { collection, getDocs, doc, setDoc, deleteDoc, serverTimestamp } = M.fsM;
  const [rq, al, ad] = await Promise.all(['requests', 'allowed', 'admins'].map(c => getDocs(collection(M.db, c))));
  const reqs = rq.docs.map(d => ({ id: d.id, ...d.data() }));
  const allowed = al.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => a.id.localeCompare(b.id));
  const admins = ad.docs.map(d => d.id);
  const pending = reqs.filter(r => !allowed.some(a => a.id === FB.emailKey(r.email)) && !admins.includes(FB.emailKey(r.email)));
  p.innerHTML = `
   <section class="card2"><h2>ממתינים לאישור (${pending.length})</h2>
    ${pending.length ? pending.map(r => `<div class="ur"><span><b>${esc(r.name || '')}</b><br><span class="em">${esc(r.email)}</span></span>
      <span class="bar2"><button class="sm pri" data-ok="${esc(r.id)}" type="button">אישור</button><button class="sm dan" data-no="${esc(r.id)}" type="button">דחייה</button></span></div>`).join('') : '<p class="muted">אין בקשות חדשות.</p>'}
   </section>
   <section class="card2"><h2>הוספת מתמחה לפי מייל</h2>
    <p class="muted">אפשר לאשר מראש, עוד לפני שהמתמחה נכנס/ת בפעם הראשונה. יש להזין את כתובת חשבון ה-Google.</p>
    <form class="bar2" id="addF"><input class="field" id="addE" type="email" dir="ltr" placeholder="name@gmail.com" required style="flex:1 1 220px"><input class="field" id="addN" placeholder="שם (לא חובה)" style="flex:1 1 140px"><button class="btn" type="submit">הוספה</button></form>
   </section>
   <section class="card2"><h2>מתמחים מאושרים (${allowed.length})</h2>
    ${allowed.length ? allowed.map(a => `<div class="ur"><span>${a.name ? `<b>${esc(a.name)}</b><br>` : ''}<span class="em">${esc(a.id)}</span></span><button class="sm dan" data-rm="${esc(a.id)}" type="button">הסרת גישה</button></div>`).join('') : '<p class="muted">עדיין אין מתמחים מאושרים.</p>'}
   </section>
   <section class="card2"><h2>מנהלים</h2>
    ${admins.map(a => `<div class="ur"><span class="em">${esc(a)}</span></div>`).join('')}
    <form class="bar2" id="admF"><input class="field" id="admE" type="email" dir="ltr" placeholder="מייל של מנהל/ת נוסף/ת" required style="flex:1 1 220px"><button class="sm" type="submit">הוספת מנהל/ת</button></form>
    <p class="muted">מנהלים רואים את כל התוכן ויכולים לאשר מתמחים ולערוך. הסרת מנהל נעשית במסוף Firebase.</p>
   </section>`;
  const approve = async (email, name) => {
    await setDoc(doc(M.db, 'allowed', FB.emailKey(email)), { name: name || '', at: serverTimestamp() });
  };
  p.querySelectorAll('[data-ok]').forEach(b => b.onclick = async () => {
    const r = reqs.find(x => x.id === b.dataset.ok); b.disabled = true;
    await approve(r.email, r.name); await deleteDoc(doc(M.db, 'requests', r.id)); paneUsers();
  });
  p.querySelectorAll('[data-no]').forEach(b => b.onclick = async () => {
    if (!confirm('לדחות את הבקשה?')) return; await deleteDoc(doc(M.db, 'requests', b.dataset.no)); paneUsers();
  });
  p.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => {
    if (!confirm('להסיר את הגישה של ' + b.dataset.rm + '?')) return; await deleteDoc(doc(M.db, 'allowed', b.dataset.rm)); paneUsers();
  });
  $('addF').onsubmit = async e => { e.preventDefault(); await approve($('addE').value, $('addN').value.trim()); paneUsers(); };
  $('admF').onsubmit = async e => {
    e.preventDefault(); const em = FB.emailKey($('admE').value);
    if (!confirm('להפוך את ' + em + ' למנהל/ת? מנהלים יכולים לערוך הכול.')) return;
    await setDoc(doc(M.db, 'admins', em), { at: serverTimestamp() }); paneUsers();
  };
}

/* ---------- messages from residents ("יש לי משהו להוסיף") ---------- */
const FBKIND = { idea: 'רעיון או תוספת', error: 'טעות בתוכן', bug: 'תקלה' };
function countFeedback(list) {
  const n = list.filter(x => !x.done).length, b = app.querySelector('.tab[data-t=feedback]');
  if (b) b.textContent = 'הודעות' + (n ? ` (${n})` : '');
}
async function paneFeedback() {
  const p = $('pane');
  p.innerHTML = '<div class="spin"></div>';
  let list;
  try { list = await FB.listFeedback(); } catch (e) {
    if (tab !== 'feedback') return;
    if (e.code !== 'permission-denied') { p.innerHTML = `<p class="err">לא הצלחתי לטעון את ההודעות (${esc(e.code || e.message)}). נסי לרענן.</p>`; return; }
    p.innerHTML = `<section class="card2"><h2>הגדרה חד־פעמית</h2>
      <p>כדי שמתמחים יוכלו לשלוח הודעות, צריך לעדכן פעם אחת את כללי האבטחה ב-Firebase:</p>
      <ol style="margin:0;padding-inline-start:22px;display:flex;flex-direction:column;gap:6px"><li>ללחוץ כאן על "העתקת הכללים".</li><li>לפתוח את מסך הכללים ב-Firebase.</li><li>למחוק את כל מה שכתוב שם, להדביק, וללחוץ Publish.</li><li>לחזור לכאן אחרי כדקה וללחוץ "בדיקה".</li></ol>
      <div class="bar2"><button class="btn" id="rlCopy" type="button">העתקת הכללים</button><a class="ghost" target="_blank" rel="noopener" href="https://console.firebase.google.com/project/${esc(FIREBASE_CONFIG.projectId)}/firestore/rules">פתיחת Firebase</a><button class="ghost" id="rlChk" type="button">בדיקה</button></div><span class="prog" id="rlMsg"></span></section>`;
    let rules = ''; fetch('firestore.rules', { cache: 'no-cache' }).then(r => r.ok ? r.text() : '').then(t => { rules = t; });
    $('rlCopy').onclick = async () => {
      try { if (!rules) throw 0; await navigator.clipboard.writeText(rules); $('rlMsg').textContent = 'הכללים הועתקו.'; }
      catch (x) { $('rlMsg').textContent = 'ההעתקה לא הצליחה. נסי שוב בעוד רגע.'; }
    };
    $('rlChk').onclick = paneFeedback;
    return;
  }
  if (tab !== 'feedback') return;
  countFeedback(list);
  const { doc, updateDoc, deleteDoc } = M.fsM;
  const when = x => x.at ? new Date(x.at.seconds * 1000).toLocaleString('he-IL', { dateStyle: 'medium', timeStyle: 'short' }) : '';
  const row = x => `<div class="ur"><div style="flex:1 1 240px;min-width:0"><b>${esc(FBKIND[x.kind] || '')}</b> <span class="muted">${esc(when(x))}</span>
     <p style="margin:4px 0;white-space:pre-wrap;overflow-wrap:anywhere">${esc(x.text)}</p>
     <span class="muted">${x.email ? `${esc(x.name || '')} <a dir="ltr" href="mailto:${encodeURIComponent(x.email)}">${esc(x.email)}</a>` : 'נשלח בלי שם'}</span></div>
     <span class="bar2"><button class="sm ${x.done ? '' : 'pri'}" data-done="${esc(x.id)}" type="button">${x.done ? 'החזרה לחדשות' : 'טופל'}</button><button class="sm dan" data-fdel="${esc(x.id)}" type="button">מחיקה</button></span></div>`;
  const fresh = list.filter(x => !x.done), old = list.filter(x => x.done);
  p.innerHTML = `<section class="card2"><h2>הכרטיס במסך הבית</h2>
     <p>${W.feedback ? 'הכרטיס "יש לך משהו להוסיף?" מוצג למתמחים מחוברים.' : 'הכול מוכן, והכרטיס "יש לך משהו להוסיף?" עוד לא מוצג למתמחים.'}</p>
     <div class="bar2"><button class="${W.feedback ? 'ghost' : 'btn'}" id="fbTog" type="button">${W.feedback ? 'הסתרת הכרטיס' : 'הצגת הכרטיס למתמחים'}</button><span class="prog" id="fbMsg"></span></div></section>
   <section class="card2"><h2>הודעות חדשות (${fresh.length})</h2>${fresh.map(row).join('') || '<p class="muted">אין הודעות חדשות.</p>'}</section>
   ${old.length ? `<details class="ed"><summary>הודעות שטופלו (${old.length})</summary><div class="in">${old.map(row).join('')}</div></details>` : ''}`;
  $('fbTog').onclick = async () => {
    if (firstRun) { $('fbMsg').textContent = 'קודם צריך לייבא את התוכן המלא.'; return; }
    if (dirty) { $('fbMsg').textContent = 'יש שינויים שלא נשמרו. שמרי אותם קודם.'; return; }
    const was = W.feedback; $('fbTog').disabled = true; $('fbMsg').textContent = 'שומר…';
    try { if (was) delete W.feedback; else W.feedback = true; await save(); paneFeedback(); }
    catch (e) { if (was) W.feedback = was; else delete W.feedback; $('fbTog').disabled = false; $('fbMsg').textContent = 'השמירה נכשלה: ' + (e.code || e.message); }
  };
  const act = (b, f) => { b.disabled = true; f().then(paneFeedback).catch(e => { b.disabled = false; alert('הפעולה לא הצליחה: ' + (e.code || e.message)); }); };
  p.querySelectorAll('[data-done]').forEach(b => b.onclick = () => act(b, () => updateDoc(doc(M.db, 'feedback', b.dataset.done), { done: !list.find(x => x.id === b.dataset.done).done })));
  p.querySelectorAll('[data-fdel]').forEach(b => b.onclick = () => { if (confirm('למחוק את ההודעה?')) act(b, () => deleteDoc(doc(M.db, 'feedback', b.dataset.fdel))); });
}

/* ---------- content editor ---------- */
const openEd = new Set();
const det = (key, title, inner) => `<details class="ed" data-ed="${key}" ${openEd.has(key) ? 'open' : ''}><summary>${title}</summary><div class="in">${inner}</div></details>`;
const inp = (path, label, val, extra = '') => `<label class="fl">${label}<input data-p="${path}" value="${esc(val ?? '')}" ${extra}></label>`;

// path helpers: "areas.0.secs.1.items.2.t"
function getAt(path) { return path.split('.').reduce((o, k) => o?.[k], W); }
function setAt(path, v) { const ks = path.split('.'), last = ks.pop(); const o = ks.reduce((o, k) => o[k], W); o[last] = v; }

function itemEd(it, path, arr) {
  const kindSel = `<label class="fl">סוג<select data-kind="${path}">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}" ${it.k === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>`;
  let fields = '';
  if (it.k === 'l') fields = it.ref ? `<p class="muted">אותו קישור כמו <span dir="ltr">${esc(it.ref)}</span>. את הכתובת עורכים שם.</p>` : inp(path + '.u', 'כתובת הקישור', it.u, 'dir="ltr" type="url"');
  if (it.k === 'n') fields = inp(path + '.num', 'מספר', it.num, 'dir="ltr"') + `<label class="fl">שורות הסבר (שורה לכל פרט)<textarea data-lines="${path}" rows="2">${esc((it.lines || []).join('\n'))}</textarea></label>`;
  if (it.k === 'c') fields = `<div class="grid2">${inp(path + '.tel', 'טלפון לחיוג (לא חובה)', it.tel, 'dir="ltr"')}${inp(path + '.telTxt', 'הטלפון כפי שיוצג', it.telTxt, 'dir="ltr"')}</div>
     <label class="chk"><input type="checkbox" data-b="${path}.privTel" ${it.privTel ? 'checked' : ''}>להסתיר את הטלפון במצב הדגמה</label>
     ${inp(path + '.doc', 'קישור למסמך באתר: מזהה המסמך (לא חובה)', it.doc, 'dir="ltr"')}
     ${inp(path + '.to', 'לחיצה על הטקסט פותחת דף באתר: מזהה הדף (לא חובה)', it.to, 'dir="ltr"')}`;
  if (it.k === 'p') fields = `<label class="fl">דף<select data-p="${path}.pg"><option value="read" ${it.pg === 'read' ? 'selected' : ''}>רשימת קריאה מומלצת</option></select></label>`;
  const textEd = `${inp(path + '.sub', 'תת-כותרת (לא חובה)', it.sub)}
     <label class="fl">טקסט המסמך, מוצג בעיצוב האתר${it.k === 'f' ? ' (אם ריק, מוצגים העמודים הסרוקים)' : ''}<textarea class="mdta" data-p="${path}.md" rows="${it.md ? 14 : 3}" dir="rtl">${esc(it.md || '')}</textarea></label>
     <details class="mdhelp"><summary>איך כותבים: כותרות, הדגשות, רשימות</summary><p class="muted"><b># כותרת</b> פס תכלת · <b>## כותרת</b> פס ירוק · <b>### כותרת</b> כותרת קטנה · <b>#+ כותרת</b> חלק שנפתח בלחיצה · <b>- טקסט</b> תבליט (שני רווחים לפני המקף: תת-תבליט) · <b>1. טקסט</b> מספור · <b>**מודגש**</b> · <b>++קו תחתון++</b> · <b>!!אדום!!</b> · <b>&gt; טקסט</b> מסגרת תכלת · <b>=== כותרת</b> כרטיס הערות נפרד מתחת למסמך. שורה ריקה מפרידה בין פסקאות.</p></details>
     <div class="bar2"><button class="sm" type="button" data-pv="${path}">תצוגה מקדימה</button></div><div class="mdpv" data-pvbox="${path}" hidden></div>`;
  if (it.k === 'r') fields = it.ref ? `<p class="muted">אותו דף כמו <span dir="ltr">${esc(it.ref)}</span>. את הטקסט עורכים שם.</p>` : `<p class="muted">מזהה הדף: <span dir="ltr">${esc(it.id)}</span></p>${textEd}`;
  if (it.k === 'f' && it.ref) fields = `<p class="muted">אותו מסמך כמו <span dir="ltr">${esc(it.ref)}</span>. את התוכן עורכים שם.</p>`;
  else if (it.k === 'f') {
    const n = (it.pages || []).length;
    fields = `${textEd}
     <p class="muted">מזהה המסמך: <span dir="ltr">${esc(it.key || '')}</span> · ${n ? n + ' עמודים' : 'עדיין לא הועלה'}</p>
     ${n ? `<div class="pgs">${it.pages.slice(0, 6).map(x => `<span>${esc(x)}</span>`).join('')}${n > 6 ? '<span>…</span>' : ''}</div>` : ''}
     <label class="fl">${n ? 'החלפת המסמך' : 'העלאת המסמך'} (PDF או תמונות, לפי סדר העמודים)<input type="file" data-up="${path}" multiple></label>
     <p class="muted">אפשר גם לגרור את הקובץ לכאן. קובץ Word: שומרים קודם כ-PDF, או שולחים ל-Claude.</p>
     <span class="prog" data-prog="${path}"></span>`;
  }
  const i = +path.split('.').pop();
  return `<div class="it">
    <div class="grid2">${kindSel}${inp(path + '.t', 'כותרת', it.t)}</div>
    ${fields}
    ${it.k !== 'f' ? `<label class="chk"><input type="checkbox" data-b="${path}.priv" ${it.priv ? 'checked' : ''}>למתמחים מחוברים בלבד (נעול במצב הדגמה)</label>` : '<p class="muted">מסמכים תמיד פתוחים למתמחים מחוברים בלבד.</p>'}
    <div class="bar2"><button class="sm" type="button" data-mv="${path}" data-d="-1" ${i === 0 ? 'disabled' : ''}>למעלה</button><button class="sm" type="button" data-mv="${path}" data-d="1" ${i === arr.length - 1 ? 'disabled' : ''}>למטה</button><button class="sm dan" type="button" data-del="${path}">מחיקה</button></div>
  </div>`;
}
function secEd(s, path, arr, depth) {
  const i = +path.split('.').pop();
  const inner = `
    <div class="grid2">${inp(path + '.t', 'שם הסעיף', s.t)}${depth ? '' : inp(path + '.h', 'כותרת קבוצה מעל הסעיף (לא חובה)', s.h)}</div>
    <label class="chk"><input type="checkbox" data-b="${path}.fold" ${s.fold ? 'checked' : ''}>מקופל (נפתח בלחיצה)</label>
    <label class="fl">הערה מודגשת (לא חובה)<input data-p="${path}.note" value="${esc(s.note || '')}"></label>
    <b>פריטים</b>
    ${(s.items || []).map((it, j) => itemEd(it, path + '.items.' + j, s.items)).join('') || '<p class="muted">אין פריטים.</p>'}
    <button class="sm" type="button" data-addi="${path}">+ הוספת פריט</button>
    ${depth ? '' : `<b>תתי־סעיפים</b>${(s.sub || []).map((x, k) => secEd(x, path + '.sub.' + k, s.sub, 1)).join('')}<button class="sm" type="button" data-adds="${path}.sub">+ הוספת תת־סעיף</button>`}
    <div class="bar2"><button class="sm" type="button" data-mv="${path}" data-d="-1" ${i === 0 ? 'disabled' : ''}>הזזת הסעיף למעלה</button><button class="sm" type="button" data-mv="${path}" data-d="1" ${i === arr.length - 1 ? 'disabled' : ''}>למטה</button><button class="sm dan" type="button" data-del="${path}">מחיקת הסעיף</button></div>`;
  return det(path, esc(s.t || s.h || '(סעיף ללא שם)'), inner);
}
function paneContent() {
  const p = $('pane');
  p.innerHTML = `<p class="muted">כל שינוי נשמר רק אחרי לחיצה על "שמירת התוכן" למטה. המתמחים יראו את השינויים בכניסה הבאה לאתר.</p>
   ${W.areas.map((a, ai) => det('areas.' + ai, esc(a.t), `
     <div class="grid2">${inp(`areas.${ai}.t`, 'שם התחום', a.t)}<label class="fl">צבע<select data-p="areas.${ai}.tint">${TINTS.map(t => `<option value="${t}" ${a.tint === t ? 'selected' : ''}>${TINT_NAMES[t]}</option>`).join('')}</select></label></div>
     ${inp(`areas.${ai}.d`, 'תיאור קצר', a.d)}
     ${a.secs.map((s, si) => secEd(s, `areas.${ai}.secs.${si}`, a.secs, 0)).join('')}
     <button class="sm" type="button" data-adds="areas.${ai}.secs">+ הוספת סעיף</button>
     <div class="bar2"><button class="sm" type="button" data-mv="areas.${ai}" data-d="-1" ${ai === 0 ? 'disabled' : ''}>הזזת התחום למעלה</button><button class="sm" type="button" data-mv="areas.${ai}" data-d="1" ${ai === W.areas.length - 1 ? 'disabled' : ''}>למטה</button><button class="sm dan" type="button" data-del="areas.${ai}">מחיקת התחום</button></div>`)).join('')}
   <button class="sm" type="button" id="addArea">+ הוספת תחום</button>
   <section class="card2"><h2>לחצן מצוקה</h2><div class="grid2">${inp('sos.num', 'המספר כפי שיוצג', W.sos?.num, 'dir="ltr"')}${inp('sos.tel', 'מספר לחיוג (בפורמט בינלאומי)', W.sos?.tel, 'dir="ltr"')}</div></section>
   <section class="card2"><h2>תחנות מסלול ההתמחות (במסך הבית)</h2><label class="fl">תחנה בכל שורה<textarea id="stagesTa" rows="8">${esc((W.stages || []).join('\n'))}</textarea></label></section>`;
  wireEditor(p);
}
function wireEditor(p) {
  p.querySelectorAll('details.ed').forEach(d => d.ontoggle = () => { d.open ? openEd.add(d.dataset.ed) : openEd.delete(d.dataset.ed); });
  p.querySelectorAll('[data-p]').forEach(el => el.oninput = () => { setAt(el.dataset.p, el.value); setDirty(); });
  p.querySelectorAll('[data-b]').forEach(el => el.onchange = () => { setAt(el.dataset.b, el.checked || undefined); setDirty(); });
  p.querySelectorAll('[data-lines]').forEach(el => el.oninput = () => { setAt(el.dataset.lines + '.lines', el.value.split('\n').map(x => x.trim()).filter(Boolean)); setDirty(); });
  p.querySelectorAll('[data-kind]').forEach(el => el.onchange = () => {
    const it = getAt(el.dataset.kind); it.k = el.value;
    if (it.k === 'f' && !it.key) { it.key = it.id; it.pages = []; }
    setDirty(); paneContent();
  });
  p.querySelectorAll('[data-mv]').forEach(b => b.onclick = () => {
    const ks = b.dataset.mv.split('.'), i = +ks.pop(), arr = getAt(ks.join('.')), j = i + +b.dataset.d;
    if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; setDirty(); paneContent();
  });
  p.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
    if (!confirm('למחוק? (אפשר לבטל רק אם לא שומרים)')) return;
    const ks = b.dataset.del.split('.'), i = +ks.pop(); getAt(ks.join('.')).splice(i, 1); setDirty(); paneContent();
  });
  p.querySelectorAll('[data-addi]').forEach(b => b.onclick = () => {
    const s = getAt(b.dataset.addi); (s.items = s.items || []).push({ id: newId('i'), k: 's', t: 'פריט חדש' });
    openEd.add(b.dataset.addi); setDirty(); paneContent();
  });
  p.querySelectorAll('[data-adds]').forEach(b => b.onclick = () => {
    const ks = b.dataset.adds.split('.'), last = ks.pop(), parent = getAt(ks.join('.'));
    (parent[last] = parent[last] || []).push({ id: newId('s'), t: 'סעיף חדש', items: [] });
    openEd.add(b.dataset.adds + '.' + (parent[last].length - 1)); setDirty(); paneContent();
  });
  const aa = $('addArea'); if (aa) aa.onclick = () => {
    W.areas.push({ id: newId('a'), t: 'תחום חדש', d: '', tint: TINTS[W.areas.length % TINTS.length], secs: [] });
    openEd.add('areas.' + (W.areas.length - 1)); setDirty(); paneContent();
  };
  const st = $('stagesTa'); if (st) st.oninput = () => { W.stages = st.value.split('\n').map(x => x.trim()).filter(Boolean); setDirty(); };
  p.querySelectorAll('[data-pv]').forEach(b => b.onclick = () => {
    const box = p.querySelector(`[data-pvbox="${b.dataset.pv}"]`); box.hidden = !box.hidden;
    if (!box.hidden) box.innerHTML = mdHtml(getAt(b.dataset.pv + '.md'), { grid: getAt(b.dataset.pv + '.tv') === 'grid' });
    b.textContent = box.hidden ? 'תצוגה מקדימה' : 'סגירת התצוגה';
  });
  p.querySelectorAll('[data-up]').forEach(el => el.onchange = () => uploadDoc(el.dataset.up, [...el.files], p.querySelector(`[data-prog="${el.dataset.up}"]`)));
}

/* ---------- document upload (PDF pages are turned into images in the browser) ---------- */
async function ensurePdf() {
  if (window.pdfjsLib) return window.pdfjsLib;
  await loadScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  return window.pdfjsLib;
}
async function pdfToJpegs(file, onPage) {
  const lib = await ensurePdf();
  const pdf = await lib.getDocument({ data: await file.arrayBuffer() }).promise;
  const out = [], text = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    onPage(n, pdf.numPages);
    const page = await pdf.getPage(n);
    const v1 = page.getViewport({ scale: 1 }), scale = Math.min(3, 1400 / v1.width);
    const vp = page.getViewport({ scale });
    const cv = document.createElement('canvas'); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
    const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    out.push(await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.82)));
    try { const tc = await page.getTextContent(); text.push(tc.items.map(x => x.str).join(' ')); } catch (e) {}
  }
  return { blobs: out, text: text.join(' ').replace(/\s+/g, ' ').trim() };
}
async function uploadDoc(path, files, prog) {
  if (!files.length) return;
  const say = t => { if (prog) prog.textContent = t; };
  const isPdf = f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name), isImg = f => /^image\/(jpeg|png|webp)$/.test(f.type) || /\.(jpe?g|png|webp)$/i.test(f.name);
  const bad = files.filter(f => !isPdf(f) && !isImg(f));
  if (bad.length) return say(/\.docx?$/i.test(bad[0].name)
    ? `"${bad[0].name}" הוא קובץ Word. שמרי אותו כ-PDF ובחרי שוב, או שלחי אותו ל-Claude.`
    : `"${bad[0].name}" אינו PDF או תמונה (JPG, PNG), ולכן לא הועלה.`);
  const it = getAt(path); it.key = it.key || it.id;
  try {
    let blobs = [], text = '';
    files.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    for (const f of files) {
      if (isPdf(f)) {
        const r = await pdfToJpegs(f, (n, t) => say(`ממיר את ה-PDF לתמונות: עמוד ${n} מתוך ${t}`));
        blobs.push(...r.blobs); text += ' ' + r.text;
      } else blobs.push(f);
    }
    const stamp = Date.now().toString(36), names = [];
    for (let i = 0; i < blobs.length; i++) {
      say(`מעלה עמוד ${i + 1} מתוך ${blobs.length}`);
      const name = `${it.key}-${stamp}-${i + 1}.jpg`;
      await M.stM.uploadBytes(M.stM.ref(M.st, 'docs/' + name), blobs[i], { contentType: blobs[i].type || 'image/jpeg' });
      names.push(name);
    }
    it.pages = names;
    if (text.trim()) { TX[it.key] = text.trim(); txDirty = true; }
    setDirty(); say(`הועלו ${names.length} עמודים. לחצי על "שמירת התוכן" כדי לפרסם.`);
    setTimeout(paneContent, 1200);
  } catch (e) {
    say('ההעלאה נכשלה: ' + storeErr(e));
  }
}

/* ---------- daily questions ---------- */
function paneQuestions() {
  const p = $('pane'), QS = W.questions = W.questions || [];
  p.innerHTML = `<p class="muted">כל יום מוצגת שאלה אחת לפי הסדר, ובסוף הרשימה מתחילים מחדש. התשובה הנכונה מסומנת בעיגול.</p>
   ${QS.map((q, i) => det('q.' + i, (i + 1) + '. ' + esc(q.q), `
     <label class="fl">השאלה<textarea data-p="questions.${i}.q" rows="2">${esc(q.q)}</textarea></label>
     ${[0, 1, 2, 3].map(o => `<div class="bar2"><input type="radio" name="a${i}" data-a="${i}" value="${o}" ${q.a === o ? 'checked' : ''} aria-label="תשובה נכונה"><input class="field" style="flex:1" data-p="questions.${i}.o.${o}" value="${esc(q.o[o] || '')}" placeholder="תשובה ${o + 1}"></div>`).join('')}
     <label class="fl">הסבר שמוצג אחרי המענה<textarea data-p="questions.${i}.e" rows="3">${esc(q.e)}</textarea></label>
     <div class="bar2"><button class="sm" type="button" data-mv="questions.${i}" data-d="-1">למעלה</button><button class="sm" type="button" data-mv="questions.${i}" data-d="1">למטה</button><button class="sm dan" type="button" data-del="questions.${i}">מחיקה</button></div>`)).join('')}
   <button class="sm" type="button" id="addQ">+ הוספת שאלה</button>
   <section class="card2"><h2>הוספת שאלות בבת אחת</h2>
    <p class="muted">השאלות מתווספות לסוף הרשימה, ושאלות שכבר קיימות לא יוכפלו. אחר כך לוחצים על "שמירת התוכן".</p>
    <div class="bar2"><button class="sm" type="button" id="addPack">הוספת 50 שאלות הסינופסיס</button></div>
    <label class="fl">או מקובץ שאלות (JSON)<input type="file" id="qFile"></label>
    <span class="prog" id="qProg"></span>
   </section>`;
  p.querySelectorAll('details.ed').forEach(d => d.ontoggle = () => { d.open ? openEd.add(d.dataset.ed) : openEd.delete(d.dataset.ed); });
  p.querySelectorAll('[data-p]').forEach(el => el.oninput = () => { setAt(el.dataset.p, el.value); setDirty(); });
  p.querySelectorAll('[data-a]').forEach(el => el.onchange = () => { QS[+el.dataset.a].a = +el.value; setDirty(); });
  p.querySelectorAll('[data-mv]').forEach(b => b.onclick = () => { const i = +b.dataset.mv.split('.')[1], j = i + +b.dataset.d; if (j < 0 || j >= QS.length) return; [QS[i], QS[j]] = [QS[j], QS[i]]; setDirty(); paneQuestions(); });
  p.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { if (!confirm('למחוק את השאלה?')) return; QS.splice(+b.dataset.del.split('.')[1], 1); setDirty(); paneQuestions(); });
  const addMany = list => {
    if (!Array.isArray(list)) list = list && list.questions;
    if (!Array.isArray(list)) throw new Error('הקובץ אינו רשימת שאלות');
    const have = new Set(QS.map(q => q.q.trim()));
    const ok = list.filter(q => q && q.q && Array.isArray(q.o) && q.o.length >= 2 && Number.isInteger(q.a) && !have.has(q.q.trim()));
    if (!ok.length) return $('qProg').textContent = 'אין שאלות חדשות להוספה (כולן כבר קיימות).';
    QS.push(...ok.map(q => ({ q: q.q, o: q.o, a: q.a, e: q.e || '' })));
    setDirty(); paneQuestions();
    $('qProg').textContent = `נוספו ${ok.length} שאלות. לחצי על "שמירת התוכן" כדי לפרסם.`;
  };
  $('addPack').onclick = async () => {
    try { addMany(await (await fetch('content/questions-synopsis.json', { cache: 'no-cache' })).json()); }
    catch (e) { $('qProg').textContent = 'ההוספה נכשלה: ' + e.message; }
  };
  $('qFile').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { addMany(JSON.parse(await f.text())); } catch (er) { $('qProg').textContent = 'ההוספה נכשלה: ' + er.message; }
  };
  $('addQ').onclick = () => { QS.push({ q: 'שאלה חדשה', o: ['', '', '', ''], a: 0, e: '' }); openEd.add('q.' + (QS.length - 1)); setDirty(); paneQuestions(); };
}

/* ---------- import / backup ---------- */
function download(name, text) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.click();
}
function paneImport() {
  const p = $('pane');
  p.innerHTML = `
   <section class="card2"><h2>ייבוא חבילה מ-Claude</h2>
    <p>כאן מעלים קובץ zip שקיבלת מ-Claude: חבילת תוכן, חבילת מסמכים או חבילת עדכון.</p>
    <p class="muted">חבילה שכוללת תוכן מחליפה את כל התוכן הקיים. חבילת עדכון וקבצי MD מעדכנים רק את המסמכים שבהם ולא נוגעים בשאר. ההעלאה יכולה לקחת כמה דקות, אל תסגרי את הדף עד שמופיעה הודעת סיום.</p>
    <label class="fl">בחירת קובץ zip (או גרירה לכאן)<input type="file" id="zipIn"></label>
    <label class="fl">אם המחשב פתח את ה-zip לתיקייה: בחירת התיקייה<input type="file" id="dirIn" webkitdirectory multiple></label>
    <span class="prog" id="zipProg"></span>
   </section>
   <section class="card2"><h2>גיבוי</h2>
    <p class="muted">הורדת עותק של כל התוכן כקובץ. כדאי לשמור גיבוי לפני שינויים גדולים. אפשר גם לשלוח את הקובץ ל-Claude כדי שיערוך אותו.</p>
    <div class="bar2"><button class="sm" id="exp" type="button">הורדת גיבוי של התוכן</button><button class="sm" id="expT" type="button">הורדת טקסט המסמכים</button></div>
   </section>
   <section class="card2"><h2>טעינת קובץ תוכן</h2>
    <p class="muted">טעינת קובץ תוכן (content.json) שקיבלת מ-Claude או מגיבוי. הקובץ מחליף את כל התוכן, והמסמכים שכבר הועלו נשארים.</p>
    <input type="file" id="jsonIn"><span class="prog" id="jsonProg"></span>
   </section>`;
  $('exp').onclick = () => download('content.json', JSON.stringify(W, null, 1));
  $('expT').onclick = () => download('text.json', JSON.stringify(TX, null, 1));
  $('jsonIn').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const c = JSON.parse(await f.text());
      if (!Array.isArray(c.areas)) throw new Error('הקובץ אינו קובץ תוכן של האתר');
      if (!confirm('להחליף את כל התוכן בתוכן מהקובץ ולשמור?')) return;
      W = c; delete W.isPublic; delete W.pv; await save(); $('jsonProg').textContent = 'התוכן נטען ונשמר.';
    } catch (er) { $('jsonProg').textContent = 'הטעינה נכשלה: ' + er.message; }
  };
  $('zipIn').onchange = async e => { const f = e.target.files[0]; if (f) await importPack([f]); e.target.value = ''; };
  $('dirIn').onchange = async e => { const fs = [...e.target.files]; if (fs.length) await importPack(fs); e.target.value = ''; };
}
// Dragging files onto a picker works like choosing them.
for (const ev of ['dragover', 'drop']) document.addEventListener(ev, e => {
  if (!e.dataTransfer || ![...e.dataTransfer.types].includes('Files')) return;
  e.preventDefault();                       // never let the browser leave the page to open the file
  if (ev !== 'drop' || !e.dataTransfer.files.length) return;
  const box = e.target.closest && e.target.closest('.it,.card2'), inp = box && box.querySelector('input[type=file]:not([webkitdirectory])');
  if (inp) { inp.files = e.dataTransfer.files; inp.dispatchEvent(new Event('change')); }
});
const findSec = (a, names) => names.reduce((s, n) => s && (s.secs || s.sub || []).find(x => (x.t || '').trim() === n.trim()), a);
// update.json: { items: [{ id?, area, sec: [titles], t, key, pages, text }] }. Replaces an item by id, or adds it to its section.
function applyUpdate(u) {
  for (const x of u.items) {
    let it = null;
    const walk = s => { (s.items || []).forEach(i => { if (x.id && i.id === x.id) it = i; }); (s.sub || []).forEach(walk); };
    W.areas.forEach(a => a.secs.forEach(walk));
    if (!it) {
      const a = W.areas.find(v => v.id === x.area); if (!a) throw new Error('התחום של "' + x.t + '" לא נמצא');
      let s = findSec(a, x.sec || []);
      if (!s || s === a) { s = { id: newId('s'), t: (x.sec || []).at(-1) || '', items: [] }; a.secs.push(s); }
      it = { id: x.id || newId('i') }; (s.items = s.items || []).push(it);
    }
    Object.assign(it, { k: 'f', t: x.t, key: x.key, pages: x.pages }); delete it.locked;
    if (x.text) { TX[x.key] = x.text; txDirty = true; }
  }
}
// Text documents: every "key.md" file in the pack updates the document with that key, in every place it appears.
// A new key is added to the area and section written at the top of the file. Scanned pages already uploaded stay.
function applyMd(docs) {
  const done = [], skipped = [];
  for (const d of docs) {
    const hits = [];
    const walk = s => { (s.items || []).forEach(i => { if (i.key === d.key) hits.push(i); }); (s.sub || []).forEach(walk); };
    W.areas.forEach(a => a.secs.forEach(walk));
    if (!hits.length) {
      const a = W.areas.find(v => v.id === d.area);
      if (!a || !d.sec.length || !d.title) { skipped.push(d.key); continue; }
      let s = a, list = a.secs;
      for (const n of d.sec) {
        let x = list.find(y => (y.t || '').trim() === n);
        if (!x) { x = { id: newId('s'), t: n, items: [] }; list.push(x); }
        s = x; list = s.sub = s.sub || [];
      }
      if (!s.sub.length) delete s.sub;
      const it = { id: newId('i'), k: 'f', t: d.title, key: d.key, pages: [] }; (s.items = s.items || []).push(it); hits.push(it);
    }
    hits.forEach(i => { i.k = 'f'; i.md = d.md; i.sub = d.sub; if (d.title) i.t = d.title; delete i.locked; });
    done.push(hits[0].t);
  }
  return { done, skipped };
}
// Explains storage errors. The server's status tells apart causes that share the code storage/unknown.
function storeErr(e) {
  const st = e.status || 0, raw = `${e.code || e.message}${st ? ' ' + st : ''}`;
  if (st === 404) return `אחסון המסמכים (Storage) עוד לא הופעל ב-Firebase. ראי שלב 7 במדריך SETUP. (${raw})`;
  if (st === 412) return `ל-Storage חסרה הרשאה בפרויקט Firebase. (${raw})`;
  if (e.code === 'storage/unauthorized') return `כללי האבטחה של Storage חוסמים את ההעלאה. ראי שלב 7 במדריך SETUP. (${raw})`;
  return raw;
}
async function importPack(files) {
  const say = t => { $('zipProg').textContent = t; };
  try {
    say('פותח את הקובץ…');
    let list;
    if (files.length === 1 && !files[0].webkitRelativePath) {
      if (!/\.zip$/i.test(files[0].name)) throw new Error(`"${files[0].name}" אינו קובץ zip. מסמך בודד (PDF) מעלים בלשונית "תוכן", ליד השם שלו`);
      if (!window.JSZip) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js');
      list = Object.values((await window.JSZip.loadAsync(files[0])).files).filter(f => !f.dir);
    } else list = files.map(f => ({ name: f.webkitRelativePath || f.name, async: t => t === 'string' ? f.text() : f }));
    list = list.filter(f => !/(^|\/)(__MACOSX\/|\._)/.test(f.name));   // Mac leftovers
    const find = n => list.find(f => f.name.split('/').pop() === n);
    const cf = find('content.json');
    const content = cf ? JSON.parse(await cf.async('string')) : null;
    const tf = find('text.json'); const text = tf ? JSON.parse(await tf.async('string')) : null;
    const uf = content ? null : find('update.json'), upd = uf ? JSON.parse(await uf.async('string')) : null;
    if (upd && firstRun) throw new Error('קודם מייבאים את "חבילת תוכן מלאה", ורק אחריה חבילות עדכון');
    if (dirty && (content || upd)) throw new Error('יש שינויים שלא נשמרו. שמרי אותם קודם בלשונית "תוכן"');
    // updates.json: the same format as content/updates/updates.json, for content that must not be in the public repository
    const pf = content ? null : find('updates.json'), pack = pf ? JSON.parse(await pf.async('string')) : null, todo = pack ? pendingUpdates(W, pack) : [];
    if (pack && firstRun) throw new Error('קודם מייבאים את "חבילת תוכן מלאה", ורק אחריה חבילות עדכון');
    if (pack && dirty) throw new Error('יש שינויים שלא נשמרו. שמרי אותם קודם בלשונית "תוכן"');
    if (pack && !todo.length) return say('החבילה הזו כבר נוספה לאתר.');
    const imgs = list.filter(f => /(^|\/)docs\/[^/]+\.(jpe?g|png)$/i.test(f.name));
    const mds = [];
    for (const f of list.filter(f => /\.md$/i.test(f.name) && !/^readme\.md$/i.test(f.name.split('/').pop()))) mds.push({ key: f.name.split('/').pop().replace(/\.md$/i, ''), ...parseMdFile(await f.async('string')) });
    if (mds.length && firstRun && !content) throw new Error('קודם מייבאים את "חבילת תוכן מלאה", ורק אחריה חבילות עדכון');
    if (mds.length && dirty) throw new Error('יש שינויים שלא נשמרו. שמרי אותם קודם בלשונית "תוכן"');
    if (!content && !imgs.length && !mds.length && !pack) throw new Error('לא נמצאו בקובץ תוכן או מסמכים');
    const ask = pack ? `הוספה לאתר: ${todo.map(u => u.t).join(' · ')}${imgs.length ? ` (עם ${imgs.length} עמודים סרוקים)` : ''}. להמשיך?` : mds.length && !content && !upd ? `עדכון הטקסט של ${mds.length} מסמכים${imgs.length ? ` ו-${imgs.length} עמודים סרוקים` : ''}. שאר התוכן לא ישתנה. להמשיך?` : upd ? `עדכון של ${upd.items.length} מסמכים: ${upd.items.map(x => x.t).join(', ')}. להעלות?` : content ? `בחבילה ${imgs.length} עמודי מסמכים ותוכן מלא. להעלות ולהחליף את כל התוכן?` : `בחבילה ${imgs.length} עמודי מסמכים (בלי שינוי בתוכן). להעלות?`;
    if (!confirm(ask)) return say('בוטל.');
    let n = 0, imgErr = null;
    const queue = [...imgs];
    const worker = async () => {
      while (queue.length) {
        const f = queue.shift(), name = f.name.split('/').pop();
        const blob = await f.async('blob');
        try { await M.stM.uploadBytes(M.stM.ref(M.st, 'docs/' + name), blob, { contentType: /png$/i.test(name) ? 'image/png' : 'image/jpeg' }); }
        catch (e) { if (!pack) throw e; imgErr = imgErr || e; queue.length = 0; return; }   // an update pack still adds its text
        say(`מעלה מסמכים: ${++n} מתוך ${imgs.length}`);
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    if (pack) {
      const prev = W, next = JSON.parse(JSON.stringify(W));
      todo.forEach(u => applyContentUpdate(next, u));
      if (imgErr) {
        const names = new Set(imgs.map(f => f.name.split('/').pop()));
        const walk = s => { (s.items || []).forEach(i => { if ((i.pages || []).some(x => names.has(x))) i.pages = []; }); (s.sub || []).forEach(walk); };
        next.areas.forEach(a => a.secs.forEach(walk));
      }
      W = next; say('שומר את התוכן…');
      try { await save(); } catch (e) { W = prev; throw e; }
      render();
      return say(imgErr ? `התוכן נוסף לאתר, אבל הסריקות של המסמכים המקוריים לא הועלו: ${storeErr(imgErr)}` : 'התוכן נוסף לאתר.');
    }
    if (content) { W = content; delete W.isPublic; delete W.pv; }
    if (text) { TX = { ...TX, ...text }; txDirty = true; }
    if (upd) applyUpdate(upd);
    const res = mds.length ? applyMd(mds) : null;
    if (content || text || upd || res) { say('שומר את התוכן…'); await save(); }
    const bits = [];
    if (imgs.length) bits.push(`${imgs.length} עמודים הועלו`);
    if (res) bits.push(`${res.done.length} מסמכי טקסט עודכנו`);
    if (content) bits.push('התוכן נשמר');
    say(`הייבוא הסתיים: ${bits.join(', ')}.${res && res.skipped.length ? ` לא נמצא מקום למסמכים: ${res.skipped.join(', ')}.` : ''}`);
  } catch (er) { say('הייבוא נכשל: ' + storeErr(er)); }
}

/* ---------- advanced ---------- */
function paneAdvanced() {
  const p = $('pane');
  p.innerHTML = `<p class="muted">עריכה ישירה של כל התוכן (כולל רשימת הקריאה ונהלי החירום) בפורמט JSON. מתאים לשינויים שאין להם מקום בלשוניות האחרות. טעות בתחביר תמנע שמירה, ושום דבר לא יישבר.</p>
   <textarea class="json fl" id="js" spellcheck="false"></textarea><span class="prog" id="jsErr"></span>`;
  const ta = $('js'); ta.value = JSON.stringify(W, null, 1);
  ta.oninput = () => {
    try { const c = JSON.parse(ta.value); if (!Array.isArray(c.areas)) throw new Error('חסר areas'); W = c; $('jsErr').textContent = ''; setDirty(); }
    catch (e) { $('jsErr').textContent = 'שגיאה: ' + e.message; $('saveBtn').disabled = true; }
  };
}

/* ---------- save ---------- */
async function save() {
  const { doc, writeBatch } = M.fsM;
  W.updated = new Date().toISOString();
  const b = writeBatch(M.db);
  b.set(doc(M.db, 'content', 'main'), { json: JSON.stringify(W) });
  b.set(doc(M.db, 'content', 'public'), { json: JSON.stringify(stripPublic(W)) });
  if (txDirty) b.set(doc(M.db, 'content', 'text'), { json: JSON.stringify(TX) });
  await b.commit();
  txDirty = false; firstRun = false; setDirty(false);
}
$('saveBtn').onclick = async () => {
  const btn = $('saveBtn'); btn.disabled = true; $('dirty').textContent = 'שומר…';
  try { await save(); $('dirty').textContent = 'נשמר'; }
  catch (e) { $('dirty').textContent = 'השמירה נכשלה: ' + (e.code || e.message); btn.disabled = false; }
};

boot();
