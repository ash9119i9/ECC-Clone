// node cli.js build [seed] [--scale large] [--size N] [--years N] [--days N] | serve [seed] [port] [dev|qas] [--slow ROWS] [--odp 1] | screens [seed] [port] | report [seed] PROGRAM | score [seed] findings.json | info [seed]
import { existsSync, readFileSync } from 'node:fs';
const [cmd, ...rest] = process.argv.slice(2), a = [], opt = {}, here = p => new URL(p, import.meta.url).pathname;
const seedOf = x => x && /^[a-z0-9-]{1,30}$/i.test(x) ? x : 'ravi', dir = s => here(`./systems/${s}/`);
// Options with a number: --size 2
const OPTIONS = { build: { scale: ['large'], size: [1, 5], years: [5, 13], days: [1, 730] }, serve: { slow: [1, 1e9], odp: [0, 1] } };
for (let i = 0; i < rest.length; i++) {
  if (!rest[i].startsWith('--')) { a.push(rest[i]); continue; }
  const [k, v = rest[++i]] = rest[i].slice(2).split('='), range = OPTIONS[cmd]?.[k]; if (range?.[0] === v) { opt[k] = v; continue; } if (!range || typeof range[0] === 'string' || !(+v >= range[0] && +v <= range[1])) { console.error(typeof range?.[0] === 'string' ? `--${k} can only be: ${range.join(', ')}` : range ? `--${k} needs a number from ${range[0]} to ${range[1]}` : `${cmd} has no option --${k}`); process.exit(1); } opt[k] = +v;
}
const need = s => { if (!existsSync(dir(s) + 'ecc.db')) { console.error(`No system "${s}" yet. Run: node cli.js build ${s}`); process.exit(1); } };

if (cmd === 'build') {
  const seed = seedOf(a[0]), { build } = await import('./build.js'), { reconcile } = await import('./modules/reports.js'), t = performance.now();
  const b = build(seed, { ...opt, log: m => console.log('  ' + m) }), bad = reconcile(b.sys.db);
  if (bad.length) { console.error('The books do not agree:', bad.slice(0, 10)); process.exit(1); }
  b.finish(); const n = x => b.sys.db.count(x).toLocaleString('en-IN');
  console.log(`\n${b.c.name}, seed "${seed}", built in ${((performance.now() - t) / 1000).toFixed(1)} s. The books agree.`);
  console.log(`Orders ${n('EKKO')}, lines ${n('EKPO')}, goods documents ${n('MKPF')}, invoices ${n('RBKP')}, accounting documents ${n('BKPF')}, ledger lines ${n('BSEG')}, changes ${n('CDHDR')}`);
  console.log(`Hidden items in the answer key: ${b.sys.truth.length}`); console.log('Refused by SAP rules:', b.summary.refused); b.sys.close();
} else if (cmd === 'serve') {
  // The development system is client 100, the test system 800 like production
  const kind = ['dev', 'qas'].includes(a.at(-1)) ? a.pop() : '', seed = seedOf(a[0]), at = dir(seed) + (kind && kind + '/'); need(seed); if (!existsSync(at + 'ecc.db')) { console.error(`"${seed}" was built without a ${kind} system. Build it again`); process.exit(1); }
  const { serve } = await import('./connector/server.js'), { createRfc } = await import('./connector/rfc-server.js');
  const s = await serve(createRfc(at + 'ecc.db', { usage: JSON.parse(readFileSync(at + 'usage.json')), sources: new Map(Object.entries(JSON.parse(readFileSync(at + 'sources.json')))), ...(kind === 'dev' && { mandt: '100' }), slowReads: opt.slow, odp: opt.odp === 1 }), Number(a[1]) || 4700);
  console.log(`Read-only RFC stand-in of "${seed}"${kind && ` (${kind})`} on http://127.0.0.1:${s.address().port}/rfc`);
} else if (cmd === 'screens') {
  const seed = seedOf(a[0]); need(seed); const { serve } = await import('./screens/server.js'), s = await serve(dir(seed), Number(a[1]) || 4701).catch(e => { console.error(e.code === 'EADDRINUSE' ? 'This port is in use. Give another one: node cli.js screens ' + seed + ' 4702' : e.message); process.exit(1); });
  console.log(`Screens of "${seed}": http://127.0.0.1:${s.address().port}/`);
} else if (cmd === 'report') {
  const [seed, prog] = a.length > 1 ? [seedOf(a[0]), a[1]] : ['ravi', a[0]]; need(seed); const { runReport } = await import('./landscape/abap/run.js');
  console.log((await runReport(dir(seed) + 'ecc.db', prog, {})).join('\n'));
} else if (cmd === 'score') {
  const [seed, file] = a.length > 1 ? [seedOf(a[0]), a[1]] : ['ravi', a[0]], { score, load } = await import('./truth/score.js');
  const pct = x => x === null ? '' : Math.round(x * 100) + '%';
  console.table(score(load(here(`./truth/answers/${seed}.json`)), load(file)).map(r => ({ part: r.sub, kind: r.kind, hidden: r.planted, found: r.found, 'share found': pct(r.recall), 'false alarms': r.falseAlarms, fooled: r.fooled, 'share right': pct(r.precision), 'chain named': pct(r.chain), 'wrong steps': r.wrongSteps || '' })));
} else console.log('node cli.js build [seed] [--scale large] [--size N] [--years N] [--days N] | serve [seed] [port] [dev|qas] [--slow ROWS] [--odp 1] | screens [seed] [port] | report [seed] PROGRAM | score [seed] findings.json');
