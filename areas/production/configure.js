// Variant configuration: reads the class, the characteristics and the object dependencies of a configurable material, checks and completes a configuration, and stores it (IBIN and the tables around it).
import { createHash } from 'node:crypto';

// ---------- The language of object dependencies. Only what is used here: comparisons, in (...), specified, and/or/not, arithmetic, assignments with "if", and TABLE calls.
const TOKEN = /\s*(?:('(?:[^']|'')*')|(\d+(?:\.\d+)?)|(<>|<=|>=|[=<>(),+\-*/])|((?:\$?\w+\.)?[A-Za-z_]\w*))/y, OPS = { EQ: '=', NE: '<>', LT: '<', GT: '>', LE: '<=', GE: '>=' };
function tokens(text) {
  const out = [], s = text.replace(/^\s*\*.*$/gm, ''); TOKEN.lastIndex = 0;
  while (s.slice(TOKEN.lastIndex).trim()) { const at = TOKEN.lastIndex, m = TOKEN.exec(s); if (!m) throw Error(`Syntax error in dependency near "${s.slice(at, at + 20)}"`); out.push(m[1] ? { v: m[1].slice(1, -1).replace(/''/g, "'") } : m[2] ? { v: +m[2] } : m[3] ? { op: m[3] } : OPS[m[4].toUpperCase()] ? { op: OPS[m[4].toUpperCase()] } : { id: m[4].toUpperCase().replace(/^\$?\w+\./, '') }); }
  return out;
}
const list = v => v === undefined ? [] : Array.isArray(v) ? v : [v], same = (a, b) => typeof a === 'number' || typeof b === 'number' ? Number(a) === Number(b) : a === b;
function parser(text) {
  const t = tokens(text); let i = 0; const is = x => t[i]?.op === x || t[i]?.id === x, take = x => is(x) && (i++, true), must = x => take(x) || (() => { throw Error(`"${x}" expected in dependency`); })();
  const atom = () => { if (take('(')) { const e = any(); must(')'); return e; } if (take('-')) { const e = atom(); return c => -e(c); } const x = t[i++]; if (!x) throw Error('Dependency ends too early'); if ('v' in x) return () => x.v; return Object.assign(c => c[x.id], { id: x.id }); };
  const times = () => { let a = atom(); while (is('*') || is('/')) { const o = t[i++].op, l = a, r = atom(); a = c => o === '*' ? +l(c) * +r(c) : +l(c) / +r(c); } return a; }, plus = () => { let a = times(); while (is('+') || is('-')) { const o = t[i++].op, l = a, r = times(); a = c => o === '+' ? +l(c) + +r(c) : +l(c) - +r(c); } return a; };
  const compare = () => {
    if (take('NOT')) { const e = compare(); return c => !e(c); } if (take('SPECIFIED')) { const { id } = t[i++]; return c => list(c[id]).length > 0; }
    const a = plus(); if (take('SPECIFIED')) return c => list(a(c)).length > 0; if (take('IN')) { must('('); const l = []; do l.push(plus()); while (take(',')); must(')'); return c => list(a(c)).some(v => l.some(f => same(v, f(c)))); }
    const o = t[i]?.op; if (!['=', '<>', '<', '>', '<=', '>='].includes(o)) return a; i++; const b = plus();
    return c => { const x = list(a(c)), y = b(c); if (o === '=') return x.some(v => same(v, y)); if (o === '<>') return x.length > 0 && !x.some(v => same(v, y)); return x.some(v => o === '<' ? +v < +y : o === '>' ? +v > +y : o === '<=' ? +v <= +y : +v >= +y); };
  };
  const all = () => { let a = compare(); while (take('AND')) { const l = a, r = compare(); a = c => l(c) && r(c); } return a; }, any = () => { let a = all(); while (take('OR')) { const l = a, r = all(); a = c => l(c) || r(c); } return a; };
  // Procedure: statements with commas between them. TABLE name (col = value, ...): columns that are known pick the row, the others are filled.
  const steps = () => { const out = []; do {
    let run; if (take('TABLE')) { const name = t[i++].id, cols = []; must('('); do { const col = t[i++].id; must('='); cols.push([col, plus()]); } while (take(',')); must(')'); run = (c, tables) => { const row = (tables[name] || []).find(r => cols.every(([k, f]) => f(c) === undefined || f(c) === c['?' + k] || same(r[k], f(c)))); if (row) for (const [, f] of cols) if (f.id && c[f.id] === undefined) c[f.id] = row[f.id]; }; }
    else { const { id } = t[i++]; must('='); const f = plus(); run = c => { const v = f(c); if (id === 'VC_COND') { if (!list(c[id]).includes(v)) c[id] = [...list(c[id]), v]; } else c[id] = v; }; }
    if (take('IF')) { const when = any(), go = run; run = (c, x) => when(c) && go(c, x); } out.push(run);
  } while (take(',')); return (c, tables) => out.forEach(f => f(c, tables)); };
  return { any, steps, end: f => { if (i < t.length) throw Error('Unexpected text in dependency'); return f; } };
}
const cache = new Map(), once = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
export const condition = text => once('c' + text, () => { const p = parser(text); return p.end(p.any()); });
export const procedure = text => once('p' + text, () => { const p = parser(text); return p.end(p.steps()); });
// Constraint: CONDITION: ... RESTRICTIONS: ... It is broken when the condition holds and a restriction does not.
export const constraint = text => once('k' + text, () => { const part = n => (text.match(new RegExp(n + ':([\\s\\S]*?)(?:\\n[A-Z]+:|$)'))?.[1] || '').trim().replace(/\.\s*$/, ''), a = part('CONDITION'), b = part('RESTRICTIONS').split(/,\s*\n/).map(condition), c = a && condition(a); return v => (!c || c(v)) && !b.every(f => f(v)); });

