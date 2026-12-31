// כלים משותפים לאתר ולדף הניהול.

// גרסה ציבורית של התוכן (למצב אורח): רואים את מבנה האתר ואת הכותרות בלבד.
// נעולים למתמחים מחוברים: מסמכים, דפי מידע, צ׳ק־ליסטים (גם נוסח הסעיפים), קבצים, קישורים פנימיים, טלפונים אישיים ונהלי החירום.
// נשארים פתוחים: קישורים לאתרים חיצוניים, מוקד התרגום, רשימת הקריאה והשאלה היומית.
// PUBLIC_V: מעלים את המספר כשהכללים כאן משתנים, וכך הגרסה הציבורית השמורה מתחדשת בכניסה הבאה של מנהלת.
export const PUBLIC_V = 2;
export function stripPublic(content) {
  const c = JSON.parse(JSON.stringify(content));
  const lock = it => ({ id: it.id, k: it.k, t: it.t, locked: true, ...(it.hide ? { hide: true } : {}), ...(it.ref ? { ref: it.ref } : {}), ...(it.ic ? { ic: it.ic } : {}) });
  const item = it => {
    if (it.locked) return it;
    if (it.priv || it.k === 'f' || it.k === 'r' || (it.k === 'l' && !it.ref && !/^https?:/.test(it.u || ''))) return lock(it);
    if (it.k === 's') return { id: it.id, k: 's', t: it.t, ...(it.ic ? { ic: it.ic } : {}) };
    if (it.privTel) { delete it.tel; delete it.telTxt; delete it.privTel; }
    return it;
  };
  const sec = s => {
    const items = s.items || [], first = items.findIndex(it => it.k === 'c');
    // a checklist becomes one locked row, without the wording of its lines
    if (first >= 0 && !items[first].locked) {
      const n = items.filter(it => it.k === 'c').length;
      items[first] = { id: (s.id || items[first].id) + '-lock', k: 'c', t: n === 1 ? 'סעיף אחד' : n + ' סעיפים', locked: true };
      s.items = items.filter(it => it.k !== 'c' || it.locked);
      delete s.note;
    }
    s.items = (s.items || []).map(item);
    if (s.sub) s.sub = s.sub.map(sec);
    return s;
  };
  c.areas = (c.areas || []).map(a => ({ ...a, secs: (a.secs || []).map(sec) }));
  delete c.emerg;
  c.isPublic = true; c.pv = PUBLIC_V;
  return c;
}

export const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

export const newId = p => p + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export const TINTS = ['sun', 'sky', 'green', 'peach', 'mint', 'indigo'];
export const KINDS = {
  f: 'מסמך',
  c: 'סעיף צ׳ק־ליסט',
  l: 'קישור',
  n: 'מספר טלפון',
  s: 'בקרוב (כותרת בלבד)',
  p: 'דף מיוחד',
  r: 'דף מידע (עם קישור למקור, אם יש)',
};

