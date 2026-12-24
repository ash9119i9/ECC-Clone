// Runs every check, each in its own process. A two-year build needs about 4 GB, so at most two of them run at the same time, next to three small checks.
// node checks/run.js        everything, all four companies, about an hour
// node checks/run.js quick  without the two-year builds, about 20 minutes
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { ORDER } from '../areas/index.js';
const root = new URL('..', import.meta.url).pathname;
const large = process.argv[2] === 'quick' ? [] : ['ravi', 'nova', 'check-b', 'zed'].map(s => 'checks/system.js ' + s);
const jobs = ['setup/check.js', 'modules/mm.check.js', 'modules/fi.check.js', 'landscape/check.js', 'connector/check.js', 'checks/repeat.js', 'checks/score.js', 'areas/finance/check-ledger.js', 'areas/edges/age/check.js', 'areas/edges/programs/check.js', ...ORDER.map(a => `areas/${a}/check.js`).filter(f => existsSync(root + f))];
const one = j => new Promise(done => { const t = performance.now(), [f, ...a] = j.split(' '); if (!existsSync(root + f)) return done([j, 1, 0, 'missing']);
  const p = spawn(process.execPath, ['--no-warnings', root + f, ...a], { cwd: root }); let out = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d); p.on('close', c => done([j, c, performance.now() - t, out])); }), res = [];
const work = queue => async () => { while (queue.length) res.push(await one(queue.shift())); }; await Promise.all([work(large), work(large), work(jobs), work(jobs), work(jobs)].map(f => f()));
for (const [j, c, ms, out] of res) { console.log(`${c ? 'FAIL' : 'ok  '} ${j} (${(ms / 1000).toFixed(1)} s)`); if (c) console.log(out.split('\n').slice(-25).map(l => '     ' + l).join('\n')); }
process.exit(res.some(r => r[1]) ? 1 : 0);
