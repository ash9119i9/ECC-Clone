// Tests one or more areas quickly, without the custom code and messages: node checks/area.js sales,production [seed] [days]
import assert from 'node:assert/strict';
const [names, seed = 'ravi', days = '150'] = process.argv.slice(2); process.env.ECC_AREAS = names;
const { build } = await import('../build.js'), { reconcile } = await import('../modules/reports.js'), { AREAS } = await import('../areas/index.js');
const t = performance.now(), { sys, c, summary } = build(seed, { memory: true, days: +days, plain: true }), { db } = sys;
console.log(`${names}, ${seed}, ${days} days: ${summary.steps} steps in ${((performance.now() - t) / 1000).toFixed(1)} s, ${summary.clock.map(x => x.join(' ')).join(', ')} ms`);
console.log('refused', summary.refused);
assert.deepEqual(reconcile(db), [], 'the books must agree'); for (const a of AREAS) a.verify?.(sys, c, assert); console.log('books agree, rules held');
