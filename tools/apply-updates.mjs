// מחיל על content/public.json את העדכונים שב-content/updates/updates.json ועוד לא הוחלו.
// שימוש: node tools/apply-updates.mjs
import fs from 'fs';
import { pendingUpdates, applyContentUpdate } from '../js/shared.js';
const p = new URL('../content/public.json', import.meta.url);
const c = JSON.parse(fs.readFileSync(p, 'utf8'));
const list = pendingUpdates(c, JSON.parse(fs.readFileSync(new URL('../content/updates/updates.json', import.meta.url), 'utf8')));
list.forEach(u => applyContentUpdate(c, u));
fs.writeFileSync(p, JSON.stringify(c, null, 1));
console.log('applied:', list.map(u => u.id).join(', ') || 'none');
