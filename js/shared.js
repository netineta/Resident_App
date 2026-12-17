// כלים משותפים לאתר ולדף הניהול.

// גרסה ציבורית של התוכן (למצב הדגמה): בלי מסמכים, בלי קישורים פנימיים, בלי טלפונים אישיים ובלי נהלי החירום.
export function stripPublic(content) {
  const c = JSON.parse(JSON.stringify(content));
  const item = it => {
    if (it.priv || it.k === 'f') return { id: it.id, k: it.k, t: it.t, locked: true, ...(it.hide ? { hide: true } : {}) };
    if (it.privTel) { delete it.tel; delete it.telTxt; delete it.privTel; }
    return it;
  };
  const sec = s => {
    s.items = (s.items || []).map(item);
    if (s.sub) s.sub = s.sub.map(sec);
    return s;
  };
  c.areas = (c.areas || []).map(a => ({ ...a, secs: (a.secs || []).map(sec) }));
  delete c.emerg;
  c.isPublic = true;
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
  r: 'דף מידע פתוח (נוהל ציבורי)',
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
      const x = locate(a, o.id, o.find); if (!x) throw new Error('הפריט "' + (o.find || o.id) + '" לא נמצא');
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
        (s.items = s.items || []).push(item);
      }
    } else throw new Error('האתר עוד לא התעדכן לגרסה האחרונה. נסי שוב בעוד כמה דקות');
  }
  content.applied = [...(content.applied || []), u.id];
  return content;
}
