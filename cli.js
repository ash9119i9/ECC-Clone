// node cli.js build [seed] | serve [seed] [port] | screens [seed] [port] | report [seed] PROGRAM | score [seed] findings.json | info [seed]
import { existsSync, readFileSync } from 'node:fs';
const [cmd, ...a] = process.argv.slice(2), here = p => new URL(p, import.meta.url).pathname;
const seedOf = x => x && /^[a-z0-9-]{1,30}$/i.test(x) ? x : 'ravi', dir = s => here(`./systems/${s}/`);
const need = s => { if (!existsSync(dir(s) + 'ecc.db')) { console.error(`No system "${s}" yet. Run: node cli.js build ${s}`); process.exit(1); } };

if (cmd === 'build') {
  const seed = seedOf(a[0]), { build } = await import('./build.js'), { reconcile } = await import('./modules/reports.js'), t = performance.now();
  const b = build(seed, { log: m => console.log('  ' + m) }), bad = reconcile(b.sys.db);
  if (bad.length) { console.error('The books do not agree:', bad.slice(0, 10)); process.exit(1); }
  b.finish(); const n = x => b.sys.db.count(x).toLocaleString('en-IN');
  console.log(`\n${b.c.name}, seed "${seed}", built in ${((performance.now() - t) / 1000).toFixed(1)} s. The books agree.`);
  console.log(`Orders ${n('EKKO')}, lines ${n('EKPO')}, goods documents ${n('MKPF')}, invoices ${n('RBKP')}, accounting documents ${n('BKPF')}, ledger lines ${n('BSEG')}, changes ${n('CDHDR')}`);
  console.log(`Hidden items in the answer key: ${b.sys.truth.length}`); console.log('Refused by SAP rules:', b.summary.refused); b.sys.close();
} else if (cmd === 'serve') {
  const seed = seedOf(a[0]); need(seed); const { serve } = await import('./connector/server.js'), { createRfc } = await import('./connector/rfc-server.js');
  await serve(createRfc(dir(seed) + 'ecc.db', { usage: JSON.parse(readFileSync(dir(seed) + 'usage.json')), sources: new Map(Object.entries(JSON.parse(readFileSync(dir(seed) + 'sources.json')))) }), Number(a[1]) || 4700);
} else if (cmd === 'screens') {
  const seed = seedOf(a[0]); need(seed); const { serve } = await import('./screens/server.js'), s = await serve(dir(seed), Number(a[1]) || 4701).catch(e => { console.error(e.code === 'EADDRINUSE' ? 'This port is in use. Give another one: node cli.js screens ' + seed + ' 4702' : e.message); process.exit(1); });
  console.log(`Screens of "${seed}": http://127.0.0.1:${s.address().port}/`);
} else if (cmd === 'report') {
  const [seed, prog] = a.length > 1 ? [seedOf(a[0]), a[1]] : ['ravi', a[0]]; need(seed); const { runReport } = await import('./landscape/abap/run.js');
  console.log((await runReport(dir(seed) + 'ecc.db', prog, {})).join('\n'));
} else if (cmd === 'score') {
  const [seed, file] = a.length > 1 ? [seedOf(a[0]), a[1]] : ['ravi', a[0]], { score, load } = await import('./truth/score.js');
  const pct = x => x === null ? '' : Math.round(x * 100) + '%';
  console.table(score(load(here(`./truth/answers/${seed}.json`)), load(file)).map(r => ({ part: r.sub, kind: r.kind, hidden: r.planted, found: r.found, 'share found': pct(r.recall), 'false alarms': r.falseAlarms, fooled: r.fooled, 'share right': pct(r.precision) })));
} else console.log('node cli.js build [seed] | serve [seed] [port] | screens [seed] [port] | report [seed] PROGRAM | score [seed] findings.json');
