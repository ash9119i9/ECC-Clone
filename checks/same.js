// A normal build must stay as it is, row by row, whatever is done for the large company. node checks/same.js [seed] [days]      for example: ravi 30 (about three minutes, 3 GB)
// Compares row count and checksum of every table, of the answers and of the usage with a saved state. The states lie outside the project: ECC_SAME=folder. One file per seed and length.
// node checks/same.js save ravi 30 saves a new state, only after a wanted change. ECC_SAME_DB=file also writes the finished database, to look at a difference. node checks/same.js file ONE.db TWO.db compares two finished databases.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { hash } from 'node:crypto';
const a = process.argv.slice(2), save = a[0] === 'save'; if (save) a.shift();
// In order, and without order (sum of the checksums of the rows): so a table with the same rows in another order is told apart from one with other rows.
const table = (sql, name) => { let n = 0, sum = 0n, all = [], x = ''; for (const r of sql.prepare(`SELECT * FROM "${name}"`).iterate()) { const h = hash('md5', JSON.stringify(r)); n++; sum += BigInt('0x' + h.slice(0, 15)); all.push(h); if (all.length === 5000) { x = hash('md5', x + all.join('')); all = []; } } return [n, hash('md5', x + all.join('')), String(sum)]; };
const state = sql => Object.fromEntries(sql.prepare(`SELECT name FROM sqlite_master WHERE type='table' ORDER BY name`).all().map(t => [t.name, table(sql, t.name)]));
const compare = (was, now) => { const bad = []; for (const t of new Set([...Object.keys(was), ...Object.keys(now)])) { const [w, g] = [was[t] || [0, '', '0'], now[t] || [0, '', '0']]; if (w[0] + g[0] === 0 || w[1] === g[1]) continue; bad.push(`${t}: ${w[0] !== g[0] ? `${w[0]} rows, now ${g[0]}` : w[2] === g[2] ? `the same ${w[0]} rows in another order` : `${w[0]} rows, other values`}`); } return bad; };
const end = (bad, what) => { console.log(bad.length ? `NOT the same, ${bad.length} tables differ (${what})\n` + bad.map(b => '- ' + b).join('\n') : `same (${what})`); process.exit(bad.length ? 1 : 0); };
if (a[0] === 'file') { const [x, y] = a.slice(1).map(f => { const d = new DatabaseSync(f, { readOnly: true }), s = state(d); d.close(); return s; }); end(compare(x, y), a.slice(1).join(' and ')); }
const [seed = 'ravi', days = '30'] = a, dir = process.env.ECC_SAME; if (!dir) { console.log('Say where the saved states lie: ECC_SAME=folder node checks/same.js'); process.exit(2); }
const file = `${dir}/same-${seed}-${days}.json`; if (!save && !existsSync(file)) { console.log(`There is no saved state ${file}. Save one with: node checks/same.js save ${seed} ${days}`); process.exit(2); }
for (const k of ['ECC_AREAS', 'ECC_GROUP']) delete process.env[k]; const topics = process.env.ECC_GROUP_TOPICS; // ECC_GROUP_TOPICS=none leaves the topics of areas/group out, when one of them is half finished
const t0 = performance.now(), { build } = await import('../build.js'), { reconcile } = await import('../modules/reports.js');
const b = build(seed, { memory: true, days: +days }), books = reconcile(b.sys.db); b.finish(); const sql = b.sys.db.sql;
const now = state(sql); for (const [k, v] of Object.entries({ '(answers)': b.sys.truth, '(usage)': [...b.sys.usage].map(String), '(books)': books, '(sources)': [...(b.sys.sources || [])], '(refused)': [...Object.entries(b.summary.refused)] })) { const l = v.map(x => hash('md5', JSON.stringify(x))); now[k] = [v.length, hash('md5', l.join('')), String(l.reduce((s, h) => s + BigInt('0x' + h.slice(0, 15)), 0n))]; }
const took = `${seed}, ${days} days, ${Object.keys(now).length} tables, ${topics ? `only topics ${topics} of areas/group, ` : ''}${((performance.now() - t0) / 1000).toFixed(0)} s, ${(process.memoryUsage().rss / 2 ** 30).toFixed(1)} GB`; if (process.env.ECC_SAME_DB) sql.exec(`VACUUM INTO '${process.env.ECC_SAME_DB}'`);
if (process.env.ECC_CLOCK) console.log(b.summary.clock.map(([n, ms]) => `${n} ${(ms / 1000).toFixed(1)} s`).join(', '));
if (save) { mkdirSync(dir, { recursive: true }); writeFileSync(file, JSON.stringify(now)); console.log(`saved ${file} (${took})`); process.exit(0); }
end(compare(JSON.parse(readFileSync(file, 'utf8')), now), took);
