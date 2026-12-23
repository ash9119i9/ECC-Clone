// Layer 1, the facts: copies whole tables to one JSON row per line, with a manifest that says exactly what was taken.
import { createHash } from 'node:crypto';
import { mkdirSync, openSync, writeSync, closeSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { masker } from './mask.js';
import { whereText } from './client.js';

// tables: names, or { name, where, fields }. time: when the copy was taken, given by the caller. mask: { key, extra }, or false to switch masking off.
export async function extract(client, outDir, { tables, time, mask } = {}) {
  if (!tables?.length) throw new Error('Say which tables to extract');
  if (!time) throw new Error('Give the time of this extraction');
  const m = mask === false ? null : masker(mask ?? {}), done = [], failed = [];
  mkdirSync(outDir, { recursive: true });
  const infoOf = async t => { try { return await client.fieldInfo(t); } catch (e) { if (e.key === 'NOT_FOUND') return null; throw e; } };
  for (const x of tables) { const spec = typeof x === 'string' ? { name: x } : x; try { done.push(await one(client, outDir, spec, m, time, infoOf)); } catch (e) { failed.push({ name: spec.name, error: e.message }); } }
  if (failed.length) throw Object.assign(new Error(`Not extracted: ${failed.map(f => `${f.name} (${f.error})`).join('; ')}`), { done, failed });
  return done;
}

async function one(client, outDir, { name, where, fields }, m, time, infoOf) {
  const info = await client.fieldInfo(name), missing = await client.unreadable(name), filter = whereText(where);
  const list = fields ?? info.map(f => f.name).filter(n => !missing.some(u => u.field === n));
  const omitted = [...missing, ...info.filter(f => fields && !fields.includes(f.name) && !missing.some(u => u.field === f.name)).map(f => ({ field: f.name, reason: 'not asked for' }))];
  // STKZN decides if a vendor name is masked, so it must be there.
  if (m && name === 'LFA1' && !list.includes('STKZN')) throw new Error('LFA1 needs the field STKZN when masking is on');
  if (m && name === 'CDPOS' && !['TABNAME', 'FNAME'].every(f => list.includes(f))) throw new Error('CDPOS needs TABNAME and FNAME when masking is on');
  let expected; if (!filter) expected = await client.count(name); else { expected = 0; const k = info.find(f => f.key && f.type !== 'CLNT') ?? info[0]; for await (const _ of client.readTable(name, { fields: [k.name], where })) expected++; }

  const file = name.replaceAll('/', '#') + '.ndjson', path = join(outDir, file), tmp = path + '.partial', hash = createHash('sha256'), fd = openSync(tmp, 'w');
  let rows = 0, buf = '', bytes = 0;
  const flush = () => { const b = Buffer.from(buf); hash.update(b); let at = 0; while (at < b.length) at += writeSync(fd, b, at); bytes += b.length; buf = ''; };
  try {
    for await (const r of client.readTable(name, { fields: list, where })) { buf += JSON.stringify(m ? await m.row(name, info, r, infoOf) : r) + '\n'; rows++; if (buf.length > 1 << 20) flush(); }
    flush();
  } catch (e) { closeSync(fd); rmSync(tmp); throw e; }
  closeSync(fd);
  if (rows !== expected) { rmSync(tmp); throw new Error(`${rows} rows were read, but the system counts ${expected}`); }
  const manifest = { table: name, file, time, filter, fields: list.map(n => { const f = info.find(i => i.name === n); return { name: n, type: f.type, len: f.len, dec: f.dec, key: f.key }; }), omitted,
    masked: m ? m.fields(name, info).filter(f => list.includes(f)) : [], expected, countedBy: filter ? 'reading the keys with the same filter' : 'EM_GET_NUMBER_OF_ENTRIES', rows, bytes, sha256: hash.digest('hex') };
  renameSync(tmp, path); writeFileSync(path.replace(/ndjson$/, 'manifest.json'), JSON.stringify(manifest, null, 1) + '\n');
  return manifest;
}