// עדכוני תוכן שמגיעים עם האתר (content/updates/updates.json).
// כל עדכון מוחל פעם אחת בלבד, ונרשם ב-content.applied. פריטים נמצאים לפי מזהה, ואם הוא השתנה לפי הכותרת.
export const pendingUpdates = (content, list) => (list || []).filter(u => !(content.applied || []).includes(u.id));
// הופך שורות ועמודות בכל טבלה של שתי עמודות, לפי מה שכתוב בה עכשיו, כך שהיא מוצגת ככרטיס אחד. טבלה שכבר הפוכה לא משתנה.
export function flipTables(md) {
  const isRow = l => /^\s*\|/.test(l), out = [], lines = String(md).replace(/\r/g, '').split('\n');
  for (let i = 0; i < lines.length;) {
    if (!isRow(lines[i])) { out.push(lines[i++]); continue; }
    const t = []; while (i < lines.length && isRow(lines[i])) t.push(lines[i++]);
    const rows = t.map(l => l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim())).filter(x => !x.every(c => /^:?-+:?$/.test(c)));
    if (rows.length < 3 || Math.max(...rows.map(x => x.length)) !== 2) { out.push(...t); continue; }
    const line = cells => '| ' + cells.join(' | ') + ' |';
    out.push(line(rows.map(x => x[0])), line(rows.map(() => '---')), line(rows.map(x => x[1] || '')));
  }
  return out.join('\n');
}
export function applyContentUpdate(content, u) {
  const area = id => { const a = content.areas.find(x => x.id === id); if (!a) throw new Error('התחום ' + id + ' לא נמצא'); return a; };
  const secsOf = a => { const r = [], w = s => { r.push(s); (s.sub || []).forEach(w); }; a.secs.forEach(w); return r; };
  const locate = (a, id, title) => {
    const all = secsOf(a).flatMap(s => (s.items || []).map((it, i) => ({ s, it, i })));
    return all.find(x => x.it.id === id) || all.find(x => title && (x.it.t || '').trim() === title);
  };
  const secOf = (a, o) => {
    const s = secsOf(a).find(v => v.id === o.sec) || secsOf(a).find(v => (v.t || '').startsWith(o.secFind));
    if (!s) throw new Error('הסעיף "' + (o.secFind || o.sec) + '" לא נמצא'); return s;
  };
  // סעיף לפי מזהה (sec), לפי תחילת הכותרת (find, לא ריקה), או לפי כותרת של פריט שנמצא בו (item).
  // in: מזהה של סעיף אב, כדי לחפש רק בתוכו (למשל רק בתוך מחלקה א׳).
  const pickSec = (a, o, quiet) => {
    const par = o.in && secsOf(a).find(v => v.id === o.in), all = par ? secsOf({ secs: par.sub || [] }) : secsOf(a), s = (o.sec && all.find(v => v.id === o.sec)) || (o.find && all.find(v => (v.t || '').trim().startsWith(o.find)))
      || (o.secFind && all.find(v => (v.t || '').trim().startsWith(o.secFind))) || (o.item && all.find(v => (v.items || []).some(i => (i.t || '').trim() === o.item)));
    if (!s && !quiet) throw new Error('הסעיף "' + (o.find || o.secFind || o.item || o.sec) + '" לא נמצא' + (par ? ' בתוך "' + par.t + '"' : '')); return s;
  };
  for (const o of u.ops) {
    if (o.op === 'emerg') {
      // dropContacts: הסרת שורות מרשימת אנשי הקשר שבראש התמצית, לפי השם.
      if (o.dropContacts) {
        const key = t => String(t || '').replace(/[^א-ת]/g, ''), list = (content.emerg || {}).contacts || [];
        for (const n of o.dropContacts) {
          const i = list.findIndex(c => key(c[0]) === key(n));
          if (i < 0) throw new Error('"' + n + '" לא נמצא באנשי הקשר שבתמצית החירום');
          list.splice(i, 1);
        }
        continue;
      }
      // חלק נוסף בסעיף של "תמצית פעולות ראשוניות במקרי חירום", מתחת לשלבים הקיימים. חלק עם אותה כותרת מוחלף.
      const s = ((content.emerg || {}).secs || []).find(v => (v.t || '').trim() === o.find);
      if (!s) throw new Error('הסעיף "' + o.find + '" בתמצית החירום לא נמצא');
      s.parts = [...(s.parts || []).filter(x => x.t !== o.part.t), o.part];
      continue;
    }
    const a = area(o.area);
    if (o.op === 'set') {
      // match: [["מילה", "מילה"]] – אם הפריט לא נמצא לפי מזהה או כותרת מדויקת, לפי מילים בכותרת (רק בתוך הסעיף in, אם ניתן).
      const wk = t => String(t || '').replace(/[^א-תa-z0-9]/gi, ''), par = o.in && secsOf(a).find(v => v.id === o.in);
      const x = locate(a, o.id, o.find) || (o.match && secsOf(par ? { secs: [par] } : a).flatMap(s => (s.items || []).map((it, i) => ({ s, it, i })))
        .find(y => o.match.some(ws => ws.every(w => wk(y.it.t).includes(wk(w))))));
      if (!x) throw new Error('הפריט "' + (o.find || o.id) + '" לא נמצא');
      Object.assign(x.it, o.set);
    } else if (o.op === 'replace') {
      // החלפת קטעים בתוך הטקסט של דף קיים, בלי לגעת בשאר הטקסט. קטע שכבר הוחלף לא מוחלף שוב.
      const x = locate(a, o.id, o.find); if (!x) throw new Error('הפריט "' + (o.find || o.id) + '" לא נמצא');
      let md = x.it.md || '';
      if (o.flipTables) md = flipTables(md);
      for (const [from, to] of o.replace || []) {
        if (md.includes(to)) continue;
        if (!md.includes(from)) throw new Error('הטקסט של "' + x.it.t + '" שונה, והקטע להחלפה לא נמצא');
        md = md.split(from).join(to);
      }
      x.it.md = md;
    } else if (o.op === 'terms') {
      // המונח באנגלית ליד מונח בעברית, רק במקום שבו הוא כותרת או תחילת הגדרה ("- **הזיה:** ..."). מונח שכבר יש לידו סוגריים לא משתנה.
      // הדף נמצא לפי מזהה או כותרת, ורק מבין פריטים עם טקסט (לסעיף צ׳ק־ליסט יכולה להיות אותה כותרת).
      const x = secsOf(a).flatMap(s => s.items || []).find(i => i.md && (i.id === o.id || (i.t || '').trim() === o.find));
      if (!x) throw new Error('הדף "' + (o.find || o.id) + '" לא נמצא');
      for (const [he, en] of o.terms) {
        const re = new RegExp('^((?:#[+!#]*|[-*])[ \\t]+(?:\\*\\*)?)' + he + '(?=(?:\\*\\*)?[ \\t]*(?::|\\r?$))', 'gm');
        if (!re.test(x.md) && !x.md.includes(he + ' (' + en + ')')) throw new Error('המונח "' + he + '" לא נמצא בדף "' + x.t + '"');
        re.lastIndex = 0; x.md = x.md.replace(re, (_, b) => b + he + ' (' + en + ')');
      }
    } else if (o.op === 'area') {
      // שינוי שם התחום (או התיאור והצבע שלו). התוכן שבתוכו לא משתנה.
      Object.assign(a, o.set);
    } else if (o.op === 'sec') {
      // סעיף חדש בסוף התחום. אם הוא כבר קיים, לא נוצר שוב.
      if (!a.secs.some(x => x.id === o.add.id)) a.secs.push({ items: [], ...JSON.parse(JSON.stringify(o.add)) });
    } else if (o.op === 'sub') {
      // תת-סעיף בתוך סעיף קיים. אם הוא כבר קיים, לא נוצר שוב.
      const s = secOf(a, o); s.sub = s.sub || [];
      if (!s.sub.some(x => x.id === o.sub.id)) s.sub.push({ items: [], ...o.sub });
    } else if (o.op === 'add') {
      // find: כותרת של פריט קיים להחלפה. move: פריט קיים עובר לסעיף שב-sec, ולא מוחלף במקומו.
      const item = JSON.parse(JSON.stringify(o.item)), old = locate(a, item.id, o.find);
      if (old && !o.move) { old.s.items[old.i] = item; continue; }
      if (old) old.s.items.splice(old.i, 1);
      if (o.after || o.afterFind) {
        const x = locate(a, o.after, o.afterFind); if (!x) throw new Error('הפריט "' + o.afterFind + '" לא נמצא');
        x.s.items.splice(x.i + 1, 0, item);
      } else {
        const s = secOf(a, o);
        s.items = s.items || []; if (o.first) s.items.unshift(item); else s.items.push(item);   // first: בראש הסעיף
      }
    } else if (o.op === 'top') {
      // פריט קיים עובר לראש הסעיף שהוא נמצא בו. התוכן שלו לא משתנה.
      const words = t => String(t || '').replace(/[^א-תa-z0-9]/gi, ''), par = o.in && secsOf(a).find(v => v.id === o.in);
      const x = locate(a, o.id, o.find) || (o.match && secsOf(par ? { secs: [par] } : a).flatMap(s => (s.items || []).map((it, i) => ({ s, it, i })))
        .find(y => o.match.some(ws => ws.every(w => words(y.it.t).includes(words(w))))));
      if (!x) throw new Error('הפריט "' + (o.find || o.id) + '" לא נמצא');
      x.s.items.unshift(x.s.items.splice(x.i, 1)[0]);
    } else if (o.op === 'layout') {
      // A new inner order for one section (find / sec). Items are found anywhere inside it by id, or by words in the title
      // (match: [["word", "word"], ...], letters only), and moved into the new sub-sections. A missing item is created from
      // "new", or skipped. Sub-sections that still hold items stay after the new ones; loose items go to the last of them.
      const root = pickSec(a, o), key = t => String(t || '').replace(/[^א-תa-z0-9]/gi, '');
      const pool = [], walk = s => { (s.items || []).forEach(it => pool.push({ s, it })); (s.sub || []).forEach(walk); }; walk(root);
      const hit = (it, m) => (m || []).some(ws => ws.every(w => key(it.t).includes(key(w))));
      const take = x => { x.s.items.splice(x.s.items.indexOf(x.it), 1); return x.it; };
      const build = n => {
        if (n.many) {
          const got = pool.filter(x => x.s.items.includes(x.it) && hit(x.it, n.many)).map(take).map(it => ({ it }));
          return got.length || !n.new ? got : [{ it: JSON.parse(JSON.stringify(n.new)) }];
        }
        if (n.sec) {
          const sec = { ...JSON.parse(JSON.stringify(n.sec)), items: [], sub: [] };
          for (const k of n.kids || []) for (const r of [].concat(build(k))) { if (r.it) sec.items.push(r.it); else if (r.sec) sec.sub.push(r.sec); }
          if (!sec.sub.length) delete sec.sub;
          return { sec };
        }
        const x = pool.find(y => y.s.items.includes(y.it) && n.id && y.it.id === n.id) || pool.find(y => y.s.items.includes(y.it) && hit(y.it, n.match));
        const it = x ? take(x) : n.new ? JSON.parse(JSON.stringify(n.new)) : null;
        if (it && n.set) Object.assign(it, n.set);
        return it ? { it } : [];
      };
      const made = o.layout.map(build).flat().map(r => r.sec).filter(Boolean), ids = new Set(made.map(x => x.id));
      const prune = s => { s.sub = (s.sub || []).filter(x => { prune(x); return (x.items || []).length || (x.sub || []).length; }); if (!s.sub.length) delete s.sub; };
      const old = (root.sub || []).filter(x => !ids.has(x.id)); old.forEach(prune);
      const kept = old.filter(x => (x.items || []).length || (x.sub || []).length);
      const loose = root.items || [];
      if (loose.length) { const last = kept[kept.length - 1] || (kept.push({ id: 's-' + root.id + '-more', t: 'עוד', items: [] }), kept[kept.length - 1]); last.items = [...(last.items || []), ...loose]; }
      root.items = []; root.sub = [...made, ...kept];
    } else if (o.op === 'remove') {
      // הסרת פריט (לפי מזהה, או לפי הכותרת). פריט שכבר לא קיים מדולג.
      const x = locate(a, o.id, o.find); if (x) x.s.items.splice(x.i, 1);
    } else if (o.op === 'secset') {
      // שינוי שדות של סעיף קיים (כותרת, כותרת עליונה h, אייקון ic). unset: שדות שמוסרים מהסעיף.
      const s = pickSec(a, o); Object.assign(s, o.set || {}); (o.unset || []).forEach(k => delete s[k]);
    } else if (o.op === 'order') {
      // סדר חדש לסעיפים של התחום. סעיף שלא נמצא מדולג, וסעיפים שלא נזכרו נשארים אחריהם, בסדר הקודם.
      const picked = [];
      for (const sel of o.order) { let s = null; try { s = pickSec(a, sel, true); } catch (e) {} if (s && !picked.includes(s)) picked.push(s); }
      a.secs = [...picked, ...a.secs.filter(s => !picked.includes(s))];
    } else if (o.op === 'group') {
      // קיבוץ סעיפים של תחום תחת כותרות מתקפלות. לכל קבוצה: sec (הסעיף העליון), items (פריטים לפי הסדר: id, match,
      // new אם לא נמצא, set), subs (סעיפים קיימים שהופכים לתת-סעיפים: sec / find / item, set, unset),
      // ו-absorb (סעיפים שפריטיהם שנשארו עוברים לסוף הקבוצה). סעיפים שלא נזכרו נשארים אחרי הקבוצות, ושום פריט לא נמחק.
      const words = t => String(t || '').replace(/[^א-תa-z0-9]/gi, ''), copy = v => JSON.parse(JSON.stringify(v));
      const made = o.groups.map(g => {
        const items = (g.items || []).map(n => {
          const x = locate(a, n.id, n.find) || (n.match && secsOf(a).flatMap(s => (s.items || []).map(it => ({ s, it }))).find(y => n.match.some(ws => ws.every(w => words(y.it.t).includes(words(w))))));
          if (x) x.s.items.splice(x.s.items.indexOf(x.it), 1);
          const it = x ? x.it : n.new && copy(n.new);
          return it && Object.assign(it, n.set || {});
        }).filter(Boolean);
        const sub = (g.subs || []).map(n => {
          const s = pickSec(a, n, true); if (!s || !a.secs.includes(s)) return null;
          a.secs.splice(a.secs.indexOf(s), 1); delete s.h; (n.unset || []).forEach(k => delete s[k]);
          return Object.assign(s, copy(n.set || {}));
        }).filter(Boolean);
        for (const n of g.absorb || []) {
          const s = pickSec(a, n, true); if (!s || !a.secs.includes(s)) continue;
          a.secs.splice(a.secs.indexOf(s), 1); items.push(...(s.items || [])); sub.push(...(s.sub || []));
        }
        return { ...copy(g.sec), items, ...(sub.length ? { sub } : {}) };
      });
      a.secs = [...made, ...a.secs];
    } else if (o.op === 'prepend') {
      // קטע שנכנס בראש של דף קיים. קטע שכבר נמצא בדף לא מתווסף שוב.
      const x = locate(a, o.id, o.find) || secsOf(a).flatMap(s => (s.items || []).map(it => ({ it }))).find(y => (o.match || []).some(ws => ws.every(w => y.it.t.includes(w))));
      if (!x || !x.it.md) throw new Error('הדף "' + (o.find || o.id) + '" לא נמצא');
      if (!x.it.md.includes(o.md.trim())) x.it.md = o.md.trim() + '\n\n' + x.it.md.replace(/^\s+/, '');
    } else if (o.op === 'insert') {
      // שורות שנכנסות באמצע דף קיים, אחרי הקטע שבו מופיע הביטוי הראשון מתוך near שנמצא. אם אף ביטוי לא נמצא, הן מתווספות לסוף.
      const x = locate(a, o.id, o.find) || secsOf(a).flatMap(s => (s.items || []).map(it => ({ it }))).find(y => (o.match || []).some(ws => ws.every(w => y.it.t.includes(w))));
      if (!x || !x.it.md) throw new Error('הדף "' + (o.find || o.id) + '" לא נמצא');
      const add = o.lines.filter(l => !x.it.md.includes(l)); if (!add.length) continue;
      const L = x.it.md.split('\n'), at = (o.near || []).map(n => L.findIndex(l => l.includes(n))).find(i => i >= 0);
      if (at == null) { x.it.md = x.it.md.replace(/\s+$/, '') + '\n\n' + add.map(l => '- ' + l).join('\n'); continue; }
      const q = /^>/.test(L[at]) ? '> ' : '', body = l => l.replace(/^> ?/, ''), li = /^(\s*)(-|\d+\.)\s/.exec(body(L[at]));
      let e = at + 1;
      // the end of the paragraph (or of the list line, with its own sub-lines)
      while (e < L.length && body(L[e]).trim() && /^>/.test(L[e]) === !!q && !/^(#|---|===|@\s|\s*\|)/.test(body(L[e])) && (li ? /^\s/.test(body(L[e])) && body(L[e]).search(/\S/) > li[1].length : !/^\s*(-|\d+\.)\s/.test(body(L[e])))) e++;
      const rows = add.map(l => q + (li ? li[1] : '') + '- ' + l);
      if (!li && L[e] !== undefined && body(L[e]).trim() && !/^\s*-\s/.test(body(L[e]))) rows.push(q.trim());
      L.splice(e, 0, ...rows); x.it.md = L.join('\n');
    } else if (o.op === 'append') {
      // טקסט שמתווסף לסוף של דף קיים (לפי מזהה, או לפי הכותרת גם אם היא כתובה מעט אחרת). אם הדף לא נמצא, נוצר הדף שב-else.
      const key = t => String(t || '').replace(/[^א-תa-z0-9]/gi, '');
      const all = secsOf(a).flatMap(s => (s.items || []).map(it => it));
      const it = all.find(x => o.id && x.id === o.id) || all.find(x => key(x.t) === key(o.find)) || all.find(x => key(o.find) && key(x.t).includes(key(o.find)));
      if (it) { if (!(it.md || '').includes(o.md.trim())) it.md = (it.md ? it.md.replace(/\s+$/, '') + '\n\n' : '') + o.md.trim(); delete it.locked; }
      else if (o.else) { const s = pickSec(a, o.else); if (!(s.items || []).some(x => x.id === o.else.item.id)) (s.items = s.items || []).push(JSON.parse(JSON.stringify(o.else.item))); }
      else throw new Error('הדף "' + o.find + '" לא נמצא');
    } else throw new Error('האתר עוד לא התעדכן לגרסה האחרונה. נסי שוב בעוד כמה דקות');
  }
  content.applied = [...(content.applied || []), u.id];
  return content;
}
