// The same seed must give the same system, row for row, and another seed another one. 150 days, which crosses a fiscal year end.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { build } from '../build.js';
const print = seed => { const { sys } = build(seed, { memory: true, days: 150 }), h = createHash('sha256'); for (const { name } of sys.db.sql.prepare(`SELECT name FROM sqlite_master WHERE type='table' ORDER BY name`).all()) for (const r of sys.db.sql.prepare(`SELECT * FROM "${name}"`).iterate()) h.update(JSON.stringify(r)); h.update(JSON.stringify([sys.truth, [...sys.usage]])); sys.close(); return h.digest('hex'); };
const a = print('repeat'); assert.equal(print('repeat'), a, 'two builds of one seed differ'); assert.notEqual(print('other'), a); console.log('repeatable');
