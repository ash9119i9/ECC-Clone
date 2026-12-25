// Tests the problems that cross areas. node areas/chains/check.js [seed] [topics]        two years in about two minutes: full settings and master data, only finance, approvals, hard cases and chains happen
// node areas/chains/check.js ravi 11,12 full 200                                          200 days with everybody else's work as well
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { exists } from './steps.js';
const [seed = 'ravi', topics, full, days] = process.argv.slice(2); if (topics && topics !== 'all') process.env.ECC_CHAINS = topics;
const { build } = await import('../../build.js'), { reconcile } = await import('../../modules/reports.js'), { TOPICS } = await import('./index.js'), { AREAS } = await import('../index.js');
const t0 = performance.now(), { sys, c, summary } = build(seed, { memory: true, thin: !full, days: full && days ? +days : undefined }), { db } = sys, kindsText = readFileSync(new URL('KINDS.md', import.meta.url), 'utf8'), bad = [];
const ok = (x, m) => { if (!x) bad.push(m); }, books = reconcile(db).filter(x => full || !/^(PCA|COPA)/.test(x.check || '')) /* controlling doesn't work in the thin mode */; ok(!books.length, 'the books do not agree: ' + JSON.stringify(books.slice(0, 5))); for (const a of AREAS) try { if (full || ['chains', 'finance'].includes(a.name)) a.verify?.(sys, c, assert); } catch (e) { bad.push(`${a.name}: ${e.message.slice(0, 400)}`); }
// These problems need months to unfold. A shorter build only shows that they get on with everybody else's work; it names what it could not see
const short = !!(full && days && +days < 700), late = [];
for (const t of TOPICS) for (const k of t.kinds || []) {
  const mine = sys.truth.filter(x => x.kind === k), alike = sys.truth.filter(x => x.kind === k + '_DECOY'); console.log(`${t.nr} ${k}: ${mine.length} (+${alike.length} look-alikes), steps ${mine.map(x => x.chain?.length).join(' ')}, amounts ${mine.map(x => x.amount ?? '-').join(' ')}`);
  if (short) { if (!mine.length || !alike.length) late.push(k); } else ok(mine.length, `${k} has no answer`); ok(kindsText.includes(`| ${k} |`), `${k} is not in KINDS.md`); ok(short || alike.length || t.noLookAlike?.includes(k), `${k} has no look-alike`); ok(new Set(mine.map(x => x.key)).size === mine.length, `${k} has an answer twice`);
  for (const x of mine) { ok(x.chain?.length >= 3, `${k} ${x.key}: a chain has at least three steps`); for (const s of x.chain || []) ok(exists(db, s), `${k} ${x.key}: ${s} does not exist`); }
}
const words = /planted|decoy|duplicate vendor|ground.?truth|simulat|answer key|fraud/i; for (const [t, f] of [['BKPF', 'BKTXT'], ['BSEG', 'SGTXT'], ['LFA1', 'NAME1'], ['MAKT', 'MAKTX'], ['STXL', 'TDNAME'], ['EKPO', 'TXZ01']]) if (existsSync(new URL('../../dictionary/tables.json', import.meta.url))) for (const r of db.query(`SELECT DISTINCT "${f}" v FROM "${t}"`)) ok(!words.test(r.v), `${t}-${f} gives a hint: ${r.v}`);
if (late.length) console.log(`too short to see answers and look-alikes of: ${late.join(', ')}`); console.log('refused', JSON.stringify(summary.refused)); console.log(`${seed}, ${TOPICS.map(t => t.nr).join(',')}: ${((performance.now() - t0) / 1000).toFixed(0)} s`);
if (bad.length) { console.log(`\n${bad.length} FAILED\n` + bad.slice(0, 40).map(b => '- ' + b).join('\n')); process.exit(1); } console.log('all fine');
