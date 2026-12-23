// Splits ABAP source into statements. Used by the cross-reference builder and by the runner.

// Returns [{ text, line }]. Comments are gone, spaces are single, and chained statements (DATA: a, b.) are written out.
export function statements(source) {
  const out = []; let buf = '', line = 1, start = 0, sql = false; const lines = source.split('\n');
  for (const [i, raw] of lines.entries()) {
    line = i + 1;
    if (sql) { if (/^\s*ENDEXEC\s*\./i.test(raw)) { out.push({ text: buf.trim(), line: start }); out.push({ text: 'ENDEXEC', line }); buf = ''; sql = false; } else buf += ' ' + raw.trim(); continue; }
    if (raw[0] === '*') continue;
    for (let p = 0; p < raw.length; p++) {
      const ch = raw[p];
      if (ch === '"') break;
      if (ch === "'" || ch === '`') { let e = p + 1; while (e < raw.length) { if (raw[e] === ch) { if (raw[e + 1] === ch) { e += 2; continue; } break; } e++; } if (!buf.trim()) start = line; buf += raw.slice(p, e + 1); p = e; continue; }
      if (ch === '.') { const t = buf.trim(); if (/^EXEC SQL/i.test(t)) { sql = true; buf = t + ' '; } else { if (t) for (const c of chain(t)) out.push({ text: c, line: start }); buf = ''; } if (sql) break; continue; }
      if (!buf.trim() && ch.trim()) start = line;
      buf += ch;
    }
    if (!sql) buf += ' ';
  }
  if (buf.trim()) out.push({ text: tidy(buf), line: start });
  return out;
}
// Calls fn on the parts of a text that are not inside quotes.
export const outside = (t, fn) => t.split(/('(?:[^']|'')*'|`(?:[^`]|``)*`)/).map((x, i) => i % 2 ? x : fn(x)).join('');
const tidy = t => outside(t, x => x.replace(/\s+/g, ' ')).trim();
function split(t, ch) { const parts = []; let q = '', cur = '', depth = 0; for (const c of t) { if (q) { cur += c; if (c === q) q = ''; continue; } if (c === "'" || c === '`') q = c; if (c === '(') depth++; if (c === ')') depth--; if (c === ch && !(ch === ',' && depth > 0)) { parts.push(cur); cur = ''; if (ch === ':') ch = '\0'; continue; } cur += c; } parts.push(cur); return parts; }
function chain(t) { const [head, ...rest] = split(t, ':'); return rest.length ? split(rest[0], ',').map(x => tidy(head + ' ' + x)).filter(Boolean) : [tidy(t)]; }

// What a program refers to by name. A name held in a variable can't be seen here, as in SAP's own index.
export function references(source, isTable) {
  const r = { tables: new Set(), writes: new Set(), programs: new Set(), functions: new Set(), tcodes: new Set(), includes: new Set(), messages: new Set(), performs: new Set(), auth: new Set(), params: new Set(), classes: new Set(), dynamic: new Set() };
  for (const { text } of statements(source)) {
    let m; const bare = outside(text, x => x.toUpperCase());
    for (const w of outside(bare, x => x).replace(/'(?:[^']|'')*'/g, ' ').match(/[A-Z][A-Z0-9_]+/g) || []) if (isTable(w)) r.tables.add(w);
    if ((m = /^(?:UPDATE|INSERT INTO|DELETE FROM|MODIFY|INSERT) ([A-Z][A-Z0-9_]+)\b/.exec(bare)) && isTable(m[1]) && !/^INSERT \S+ INTO TABLE|^MODIFY TABLE/.test(bare)) r.writes.add(m[1]);
    if ((m = /^CALL FUNCTION (\S+)/.exec(bare))) m[1][0] === "'" ? r.functions.add(m[1].slice(1, -1).toUpperCase()) : r.dynamic.add(m[1]);
    if ((m = /^SUBMIT (\S+)/.exec(bare))) m[1][0] === '(' ? r.dynamic.add(m[1]) : r.programs.add(m[1]);
    if ((m = /^CALL TRANSACTION (\S+)/.exec(bare))) m[1][0] === "'" ? r.tcodes.add(m[1].slice(1, -1).toUpperCase()) : r.dynamic.add(m[1]);
    if ((m = /^INCLUDE ([A-Z0-9_/]+)$/.exec(bare))) r.includes.add(m[1]);
    if ((m = /^MESSAGE [A-Z](\d{3})\((\w+)\)/.exec(bare))) r.messages.add(m[2] + m[1]);
    if ((m = /^PERFORM (\w+) IN PROGRAM (\w+)/.exec(bare) || /^PERFORM (\w+)\((\w+)\)/.exec(bare))) r.performs.add(`${m[2]}|${m[1]}`);
    if (/^PERFORM \(/.test(bare)) r.dynamic.add(bare.slice(8));
    if ((m = /^AUTHORITY-CHECK OBJECT '(\w+)'/.exec(bare))) r.auth.add(m[1]);
    if ((m = /^[SG]ET PARAMETER ID '(\w+)'/.exec(bare))) r.params.add(m[1]);
    for (const c of bare.replace(/'(?:[^']|'')*'/g, ' ').match(/\b[ZC]?(?:CL|IF|CX)_[A-Z0-9_]+/g) || []) r.classes.add(c);
  }
  return r;
}
