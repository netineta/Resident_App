// כלים משותפים לאתר ולדף הניהול.

// גרסה ציבורית של התוכן (למצב הדגמה): בלי מסמכים, בלי קישורים פנימיים, בלי טלפונים אישיים ובלי נהלי החירום.
export function stripPublic(content) {
  const c = JSON.parse(JSON.stringify(content));
  const item = it => {
    if (it.priv || it.k === 'f') return { id: it.id, k: it.k, t: it.t, locked: true };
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
};
