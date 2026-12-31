// מרכז הידע למתמחה: האפליקציה הראשית.
import * as FB from './fb.js';
import { stripPublic, esc } from './shared.js';
import { mdHtml, mdPlain } from './md.js';

/* ---------- state ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem('myh:' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('myh:' + k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem('myh:' + k); } catch (e) {} },
};
let C = null;              // content
let TXT = {};              // document text for search (members only)
let mode = 'guest';        // 'guest' | 'member'
let role = '';             // 'admin' | 'approved'
let user = null;
let checks = store.get('checks', {});
let stages = store.get('stages', {});
let track = store.get('track', null) || {
  start: '', example: true, rots: [
    { n: 'מחלקה סגורה', m: 12, done: false }, { n: 'מחלקה פתוחה', m: 6, done: false }, { n: 'מרפאה', m: 12, done: false },
    { n: 'פסיכיאטריה של הילד והמתבגר', m: 6, done: false }, { n: 'נוירולוגיה', m: 6, done: false }, { n: 'מדעי יסוד', m: 6, done: false }, { n: 'אלקטיב', m: 6, done: false }],
};
/* once: a saved plan that still has exactly the old example rotations gets the corrected ones (order, dates and marks stay) */
if (!track.v) {
  const old = 'מדעי יסוד6|מחלקה סגורה12|מחלקה פתוחה6|מרפאה12|נוירולוגיה3|פסיכיאטריה של הילד והמתבגר6'.split('|').sort().join('|');
  if (track.rots.filter(r => !r.br).map(r => r.n + r.m + (r.u || '')).sort().join('|') === old) {
    track.rots.find(r => r.n === 'נוירולוגיה').m = 6; track.rots.push({ n: 'אלקטיב', m: 6, done: false });
  }
  track.v = 2; if (store.get('track', null)) store.set('track', track);
}
let view = { name: 'home' }, stack = [];
/* ---------- icons (Lucide, ISC licence): colour says which station, the icon says what the line is ---------- */
const svg = (p, c) => `<svg class="${c}" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
// one icon per area, by area id; an area without one simply shows none
const AREA_ICON = {"onb": "<path d=\"M2 21a8 8 0 0 1 13.292-6\" /> <circle cx=\"10\" cy=\"8\" r=\"5\" /> <path d=\"M19 16v6\" /> <path d=\"M22 19h-6\" />", "wards": "<rect width=\"8\" height=\"4\" x=\"8\" y=\"2\" rx=\"1\" ry=\"1\" /> <path d=\"M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2\" /> <path d=\"M12 11h4\" /> <path d=\"M12 16h4\" /> <path d=\"M8 11h.01\" /> <path d=\"M8 16h.01\" />", "call": "<path d=\"M12 7v4\" /> <path d=\"M14 21v-3a2 2 0 0 0-4 0v3\" /> <path d=\"M14 9h-4\" /> <path d=\"M18 11h2a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2h2\" /> <path d=\"M18 21V5a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16\" />", "er": "<path d=\"M7 18v-6a5 5 0 1 1 10 0v6\" /> <path d=\"M5 21a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-1a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2z\" /> <path d=\"M21 12h1\" /> <path d=\"M18.5 4.5 18 5\" /> <path d=\"M2 12h1\" /> <path d=\"M12 2v1\" /> <path d=\"m4.929 4.929.707.707\" /> <path d=\"M12 12v6\" />", "stations": "<path d=\"M12 13v8\" /> <path d=\"M12 3v3\" /> <path d=\"M18.172 6a2 2 0 0 1 1.414.586l2.06 2.06a1.207 1.207 0 0 1 0 1.708l-2.06 2.06a2 2 0 0 1-1.414.586H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1z\" />", "links": "<path d=\"M16 12v4\" /> <path d=\"M16 6V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2\" /> <path d=\"M17 6a2 2 0 0 1 1.414.586l3 3A2 2 0 0 1 22 11v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 .586-1.414l3-3A2 2 0 0 1 7 6z\" /> <path d=\"M2 14h20\" /> <path d=\"M8 12v4\" />"};
// the kind of a line (f document, r official procedure, l link, c checklist, s soon), or a name set in the content as ic
const ICON = {"bulb": "<path d=\"M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5\" /> <path d=\"M9 18h6\" /> <path d=\"M10 22h4\" />", "phone": "<path d=\"M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384\" />", "star": "<path d=\"M12 3.2l2.65 5.6 6.1.8-4.45 4.25 1.1 6.05L12 16.95 6.6 19.9l1.1-6.05L3.25 9.6l6.1-.8z\" />", "pen": "<path d=\"M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4\" /> <path d=\"M2 6h4\" /> <path d=\"M2 10h4\" /> <path d=\"M2 14h4\" /> <path d=\"M2 18h4\" /> <path d=\"M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z\" />", "shield": "<path d=\"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z\" /> <path d=\"m9 12 2 2 4-4\" />", "print": "<path d=\"M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2\" /> <path d=\"M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6\" /> <rect x=\"6\" y=\"14\" width=\"12\" height=\"8\" rx=\"1\" />", "door-closed": "<path d=\"M19 21V5a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v16\" /> <path d=\"M2 21h20\" /> <path d=\"M9 12h.01\" />", "door-open": "<path d=\"M10 21H2\" /> <path d=\"M10 3H7a2 2 0 0 0-2 2v16\" /> <path d=\"M14 12h.01\" /> <path d=\"M19 21V5a2 2 0 0 0-1.675-1.974l-6.163-1.013A1 1 0 0 0 10 3v18a1 1 0 0 0 1.124.992z\" /> <path d=\"M22 21h-3\" />", "tree": "<path d=\"M8 19a4 4 0 0 1-2.24-7.32A3.5 3.5 0 0 1 9 6.03V6a3 3 0 1 1 6 0v.04a3.5 3.5 0 0 1 3.24 5.65A4 4 0 0 1 16 19Z\" /> <path d=\"M12 19v3\" />", "rocking": "<path d=\"M7 3 9 13h8.5\"/><path d=\"M8.2 9H16v4\"/><path d=\"M9 13 7.5 19.3\"/><path d=\"M16.5 13 18 19.3\"/><path d=\"M3 17.5c5 3.6 14 3.6 19 0\"/>", "cane": "<path d=\"M7 3 9 13h8.5\"/><path d=\"M8.2 9H16v4\"/><path d=\"M9 13 7.5 19.3\"/><path d=\"M16.5 13 18 19.3\"/><path d=\"M3 17.5c5 3.6 14 3.6 19 0\"/>", "wind": "<path d=\"M12.8 19.6A2 2 0 1 0 14 16H2\" /> <path d=\"M17.5 8a2.5 2.5 0 1 1 2 4H2\" /> <path d=\"M9.8 4.4A2 2 0 1 1 11 8H2\" />", "sun": "<circle cx=\"12\" cy=\"12\" r=\"4\" /> <path d=\"M12 2v2\" /> <path d=\"M12 20v2\" /> <path d=\"m4.93 4.93 1.41 1.41\" /> <path d=\"m17.66 17.66 1.41 1.41\" /> <path d=\"M2 12h2\" /> <path d=\"M20 12h2\" /> <path d=\"m6.34 17.66-1.41 1.41\" /> <path d=\"m19.07 4.93-1.41 1.41\" />", "book": "<path d=\"M12 5v16\" /> <path d=\"M16 13h2\" /> <path d=\"M16 9h2\" /> <path d=\"M20.001 19A2 2 0 0 0 22 17V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2 5 5 0 0 1 4-2z\" /> <path d=\"M6 13h2\" /> <path d=\"M6 9h2\" />", "cap": "<path d=\"M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z\" /> <path d=\"M22 10v6\" /> <path d=\"M6 12.5V16a6 3 0 0 0 12 0v-3.5\" />", "f": "<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\" /> <path d=\"M14 2v5a1 1 0 0 0 1 1h5\" /> <path d=\"M10 9H8\" /> <path d=\"M16 13H8\" /> <path d=\"M16 17H8\" />", "r": "<path d=\"M15 12h-5\" /> <path d=\"M15 8h-5\" /> <path d=\"M19 17V5a2 2 0 0 0-2-2H4\" /> <path d=\"M8 21h12a2 2 0 0 0 2-2v-1a1 1 0 0 0-1-1H11a1 1 0 0 0-1 1v1a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v2a1 1 0 0 0 1 1h3\" />", "l": "<path d=\"m11 6 1.5-1.5a5 5 0 0 1 8.415 3.51A5 5 0 0 1 19.5 11.5L18 13\" /> <path d=\"m13 18-1.5 1.5a5 5 0 0 1-8.415-3.51A5 5 0 0 1 4.5 12.5L6 11\" /> <path d=\"m9 15 6-6\" />", "c": "<rect width=\"8\" height=\"4\" x=\"8\" y=\"2\" rx=\"1\" ry=\"1\" /> <path d=\"M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2\" /> <path d=\"m9 14 2 2 4-4\" />", "s": "<path d=\"M5 22h14\" /> <path d=\"M5 2h14\" /> <path d=\"M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22\" /> <path d=\"M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2\" />", "map": "<path d=\"M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z\" /> <path d=\"M15 5.764v15\" /> <path d=\"M9 3.236v15\" />", "zap": "<path d=\"M15.914 4a1.5 1.5 0 0 0-2.474-1.561l-9 9A1.5 1.5 0 0 0 5.5 14h4.002a.5.5 0 0 1 .471.666L8.086 20a1.5 1.5 0 0 0 2.475 1.56l9-9A1.5 1.5 0 0 0 18.5 10h-3.997a.5.5 0 0 1-.472-.667z\" />", "users": "<path d=\"M12.925 3.047a9 9 0 0 1 7.616 6.11\" /> <path d=\"M13 22a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2\" /> <path d=\"M3 12a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2\" /> <path d=\"M3.889 15.9a9 9 0 0 0 5.247 4.632\" /> <circle cx=\"17\" cy=\"14\" r=\"2\" /> <circle cx=\"7\" cy=\"4\" r=\"2\" />", "stop": "<path d=\"M12 16h.01\" /> <path d=\"M12 8v4\" /> <path d=\"M15.312 2a2 2 0 0 1 1.414.586l4.688 4.688A2 2 0 0 1 22 8.688v6.624a2 2 0 0 1-.586 1.414l-4.688 4.688a2 2 0 0 1-1.414.586H8.688a2 2 0 0 1-1.414-.586l-4.688-4.688A2 2 0 0 1 2 15.312V8.688a2 2 0 0 1 .586-1.414l4.688-4.688A2 2 0 0 1 8.688 2z\" />"};
const areaChip = id => AREA_ICON[id] ? `<span class="chipi ${id === 'stations' ? 'flip' : ''}">${svg(AREA_ICON[id], 'si')}</span>` : '';
const ti = k => svg(ICON[k] || ICON.f, 'ti');
const CHEV = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
const app = document.getElementById('app');
const $ = id => document.getElementById(id);

/* ---------- navigation (with the phone's back button) ---------- */
// The open screen and the way back are kept in the browser history, so a refresh returns to the same screen and place.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
const hs = history.state || {};
let resume = hs.v && Array.isArray(hs.s) ? { v: hs.v, s: hs.s, y: hs.y || 0 } : null;
const saveState = (d, extra) => ({ d, v: view, s: stack, ...(extra || {}) });
if (!resume) history.replaceState(saveState(0), '');
function go(v) { stack.push(view); view = v; history.pushState(saveState(stack.length), ''); render(); scrollTo(0, 0); }
function back() { if (stack.length) history.back(); else home(); }
function home() { if (stack.length) history.go(-stack.length); else { view = { name: 'home' }; history.replaceState(saveState(0), ''); render(); scrollTo(0, 0); } }
addEventListener('popstate', e => {
  const d = (e.state && e.state.d) || 0;
  if (d >= stack.length) return;
  let v; while (stack.length > d) v = stack.pop();
  view = v || { name: 'home' };
  $('sheet').hidden = true;
  render(); scrollTo(0, 0);
});
// remember how far down the screen was, just before a refresh or when the app goes to the background
const keepScroll = () => { try { history.replaceState(saveState(stack.length, { y: Math.round(scrollY) }), ''); } catch (e) {} };
let scrollT; addEventListener('scroll', () => { clearTimeout(scrollT); scrollT = setTimeout(keepScroll, 300); }, { passive: true });
addEventListener('pagehide', keepScroll);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') keepScroll(); });
// first screen after loading: the one that was open before the refresh, if there was one
function startView() {
  if (resume) { view = resume.v; stack = resume.s; } else { view = { name: 'home' }; stack = []; }
}
function showFirst() {
  const r = resume; resume = null;
  try { render(); } catch (e) { view = { name: 'home' }; stack = []; history.replaceState(saveState(0), ''); render(); }
  if (r && r.y) requestAnimationFrame(() => scrollTo(0, r.y));
}

/* ---------- folding parts of a text page ---------- */
// "צמצום" at the bottom of an open part folds it. After folding from far down, the page returns to the part's title.
const foldBack = d => setTimeout(() => { const t = d.querySelector(':scope>summary'); if (!d.open && t && t.getBoundingClientRect().top < 0) t.scrollIntoView({ block: 'start' }); }, 0);
app.addEventListener('click', e => {
  const b = e.target.closest('.mdf-close');
  if (b) { const d = b.closest('details'); if (d) { d.open = false; foldBack(d); } return; }
  const s = e.target.closest('details.mdf>summary,details.bandd>summary');
  if (s) foldBack(s.parentElement);
});

/* ---------- content helpers ---------- */
function eachItem(cb) {
  const walk = (a, s) => { (s.items || []).forEach(it => cb(it, s, a)); (s.sub || []).forEach(x => walk(a, x)); };
  C.areas.forEach(a => a.secs.forEach(s => walk(a, s)));
}
function areaOf(id) { let r; eachItem((it, s, a) => { if (!r && (it.id === id || it.key === id)) r = a; }); return r; }
function areaHas(a, id) { let r = false; const w = s => { (s.items || []).forEach(it => { if (it.id === id || it.key === id || it.ref === id) r = true; }); (s.sub || []).forEach(w); }; a.secs.forEach(w); return r; }
function findItem(id) { let r; eachItem(it => { if (!r && (it.id === id || it.key === id)) r = it; }); return r; }

/* ---------- render ---------- */
function render() {
  $('navHome').className = view.name === 'home' ? 'on' : '';
  $('navTrack').className = view.name === 'track' ? 'on' : '';
  document.body.classList.toggle('home', view.name === 'home');
  if (view.name !== 'area') delete app.dataset.tint;
  app.classList.toggle('reading', false);
  ({ home: renderHome, area: renderArea, doc: renderDoc, info: renderInfo, read: renderRead, track: renderTrack }[view.name] || renderHome)();
}

const bannerHtml = (big) => `<header class="banner ${big ? 'big' : ''}"><div class="glow"></div><div class="cloud a"></div><div class="cloud b"></div><div class="cloud c"></div>
  <h1 class="brand"><b>מרכז הידע</b><span>למתמחה</span></h1><p>פסיכיאטריה · כפר שאול</p></header>`;

function renderHome() {
  app.innerHTML = `
  <div>
   ${bannerHtml()}
  </div>
  ${mode === 'guest' ? `<div class="guestbar"><span>מצב אורח: התכנים פתוחים למתמחים רשומים בלבד</span>${FB.enabled ? '<button type="button" id="toLogin">כניסה</button>' : ''}</div>` : ''}
  ${mode === 'member' && C.isPublic ? (role === 'admin'
    ? `<div class="guestbar"><span>התוכן המלא עוד לא יובא למסד הנתונים, ולכן המסמכים מוצגים כנעולים. מייבאים אותו בדף הניהול, בלשונית "ייבוא וגיבוי".</span><a class="gb" href="admin.html#import">לייבוא</a></div>`
    : `<div class="guestbar"><span>נכנסת בהצלחה. התוכן המלא עוד לא הועלה על ידי מנהלת האתר, ולכן המסמכים עדיין נעולים.</span></div>`) : ''}
  <input class="search" id="q" type="search" placeholder="חיפוש נוהל, פורמט או מסמך" aria-label="חיפוש">
  <div id="results" class="sec" hidden></div>
  <div id="main" style="display:flex;flex-direction:column;gap:20px">
   <div class="grid">${C.areas.map(a => `<button class="card t-${esc(a.tint)}" data-go="${esc(a.id)}">${areaChip(a.id)}<b>${esc(a.t)}</b></button>`).join('')}</div>
   <section class="panel" id="dq"></section>
   <section class="road" aria-label="מסלול ההתמחות"><div class="stops">${C.stages.map((n, i) => `<button class="stop ${stages[i] ? 'done' : ''}" type="button" data-st="${i}" aria-pressed="${!!stages[i]}"><i class="dot"></i>${esc(n)}</button>`).join('')}</div></section>
   ${mode === 'member' && C.feedback ? `<section class="fbcard">${svg(ICON.bulb, 'fbi')}<div><h2>יש לך משהו להוסיף?</h2><p>רעיון, תוספת או תקלה</p></div><button type="button" id="fbGo">לכתוב</button></section>` : ''}
   <div class="acct" id="acct"></div>
   <footer class="credit">
    <p>פיתוח ותוכן: ד״ר נטע לוטם סבתי</p>
    <p>המידע באפליקציה נועד ללמידה ולהכנה, ואינו מחליף שיקול דעת קליני, את הנהלים הרשמיים או התייעצות עם רופא בכיר. האפליקציה אינה אפליקציה רשמית של משרד הבריאות.</p>
    <p>© 2026 ד״ר נטע לוטם סבתי. כל הזכויות שמורות.</p>
   </footer>
  </div>`;
  app.querySelectorAll('[data-go]').forEach(b => b.onclick = () => go({ name: 'area', id: b.dataset.go }));
  app.querySelectorAll('[data-st]').forEach(b => b.onclick = () => { const i = b.dataset.st; stages[i] = !stages[i]; store.set('stages', stages); b.classList.toggle('done', stages[i]); b.setAttribute('aria-pressed', stages[i]); });
  const q = $('q'); q.oninput = () => search(q.value.trim());
  const tl = $('toLogin'); if (tl) tl.onclick = () => { store.del('guest'); showGate(); };
  const fg = $('fbGo'); if (fg) fg.onclick = openFeedback;
  renderDQ(); renderAcct();
}

function renderAcct() {
  const el = $('acct'); if (!el) return;
  if (mode !== 'member') { el.innerHTML = ''; return; }
  el.innerHTML = `<span>${esc(user.displayName || user.email)}</span>${role === 'admin' ? '<a href="admin.html">ניהול</a>' : ''}<button type="button" id="out">התנתקות</button>`;
  if (role === 'admin' && C.feedback) FB.listFeedback().then(l => { const n = l.filter(x => !x.done).length, a = el.querySelector('a'); if (n && a) { a.href = 'admin.html#feedback'; a.textContent = `ניהול (${n} הודעות)`; } }).catch(() => {});
  $('out').onclick = async () => { await FB.signOutUser(); store.del('content'); location.reload(); };
}

/* ---------- "יש לי משהו להוסיף": a message to the site's manager ---------- */
const FBK = {
  idea: ['רעיון או תוספת', 'מה כדאי להוסיף?', 'למשל: מה עושים כש...'],
  error: ['טעות בתוכן', 'מה לא מדויק, ומה צריך להיות כתוב?', 'באיזה דף, ואם יש מקור אפשר לציין אותו'],
  bug: ['תקלה', 'מה לא עבד?', 'מה ניסית לעשות, ומה קרה'],
};
let fbDraft = '';
function openFeedback() {
  let kind = 'idea';
  const el = document.createElement('div');
  el.className = 'sheet fbsheet'; el.dir = 'rtl'; el.lang = 'he';
  el.innerHTML = `<section class="panel" role="dialog" aria-modal="true" aria-label="יש לי משהו להוסיף">
   <div class="fbtop"><h2>יש לי משהו להוסיף</h2><button type="button" class="fbx">סגירה</button></div>
   <div class="fbk" role="group" aria-label="סוג ההודעה">${Object.entries(FBK).map(([k, v]) => `<button type="button" data-k="${k}">${v[0]}</button>`).join('')}</div>
   <label class="fbl"><span></span><textarea rows="4" maxlength="3000"></textarea></label>
   <label class="fbc"><input type="checkbox" checked><span>אפשר לחזור אליי עם תשובה<small>ההודעה תישלח עם השם והמייל שלי. בלי הסימון היא נשלחת בלי שם.</small></span></label>
   <p class="fbn">בלי שמות או פרטים מזהים של מטופלים. לא מיועד לדיווח על אירוע או למצב דחוף.</p>
   <p class="err" role="alert" hidden></p>
   <button type="button" class="btn fbs">שליחה למפתחת</button></section>`;
  document.body.append(el);
  const q = s => el.querySelector(s), ta = q('textarea'), err = q('.err');
  const pick = k => { kind = k; q('.fbl span').textContent = FBK[k][1]; ta.placeholder = FBK[k][2]; el.querySelectorAll('[data-k]').forEach(b => { b.classList.toggle('on', b.dataset.k === k); b.setAttribute('aria-pressed', b.dataset.k === k); }); };
  const esc1 = e => { if (e.key === 'Escape') close(); };
  const close = () => { el.remove(); removeEventListener('popstate', close); removeEventListener('keydown', esc1); const b = $('fbGo'); if (b) b.focus(); };
  addEventListener('popstate', close); addEventListener('keydown', esc1);
  ta.value = fbDraft; ta.oninput = () => { fbDraft = ta.value; err.hidden = true; };
  el.querySelectorAll('[data-k]').forEach(b => b.onclick = () => pick(b.dataset.k));
  q('.fbx').onclick = close; el.onclick = e => { if (e.target === el) close(); };
  const fail = t => { err.textContent = t; err.hidden = false; };
  q('.fbs').onclick = async () => {
    const text = ta.value.trim(), b = q('.fbs');
    if (!text) { fail('צריך לכתוב משהו לפני השליחה.'); ta.focus(); return; }
    if (!navigator.onLine) return fail('אין חיבור לאינטרנט. הטקסט נשמר כאן, ואפשר לנסות שוב כשהחיבור יחזור.');
    b.disabled = true; b.textContent = 'שולח…'; err.hidden = true;
    try {
      await FB.sendFeedback(kind, text, q('.fbc input').checked ? user : null);
      fbDraft = '';
      q('.panel').innerHTML = '<div class="fbok" role="status"><i aria-hidden="true">✓</i><h2>תודה, ההודעה נשלחה</h2><p>כל הערה עוזרת למתמחים שיבואו אחריך.</p><button type="button" class="ghost">סגירה</button></div>';
      q('.ghost').onclick = close; q('.ghost').focus();
    } catch (e) { b.disabled = false; b.textContent = 'שליחה למפתחת'; fail('ההודעה לא נשלחה. הטקסט נשמר כאן, ואפשר לנסות שוב.'); }
  };
  pick(kind); q('.fbx').focus();
}

function search(s) {
  const res = $('results'), main = $('main');
  if (!s) { res.hidden = true; main.hidden = false; return; }
  main.hidden = true; res.hidden = false;
  const hits = [], low = s.toLowerCase();
  eachItem((it, sec, a) => { if (!it.ref && (it.t + ' ' + sec.t + ' ' + (it.md ? mdPlain(it.md) : TXT[it.key] || '')).toLowerCase().includes(low)) hits.push({ a, sec, it }); });
  (C.books || []).forEach((c, ci) => c.b.forEach(b => { if (b.join(' ').toLowerCase().includes(low)) hits.push({ a: { id: 'read', t: 'רשימת קריאה מומלצת' }, sec: { t: c.t }, it: { t: b[0], id: ci, k: 'b' } }); }));
  res.innerHTML = hits.length ? hits.map(h => `<button class="item res" data-a="${esc(h.a.id)}" data-i="${esc(h.it.id)}" data-f="${h.it.k === 'f' && !h.it.locked ? 1 : ''}" data-r="${h.it.k === 'r' && !h.it.locked ? 1 : ''}">${esc(h.it.t)}<small>${esc(h.a.t)}${h.sec.t ? ' · ' + esc(h.sec.t) : ''}</small></button>`).join('') : '<p class="muted">לא נמצאו תוצאות. נסו מילה אחרת.</p>';
  res.querySelectorAll('button').forEach(b => b.onclick = () => b.dataset.a === 'read' ? go({ name: 'read', open: b.dataset.i }) : b.dataset.f ? go({ name: 'doc', id: b.dataset.i }) : b.dataset.r ? go({ name: 'info', id: b.dataset.i }) : go({ name: 'area', id: b.dataset.a, open: b.dataset.i }));
  const sb = document.createElement('div'); sb.innerHTML = '<button class="back" type="button">חזרה</button>'; res.prepend(sb);
  sb.firstChild.onclick = () => { $('q').value = ''; search(''); };
}

/* ---------- daily question ---------- */
let dqOpen = false;
function renderDQ() {
  const QS = C.questions || [], el = $('dq');
  if (!QS.length) { el.hidden = true; return; }
  const day = Math.floor((Date.now() + 3 * 3600e3) / 864e5), Q = QS[day % QS.length];
  const order = Q.o.map((_, i) => i).sort((x, y) => ((x * 7 + day) % 4) - ((y * 7 + day) % 4));
  const saved = store.get('dq', {}), ans = saved.day === day ? saved.ans : null;
  if (!dqOpen) {
    el.className = 'dq-closed' + (ans === null ? ' new' : ' done');
    el.innerHTML = `<button class="dqbtn" type="button"><span class="qm">${ans === null ? '?' : '✓'}</span><span class="dqt"><span class="eyebrow">השאלה היומית</span><b>${ans === null ? 'שאלה חדשה מחכה לך' : 'ענית על השאלה של היום'}</b></span><span class="cta">${ans === null ? 'לענות' : 'לצפייה'}</span></button>`;
    el.querySelector('button').onclick = () => { dqOpen = true; renderDQ(); };
    return;
  }
  el.className = 'panel dq-open';
  el.innerHTML = `<div class="dqhead"><span class="qm">?</span><span class="eyebrow">השאלה היומית</span></div><h3>${esc(Q.q)}</h3>
   <div class="opts">${order.map((i, n) => `<button class="opt ${ans !== null ? (i === Q.a ? 'ok' : i === ans ? 'no' : '') : ''}" data-i="${i}" ${ans !== null ? 'disabled' : ''}><span class="ltr">${'אבגדהו'[n]}</span><span>${esc(Q.o[i])}</span></button>`).join('')}</div>
   ${ans !== null ? `<p class="expl"><b>${ans === Q.a ? 'נכון.' : 'לא מדויק.'}</b> ${esc(Q.e)}</p><p class="muted">שאלה חדשה תופיע מחר.</p>` : ''}`;
  el.querySelectorAll('.opt').forEach(b => b.onclick = () => { store.set('dq', { day, ans: +b.dataset.i }); renderDQ(); });
  const cl = document.createElement('button'); cl.className = 'ghost'; cl.type = 'button'; cl.textContent = 'סגירה'; cl.onclick = () => { dqOpen = false; renderDQ(); }; el.append(cl);
}

/* ---------- areas ---------- */
const BOOKSVG = '<svg class="bk" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2z"/><path d="M12 6v14"/></svg>';
const openSecs = {};
const lockedHtml = it => `<div class="item file locked" id="${esc(it.id)}">${ti(it.ic || (it.k === "l" ? "l" : it.k === "r" ? "r" : it.k === "c" ? "c" : "f"))}<span>${esc(it.t)}</span><span class="lock">${mode === 'member' ? 'עוד לא הועלה' : 'למתמחים בלבד'}</span></div>`;
// a link listed in another area as well (ref): always takes the address from the original item
function linkOf(it) {
  let o = findItem(it.ref);
  if (!o || o.k !== 'l') { o = null; eachItem(x => { if (!o && x.k === 'l' && !x.ref && x.t === it.t) o = x; }); }
  return o && { ...o, id: it.id, t: it.t };
}
function rowHtml(it) {
  if (it.k === 'l' && it.ref && !it.locked) { it = linkOf(it); if (!it) return ''; }
  // a document listed in another section as well (ref): the state and the title come from the original
  if (it.k === 'f' && it.ref) { const o = findItem(it.ref); if (!o) return ''; it = { ...o, id: it.id, ref: o.id, hide: false }; }
  if (!it.ic && (it.ref || it.id) === 'i-phones') it = { ...it, ic: 'phone' };
  if (it.hide) return '';   // opened only from a checklist line or from search
  if (it.locked) return lockedHtml(it);
  const id = esc(it.id);
  switch (it.k) {
    case 'p': return `<button class="item file" id="${id}" data-pg="${esc(it.pg)}"><span class="ft">${BOOKSVG}${esc(it.t)}</span><small>פתיחה</small></button>`;
    // ref: the same page listed in another section as well
    case 'r': return `<button class="item file" id="${id}" data-info="${esc(it.ref || it.id)}">${ti(it.ic || "r")}<span>${esc(it.t)}</span><small>פתיחה</small>${CHEV}</button>`;
    case 'l': return `<a class="item file" id="${id}" href="${esc(it.u)}" target="_blank" rel="noopener">${ti(it.ic || "l")}<span>${esc(it.t)}</span><small>${/^https?:/.test(it.u || '') ? 'קישור חיצוני' : 'פתיחה'}</small></a>`;
    case 'n': return `<div class="item info" id="${id}"><span><b>${esc(it.t)}</b><br><span class="muted">${(it.lines || []).map(esc).join('<br>')}</span></span><a class="tel" dir="ltr" href="tel:${esc(it.num)}">${esc(it.num)}</a></div>`;
    case 'c': {
      const docBtn = it.doc && mode === 'member' ? `<button class="x" type="button" data-doc="${esc(it.doc)}">פתיחת המסמך</button>` : '';
      // a checklist line that leads to a page: the text opens the page, the box only marks it done
      const to = it.to && findItem(it.to);
      if (to && !to.locked) return `<div class="item cklink"><input type="checkbox" id="${id}" ${checks[it.id] ? 'checked' : ''} aria-label="סימון כבוצע: ${esc(it.t)}"><button type="button" ${to.k === 'r' ? 'data-info' : 'data-doc'}="${esc(to.id)}"><span>${esc(it.t)}</span><small>פתיחה</small>${CHEV}</button></div>`;
      return `<label class="item"><input type="checkbox" id="${id}" ${checks[it.id] ? 'checked' : ''}><span style="flex:1">${esc(it.t)}${it.tel ? `<br><a class="tel sm" dir="ltr" href="tel:${esc(it.tel)}">${esc(it.telTxt || it.tel)}</a>` : ''}</span>${docBtn}</label>`;
    }
    case 'f': {
      const n = (it.pages || []).length;
      return `<button class="item file" id="${id}" data-doc="${esc(it.ref || it.id)}">${ti(it.ic || "f")}<span>${esc(it.t)}</span><small>${!it.md && it.key !== 'emerg' && n > 1 ? n + ' עמודים' : 'פתיחה'}</small>${CHEV}</button>`;
    }
    default: return `<div class="item soon" id="${id}">${ti(it.ic || "s")}<span>${esc(it.t)}</span><span class="pill">בקרוב</span></div>`;
  }
}
function secHtml(s, key, nested) {
  const cs = (s.items || []).filter(i => i.k === 'c' && !i.locked), lockedCl = (s.items || []).some(i => i.k === 'c' && i.locked);
  const body = `${s.note ? `<p class="note">${esc(s.note)}</p>` : ''}${(s.items || []).map(rowHtml).join('')}${(s.sub || []).map((x, k) => secHtml(x, key + 's' + k, 1)).join('')}` || '<p class="muted">התוכן יתווסף בקרוב.</p>';
  const head = s.h ? `<h2>${esc(s.h)}</h2>` : '';
  // flat: a sub-section that shows only its rows, so a single page can sit between folded groups, in order
  if (s.flat) return `${head}${(s.items || []).map(rowHtml).join('')}${(s.sub || []).map((x, k) => secHtml(x, key + 's' + k, 1)).join('')}`;
  if (cs.length || lockedCl || s.fold || nested) {
    const n = cs.filter(i => checks[i.id]).length, holds = x => (x.items || []).some(i => i.id === view.open) || (x.sub || []).some(holds), hasOpen = !!view.open && holds(s);
    return `${head}<details class="fold ${cs.length ? 'cl' : ''} ${cs.length && n === cs.length ? 'full' : ''}" data-k="${key}"${s.tn ? ` data-tn="${esc(s.tn)}"` : ''} ${openSecs[key] || hasOpen ? 'open' : ''}><summary><span class="ft">${cs.length ? `${ti("c")}<span>${esc(s.t)}</span><i class="ck" role="img" aria-label="הרשימה הושלמה"></i>` : (lockedCl ? ti('c') : s.ic ? ti(s.ic) : '') + esc(s.t)}</span><span class="cnt muted">${cs.length ? n + '/' + cs.length : ''}</span>${cs.length ? `<span class="bar"><i style="width:${n / cs.length * 100}%"></i></span><span class="opn"><span class="o1">לפתיחת הרשימה המלאה</span><span class="o2">לסגירת הרשימה</span></span>` : ''}</summary><div class="sec fbody">${body}</div></details>`;
  }
  return `${head}<section class="sec">${s.t ? `<h2>${esc(s.t)}</h2>` : ''}${body}</section>`;
}
function renderArea() {
  const a = C.areas.find(x => x.id === view.id);
  if (!a) return renderHome();
  app.dataset.tint = a.tint;
  app.innerHTML = `<div class="top"><button class="back" id="bk">חזרה</button>${areaChip(a.id)}<h1>${esc(a.t)}</h1></div>${mode === 'guest' ? '<p class="note">במצב אורח התכנים נעולים. כניסה עם חשבון מאושר פותחת אותם.</p>' : C.isPublic ? '<p class="note">התוכן המלא עוד לא הועלה למסד הנתונים, ולכן המסמכים עדיין נעולים.</p>' : ''}${a.secs.map((s, si) => secHtml(s, a.id + si)).join('')}`;
  $('bk').onclick = back;
  app.querySelectorAll('[data-doc]').forEach(b => b.onclick = e => { e.preventDefault(); go({ name: 'doc', id: b.dataset.doc }); });
  app.querySelectorAll('[data-info]').forEach(b => b.onclick = () => go({ name: 'info', id: b.dataset.info }));
  app.querySelectorAll('[data-pg]').forEach(b => b.onclick = () => go({ name: b.dataset.pg }));
  app.querySelectorAll('details.fold').forEach(d => d.ontoggle = () => { openSecs[d.dataset.k] = d.open; });
  app.querySelectorAll('input[type=checkbox]').forEach(c => c.onchange = () => {
    checks[c.id] = c.checked; store.set('checks', checks);
    const d = c.closest('details.fold'); if (!d) return;
    const all = [...d.querySelectorAll(':scope > .fbody > .item > input[type=checkbox]')], n = all.filter(x => x.checked).length;
    const cnt = d.querySelector(':scope > summary .cnt'), bar = d.querySelector(':scope > summary .bar i');
    d.classList.toggle('full', n === all.length); if (cnt) cnt.textContent = n + '/' + all.length; if (bar) bar.style.width = (n / all.length * 100) + '%';
  });
  if (view.open) { const el = document.getElementById(view.open); if (el) el.scrollIntoView({ block: 'center' }); }
}

/* ---------- documents ---------- */
function renderDoc() {
  const it = findItem(view.id);
  if (!it || it.locked || mode !== 'member') {
    app.innerHTML = `<div class="top"><button class="back" id="bk">חזרה</button><h1 class="small">${esc(it ? it.t : 'מסמך')}</h1></div><p class="note">המסמך פתוח רק למתמחים מחוברים.</p>`;
    $('bk').onclick = back; return;
  }
  if (it.key === 'emerg' && C.emerg) return renderEmerg();
  const pages = it.pages || [];
  if (it.md && !view.orig) return renderMd(it, pages);
  app.innerHTML = `<div class="top"><button class="back" id="bk">חזרה</button><h1 class="small">${esc(it.t)}</h1></div>
  <div class="zbar"><button class="ghost" id="zo" type="button" aria-label="הקטנה">−</button><b id="zl">100%</b><button class="ghost" id="zi" type="button" aria-label="הגדלה">+</button><span class="muted">אפשר גם לצבוט בשתי אצבעות, ולגרור כדי לזוז</span></div>
  <div class="viewer" id="vw"><div class="vin" id="vin">${pages.length ? pages.map((p, i) => `<img data-p="${esc(p)}" alt="${esc(it.t)}, עמוד ${i + 1}" draggable="false">`).join('') : '<p class="muted" style="padding:16px">המסמך עדיין לא הועלה.</p>'}</div></div>`;
  $('bk').onclick = back;
  // load pages in order, a few at a time
  const imgs = [...app.querySelectorAll('img[data-p]')];
  (async () => { for (const im of imgs) { try { im.src = await FB.docUrl(im.dataset.p); } catch (e) { im.replaceWith(Object.assign(document.createElement('p'), { className: 'err', textContent: 'לא הצלחתי לטעון עמוד. בדקו את החיבור ונסו שוב.' })); } } })();
  const vw = $('vw'), vin = $('vin'), zl = $('zl');
  let z = 1;
  const setZ = (nz, cx, cy) => {
    nz = Math.max(1, Math.min(6, nz)); const r = vw.getBoundingClientRect(); if (cx == null) { cx = r.width / 2; cy = Math.min(r.height, innerHeight) / 2; }
    const fx = (vw.scrollLeft + cx) / vin.offsetWidth, fy = (vw.scrollTop + cy) / vin.offsetHeight;
    z = nz; vin.style.width = (z * 100) + '%'; zl.textContent = Math.round(z * 100) + '%';
    vw.classList.toggle('boxed', z > 1);
    vw.scrollLeft = fx * vin.offsetWidth - cx; vw.scrollTop = fy * vin.offsetHeight - cy;
  };
  $('zi').onclick = () => setZ(z * 1.5);
  $('zo').onclick = () => setZ(z / 1.5);
  let d0 = 0, z0 = 1; const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  vw.addEventListener('touchstart', e => { if (e.touches.length === 2) { d0 = dist(e.touches); z0 = z; } }, { passive: true });
  vw.addEventListener('touchmove', e => {
    if (e.touches.length === 2 && d0) {
      e.preventDefault(); const r = vw.getBoundingClientRect();
      setZ(z0 * dist(e.touches) / d0, (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left, (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top);
    }
  }, { passive: false });
  vw.addEventListener('touchend', e => { if (e.touches.length < 2) d0 = 0; }, { passive: true });
  let drag = null;
  vw.addEventListener('mousedown', e => { if (z <= 1) return; drag = { x: e.clientX, y: e.clientY, l: vw.scrollLeft, t: vw.scrollTop }; e.preventDefault(); });
  window.onmousemove = e => { if (drag && vw.isConnected) { vw.scrollLeft = drag.l - (e.clientX - drag.x); vw.scrollTop = drag.t - (e.clientY - drag.y); } };
  window.onmouseup = () => { drag = null; };
}

function renderMd(it, pages) {
  // a page listed in two areas takes the colour of the area it was opened from
  const from = [...stack].reverse().find(v => v.name === 'area'), a = (from && C.areas.find(x => x.id === from.id && areaHas(x, view.id))) || areaOf(view.id); if (a) app.dataset.tint = a.tint;
  app.classList.add('reading');
  // The phone list opens with all its groups closed, so the whole list of groups fits on the screen. A tap opens one.
  const closed = it.id === 'i-phones', md = closed && !/^(#\+|##|#!|#)\s/m.test(it.md) ? it.md.replace(/^###\s/gm, '## ') : it.md;
  app.innerHTML = `<div class="top"><button class="back" id="bk">חזרה</button>${a ? areaChip(a.id) : ''}<h1 class="small">${a ? `<em class="crumb">${esc(a.t)}</em>` : ''}<span>${esc(it.t)}</span>${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</h1>${it.ic === 'star' ? svg(ICON.star, 'stardeco') : ''}</div>
  ${it.src && /^https:/.test(it.src.u) ? `<a class="item file offsrc" href="${esc(it.src.u)}" target="_blank" rel="noopener">${ti('r')}<span><em>חוזר רשמי</em>${esc(it.src.t)}</span><small>קישור חיצוני</small></a>` : ''}
  ${mdHtml(md, { grid: it.tv === 'grid' })}
  ${pages.length ? '<button class="ghost orig" id="orig" type="button">צפייה במסמך המקורי</button>' : ''}
  <button class="ghost orig backbot" id="bk2" type="button">חזרה ל${a ? esc(a.t) : 'תפריט'}</button>`;
  if (closed) app.querySelectorAll('details.bandd').forEach(d => { d.open = false; });
  $('bk').onclick = back; $('bk2').onclick = back;
  const o = $('orig'); if (o) o.onclick = () => go({ name: 'doc', id: view.id, orig: true });
  // pictures inside the text ("![...](doc:x.jpg)"): loaded from the documents store; a tap opens the zoomable original
  app.querySelectorAll('.mdimg').forEach(b => {
    const im = b.querySelector('img');
    FB.docUrl(im.dataset.p).then(u => { im.src = u; }).catch(() => b.replaceWith(Object.assign(document.createElement('p'), { className: 'err', textContent: 'לא הצלחתי לטעון את התמונה. בדקו את החיבור ונסו שוב.' })));
    b.onclick = () => go({ name: 'doc', id: view.id, orig: true });
  });
  bindShare();
}

// Share buttons for printable PDFs ("@ files/x.pdf | כותרת"). The file is fetched as soon as the page opens,
// because iOS only opens the share sheet when share() is called right away in the tap. Fallback: an email with the link.
function bindShare() {
  app.querySelectorAll('button.share').forEach(b => {
    const url = new URL(b.dataset.f, location.href).href, title = b.dataset.t || 'דף להדפסה';
    let file = null;
    fetch(url).then(r => r.ok ? r.blob() : null).then(bl => { if (bl) file = new File([bl], title + '.pdf', { type: 'application/pdf' }); }).catch(() => {});
    b.onclick = () => {
      const mail = () => { location.href = 'mailto:?subject=' + encodeURIComponent(title) + '&body=' + encodeURIComponent(title + ' (PDF להדפסה):\n' + url); };
      let p = null;
      try {
        if (file && navigator.canShare && navigator.canShare({ files: [file] })) p = navigator.share({ files: [file], title });
        else if (navigator.share) p = navigator.share({ title, text: title + ' (PDF להדפסה)', url });
      } catch (e) { p = null; }
      if (!p) return mail();
      p.catch(e => { if (!e || e.name !== 'AbortError') mail(); });
    };
  });
}

// An open information page (a public procedure): the same look as a text document, with a link to the official source.
function renderInfo() {
  const it = findItem(view.id);
  if (it && it.locked) return renderDoc();
  if (!it || !it.md) { app.innerHTML = '<div class="top"><button class="back" id="bk">חזרה</button><h1 class="small">דף מידע</h1></div><p class="note">הדף עדיין לא זמין.</p>'; $('bk').onclick = back; return; }
  renderMd(it, []);
}

function renderEmerg() {
  const E = C.emerg;
  const fmt = s => esc(s).replace(/\(([^)]*)\)/g, (m, x) => /^[\d\-\s]+$/.test(x) ? `<b class="ph">${x}</b>` : `<small>(${x})</small>`);
  const ol = a => `<ol class="steps">${a.map(x => `<li><span>${fmt(x)}</span></li>`).join('')}</ol>`;
  app.innerHTML = `<div class="top"><button class="back" id="bk">חזרה</button><h1 class="small">תמצית פעולות ראשוניות במקרי חירום כפ"ש</h1></div>
  <p class="note"><b>בכל מקרה – נוהל הפעולה המחייב הוא הנוהל המפורט.</b><br>התקציר כתוב בלשון זכר מטעמי נוחות בלבד.</p>
  <section class="panel"><h2>תקשורת בשעת חירום – כפ"ש</h2><div class="contacts">${E.contacts.map(c => `<p><span>${esc(c[0])}</span><b>${esc(c[1])}</b></p>`).join('')}</div></section>
  <section class="sec em">${E.secs.map(s => `<details class="item"><summary><span>${esc(s.t)}</span></summary>
    ${s.sub ? `<p class="sub">${esc(s.sub)}</p>` : ''}${s.s ? ol(s.s) : ''}
    ${(s.parts || []).map(p => `<h3>${esc(p.t)}</h3>${p.p ? `<p>${fmt(p.p)}</p>` : ''}${p.s ? ol(p.s) : ''}`).join('')}</details>`).join('')}</section>`;
  $('bk').onclick = back;
}

/* ---------- reading list ---------- */
function renderRead() {
  const B = C.books || [];
  app.innerHTML = `<div class="top"><button class="back" id="bk">חזרה</button><h1 class="small rh">${BOOKSVG}רשימת קריאה מומלצת</h1></div>
  <p class="muted">לחצו על קטגוריה כדי לראות את הספרים שבה.</p>
  ${B.map((c, i) => `<details class="fold" ${view.open == i ? 'open' : ''}><summary><span class="ft">${esc(c.t)}</span><span class="cnt muted">${c.b.length} ספרים</span></summary>
    <div class="fbody books">${c.b.map(b => `<div class="book"><b>${esc(b[0])}</b>${b[1] ? `<span class="en" dir="ltr">${esc(b[1])}</span>` : ''}<span class="muted">${esc(b[2])}</span></div>`).join('')}</div></details>`).join('')}`;
  $('bk').onclick = back;
}

/* ---------- personal track ---------- */
function addMonths(d, m) { const x = new Date(d); const day = x.getDate(); x.setMonth(x.getMonth() + m); if (x.getDate() !== day) x.setDate(0); return x; }
const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
const fmtD = d => d.toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', year: 'numeric' });
const monTxt = n => n === 1 ? 'חודש' : n === 2 ? 'חודשיים' : n + ' חודשים';
const dayTxt = n => n === 1 ? 'יום' : n === 2 ? 'יומיים' : n + ' ימים';
const durTxt = r => r.u === 'd' ? dayTxt(r.m) : monTxt(r.m);
/* months and days are summed separately: a month has no fixed number of days */
function sumTxt(list) {
  const m = list.reduce((a, r) => a + (r.u === 'd' ? 0 : r.m), 0), d = list.reduce((a, r) => a + (r.u === 'd' ? r.m : 0), 0);
  return m && d ? monTxt(m) + ' ו־' + dayTxt(d) : d ? dayTxt(d) : m ? monTxt(m) : '0 חודשים';
}
function yearsTxt(list) {
  const m = list.reduce((a, r) => a + (r.u === 'd' ? 0 : r.m), 0), y = Math.floor(m / 12), x = m % 12;
  if (!y) return '';
  return (y === 1 ? 'שנה' : y === 2 ? 'שנתיים' : y + ' שנים') + (x ? (x <= 2 ? ' ו' : ' ו־') + monTxt(x) : '');
}
/* start, end and text of every row, in the given order */
function schedule(rots) {
  let cur = track.start ? new Date(+track.start.slice(0, 4), +track.start.slice(5, 7) - 1, 1) : null;
  const now = new Date();
  const rows = rots.map(r => {
    if (!cur) return { dates: durTxt(r), isNow: false };
    const s = cur, e = r.u === 'd' ? new Date(s.getFullYear(), s.getMonth(), s.getDate() + r.m) : addMonths(s, r.m); cur = e;
    return { dates: fmtD(s) + ' עד ' + fmtD(e) + ' · ' + durTxt(r), isNow: now >= s && now < e };
  });
  return { rows, end: cur };
}
function saveTrack() { track.example = false; store.set('track', track); }
let addBr = false, editRot = -1;
function renderTrack() {
  const sy = track.start ? +track.start.slice(0, 4) : 0, sm = track.start ? +track.start.slice(5, 7) : 0;
  const Y = new Date().getFullYear(), sch = schedule(track.rots), cur = sch.end, N = track.rots.length;
  const rows = track.rots.map((r, i) => {
    const { dates, isNow } = sch.rows[i];
    return `<div class="item rot ${isNow ? 'now' : ''} ${r.br ? 'brk' : ''}">${r.br ? '' : `<input type="checkbox" id="rot${i}" data-i="${i}" ${r.done ? 'checked' : ''} aria-label="סימון השלמה: ${esc(r.n)}">`}
      <div class="info"><b>${esc(r.n)}</b>${r.br ? '<span class="pill">הפסקה</span>' : ''}${isNow ? '<span class="pill">עכשיו</span>' : ''}<div class="dates">${dates}</div>
      ${editRot === i ? `<form class="edm" data-i="${i}"><div class="stp"><button type="button" data-st1="-1" aria-label="פחות">−</button><input class="field" type="number" inputmode="numeric" min="1" max="400" step="1" required value="${r.m}" aria-label="משך: ${esc(r.n)}"><button type="button" data-st1="1" aria-label="יותר">+</button></div>
        <select class="field" aria-label="יחידת זמן"><option value="m">חודשים</option><option value="d" ${r.u === 'd' ? 'selected' : ''}>ימים</option></select>
        <button class="btn" type="submit">שמירה</button><button class="x" type="button" data-cancel>ביטול</button></form>` : ''}
      <div class="acts" ${editRot === i ? 'hidden' : ''}><button class="x ed" type="button" data-ed="${i}" aria-label="עריכת משך: ${esc(r.n)}">עריכת משך</button><button class="x" type="button" data-mv="${i}" data-d="-1">למעלה</button><button class="x" type="button" data-mv="${i}" data-d="1">למטה</button><button class="x" type="button" data-del="${i}">הסרה</button></div></div>
      <button class="grip" type="button" data-grip="${i}" aria-label="גרירה לשינוי הסדר: ${esc(r.n)}, מקום ${i + 1} מתוך ${N}. אפשר גם עם החיצים במקלדת"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14M5 12h14M5 16h14"/></svg></button></div>`;
  }).join('');
  const rr = track.rots.filter(r => !r.br), br = track.rots.filter(r => r.br), dn = rr.filter(r => r.done), done = dn.length;
  const yrs = []; for (let y = Y - 10; y <= Y + 2; y++) yrs.push(y);
  app.innerHTML = `<div class="top"><button class="back" id="bk">חזרה</button><h1>תוכנית התמחות</h1></div>
  ${track.example ? '<p class="note">הרוטציות ומשכן כאן הן דוגמה. עדכנו אותן לפי התוכנית האישית שלכם.</p>' : ''}
  <section class="panel"><b>תאריך תחילת ההתמחות</b>
    <div class="row"><select class="field" id="sm" aria-label="חודש תחילת ההתמחות" style="flex:1 1 120px"><option value="">חודש</option>${MONTHS.map((m, i) => `<option value="${i + 1}" ${sm === i + 1 ? 'selected' : ''}>${m}</option>`).join('')}</select>
    <select class="field" id="sy" aria-label="שנת תחילת ההתמחות" style="flex:1 1 100px"><option value="">שנה</option>${yrs.map(y => `<option ${sy === y ? 'selected' : ''}>${y}</option>`).join('')}</select></div>
    <div class="bar"><i style="width:${rr.length ? done / rr.length * 100 : 0}%"></i></div>
    <p class="muted">${done} מתוך ${rr.length} רוטציות הושלמו${cur ? ' · סיום משוער: ' + fmtD(cur) : ''}</p>
    <p class="muted">התוכנית נשמרת בטלפון הזה בלבד.</p></section>
  <section class="sec"><h2>רוטציות והפסקות</h2>${N > 1 ? '<p class="muted">אפשר לגרור כדי לשנות את הסדר. התאריכים מתעדכנים בהתאם.</p>' : ''}<div class="rots" id="rots">${rows || '<p class="muted">עדיין אין רוטציות. הוסיפו את הראשונה למטה.</p>'}</div>
  ${N ? `<div class="panel sum"><div class="tot"><span>סה״כ התמחות</span><b>${sumTxt(rr)}</b></div>
    ${yearsTxt(rr) && rr.every(r => r.u !== 'd') ? `<p class="muted">שהם ${yearsTxt(rr)}</p>` : ''}
    <dl>${done ? `<div><dt>הושלמו</dt><dd>${sumTxt(dn)}</dd></div><div><dt>נותרו</dt><dd>${sumTxt(rr.filter(r => !r.done))}</dd></div>` : ''}
    ${br.length ? `<div><dt>הפסקות (לא נכללות בסכום)</dt><dd>${sumTxt(br)}</dd></div>` : ''}</dl></div>` : ''}</section>
  <form class="panel" id="add"><h3>הוספה למסלול</h3>
    <p class="muted">רוטציה: כתבו את שמה. הפסקה: בחרו אחת מהאפשרויות, והתאריכים שאחריה יזוזו בהתאם.</p>
    <div class="chips">${['חופשת לידה 1', 'חופשת לידה 2', 'מילואים', 'אחר'].map(n => `<button class="chip" type="button" data-n="${n}">${n}</button>`).join('')}</div>
    <div class="row">
    <input class="field" id="rn" placeholder="שם הרוטציה" required style="flex:2 1 160px" aria-label="שם">
    <input class="field" id="rm" type="number" min="1" max="400" placeholder="משך" required style="flex:1 1 70px" aria-label="משך">
    <select class="field" id="ru" aria-label="יחידת זמן" style="flex:1 1 90px"><option value="m">חודשים</option><option value="d">ימים</option></select>
    <button class="btn" type="submit">הוספה</button></div></form>`;
  addBr = false;
  $('bk').onclick = back;
  const setStart = () => { const m = $('sm').value, y = $('sy').value; if (m && y) { track.start = y + '-' + String(m).padStart(2, '0') + '-01'; saveTrack(); renderTrack(); } };
  $('sm').onchange = setStart; $('sy').onchange = setStart;
  app.querySelectorAll('.rot input[type=checkbox]').forEach(c => c.onchange = () => { track.rots[c.dataset.i].done = c.checked; saveTrack(); renderTrack(); });
  app.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => { editRot = +b.dataset.ed; renderTrack(); });
  const ef = app.querySelector('.edm');
  if (ef) {
    const f = ef.querySelector('input'), close = () => { const i = editRot; editRot = -1; renderTrack(); const b = app.querySelector(`[data-ed="${i}"]`); if (b) b.focus({ preventScroll: true }); };
    ef.querySelectorAll('[data-st1]').forEach(b => b.onclick = () => { f.value = Math.max(1, Math.min(400, (Math.round(+f.value) || 0) + +b.dataset.st1)); });
    ef.querySelector('[data-cancel]').onclick = close;
    ef.onkeydown = e => { if (e.key === 'Escape') close(); };
    ef.onsubmit = e => {
      e.preventDefault(); const r = track.rots[ef.dataset.i], m = Math.round(+f.value); if (!(m >= 1)) return;
      r.m = m; if (ef.querySelector('select').value === 'd') r.u = 'd'; else delete r.u; saveTrack(); close();
    };
  }
  app.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { editRot = -1; track.rots.splice(b.dataset.del, 1); saveTrack(); renderTrack(); });
  app.querySelectorAll('[data-mv]').forEach(b => b.onclick = () => { editRot = -1; const i = +b.dataset.mv, j = i + +b.dataset.d; if (j < 0 || j >= track.rots.length) return; const t = track.rots[i]; track.rots[i] = track.rots[j]; track.rots[j] = t; saveTrack(); renderTrack(); });
  setupDrag($('rots'));
  const rn = $('rn');
  app.querySelectorAll('.chip').forEach(b => b.onclick = () => {
    app.querySelectorAll('.chip').forEach(x => x.classList.remove('on')); b.classList.add('on'); addBr = true;
    if (b.dataset.n === 'אחר') { rn.value = ''; rn.placeholder = 'שם ההפסקה'; rn.focus(); } else { rn.value = b.dataset.n; $('rm').focus(); }
  });
  $('add').onsubmit = e => {
    e.preventDefault(); const n = rn.value.trim(), m = +$('rm').value; if (!n || !m) return;
    const o = { n, m, done: false }; if ($('ru').value === 'd') o.u = 'd'; if (addBr) o.br = true; track.rots.push(o); saveTrack(); renderTrack();
  };
}

