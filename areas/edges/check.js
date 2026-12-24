// Tests the hard cases. node areas/edges/check.js [seed] [rows]          two years in about a minute: full settings and master data, but only the hard cases and the month ends happen
// node areas/edges/check.js ravi 03,05 full                              with everybody else's work as well, as in a real build (about 15 minutes)
// COVERAGE.md is the list this has to fulfil. Every cell of it needs rows in the tables (build) and an entry in the answer key (edges).
import strict from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
const [seed = 'ravi', rows, full] = process.argv.slice(2); if (rows && rows !== 'all') process.env.ECC_EDGES = rows;
const { build } = await import('../../build.js'), { reconcile } = await import('../../modules/reports.js'), { ROWS } = await import('./index.js'), { AREAS } = await import('../index.js');
export function coverage(sys, c, ROWS, seen = sys.truth) {
  const bad = [], lines = [], of = k => seen.filter(t => t.kind === k).length;
  for (const r of ROWS) { if (!r.covers) { bad.push(`row ${r.nr} has no covers`); continue; }
    for (const [what, f] of Object.entries(r.covers.build)) { let n; try { n = f(sys.db, sys, c); } catch (e) { n = 'error: ' + e.message; } lines.push([r.nr, 'built', what, n]); if (!(n > 0)) bad.push(`row ${r.nr}: ${what} is missing (${n})`); }
    for (const [what, kinds] of Object.entries(r.covers.edges)) { const n = kinds.map(k => `${k} ${of(k)}${of(k + '_DECOY') ? ` (+${of(k + '_DECOY')} look-alikes)` : ''}`).join(', '); lines.push([r.nr, 'edge', what, n]); for (const k of kinds) if (!of(k)) bad.push(`row ${r.nr}: ${what} has no ${k}`); } }
  return { bad, lines };
}
// The checklist against what the row files say they cover: every phrase of COVERAGE.md must be there, word for word. A row may cover more.
export function checklist(ROWS, text = readFileSync(new URL('COVERAGE.md', import.meta.url), 'utf8')) {
  const list = new Map([...text.matchAll(/^\| (\d\d) \|[^|]+\|([^|]+)\|([^|]+)\|$/gm)].map(([, nr, ...cells]) => [nr, cells.map(x => x.split(';').map(y => y.trim()))])), bad = list.size === 15 ? [] : [`COVERAGE.md has ${list.size} rows, not 15`];
  for (const r of ROWS) (list.get(r.nr) || [[], []]).forEach((want, i) => { const part = ['build', 'edges'][i], have = Object.keys(r.covers?.[part] || {}); for (const w of want) if (!have.includes(w)) bad.push(`row ${r.nr}: "${w}" of COVERAGE.md is not in covers.${part}`); });
  return bad;
}
if (process.argv[1] === new URL(import.meta.url).pathname) {
  const t = performance.now(), { sys, c, summary } = build(seed, { memory: true, thin: full !== 'full' }), { db } = sys, wrong = [], soft = f => (...a) => { try { f(...a); } catch (e) { wrong.push(e.message.slice(0, 1200)); } }, assert = Object.assign(soft(strict), Object.fromEntries(['ok', 'equal', 'notEqual', 'deepEqual', 'match', 'doesNotMatch', 'throws'].map(k => [k, soft(strict[k])])));
  console.log(`${c.name}, ${seed}, ${summary.steps} steps in ${((performance.now() - t) / 1000).toFixed(1)} s: ${summary.clock.map(x => x.join(' ')).join(', ')} ms`); console.log('refused', summary.refused);
  const books = reconcile(db).filter(x => full === 'full' || !/^(PCA|COPA)/.test(x.check || '')); /* controlling fills profit centre accounting and profitability analysis, and it doesn't work in the thin mode */ if (books.length) console.log('books:', Object.entries(Object.groupBy(books, x => x.check || x.report + ' ' + x.name)).map(([k, l]) => `${k} ${l.length}`).join(', ')); assert.deepEqual(books.slice(0, 5), [], 'the books must agree'); for (const a of AREAS) if (a.name === 'edges' || full === 'full') a.verify?.(sys, c, assert);
  wrong.push(...checklist(ROWS)); if (!rows || rows === 'all') assert.equal(ROWS.length, 15, 'every row has its file'); const { bad, lines } = coverage(sys, c, ROWS); for (const l of lines) console.log(' ', l.join(' | ')); wrong.push(...bad);
  const read = f => readFileSync(new URL(f, import.meta.url), 'utf8'), text = read('../../truth/KINDS.md') + read('KINDS.md'), names = t => [...t.matchAll(/^\| ([A-Z][A-Z0-9_]+) \|/gm)].map(x => x[1]);
  const others = new Set([read('../../truth/KINDS.md'), ...AREAS.filter(a => a.name !== 'edges' && existsSync(new URL(`../${a.name}/KINDS.md`, import.meta.url))).map(a => read(`../${a.name}/KINDS.md`))].flatMap(names)); assert.deepEqual(names(read('KINDS.md')).filter((k, i, l) => others.has(k) || l.indexOf(k) !== i), [], 'a kind has one definition only');
  const mine = new Set(ROWS.flatMap(r => Object.values(r.covers?.edges || {}).flat())); for (const k of mine) assert.ok(text.includes(`| ${k} |`), `${k} is not defined in KINDS.md`);
  assert.equal(new Set(sys.truth.map(t => t.kind + t.key)).size, sys.truth.length, 'no answer twice');
  if (wrong.length) { console.log(`\n${wrong.length} FAILED\n` + wrong.map(w => '- ' + w).join('\n')); process.exit(1); } console.log('all hard cases are there');
}
