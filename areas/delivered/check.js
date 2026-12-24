// node areas/delivered/check.js [seed]      builds the thin two years (areas/edges/check.js), counts everything this area wrote again, and lists the tables that are still empty by group (sorting.json).
// node areas/delivered/check.js ravi FILE   takes a finished database instead of building one
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tables } from '../../core/dictionary.js';
import { isView } from '../../core/views.js';
import { wrongValues } from './values.js';
const [seed = 'ravi', file, save] = process.argv.slice(2), { verify } = await import('./verify.js'), S = JSON.parse(readFileSync(new URL('sorting.json', import.meta.url))), t0 = performance.now(); let sys, c, clock = [];
if (file && file !== 'build') { const { Db } = await import('../../core/db.js'), { company } = await import('../../setup/company.js'); sys = { db: new Db(file, { readOnly: true }) }; c = company(seed); }
else { const { build } = await import('../../build.js'), { AREAS } = await import('../index.js'), b = build(seed, { memory: true, thin: true }); ({ sys, c } = b); clock = b.summary.clock; const { LATE, STEPS } = await import('./index.js'), mine = AREAS.find(a => a.name === 'delivered'); assert.ok(mine, 'the area is in the build'); for (const s of LATE) s(sys, c); console.log(`built in ${Math.round((performance.now() - t0) / 1000)} s; steps of this area: ${STEPS.map(s => `${s.name} ${s.ms ?? ''}`.trim()).join(', ')} ms`); if (save) (await import('node:fs')).rmSync(save, { force: true }), sys.db.sql.exec(`VACUUM INTO '${save}'`); }
const { db } = sys, t1 = performance.now(); console.log(verify(sys, c, assert).map(x => x.join(' ')).join(', '), `= ${Math.round(performance.now() - t1)} ms, all agree`);
// Fixed values: what the domains list against what stands in the tables
{ const t = performance.now(), { fields, wrong } = wrongValues(db); assert.deepEqual(wrong, [], 'values the domain does not know (exceptions with their reason: KNOWN in values.js)'); console.log(`${fields} fields with fixed values: none wrong, ${Math.round((performance.now() - t) / 1000)} s`); }
// Every table has one place in the sorting, and none is said to be rightly empty while this area fills it
const place = new Map(); for (const [kind, l] of Object.entries(S)) if (Array.isArray(l)) for (const g of l) for (const t of g.tables.split(' ')) { assert.ok(!place.has(t), `${t} is sorted twice`); assert.ok(tables[t], `${t} is a table`); place.set(t, [kind, g]); }
const empty = new Set(Object.values(tables).filter(t => (t.category !== 'INTTAB' && !db.query(`SELECT 1 FROM "${t.name}" LIMIT 1`).length)).map(t => t.name)), out = {};
for (const [t, [kind]] of place) { const o = out[kind] ??= [0, 0]; o[0]++; if (empty.has(t)) o[1]++; } console.log('sorted tables, and how many of them are empty in this build:', Object.entries(out).map(([k, v]) => `${k} ${v[0]} (${v[1]})`).join(', '), `| all empty tables here: ${empty.size} of ${Object.values(tables).filter(t => t.category !== 'INTTAB').length}`);
const gone = [...S.filled, ...S.added.filter(g => g.filled)].flatMap(g => g.tables.split(' ')).filter(t => empty.has(t)); console.log('filled by this area, empty here:', gone.join(' ') || 'none');
