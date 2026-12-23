// Validation and substitution in accounting (GGB0, GGB1): rules a company writes itself, kept in tables. T001D and T001Q say which rule is active for a company code, GB931 and GB922 its steps, GB901 the formulas.
// Event 1 looks at the document header, event 2 at every line. A substitution fills a field, a validation stops the posting (E) or only warns (W).
import { hooks } from './fi-post.js';

// ---------- Formulas ----------
// Example: <BKPF>$BLART = 'KR' AND ( <BSEG>$SGTXT = ' ' OR <BSEG>$DMBTR > '5000' )
const TOKEN = /\s*(<\w+>\$\w+|'[^']*'|<>|>=|<=|=|<|>|\(|\)|\w+)/y;
function parse(text) {
  const t = []; TOKEN.lastIndex = 0; while (TOKEN.lastIndex < text.trimEnd().length) { const m = TOKEN.exec(text); if (!m) throw new Error(`Formula cannot be read: ${text}`); t.push(m[1]); }
  let i = 0; const value = () => { const x = t[i++]; if (x[0] === "'") { const v = x.slice(1, -1).trim(); return () => v; } const m = /^<(\w+)>\$(\w+)$/.exec(x || ''); if (!m) throw new Error(`Formula cannot be read: ${text}`); return f => f(m[1], m[2]); };
  const compare = (a, op, b) => { if (typeof a === 'number') { b = +b; } else a = String(a ?? '').trim(); return op === '=' ? a === b : op === '<>' ? a !== b : op === '>' ? a > b : op === '<' ? a < b : op === '>=' ? a >= b : a <= b; };
  const atom = () => { if (t[i] === '(') { i++; const x = or(); i++; return x; } if (t[i] === 'NOT') { i++; const x = atom(); return f => !x(f); } const a = value(), op = t[i++]; if (op === 'BETWEEN') { const b = value(); i++; const c = value(); return f => compare(a(f), '>=', b(f)) && compare(a(f), '<=', c(f)); } const b = value(); return f => compare(a(f), op, b(f)); };
  const and = () => { const l = [atom()]; while (t[i] === 'AND') { i++; l.push(atom()); } return f => l.every(x => x(f)); }, or = () => { const l = [and()]; while (t[i] === 'OR') { i++; l.push(and()); } return f => l.some(x => x(f)); };
  const out = or(); if (i < t.length) throw new Error(`Formula cannot be read: ${text}`); return out;
}
// Kept with the table buffer, so a change of the rule counts at once.
const once = (db, k, f) => { let m = db.buffer.get('RULES'); if (!m) db.buffer.set('RULES', m = new Map()); if (!m.has(k)) m.set(k, f()); return m.get(k); };
const formula = (db, id) => { if (!id) return () => true; const rows = db.select('GB901', { BOOLID: id }, { order: 'SEQNR' }); return rows.length ? parse(rows.map(r => r.BOOLEXP).join(' ')) : () => true; };
export const rules = (db, bukrs) => once(db, bukrs, () => [1, 2].map(event => {
  const s = db.one('T001Q', { BUKRS: bukrs, EVENT: event }), v = db.one('T001D', { BUKRS: bukrs, EVENT: event });
  return { event, fill: +s?.ACTIV === 1 ? db.select('GB922', { SUBSTID: s.SUBST }, { order: 'SUBSEQNR,CONSEQNR' }).map(r => ({ ...r, when: formula(db, `1${s.SUBST}${r.SUBSEQNR}`) })) : [],
    check: +v?.ACTIV === 1 ? db.select('GB931', { VALID: v.VALID }, { order: 'VALSEQNR' }).map(r => ({ ...r, msgid: db.one('GB93', { VALID: v.VALID }).MSGID, when: formula(db, r.CONDID), must: formula(db, r.CHECKID) })) : [] };
}));

hooks.before.unshift((ctx, { bukrs }, lines, doc) => {
  const { db } = ctx, set = rules(db, bukrs); if (!set.some(e => e.fill.length || e.check.length)) return;
  const head = { BUKRS: bukrs, ...Object.fromEntries(['blart', 'budat', 'bldat', 'monat', 'waers', 'xblnr', 'bktxt', 'awtyp', 'stblg'].map(f => [f.toUpperCase(), doc[f] || ''])) }, sys = { TCODE: ctx.tcode || '', UNAME: ctx.user, DATUM: ctx.date }, low = f => f.toLowerCase();
  const read = l => (t, f) => t === 'BKPF' ? head[f] : t === 'SYST' ? sys[f] : l ? l[f] ?? l[low(f)] ?? '' : '';
  for (const { event, fill, check } of set) for (const l of event === 1 ? [null] : lines) {
    const f = read(l);
    for (const r of fill) if (r.when(f)) { const v = r.FILEDSUB ? f(r.TABSUBST, r.FILEDSUB) : r.SUBSVAL; if (r.SUBSTAB === 'BSEG' && l) l[low(r.SUBSFIELD)] = v; else if (r.SUBSTAB === 'BKPF') { doc[low(r.SUBSFIELD)] = v; head[r.SUBSFIELD] = v; } }
    for (const r of check) if (r.VALSEVERE === 'E' && r.when(f) && !r.must(f)) { const text = db.one('T100', { SPRSL: 'E', ARBGB: r.msgid, MSGNR: r.VALMSG })?.TEXT || 'Rule of the company is not met'; ctx.error(r.msgid, r.VALMSG, text.replace('&1', r.MSGFIELD1 ? f(r.MSGTAB1, r.MSGFIELD1) : '')); }
  }
});
