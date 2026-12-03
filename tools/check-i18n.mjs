// Fordítás-ellenőrző / translation checker
// Használat / usage:  node tools/check-i18n.mjs
// Kilistázza a JS-ben T("...")-vel jelölt, de az angol szótárból hiányzó szövegeket,
// a szótár fölösleges kulcsait és a {0} helyőrzők eltéréseit.
import { readFileSync } from 'node:fs';
const root = new URL('..', import.meta.url);
const read = p => readFileSync(new URL(p, root), 'utf8');
const used = new Set();
for (const f of ['js/course.js', 'js/pad.js', 'js/advanced.js', 'js/padpro.js']) {
  for (const m of read(f).matchAll(/\bT\(("(?:[^"\\]|\\.)*")/g)) used.add(JSON.parse(m[1]));
}
const win = {};
new Function('window', read('js/i18n/en.js'))(win);
const dict = win.I18N;
const ph = s => (s.match(/\{\d+\}/g) || []).sort().join();
const missing = [...used].filter(k => !(k in dict));
const unused = Object.keys(dict).filter(k => !used.has(k));
const bad = [...used].filter(k => k in dict && ph(k) !== ph(dict[k]));
console.log(`${used.size} szöveg a kódban, ${Object.keys(dict).length} az angol szótárban`);
if (missing.length) console.log('\nHIÁNYZIK / missing:\n' + missing.map(k => '  ' + JSON.stringify(k)).join('\n'));
if (unused.length) console.log('\nNEM HASZNÁLT / unused:\n' + unused.map(k => '  ' + JSON.stringify(k)).join('\n'));
if (bad.length) console.log('\nHELYŐRZŐ ELTÉRÉS / placeholder mismatch:\n' + bad.map(k => '  ' + JSON.stringify(k)).join('\n'));
process.exit(missing.length || bad.length ? 1 : 0);
