// מסמכי טקסט: הופך טקסט פשוט (בסגנון Markdown) לעיצוב האחיד של האתר. התחביר מתועד ב-README.
import { esc } from './shared.js';

const bdi = (s, cls) => `<bdi dir="ltr"${cls ? ` class="${cls}"` : ''}>${s}</bdi>`;
// Long chains such as מלא/חלקי/חשדן may break after a slash, never inside a word.
const txt = s => esc(s).replace(/([א-ת])\/(?=[א-ת]{3})/g, '$1/<wbr>');
// Emails, Latin terms and number ranges are isolated so they stay in order inside Hebrew text. Runs of ___ become a blank to fill.
// Full phone numbers (02-..., 05x-...) dial on tap. Extensions and fax numbers stay plain text.
const PHONE = /(?<![\d\-*])0(?:[23489]|[57]\d)[- ]?\d{3}[- ]?\d{4}(?![\d-])/g;
const FAX = /פקס[^\d]{0,12}$/;
function leaf(t, link) {
  if (link) return plain(t);
  let out = '', i = 0;
  for (const m of t.matchAll(PHONE)) {
    if (FAX.test(t.slice(0, m.index))) continue;
    out += plain(t.slice(i, m.index)) + `<a class="dial" href="tel:${m[0].replace(/\D/g, '')}" dir="ltr">${m[0]}</a>`;
    i = m.index + m[0].length;
  }
  return out + plain(t.slice(i));
}
const LEAF = /([\w.+-]+@[\w-]+(?:\.[\w-]+)+)|((?:\d[\d.]* )?[A-Za-z](?:[\w.+&'-]*\w)?(?:(?: \/ | & |[ \/&])(?:\d+ )?[A-Za-z](?:[\w.+&'-]*\w)?)*)|(\d(?:[\d.,]*\d)?%?[-–]\d(?:[\d.,]*\d)?%?)|(_{3,})/g;
function plain(t) {
  let out = '', i = 0;
  for (const m of t.matchAll(LEAF)) {
    out += txt(t.slice(i, m.index)); i = m.index + m[0].length;
    if (m[1]) out += `<a href="mailto:${esc(m[1])}" dir="ltr">${esc(m[1])}</a>`;
    else if (m[4]) out += `<span class="fillin" style="width:min(${(m[4].length * .5).toFixed(1)}em,calc(100% - 4px))" role="img" aria-label="מקום למילוי"></span>`;
    else out += bdi(esc(m[0]), m[3] || /^\d/.test(m[0]) ? 'nw' : '');
  }
  return out + txt(t.slice(i));
}
const MARKS = [
  [/\*\*(?=[^\s*])(.+?)\*\*(?!\*)/, 'b'],
  [/\+\+(?=\S)(.+?)\+\+/, 'u'],
  [/!!(?=\S)(.+?)!!/, 'strong class="red"', 'strong'],
  [/(?<!:)\/\/(?=\S)(.+?)\/\//, 'em'],
];
const LINK = /\[([^\[\]]+)\]\((https?:\/\/[^\s()]+)\)/;
function inline(t) {
  const a = LINK.exec(t);
  if (a) return inline(t.slice(0, a.index)) + `<a href="${esc(a[2])}" target="_blank" rel="noopener">${leaf(a[1], true)}</a>` + inline(t.slice(a.index + a[0].length));
  let best = null;
  for (const [re, open, close] of MARKS) { const m = re.exec(t); if (m && (!best || m.index < best.m.index)) best = { m, open, close: close || open }; }
  if (!best) return leaf(t);
  const { m, open, close } = best;
  return leaf(t.slice(0, m.index)) + `<${open}>${inline(m[1])}</${close}>` + inline(t.slice(m.index + m[0].length));
}

const ITEM = /^(\s*)(-|\d+(?:\.\d+)*\.|[א-ת]\.)\s+(.*)$/;
const depth = s => Math.floor(s.replace(/\t/g, '  ').length / 2);
function listHtml(items, lvl = 0) {
  return `<ul class="mdl${lvl ? ' sub' : ''}">${items.map(x => `<li class="${x.mk === '-' ? 'li-dot' : 'li-num'}">${x.mk === '-' ? '' : `<span class="li-mk">${esc(x.mk)}</span>`}<div>${x.lines.map(inline).join('<br>')}${x.kids.length ? listHtml(x.kids, lvl + 1) : ''}</div></li>`).join('')}</ul>`;
}
// Tables become one small card per row, so nothing scrolls sideways on a phone.
// A page whose item has tv: "grid" (a schedule, for example) shows them as a compact table instead.
let GRID = false;
function tableHtml(rows) {
  const cells = rows.map(r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim())).filter(r => !r.every(c => /^:?-+:?$/.test(c)));
  const [head, ...body] = cells;
  // "^" alone in a cell joins it to the cell above (one tall cell, e.g. a day with several activities).
  const up = (r, i) => body[r][i] === '^' && r > 0;
  if (GRID) {
    const merged = body.some((_, r) => head.some((_, i) => up(r, i)));
    const rowsHtml = body.map((row, r) => {
      const tds = head.map((_, i) => {
        if (up(r, i)) return '';
        let n = 1; while (r + n < body.length && up(r + n, i)) n++;
        return `<td${merged && !i ? ' class="c0"' : ''}${n > 1 ? ` rowspan="${n}"` : ''}>${inline(row[i] || '')}</td>`;
      }).join('');
      const cls = merged && r && !up(r, 0) ? 'grp' : '';
      return `<tr${cls ? ` class="${cls}"` : ''}>${tds}</tr>`;
    }).join('');
    return `<div class="tgrid-wrap"><table class="tgrid${merged ? ' merged' : ''}"><thead><tr>${head.map(h => `<th>${inline(h)}</th>`).join('')}</tr></thead><tbody>${rowsHtml}</tbody></table></div>`;
  }
  body.forEach((row, r) => row.forEach((c, i) => { if (up(r, i)) row[i] = body[r - 1][i]; }));
  return `<div class="trows">${body.map(r => `<dl class="trow">${r.map((c, i) => `<div class="${i ? '' : 'first'}"><dt>${inline(head[i] || '')}</dt><dd>${inline(c)}</dd></div>`).join('')}</dl>`).join('')}</div>`;
}
const band = (cls, t) => {
  const [he, en] = t.split(/\s+\|\s+/), n = /^(\d+\.)\s+(.*)$/.exec(he);
  return `<h2 class="band ${cls}">${n ? `<span>${n[1]}</span>` : ''}<span class="bt"><span>${inline(n ? n[2] : he)}</span>${en ? `<span class="en" dir="ltr">${esc(en)}</span>` : ''}</span></h2>`;
};
function blocks(lines) {
  let out = '', i = 0;
  while (i < lines.length) {
    const l = lines[i]; let m;
    if (!l.trim()) { i++; continue; }
    if (/^---+\s*$/.test(l)) { out += '<hr>'; i++; continue; }
    // "#+ כותרת": a part that opens on tap, up to the next band, card or ruler line
    if ((m = /^#\+\s+(.*)$/.exec(l))) {
      const q = []; i++;
      while (i < lines.length && !/^(#\+|##|#!|#)\s/.test(lines[i]) && !/^---+\s*$/.test(lines[i])) q.push(lines[i++]);
      const [he, en] = m[1].split(/\s+\|\s+/);
      out += `<details class="mdf"><summary><span class="bt"><span>${inline(he)}</span>${en ? `<span class="en" dir="ltr">${esc(en)}</span>` : ''}</span></summary><div class="mdfb">${blocks(q)}<button class="mdf-close" type="button">צמצום</button></div></details>`;
      continue;
    }
    if ((m = /^###\s+(.*)$/.exec(l))) { out += `<h3>${inline(m[1])}</h3>`; i++; continue; }
    // A band opens a section, up to the next band or ruler line. It starts open and folds on tap.
    if ((m = /^(##|#!|#)\s+(.*)$/.exec(l))) {
      const q = []; i++;
      while (i < lines.length && !/^(##|#!|#)\s/.test(lines[i]) && !/^---+\s*$/.test(lines[i])) q.push(lines[i++]);
      out += `<details class="bandd" open><summary>${band({ '#': '', '##': 'g', '#!': 'r' }[m[1]], m[2])}</summary>${q.some(x => x.trim()) ? `<div class="bandb">${blocks(q)}</div>` : ''}</details>`;
      continue;
    }
    // "@ files/x.pdf | כותרת": buttons that share the PDF (to email, WhatsApp...) or open it for printing
    // A third part, "| files/x.docx", adds a Word copy to download and edit.
    if ((m = /^@\s+(files\/[\w.-]+\.pdf)(?:\s+\|\s+([^|]*?))?(?:\s+\|\s+(files\/[\w.-]+\.docx))?\s*$/.exec(l))) {
      const t = (m[2] || '').trim();
      out += `<div class="share-row"><button class="share" type="button" data-f="${esc(m[1])}" data-t="${esc(t)}">שליחה / שיתוף</button><a class="share-open" href="${esc(m[1])}" target="_blank" rel="noopener">פתיחה להדפסה</a>${m[3] ? `<a class="share-open" href="${esc(m[3])}" download="${esc((t || 'טמפלייט') + '.docx')}">עריכה ב-Word</a>` : ''}</div>`;
      i++; continue;
    }
    // "![תיאור](doc:name.jpg)": a picture from the page's own scans, shown in the page. Tapping it opens the zoomable original.
    if ((m = /^!\[([^\]]*)\]\(doc:([\w.-]+)\)\s*$/.exec(l))) {
      out += `<button class="mdimg" type="button" data-orig="1" aria-label="${esc(m[1] || 'תמונה')}, לחיצה להגדלה"><img data-p="${esc(m[2])}" alt="${esc(m[1])}"></button>`;
      i++; continue;
    }
    if (/^>/.test(l)) {
      const q = []; while (i < lines.length && /^>/.test(lines[i])) q.push(lines[i++].replace(/^> ?/, ''));
      out += `<div class="mdbox">${blocks(q)}</div>`; continue;
    }
    // "% Name | brands | dose | IM, IV | short line": one medicine per row. Lines after it that start with a space
    // are details, and open on tap. Rows that follow each other form one list.
    if (/^%\s/.test(l)) {
      let rows = '';
      while (i < lines.length && /^%\s/.test(lines[i])) {
        const [name, brand, dose, route, sub] = lines[i++].slice(1).split('|').map(x => x.trim()), more = [];
        while (i < lines.length && /^\s+\S/.test(lines[i])) more.push(lines[i++].replace(/^ {1,2}/, ''));
        const tags = (route || '').split(',').map(x => x.trim()).filter(Boolean).map(x => `<span class="rt${/^IM/.test(x) ? ' im' : ''}" dir="ltr">${esc(x)}</span>`).join('');
        const head = `<span class="dg-t"><span class="dg-n"><b dir="ltr">${esc(name)}</b>${tags}</span>${brand ? `<span class="dg-b" dir="ltr">(${esc(brand)})</span>` : ''}</span><span class="dg-d">${inline(dose || '')}</span>${sub ? `<span class="dg-s">${inline(sub)}</span>` : ''}`;
        rows += more.length ? `<details class="dg"><summary>${head}<span class="dg-i" aria-hidden="true">i</span></summary><div class="dg-m">${blocks(more)}</div></details>` : `<div class="dg"><div class="dg-h">${head}</div></div>`;
      }
      out += `<div class="dgs">${rows}</div>`; continue;
    }
    if (/^\s*\|/.test(l)) {
      const t = []; while (i < lines.length && /^\s*\|/.test(lines[i])) t.push(lines[i++]);
      out += tableHtml(t); continue;
    }
    if (ITEM.test(l)) {
      const root = [], path = [];
      while (i < lines.length && lines[i].trim()) {
        const k = ITEM.exec(lines[i]);
        if (k) {
          const d = Math.min(depth(k[1]), path.length), it = { mk: k[2], lines: [k[3]], kids: [] };
          path.length = d; (d ? path[d - 1].kids : root).push(it); path.push(it);
        } else if (/^\s/.test(lines[i]) && path.length) path[path.length - 1].lines.push(lines[i].trim());
        else break;
        i++;
      }
      out += listHtml(root); continue;
    }
    const p = [];
    while (i < lines.length && lines[i].trim() && !/^(#|>|@\s|%\s|\s*\||---+\s*$)/.test(lines[i]) && !(ITEM.test(lines[i]))) p.push(lines[i++]);
    out += `<p>${(p.length ? p : [lines[i++]]).map(inline).join('<br>')}</p>`;
  }
  return out;
}

// "=== כותרת" פותח כרטיס נפרד מתחת למסמך (דגשים והערות).
export function mdHtml(text, opts) {
  GRID = !!(opts && opts.grid);
  const parts = [{ t: '', l: [] }];
  for (const l of String(text || '').replace(/\r/g, '').split('\n')) {
    const m = /^===\s+(.*)$/.exec(l);
    if (m) parts.push({ t: m[1], l: [] }); else parts[parts.length - 1].l.push(l);
  }
  return parts.filter(p => p.t || p.l.some(x => x.trim())).map(p => p.t
    ? `<section class="paper notes"><h2>${inline(p.t)}</h2>${blocks(p.l)}</section>`
    : `<article class="paper">${blocks(p.l)}</article>`).join('');
}

// קובץ md: שורות הגדרה בין שני קווי "---" ואחריהן הטקסט.
export function parseMdFile(raw) {
  const s = String(raw).replace(/^﻿/, '').replace(/\r/g, ''), m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(s), meta = {};
  if (m) m[1].split('\n').forEach(l => { const k = l.indexOf(':'); if (k > 0) meta[l.slice(0, k).trim()] = l.slice(k + 1).trim(); });
  return { title: meta['כותרת'] || '', sub: meta['תת-כותרת'] || '', area: meta['תחום'] || '', sec: meta['סעיף'] ? meta['סעיף'].split('>').map(x => x.trim()) : [], md: (m ? m[2] : s).trim() };
}

export const mdPlain = t => String(t || '').replace(/\[([^\[\]]+)\]\(https?:[^\s()]+\)/g, '$1').replace(/\*\*|\+\+|!!|\/\//g, '').replace(/^@\s.*$/gm, '').replace(/^[#>=!+|%\s-]+/gm, '').replace(/\|/g, ' ');
