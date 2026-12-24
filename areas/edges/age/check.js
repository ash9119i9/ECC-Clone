// Tests of the options of row 15 on small builds in memory: more orders with size, fewer or more old years, reads that take too long. node areas/edges/age/check.js [seed]
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
process.env.ECC_EDGES = '15';
const [seed = 'ravi'] = process.argv.slice(2), { build } = await import('../../../build.js'), { reconcile } = await import('../../../modules/reports.js'), { createRfc } = await import('../../../connector/rfc-server.js');
const make = o => { const b = build(seed, { memory: true, thin: true, days: 40, ...o }), { db } = b.sys; assert.deepEqual(reconcile(db).filter(x => !/^(PCA|COPA)/.test(x.check || '')).slice(0, 5), [], `books of ${JSON.stringify(o)}`); return b; };
const years = db => db.query("SELECT DISTINCT RYEAR y FROM GLT0 WHERE BUKRS='1000' ORDER BY 1").map(x => x.y), n = (db, t) => db.count(t);

const one = make({ years: 5 }), a = one.sys.db; assert.equal(years(a)[0], '2022', 'five years begin in 2022');
const two = make({ size: 2 }), b = two.sys.db; assert.equal(years(b)[0], '2014', 'the default goes back to 2014'); assert.ok(two.sys.edges.more > 100, `only ${two.sys.edges.more} more orders`);
for (const t of ['EKKO', 'EKPO', 'MKPF', 'RBKP', 'BKPF']) { console.log(`${t}: size 1 ${n(a, t)}, size 2 ${n(b, t)}`); assert.ok(n(b, t) > n(a, t) + 50, `size 2 has not more in ${t}`); }

// The connector, with and without the time limit
const dir = mkdtempSync(join(tmpdir(), 'age-')), file = join(dir, 'ecc.db'); b.sql.exec(`VACUUM INTO '${file}'`);
try {
  const free = createRfc(file), busy = createRfc(file, { slowReads: 1000 }), read = (rfc, QUERY_TABLE, where, x = {}) => rfc.call('RFC_READ_TABLE', { QUERY_TABLE, FIELDS: [{ FIELDNAME: 'BUKRS' }], OPTIONS: where ? [{ TEXT: where }] : [], ...x }).TABLES.DATA.length, late = (...x) => assert.throws(() => read(busy, ...x), e => e.key === 'SYSTEM_FAILURE' && /Time limit exceeded/.test(e.message), x.join(' '));
  assert.ok(read(free, 'BSEG') > 1000); late('BSEG'); late('BSEG', "SGTXT = 'X'"); late('BSEG', '', { ROWCOUNT: 10, ROWSKIPS: 2000 }); late('BSEG', "BUKRS <> '1000'"); late('BSEG', "BUKRS = '1000' OR GJAHR = '2025'");
  assert.equal(read(busy, 'BSEG', '', { ROWCOUNT: 10 }), 10); assert.equal(read(busy, 'BSEG', "BUKRS = '1000' AND BELNR = '0'"), 0); assert.ok(read(busy, 'T001') > 1);
  const field = x => ({ FIELDS: [{ FIELDNAME: x }] }); assert.doesNotThrow(() => read(busy, 'MSEG', "MATNR = 'X'", field('MBLNR')), 'an index of MSEG begins with the material');
  if (b.count('MSEG') > 1000) late('MSEG', "AUFNR = 'X'", field('MBLNR'));
} finally { rmSync(dir, { recursive: true, force: true }); }
console.log('size, years and slow reads work');
