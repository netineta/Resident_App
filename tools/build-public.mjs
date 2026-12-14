// יוצר את content/public.json (גרסת ההדגמה) מתוך קובץ תוכן מלא.
// שימוש: node tools/build-public.mjs path/to/content.json
import fs from 'fs';
import { stripPublic } from '../js/shared.js';
const full = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
fs.writeFileSync(new URL('../content/public.json', import.meta.url), JSON.stringify(stripPublic(full), null, 1));
console.log('content/public.json updated');