// ---------- The knowledge about one configurable material
const memory = new WeakMap(); export const forgetModel = db => memory.delete(db);
const linked = (db, knobj) => !+knobj ? [] : db.select('CUOB', { KNOBJ: knobj }, { order: 'KNSRT' }).map(x => x.KNNUM);
export function model(db, matnr) {
  let m = memory.get(db); if (!m) memory.set(db, m = new Map()); if (m.has(matnr)) return m.get(matnr); const ob = db.select('INOB', { KLART: '300', OBTAB: 'MARA', OBJEK: matnr }, { limit: 1 })[0], link = ob && db.one('KSSK', { OBJEK: ob.CUOBJ, KLART: '300' }); if (!link) return m.set(matnr, null).get(matnr);
  const chars = db.select('KSML', { CLINT: link.CLINT }, { order: 'POSNR' }).map(k => { const a = db.one('CABN', { ATINN: k.IMERK }), text = db.one('CABNT', { ATINN: k.IMERK, SPRAS: 'E' })?.ATBEZ; return { atinn: k.IMERK, name: a.ATNAM, text, num: a.ATFOR === 'NUM', multi: a.ATEIN !== 'X', must: a.ATERF === 'X', free: a.ATSON === 'X', hidden: a.ATVIE === 'X', ref: a.ATTAB && `${a.ATTAB}-${a.ATFEL}`, knobj: a.KNOBJ,
    values: db.select('CAWN', { ATINN: k.IMERK, LKENZ: '' }, { order: 'ATZHL' }).map(v => ({ v: a.ATFOR === 'NUM' ? v.ATFLV : v.ATWRT, text: db.one('CAWNT', { ATINN: k.IMERK, ATZHL: v.ATZHL, SPRAS: 'E' })?.ATWTB || '', std: v.ATSTD === 'X', knobj: v.KNOBJ })) }; });
  const by = new Map(chars.map(c => [c.name, c])), rules = new Map(), rule = nr => { if (!rules.has(nr)) { const k = db.one('CUKB', { KNNUM: nr }), text = db.select('CUKN', { KNNUM: nr }, { order: 'KNCNT' }).map(l => l.KNBLK).join('\n'); rules.set(nr, { name: k.KNNAM, art: k.KNART.trim(), text, title: db.one('CUKBT', { KNNUM: nr, SPRAS: 'E' })?.KNKTX || '', locked: k.KNSTA !== '1' }); } return rules.get(nr); };
  const of = knobj => linked(db, knobj).map(rule).filter(r => !r.locked), cuco = db.one('CUCO', { OBTAB: 'MARA', OBJEK: matnr }), tables = {};
  for (const t of db.select('CUVTAB', {})) { const cols = db.select('CUVTAB_FLD', { VTINT: t.VTINT }), names = new Map(cols.map(c => [c.ATINN, db.one('CABN', { ATINN: c.ATINN }).ATNAM])), rows = new Map(); for (const [tab, f] of [['CUVTAB_VALC', 'VALC'], ['CUVTAB_VALN', 'VAL_FROM']]) for (const v of db.select(tab, { VTINT: t.VTINT })) { if (!rows.has(v.SLNID)) rows.set(v.SLNID, {}); rows.get(v.SLNID)[names.get(v.ATINN)] = v[f]; } tables[t.VTNAM] = [...rows.values()]; }
  return m.set(matnr, { matnr, clint: link.CLINT, chars, by, of, tables, own: of(cuco?.KNOBJ) }).get(matnr);
}
/* Completes a configuration: default values, derived values, and the checks. Gives { values, errors }. */
export function complete(db, matnr, given) {
  const m = model(db, matnr), values = {}, errors = []; if (!m) return { values, errors: [`Material ${matnr} has no configuration profile`] };
  for (const [k, v] of Object.entries(given)) { const c = m.by.get(k); if (!c) { errors.push(`Characteristic ${k} is not in the class`); continue; } if (c.hidden) continue; for (const x of list(v)) { const w = c.values.find(y => same(y.v, x)); if (!w && c.values.length && !c.free) errors.push(`${c.name}: value ${x} is not allowed`); else if (w) for (const r of m.of(w.knobj)) if (r.art === '2' && !condition(r.text)(given)) errors.push(`${c.name}: value ${x} is excluded by ${r.name}`); } values[k] = v; }
  for (const c of m.chars) if (values[c.name] === undefined && !c.hidden) { const d = c.values.find(v => v.std); if (d) values[c.name] = d.v; else if (c.must) errors.push(`Characteristic ${c.name} is required`); }
  for (const r of m.own) if (r.art === '7') procedure(r.text)(values, m.tables); for (const r of m.own) if (r.art === '1' && constraint(r.text)(values)) errors.push(`Inconsistent configuration: ${r.name}`);
  return { values, errors };
}
// Does an item or operation with this object of dependencies belong to the variant? A procedure can change its quantity.
export function chosen(m, knobj, values) { const rules = m.of(knobj); if (rules.some(r => r.art === '5' && !condition(r.text)(values))) return null; const c = { ...values, VC_QTY: undefined }; for (const r of rules) if (r.art === '7') procedure(r.text)(c, m.tables); return { qty: c.VC_QTY }; }

