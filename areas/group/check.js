// Tests the large company. node areas/group/check.js [seed] [days] [plants]      for example: ravi 60 2 (two factories, a distribution centre and a service plant), ravi 730 all
// An answer that can't be written doesn't stop the build: it is named with the other faults. LOOK=/path/file.mjs calls the default function of that file with the finished system, for a closer look.
// DISK=1 builds into systems/SEED-large instead of memory, for the whole company over two years. ECC_GROUP_TOPICS=01,03 builds only these topics. FAST=1 leaves out the work of the normal company (its settings and master data are there)
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
const [seed = 'ravi', days = '60', size = '2'] = process.argv.slice(2); if (size !== 'all') process.env.ECC_GROUP = size;
const { alive } = await import('./alive.js'), { exists } = await import('../chains/steps.js');
const { build } = await import('../../build.js'), { reconcile } = await import('../../modules/reports.js'), { TOPICS } = await import('./index.js'), { AREAS } = await import('../index.js'), { measure } = await import('../../checks/measure.js');
const { TOPICS: CHAINS } = await import('../chains/index.js'), broken = []; for (const [n, l] of [['', AREAS.filter(a => !['chains', 'group'].includes(a.name))], ['chains ', CHAINS], ['group ', TOPICS]]) for (const t of l) if (t.derive) { const f = t.derive; t.derive = (...a) => { try { return f(...a); } catch (e) { broken.push(`answer key ${n}${t.name || t.nr}: ${e.stack.slice(0, 400)}`); } }; }
const t0 = performance.now(), thin = !!process.env.FAST, late = thin && (await import('./thin.js')).thinToo(AREAS), { sys, c, summary, finish } = build(seed, { memory: !process.env.DISK, scale: 'large', days: +days, thin }), { db } = sys, bad = [], ok = (x, m) => { if (!x) bad.push(m); }, one = (s, ...a) => db.query(s, ...a)[0]; if (late) late(sys, c); bad.push(...broken);
const G = sys.group, werks = G.plants.map(p => p.werks), inG = werks.map(w => `'${w}'`).join(',');
const books = reconcile(db).filter(x => !thin || !/^(PCA|COPA)/.test(x.check || '')); ok(!books.length, 'the books do not agree: ' + JSON.stringify(books.slice(0, 8)));
for (const a of [...AREAS.filter(a => !thin && a.name !== 'group'), ...TOPICS.map(t => ({ name: 'group ' + t.nr, verify: t.verify }))]) try { a.verify?.(sys, c, assert); } catch (e) { bad.push(`${a.name}: ${e.message.slice(0, 400)}`); }
// Every new plant lives, in every area (alive.js). With FAST=1 the program use isn't written, all else is
console.log(werks.join('  ')); bad.push(...alive(sys, c));
// The problems of the new plants (KINDS.md): each answer names an existing cause and what came of it. They need months; a short build names what it could not see
const long = +days >= 700 && werks.length > 8, late2 = [];
for (const t of TOPICS) for (const k of t.kinds || []) {
  const mine = sys.truth.filter(x => x.kind === k), alike = sys.truth.filter(x => x.kind === k + '_DECOY'), size = mine.map(x => x.chain?.length || 0), sum = mine.reduce((a, x) => a + (x.amount || 0), 0);
  console.log(`${t.nr} ${k}: ${mine.length} (+${alike.length} look-alikes), ${size.length ? `${Math.min(...size)} to ${Math.max(...size)} steps, ${(sum / 1e5).toFixed(1)} lakh` : 'not yet'}`);
  if (!long) { if (!mine.length || !alike.length) late2.push(k); } else { ok(mine.length >= 3 && mine.length <= 12, `${k}: ${mine.length} answers, 3 to 12 expected`); ok(alike.length, `${k} has no look-alike`); }
  ok(new Set(mine.map(x => x.key)).size === mine.length, `${k} has an answer twice`); ok(!mine.some(x => alike.some(y => y.key === x.key)), `${k}: one key is an answer and a look-alike`);
  for (const x of mine) { ok(x.chain?.length >= 3 && x.chain.length <= 40, `${k} ${x.key}: ${x.chain?.length} steps`); ok(x.amount > 0 && x.amount < 2e7, `${k} ${x.key}: amount ${x.amount}`); ok(x.fact, `${k} ${x.key} says nothing`); for (const s of x.chain || []) ok(exists(db, s), `${k} ${x.key}: ${s} does not exist`); }
}
if (late2.length) console.log(`too short to see answers and look-alikes of: ${late2.join(', ')}`);
const words = /planted|decoy|duplicate vendor|ground.?truth|simulat|answer key|fraud/i; for (const [t, f] of [['BKPF', 'BKTXT'], ['BSEG', 'SGTXT'], ['LFA1', 'NAME1'], ['KNA1', 'NAME1'], ['MAKT', 'MAKTX'], ['MKPF', 'BKTXT'], ['EKPO', 'TXZ01'], ['CSKT', 'LTEXT'], ['T001W', 'NAME1']]) for (const r of db.query(`SELECT DISTINCT "${f}" v FROM "${t}"`)) ok(!words.test(r.v), `${t}-${f} gives a hint: ${r.v}`);
const count = (t, f = 'WERKS') => one(`SELECT COUNT(*) n FROM "${t}" WHERE "${f}" IN (${inG})`).n; console.log(`${werks.length} new plants: ` + [['MARC'], ['EKPO'], ['MSEG'], ['VBAP'], ['LIPS'], ['AUFK'], ['BSEG'], ['EQUI', 'SWERK']].filter(([t]) => existsSync(new URL('../../dictionary/tables.json', import.meta.url)) && db.table(t)).map(([t, f]) => { try { return `${t} ${count(t, f)}`; } catch { return `${t} -`; } }).join(', '));
console.log(`all plants: suppliers ${db.count('LFA1')}, customers ${db.count('KNA1')}, materials ${db.count('MARA')}, ledger lines ${db.count('BSEG')}, ${summary.steps} steps`); console.log('clock', summary.clock.map(([n, ms]) => `${n} ${(ms / 1000).toFixed(1)} s`).join(', '), `memory ${(process.memoryUsage().rss / 2 ** 30).toFixed(1)} GB`);
const refused = Object.entries(summary.refused).sort((a, b) => b[1] - a[1]), n = refused.reduce((a, x) => a + x[1], 0); console.log(`refused ${n} of ${summary.steps}:`, refused.slice(0, 15).map(x => x.join(' x')).join(' | ')); ok(n < Math.max(30, summary.steps * 0.03), `${n} of ${summary.steps} steps refused`);
if (+days >= 300) for (const m of measure(db, c.end)) { console.log(`  ${m.name}: ${(m.got * 100).toFixed(1)}%, real company ${(m.want * 100).toFixed(1)}%`); ok(m.ok, `${m.name} is too far from the measured company`); }
const kinds = readFileSync(new URL('../group/KINDS.md', import.meta.url), 'utf8'); for (const t of TOPICS) for (const k of t.kinds || []) ok(kinds.includes(`| ${k} |`), `${k} is not in KINDS.md`);
if (process.env.LOOK) await (await import(process.env.LOOK)).default({ sys, c, summary, finish, bad }); console.log(`${((performance.now() - t0) / 1000).toFixed(0)} s`); if (bad.length) { console.log(`\n${bad.length} FAILED\n` + bad.slice(0, 40).map(b => '- ' + b).join('\n')); process.exit(1); } console.log('all fine');
