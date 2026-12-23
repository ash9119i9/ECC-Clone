// Reads the WHERE clause that RFC_READ_TABLE gets in OPTIONS and turns it into SQL with bound values.
// Nothing from the caller is pasted into the SQL: field names come from the dictionary, operators from a fixed list, values are bound.
const OPS = { EQ: '=', '=': '=', NE: '<>', '<>': '<>', LT: '<', '<': '<', GT: '>', '>': '>', LE: '<=', '<=': '<=', GE: '>=', '>=': '>=' };
export class WhereError extends Error {}
const fail = m => { throw new WhereError(m); };

export function tokenize(lines) {
  const out = [];
  lines.forEach((line, n) => {
    // ABAP wants a space around names, operators and brackets. Only the list after IN may be written without spaces.
    const re = /\s+|'(?:[^']|'')*'|[(),]|<>|<=|>=|=|<|>|[+-]?\d+(?![\w/])|[A-Za-z_/][\w/]*/y; let last = 0, inList = 0;
    while (last < line.length) {
      re.lastIndex = last; const m = re.exec(line);
      if (!m) fail(line[last] === "'" ? `Line ${n + 1}: a text must end on the line where it starts` : `Line ${n + 1}: "${line[last]}" is not allowed here`);
      const s = m[0], prev = line[last - 1], next = line[re.lastIndex]; last = re.lastIndex;
      if (/^\s/.test(s)) continue;
      if (s === '(' && out.at(-1)?.up === 'IN') inList = 1;
      if (!inList && ((prev && !/\s/.test(prev)) || (next && !/\s/.test(next)))) fail(`Line ${n + 1}: "${s}" needs a space before and after it`);
      if (s === ')') inList = 0;
      out.push(s[0] === "'" ? { t: 'lit', v: s.slice(1, -1).replaceAll("''", "'") } : /^[+-]?\d/.test(s) ? { t: 'num', v: s } : /^[A-Za-z_/]/.test(s) ? { t: 'word', up: s.toUpperCase() } : { t: s, up: s });
    }
  });
  return out;
}

export function parseWhere(lines, table, { refuse = () => {} } = {}) {
  const k = tokenize(lines), args = []; let i = 0, depth = 0;
  const up = () => k[i]?.up, eat = x => up() === x && ++i, need = x => eat(x) || fail(`${x} expected`);
  const value = f => {
    const x = k[i++]; if (x?.t !== 'lit' && x?.t !== 'num') fail(`A value is expected after ${f.name}`);
    if (!f.num) { const s = x.v.trimEnd(); if (f.len && s.length > f.len) fail(`The value for ${f.name} is longer than ${f.len}`); args.push(s); return '?'; }
    const s = x.v.trim().replace(/^(.*)-$/, '-$1'); if (!/^[+-]?(\d+\.?\d*|\.\d+)(E[+-]?\d+)?$/i.test(s)) fail(`"${x.v}" is not a number (${f.name})`);
    args.push(Number(s)); return '?';
  };
  const compare = () => {
    const w = k[i++]; if (w?.t !== 'word') fail('A field name is expected');
    const f = table.byName[w.up]; if (!f) fail(`Field ${w.up} is not in ${table.name}`);
    refuse(f.name);
    const col = `"${f.name}"`, not = eat('NOT') ? 'NOT ' : '';
    if (eat('BETWEEN')) { const a = value(f); need('AND'); return `${col} ${not}BETWEEN ${a} AND ${value(f)}`; }
    if (eat('LIKE')) {
      if (f.num) fail(`LIKE is not possible for the number field ${f.name}`);
      if (k[i]?.t !== 'lit') fail('LIKE needs a text'); args.push(k[i++].v.trimEnd());
      if (!eat('ESCAPE')) return `${col} ${not}LIKE ?`;
      if (k[i]?.t !== 'lit' || k[i].v.length !== 1) fail('ESCAPE needs one character'); args.push(k[i++].v); return `${col} ${not}LIKE ? ESCAPE ?`;
    }
    if (eat('IN')) { need('('); const v = [value(f)]; while (eat(',')) v.push(value(f)); need(')'); return `${col} ${not}IN (${v})`; }
    if (not) fail('BETWEEN, LIKE or IN is expected after NOT');
    const op = Object.hasOwn(OPS, up() ?? '') && OPS[up()]; if (!op) fail(`An operator is expected after ${f.name}`);
    i++; return `${col} ${op} ${value(f)}`;
  };
  const factor = () => {
    if (++depth > 100) fail('Too many nested conditions');
    let s;
    if (eat('NOT')) s = `NOT ${factor()}`; else if (eat('(')) { s = `(${or()})`; need(')'); } else s = compare();
    depth--; return s;
  };
  const chain = (word, part) => () => { let s = part(); while (eat(word)) s += ` ${word} ${part()}`; return s; };
  const and = chain('AND', factor), or = chain('OR', and);
  if (!k.length) return { sql: '', args };
  const sql = or(); if (i < k.length) fail(`"${k[i].up ?? k[i].v}" is not expected here`);
  return { sql, args };
}