// ---------- Stored configurations. An instance has an owner (order item or material) and points to values that several instances may share (IBSYMBOL).
const guid = s => createHash('md5').update(s).digest('base64').replace(/[+/=]/g, 'Z').slice(0, 22), stamp = ctx => +(ctx.date + ctx.time);
export function saveConfig(ctx, { matnr, values, owner, table = 'VBAP', cuobj }) {
  const { db } = ctx, m = model(db, matnr), nr = cuobj || ctx.number('CU_INOB', '01', { len: 18 }), rec = guid('IN' + nr), who = { CRNAM: ctx.user, CRTIM: stamp(ctx) }; if (cuobj) { db.delete('IBINVALUES', { IN_RECNO: rec }); db.update('IBIN', { IN_RECNO: rec }, { UPNAM: ctx.user, UPTIM: stamp(ctx) }); }
  else { db.insert('IBIN', { IN_RECNO: rec, INSTANCE: nr, VALFR: stamp(ctx), VALTO: 99991231235959, OBJNR: 'CU' + nr, AMOUNT: 1, UNIT: 'EA', OBJECTTYP: 'MARA', CSTATUS: '1', KLART: '300', MAT_VARIANT: table === 'MARC' ? owner.slice(0, 18) : '', ...who }); db.insert('IBINOWN', { INSTANCE: nr, INTTYP: table === 'VBAP' ? 1 : 2, OBJKEY: owner }); db.insert('IBST', { ST_RECNO: guid('ST' + nr), INSTANCE: nr, ROOT: nr, VALFR: stamp(ctx), VALTO: 99991231235959, ...who }); }
  let n = 0; for (const c of m.chars) list(values[c.name]).forEach((v, i) => { const k = { ATINN: c.atinn, ...(c.num ? { ATFLV: +v } : { ATWRT: String(v) }) }; let s = db.select('IBSYMBOL', k, { limit: 1, fields: ['SYMBOL_ID'] })[0]?.SYMBOL_ID; if (!s) db.insert('IBSYMBOL', { SYMBOL_ID: s = ctx.number('IB_SYMBOL', '01', { len: 12 }), ...k, ATCOD: '1' }); db.insert('IBINVALUES', { IN_RECNO: rec, IN_SEGMCNT: ++n, SYMBOL_ID: s, ASSTYP: '', ATAUT: c.hidden ? '3' : '', ATZIS: i + 1, ATSRT: n }); });
  return nr;
}
export function readConfig(db, cuobj) {
  if (!+cuobj) return null; const i = db.select('IBIN', { INSTANCE: cuobj, DELFLAG: '' }, { limit: 1 })[0]; if (!i) return null; const values = {};
  for (const v of db.select('IBINVALUES', { IN_RECNO: i.IN_RECNO }, { order: 'IN_SEGMCNT' })) { const s = db.one('IBSYMBOL', { SYMBOL_ID: v.SYMBOL_ID }), c = names(db, s.ATINN), x = c.num ? s.ATFLV : s.ATWRT; if (c.ref === 'SDCOM-VKOND') (values[c.name] ||= []).push(x); else values[c.name] = x; } return values;
}
const NAMES = new WeakMap(); function names(db, atinn) { let m = NAMES.get(db); if (!m) NAMES.set(db, m = new Map()); if (!m.has(atinn)) { const a = db.one('CABN', { ATINN: atinn }); m.set(atinn, { name: a.ATNAM, num: a.ATFOR === 'NUM', ref: a.ATTAB && `${a.ATTAB}-${a.ATFEL}` }); } return m.get(atinn); }
export const short = values => Object.entries(values).filter(([k]) => !/COND|POWER|CURRENT|WEIGHT|TAG/.test(k)).map(([, v]) => v).join('/');
