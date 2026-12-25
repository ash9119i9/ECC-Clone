// Every step of a chain is a row that exists: "BKPF:1000/5100000206/2025" gives the first key fields after the client
export function exists(db, step) {
  const [, table, key] = /^([A-Z0-9_/]+?):(.+)$/.exec(step) || []; if (!table) return false; const all = db.table(table).fields.filter(f => f.key), client = all.find(f => ['MANDT', 'CLIENT', 'MANDANT'].includes(f.name)), keys = all.filter(f => f !== client), v = key.split('/');
  return v.length <= keys.length && db.query(`SELECT 1 x FROM "${table}" WHERE ${[...(client ? [client] : []), ...keys.slice(0, v.length)].map(f => `"${f.name}"=?`).join(' AND ')} LIMIT 1`, ...(client ? [db.mandt] : []), ...v).length > 0;
}