function moveRot(i, j) { editRot = -1; const [r] = track.rots.splice(i, 1); track.rots.splice(j, 0, r); saveTrack(); renderTrack(); }
/* Drag to reorder: from the handle at once, with a mouse from anywhere on the row, by touch after a short press. */
function setupDrag(box) {
  const els = [...box.querySelectorAll('.rot')];
  let p = null, d = null;   // p: pressed and waiting, d: dragging
  const begin = () => {
    const { i, y, id } = p; clearTimeout(p.t); p = null;
    const sc = scrollY, rc = els.map(e => { const r = e.getBoundingClientRect(); return { top: r.top + sc, h: r.height }; });
    const gap = els.length > 1 ? rc[1].top - rc[0].top - rc[0].h : 0;
    d = { i, to: i, id, cy: y, y0: y + sc, rc, step: rc[i].h + gap, raf: 0 };
    box.classList.add('dragging'); els[i].classList.add('drag');
    try { box.setPointerCapture(id); } catch (e) {}
    if (navigator.vibrate) try { navigator.vibrate(12); } catch (e) {}
    const tick = () => { // scroll when the finger is near the top or the bottom navigation
      if (!d) return;
      if (!box.isConnected) { d = null; return; }
      const lo = 90, hi = innerHeight - 130, v = d.cy < lo ? (d.cy - lo) / 6 : d.cy > hi ? (d.cy - hi) / 6 : 0;
      if (v) { scrollBy(0, Math.max(-14, Math.min(14, v))); place(); }
      d.raf = requestAnimationFrame(tick);
    };
    d.raf = requestAnimationFrame(tick);
  };
  const place = () => {
    const { i, rc, step } = d, last = rc.length - 1;
    const dy = Math.max(rc[0].top - rc[i].top - 12, Math.min(rc[last].top + rc[last].h - rc[i].top - rc[i].h + 12, d.cy + scrollY - d.y0));
    const top = rc[i].top + dy, bot = top + rc[i].h; let to = i;
    for (let j = i + 1; j <= last; j++) if (bot > rc[j].top + rc[j].h / 2) to = j;
    for (let j = i - 1; j >= 0; j--) if (top < rc[j].top + rc[j].h / 2) to = j;
    els[i].style.transform = `translateY(${dy}px) scale(1.02)`;
    if (to === d.to) return;
    d.to = to;
    els.forEach((e, j) => { if (j !== i) e.style.transform = j > i && j <= to ? `translateY(${-step}px)` : j < i && j >= to ? `translateY(${step}px)` : ''; });
    const ord = els.map((_, j) => j); ord.splice(to, 0, ord.splice(i, 1)[0]);
    const sc = schedule(ord.map(j => track.rots[j])).rows;
    ord.forEach((j, k) => { els[j].querySelector('.dates').textContent = sc[k].dates; });
  };
  const end = ok => {
    if (p) { clearTimeout(p.t); p = null; }
    if (!d) return;
    const { i, to, raf } = d; cancelAnimationFrame(raf); d = null;
    if (ok && to !== i) moveRot(i, to); else renderTrack();
  };
  els.forEach((el, i) => {
    el.addEventListener('pointerdown', e => {
      if (d || p || !e.isPrimary || e.button) return;
      const grip = e.target.closest('.grip');
      if (!grip && e.target.closest('button,input,.edm')) return;
      p = { i, id: e.pointerId, x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse' && !grip };
      if (p.touch) p.t = setTimeout(begin, 280);
    });
  });
  box.addEventListener('pointermove', e => {
    if (p && e.pointerId === p.id) {
      const far = Math.hypot(e.clientX - p.x, e.clientY - p.y);
      if (p.touch) { if (far > 10) { clearTimeout(p.t); p = null; } } else if (far > 4) begin();
    }
    if (d && e.pointerId === d.id) { d.cy = e.clientY; place(); }
  });
  box.addEventListener('pointerup', e => { if ((d || p || {}).id === e.pointerId) end(true); });
  box.addEventListener('pointercancel', e => { if ((d || p || {}).id === e.pointerId) end(false); });
  box.addEventListener('pointerleave', () => { if (p) end(false); });
  box.addEventListener('touchmove', e => { if (d) e.preventDefault(); }, { passive: false });
  box.addEventListener('contextmenu', e => { if (d || p) e.preventDefault(); });
  box.querySelectorAll('.grip').forEach(g => g.onkeydown = e => {
    const i = +g.dataset.grip, j = i + (e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0);
    if (j === i) return; e.preventDefault();
    if (j < 0 || j >= els.length) return;
    moveRot(i, j); app.querySelector(`[data-grip="${j}"]`).focus();
  });
}

/* ---------- chrome: nav, SOS, day/night ---------- */
function setupChrome() {
  $('nav').hidden = false; $('mode').hidden = false;
  $('navHome').onclick = home;
  $('navTrack').onclick = () => { editRot = -1; if (view.name !== 'track') go({ name: 'track' }); };
  const sos = C.sos || { label: 'לחצן מצוקה', num: '02-6551500', tel: '+97226551500' };
  $('sosLbl').textContent = sos.label || 'לחצן מצוקה';
  $('sosNum').textContent = sos.num; $('sosCall').href = 'tel:' + sos.tel;
  const sheet = $('sheet');
  // A direct dial on phones; the sheet with the number and copy option everywhere else.
  $('navSos').onclick = () => { sheet.hidden = false; if (matchMedia('(pointer:coarse)').matches) location.href = 'tel:' + sos.tel; };
  $('sosClose').onclick = () => sheet.hidden = true;
  $('sosDoc').hidden = !(mode === 'member' && C.emerg);
  $('sosDoc').onclick = () => { sheet.hidden = true; go({ name: 'doc', id: 'emerg' }); };
  sheet.onclick = e => { if (e.target === sheet) sheet.hidden = true; };
  $('sosCopy').onclick = function () {
    const done = () => { this.textContent = 'המספר הועתק'; };
    const sel = () => { const r = document.createRange(); r.selectNodeContents($('sosNum')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); };
    try { navigator.clipboard.writeText(sos.num.replace(/\D/g, '')).then(done).catch(sel); } catch (e) { sel(); }
  };
  let night = store.get('night', false);
  const modeBtn = $('mode');
  const MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z"/></svg>', SUNI = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/></svg>';
  const apply = () => { document.documentElement.dataset.mode = night ? 'night' : 'day'; modeBtn.innerHTML = night ? SUNI : MOON; modeBtn.setAttribute('aria-label', night ? 'מעבר למצב יום' : 'מעבר למצב לילה'); };
  modeBtn.onclick = () => { night = !night; store.set('night', night); apply(); };
  apply();
}

/* ---------- entry: gate, guest, member ---------- */
const GSVG = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';

function gateShell(inner) {
  $('nav').hidden = true; $('mode').hidden = true;
  app.innerHTML = `${bannerHtml(true)}<section class="panel gate">${inner}</section>`;
}
function showGate(msg) {
  gateShell(`<h2>ברוכים הבאים</h2>
    <p class="muted">האתר מיועד למתמחים בפסיכיאטריה במרכז הירושלמי לבריאות הנפש, קמפוס כפר שאול. הכניסה עם חשבון Google, לאחר אישור.</p>
    ${msg ? `<p class="err">${esc(msg)}</p>` : ''}
    <button class="gbtn" id="gIn" type="button">${GSVG}כניסה עם Google</button>
    <button class="ghost" id="gGuest" type="button">צפייה כאורח</button>
    <p class="muted">במצב אורח רואים את מבנה האתר, בלי התכנים.</p>`);
  $('gIn').onclick = async () => {
    try { await FB.signIn(); } catch (e) {
      if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') showGate('הכניסה לא הצליחה. נסו שוב. (' + (e.code || e.message) + ')');
    }
  };
  $('gGuest').onclick = () => { store.set('guest', true); startGuest(); };
}
function showPending() {
  gateShell(`<h2>הבקשה נשלחה</h2>
    <p>נכנסת בתור <b dir="ltr">${esc(user.email)}</b>.</p>
    <p class="muted">החשבון ממתין לאישור של מנהלת האתר. אחרי האישור, רעננו את הדף והמסמכים ייפתחו.</p>
    <button class="btn" id="pRe" type="button">בדיקה חוזרת</button>
    <button class="ghost" id="pGuest" type="button">בינתיים, צפייה כאורח</button>
    <button class="ghost" id="pOut" type="button">כניסה עם חשבון אחר</button>`);
  $('pRe').onclick = () => location.reload();
  $('pGuest').onclick = () => startGuest();
  $('pOut').onclick = async () => { await FB.signOutUser(); showGate(); };
}

async function loadPublic() {
  if (FB.enabled) { try { const c = await FB.loadPublicFromDb(); if (c) return stripPublic(c); } catch (e) {} }
  const r = await fetch('content/public.json', { cache: 'no-cache' });
  return stripPublic(await r.json());
}
async function startGuest() {
  mode = 'guest'; role = '';
  app.innerHTML = '<div class="spin" aria-label="טוען"></div>';
  try { C = await loadPublic(); } catch (e) { app.innerHTML = '<p class="err">לא הצלחתי לטעון את התוכן. בדקו את החיבור לאינטרנט ונסו שוב.</p>'; return; }
  TXT = {};
  setupChrome();
  if (resume) { startView(); showFirst(); } else { view = { name: 'home' }; stack = []; render(); }
}
async function startMember() {
  mode = 'member';
  const cached = store.get('content', null);
  if (resume) startView();
  if (cached) { C = cached; setupChrome(); showFirst(); }
  else app.innerHTML = '<div class="spin" aria-label="טוען"></div>';
  try {
    const full = await FB.loadFull();
    if (full) { C = full; store.set('content', full); if (role === 'admin') FB.refreshPublic(full).catch(() => {}); }
    else { store.del('content'); C = await loadPublic(); }
  } catch (e) {
    if (!C) { app.innerHTML = '<p class="err">לא הצלחתי לטעון את התוכן. בדקו את החיבור לאינטרנט ונסו שוב.</p>'; return; }
  }
  setupChrome();
  if (resume) showFirst(); else render();
  FB.loadText().then(t => { TXT = t || {}; });
}

async function boot() {
  const params = new URLSearchParams(location.search);
  if (!FB.enabled || params.has('guest')) return startGuest();
  let first = true;
  FB.onUser(async u => {
    const was = first; first = false;
    user = u;
    if (!u) {
      store.del('content');
      if (store.get('guest', false)) return startGuest();
      return showGate();
    }
    if (was) app.innerHTML = '<div class="spin" aria-label="טוען"></div>';
    try {
      role = await FB.accessOf(u);
      if (role === 'pending') { await FB.requestAccess(u).catch(() => {}); store.del('content'); return showPending(); }
      store.del('guest');
      startMember();
    } catch (e) { showGate('לא הצלחתי לבדוק הרשאה. נסו שוב.'); }
  });
}
boot();
