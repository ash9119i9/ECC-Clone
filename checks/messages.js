// Every message number that the code uses must stand in landscape/messages.txt with a text that fits. Run: node checks/messages.js. Reads the source only, a second.
// A new message: take class, number and text from the page of the message class at www.sapdatasheet.org and add the line. No fitting one: 00 398 with a text of our own, and a line in checks/messages.md.
import { readFileSync, readdirSync } from 'node:fs';
const ROOT = new URL('../', import.meta.url), list = new Map(readFileSync(new URL('landscape/messages.txt', ROOT), 'utf8').split('\n').map(l => l.match(/^(\w+) (\d{3}) (.*)$/)).filter(Boolean).map(m => [m[1] + m[2], m[3]]));
const files = d => readdirSync(new URL(d, ROOT), { withFileTypes: true }).flatMap(f => f.isDirectory() ? files(`${d}${f.name}/`) : f.name.endsWith('.js') && !f.name.endsWith('check.js') ? [d + f.name] : []);
// The text from its opening quote on, every ${...} replaced by one sign that stands for a value.
const VALUE = '\u0001'; function textAt(s, i) { const q = s[i++]; let out = '', depth = 0; for (; i < s.length; i++) { if (!depth && s[i] === q) return out; if (!depth && q === '`' && s[i] === '$' && s[i + 1] === '{') { depth = 1; i++; out += VALUE; continue; } if (depth) { if (s[i] === '{') depth++; else if (s[i] === '}') depth--; continue; } if (s[i] === '\\') i++; out += s[i]; } }
const plain = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*'), fits = (text, sap) => new RegExp(`^${sap.split(/&\d?|\$\d?/).map(plain).join('.*')}$`, 'i').test(text);
let uses = 0; const bad = [], seen = new Set();
for (const f of ['areas/', 'modules/', 'core/'].flatMap(files)) {
  const s = readFileSync(new URL(f, ROOT), 'utf8');
  for (const m of s.matchAll(/(?:error|warning)\((?:ctx, )?'(\w+)', '(\d{3})', (?=['"`])|=> \['(\w+)', '(\d{3})', (?=`)/g)) {
    const code = (m[1] ?? m[3]) + (m[2] ?? m[4]), text = textAt(s, m.index + m[0].length), sap = list.get(code), at = `${f}:${s.slice(0, m.index).split('\n').length}`; uses++; seen.add(code);
    if (!sap) bad.push(`${at} ${code} is not in landscape/messages.txt: ${text.replaceAll(VALUE, '…')}`); else if (!fits(text, sap)) bad.push(`${at} ${code} is "${sap}" in SAP, here "${text.replaceAll(VALUE, '…')}"`);
  }
}
for (const [k, t] of list) if (t.length > 73) bad.push(`${k} is longer than T100-TEXT`);
for (const b of bad) console.log(b);
console.log(`${uses} messages in the code, ${seen.size} numbers, ${list.size} in the list, ${bad.length} wrong`); if (bad.length) process.exitCode = 1;
