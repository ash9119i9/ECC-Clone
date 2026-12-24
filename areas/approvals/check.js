// Checks of the workflow engine and of the approvals: node --no-warnings areas/approvals/check.js [seed]
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
process.env.ECC_AREAS ??= 'finance,logistics,maintenance,approvals'; const seed = process.argv[2] || 'ravi', { build } = await import('../../build.js'), W = await import('./engine.js');
// ---- the engine by itself: a small build without orders, then one workflow by hand
{
  const { sys, c } = build(seed, { memory: true, days: 1, plain: true }), { db } = sys, U = sys.users, day = '20241210', [boss, buyer] = [U.plantHead[1000], U.buyers[0]], fd = U.financeDirector; sys.checkAuth = false; sys.approvals.h = null;
  sys.register({ TEST: (ctx, p) => p.fn(ctx) }); const go = (user, fn, date = day, time = '110000') => sys.run('TEST', { user, date, time }, { fn }), ok = r => { assert.ok(r.ok, r.message); return r.result; };
  let flow, item; ok(go(buyer, ctx => { flow = W.start(ctx, { wf: 'WS90000099', objtype: 'BUS2012', key: '4500000001', text: 'Release of purchase order 4500000001' }); item = W.ask(ctx, flow, { task: 'TS90000099', text: 'Release purchase order 4500000001', agents: [boss], due: { remind: 3, escalate: 7 } }); }));
  assert.equal(W.openItems(db, { user: boss }).some(x => x.WI_ID === item), true, 'the item is in the inbox before the decision'); assert.match(go(buyer, ctx => W.decide(ctx, item, { how: 'approve' })).message, /^SWF_RUN808/); assert.equal(W.headOf(db, item).WI_STAT, 'READY');
  ok(go(boss, ctx => W.substitute(ctx, { user: boss, rep: fd, to: '20241231' }))); assert.ok(W.who(db, item, day).substitutes.includes(fd)); assert.ok(W.inboxOf(db, fd, day).some(x => x.WI_ID === item && x.as === boss)); assert.ok(!W.inboxOf(db, fd, '20250115').some(x => x.WI_ID === item && !W.substitutesOf(db, boss, '20250115').includes(fd)));
  ok(sys.run('RSWWDHEX', { user: 'WF-BATCH', date: '20241214', time: '090000' })); assert.equal(W.headOf(db, item).WI_DH_STAT, '8997'); assert.ok(db.count('SOOD', { OWNNAM: 'WF-BATCH' }) > 0, 'a reminder was sent');
  ok(sys.run('RSWWDHEX', { user: 'WF-BATCH', date: '20241218', time: '090000' })); assert.equal(W.headOf(db, item).WI_DH_STAT, '8998'); const up = W.superior(db, boss, day)?.user; if (up) assert.ok(W.who(db, item, day).agents.includes(up), 'the superior has it too');
  ok(go(fd, ctx => W.decide(ctx, item, { how: 'reject', text: 'Price is too high' }))); const w = W.headOf(db, item); assert.equal(w.WI_STAT, 'COMPLETED'); assert.equal(w.WI_AAGENT, fd); assert.equal(db.count('SWWUSERWI', { WI_ID: item }), 0); assert.match(go(fd, ctx => W.decide(ctx, item, {})).message, /^WL712/);
  ok(go(fd, ctx => W.finish(ctx, flow))); assert.equal(W.headOf(db, flow).WI_STAT, 'COMPLETED'); assert.deepEqual(W.reconcile(db), []); console.log('the engine works');
}
// ---- the two parts, side by side: the history, every step by hand, the hidden problems
const run = part => new Promise(done => { const file = new URL(`./${part}/check.js`, import.meta.url); if (!existsSync(file)) return done(); const { ECC_AREAS, ...env } = process.env, p = spawn(process.execPath, ['--no-warnings', file.pathname, seed], { env, stdio: 'inherit' }); p.on('close', code => { if (code) { process.exitCode = 1; console.error(`${part}: not passed`); } done(); }); });
await Promise.all([run('buying'), run('other')]);
