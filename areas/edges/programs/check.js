// Runs the reports of row 11 for real and compares them with the tables: node areas/edges/programs/check.js [seed]. About a minute. Needs the npm packages of landscape/abap.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
process.env.ECC_EDGES = '11'; const seed = process.argv[2] || 'ravi', dir = mkdtempSync(tmpdir() + '/programs-'), file = dir + '/t.db';
const { build } = await import('../../../build.js'), { runReport } = await import('../../../landscape/abap/run.js'), { yearTotals } = await import('../11-programs.js');
try {
  const { sys } = build(seed, { memory: true, thin: true }), { db } = sys, T = k => sys.truth.filter(t => t.kind === k); db.sql.exec(`VACUUM INTO '${file}'`); const P = sys.ownPrograms, amount = l => Number(/(-?[\d,]+\.\d\d)\s*-?\s*$/.exec(l)[1].replaceAll(',', '')) * (/-\s*$/.test(l) ? -1 : 1), opts = { seed, sources: sys.sources };
  for (const t of T('PROG_YEAR_END_WRONG')) { const o = P.edge.find(o => o.name === t.key), [x] = yearTotals(db, o.edge.yearEnd, '1000').slice(-1), out = await runReport(file, o.name, { p_bukrs: '1000', [String(o.edge.yearEnd).startsWith('special') ? 'p_ryear' : 'p_gjahr']: x.y }, opts), shown = amount(out.at(-1)); assert.ok(Math.abs(Math.abs(shown) - Math.abs(x.a)) < 0.02, `${o.name} shows ${shown}, expected ${x.a}`); assert.ok(Math.abs(x.a - x.b) > 1); console.log(`${o.name} ${x.y}: shows ${shown}, the tables have ${x.b}`); }
  for (const t of T('PROG_CALLS_MISSING')) { const o = P.edge.find(o => o.name === t.key); if (!o.runs) continue; await runReport(file, o.name, {}, opts); const on = o.edge.off, more = { ...opts, date: '20261001' }; if (o.edge.kind === 'F') await assert.rejects(runReport(file, o.name, { [on]: 'X', ...(/p_days/.test(o.text) && { p_days: 400 }) }, more), `${o.name} should break off`); else assert.ok((await runReport(file, o.name, { [on]: 'X' }, more)).messages.some(m => m.includes(o.edge.missing))); console.log(`${o.name} runs, and breaks off at ${o.edge.missing}`); }
  for (const t of T('PROG_HARDCODED')) { const o = P.edge.find(o => o.name === t.key); const out = await runReport(file, o.name, /p_gjahr/i.test(o.text) ? { p_gjahr: '2025' } : {}, { ...opts, user: 'NOBODY' }); assert.ok(out.length, o.name); console.log(`${o.name}: ${out.at(-1).trim()}`); }
  console.log('the reports behave as the answers say');
} finally { rmSync(dir, { recursive: true, force: true }); }
