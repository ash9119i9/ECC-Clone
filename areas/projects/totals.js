// Money of projects: plan, budget with availability control, commitments, and the totals of the project information system (RPSCO, RPSQT).
import { pad, r2, sum } from '../../core/util.js';
import { hooks } from '../../modules/fi-post.js';
import { KOKRS, PS } from './settings.js';
import { state } from './structure.js';

const P16 = Array.from({ length: 16 }, (_, i) => pad(i + 1, 3)), WKG = P16.map(p => 'WKG' + p), MEG = P16.map(p => 'MEG' + p);
const REVENUE = new Set([PS.revenue, '0000888000', '0000808000']); // everything else on a project is cost
const childrenOf = (db, list) => { const out = []; for (; list.length;) { list = db.select('PRHI', { UP: list }, { order: 'POSNR' }).map(x => x.POSNR); out.push(...list); } return out; };
export const wbsOf = (db, objnr) => objnr.startsWith('PR') ? objnr.slice(2) : db.one('AFVC', { AUFPL: objnr.slice(2, 12), APLZL: objnr.slice(12) })?.PROJN;
// All objects that carry costs of these elements: the elements themselves and the activities assigned to them
export const objectsOf = (db, list) => list.length ? [...list.map(x => 'PR' + x), ...db.select('AFVC', { PROJN: list }, { order: '+AUFPL, +APLZL' /* the plus keeps SQLite from reading the whole table in this order */, fields: ['OBJNR'] }).map(x => x.OBJNR)] : [];
export const wholeOf = (db, pspnr) => [pspnr, ...childrenOf(db, [pspnr])];

/* Actual amount of some objects from the totals tables. what: 'cost' everything but revenue and settlement, 'revenue', 'all'. until: YYYYPPP */
export function actual(db, objects, what = 'cost', until = '9999999') {
  let v = 0; for (const t of ['COSP', 'COSS']) for (const x of db.select(t, { LEDNR: '00', OBJNR: objects, WRTTP: '04', VERSN: '000' })) {
    const rev = REVENUE.has(x.KSTAR); if (what === 'cost' && (rev || x.VRGNG === 'KOAO' || x.KSTAR === PS.capitalised) || what === 'revenue' && !rev) continue; for (const p of P16) if (x.GJAHR + p <= until) v += x['WKG' + p];
  }
  return r2(v) || 0;
}
export const projectBalance = (db, list) => actual(db, objectsOf(db, list), 'all');

// ---------- Commitments: what was ordered or asked for and has not arrived. The totals are in COSP with value type 21 (requisition) and 22 (order). The lines (COOI) are built by controlling on the last day, by the same rules.
export function commitments(db, objnr) {
  const w = objnr.startsWith('PR') ? { PS_PSP_PNR: objnr.slice(2), NPLNR: '' } : { AUFPL: objnr.slice(2, 12), APLZL: objnr.slice(12) }, out = [];
  for (const k of db.select('EKKN', w, { order: '+EBELN, +EBELP, +ZEKKN' })) {
    const po = db.one('EKPO', { EBELN: k.EBELN, EBELP: k.EBELP }); if (po.LOEKZ || po.ELIKZ || po.EREKZ || !k.SAKTO) continue; const vg = po.WEPOS ? '1' : '2'; let q = 0, v = 0; for (const h of db.select('EKBE', { EBELN: k.EBELN, EBELP: k.EBELP, VGABE: vg }, { fields: ['SHKZG', 'MENGE', 'DMBTR'] })) { const s = h.SHKZG === 'S' ? 1 : -1; q += s * h.MENGE; v += s * h.DMBTR; }
    const open = po.PSTYP === '9' ? r2(po.NETWR - v) : r2(po.NETWR * Math.max(0, 1 - q / po.MENGE)); if (open > 0.5) out.push({ wrttp: '22', vorga: 'RMBE', kstar: k.SAKTO, date: db.select('EKET', { EBELN: k.EBELN, EBELP: k.EBELP }, { order: 'ETENR', limit: 1 })[0]?.EINDT || po.AEDAT, value: open, ebeln: k.EBELN, ebelp: k.EBELP });
  }
  for (const k of db.select('EBKN', w, { order: 'BANFN, BNFPO' })) { const b = db.one('EBAN', { BANFN: k.BANFN, BNFPO: k.BNFPO }); if (b.LOEKZ || b.EBAKZ || !k.SAKTO) continue; const open = r2((b.MENGE - b.BSMNG) * b.PREIS / (b.PEINH || 1)); if (open > 0.5) out.push({ wrttp: '21', vorga: 'RMBA', kstar: k.SAKTO, date: b.LFDAT, value: open, banfn: k.BANFN }); }
  return out;
}
export const openCommitment = (db, list) => r2(sum(objectsOf(db, list).flatMap(o => commitments(db, o)), x => x.value));

// ---------- RPSCO and RPSQT of some objects, worked out again from the totals of controlling, the commitments, plan and budget. Results analysis (value type 32) is written by KKA2 and stays
const kindOf = (kstar) => REVENUE.has(kstar) ? '2' : '1';
export function rows(db, objnr) {
  const m = new Map(), q = new Map(), add = (k, period, v, beltp = '1') => { const id = Object.values(k).join('|'), x = m.get(id) || { ...k, BELTP: beltp, v: Array(17).fill(0) }; x.v[period] = r2(x.v[period] + v); m.set(id, x); };
  const key = (WRTTP, GJAHR, VORGA, ABKAT = '00', VERSN = '000') => ({ WRTTP, GJAHR, VORGA, ABKAT, VERSN });
  for (const t of ['COSP', 'COSS']) for (const x of db.select(t, { LEDNR: '00', OBJNR: objnr, WRTTP: ['04', '21', '22'] })) {
    WKG.forEach((f, i) => { if (x[f]) add(key(x.WRTTP, x.GJAHR, x.VRGNG), i + 1, x[f], kindOf(x.KSTAR)); }); if (x.VRGNG === 'RKL') { const id = x.GJAHR; const a = q.get(id) || Array(16).fill(0); MEG.forEach((f, i) => { a[i] += x[f]; }); q.set(id, a); }
  }
  for (const x of db.select('BPJA', { OBJNR: objnr })) add(key(x.WRTTP, x.GJAHR, x.VORGA, '00', x.VERSN), 0, x.WLJHR); for (const x of db.select('BPGE', { OBJNR: objnr })) add(key(x.WRTTP, '0000', x.VORGA, '00', x.VERSN), 0, x.WLGES);
  const id = { OBJNR: objnr, TRGKZ: 'N', TWAER: 'INR', PERBL: '016' };
  return { money: [...m.values()].map(({ v, ...k }) => ({ ...id, LEDNR: '0001', ...k, ...Object.fromEntries(v.flatMap((n, i) => [['WLP' + pad(i, 2), n], ['WTP' + pad(i, 2), n]])) })), hours: [...q].filter(([, a]) => a.some(n => n)).map(([y, a]) => ({ ...id, WRTTP: '04', GJAHR: y, VORGA: 'RKL', VERSN: '000', ABKAT: '00', BELTP: '1', MENTP: '1', MEINH: 'STD', ...Object.fromEntries(a.map((n, i) => ['MEG' + P16[i], Math.round(n * 1000) / 1000])) })) };
}
export function refresh(ctx, objects) {
  const { db } = ctx, carriers = new Set();
  for (const o of new Set(objects)) {
    db.delete('COSP', { LEDNR: '00', OBJNR: o, WRTTP: ['21', '22'] }); const sums = new Map(), bukrs = '1000'; for (const c of commitments(db, o)) { const { gjahr, monat } = ctx.fiscal(bukrs, c.date), k = [c.wrttp, gjahr, c.kstar, c.vorga].join('|'), a = sums.get(k) || {}; a[pad(monat, 3)] = r2((a[pad(monat, 3)] || 0) + c.value); sums.set(k, a); }
    for (const [k, a] of sums) { const [WRTTP, GJAHR, KSTAR, VRGNG] = k.split('|'); db.insert('COSP', { LEDNR: '00', OBJNR: o, GJAHR, WRTTP, VERSN: '000', KSTAR, VRGNG, BEKNZ: 'S', TWAER: 'INR', PERBL: '016', ...Object.fromEntries(Object.entries(a).flatMap(([p, v]) => ['WTG', 'WOG', 'WKG'].map(f => [f + p, v]))) }); }
    write(db, o); const c = carrier(db, wbsOf(db, o)); if (c) carriers.add(c);
  }
  for (const c of carriers) assign(ctx, c);
}
function write(db, o) { const r = rows(db, o); db.delete('RPSCO', { OBJNR: o, WRTTP: { op: '<>', v: '32' } }); db.delete('RPSQT', { OBJNR: o }); for (const x of r.money) db.insert('RPSCO', x); for (const x of r.hours) db.insert('RPSQT', x); }
// CJEN: rebuilds the project information database for one project or for all.
function CJEN(ctx, p) { const { db } = ctx, w = p.pspid ? db.select('PROJ', { PSPID: p.pspid }) : db.select('PROJ', {}, { order: 'PSPNR' }); let n = 0; for (const x of w) { const o = objectsOf(db, db.select('PRPS', { PSPHI: x.PSPNR }, { order: 'PSPNR' }).map(e => e.PSPNR)); refresh(ctx, o); n += o.length; } return { objects: n }; }

// ---------- Plan and budget. One document (BPBK) with a line per element and year (BPEJ) and per element (BPEG); totals in BPJA and BPGE.
const bump = (db, t, k, add) => { const o = db.one(t, k); if (o) db.update(t, k, Object.fromEntries(Object.entries(add).map(([f, v]) => [f, r2(o[f] + v)]))); else db.insert(t, { ...k, ...add }); };
function book(ctx, { vorga, wrttp, text, items, versn = '000' }) {
  const { db } = ctx, belnr = ctx.number('BPBK', '01'), f = ctx.fiscal('1000', ctx.date), lines = items.flatMap(i => Object.entries(i.years).map(([gjahr, value]) => ({ w: i.w, gjahr, value: r2(value) }))).filter(x => x.value), whole = new Map(); for (const l of lines) whole.set(l.w, r2((whole.get(l.w) || 0) + l.value));
  db.insert('BPBK', { BELNR: belnr, GJAHR: f.gjahr, VORGA: vorga, CPUDT: ctx.date, USNAM: ctx.user, BUDAT: ctx.date, PERIO: pad(f.monat, 3), BLDAT: ctx.date, SGTEXT: (text || '').slice(0, 50), SUMBZ: lines.length, SUM_BPJA: lines.length, SUM_BPGE: whole.size, SVERSN: versn });
  const base = w => ({ LEDNR: '0001', OBJNR: w.OBJNR, TRGKZ: 'N', WRTTP: wrttp, VERSN: versn, VORGA: vorga, TWAER: 'INR' });
  lines.forEach((l, i) => { db.insert('BPEJ', { BELNR: belnr, BUZEI: i + 1, WTJHR: l.value, WLJHR: l.value, SPRED: '', ...base(l.w), GJAHR: l.gjahr, GNJHR: l.gjahr, PLDAT: ctx.date, KURST: 'M' }); bump(db, 'BPJA', { ...base(l.w), GJAHR: l.gjahr, GNJHR: l.gjahr }, { WTJHR: l.value, WLJHR: l.value }); });
  let n = 0; for (const [w, v] of whole) {
    db.insert('BPEG', { BELNR: belnr, BUZEI: ++n, WTGES: v, WLGES: v, ...base(w), PLDAT: ctx.date, KURST: 'M' }); bump(db, 'BPGE', base(w), { WTGES: v, WLGES: v }); const t = { OBJNR: w.OBJNR, TRGKZ: 'N', WRTTP: wrttp, VERSN: versn }; if (db.count('BPTR', t)) db.update('BPTR', t, { AENAM: ctx.user, AEDAT: ctx.date }); else db.insert('BPTR', { ...t, ERNAM: ctx.user, ERDAT: ctx.date });
    const up = db.one('PRHI', { POSNR: w.PSPNR }).UP, u = +up && db.one('PRPS', { PSPNR: up }); if (u && db.count('BPGE', { OBJNR: u.OBJNR, WRTTP: wrttp, VERSN: versn })) { const first = db.select('BPGE', { OBJNR: u.OBJNR, WRTTP: wrttp, VERSN: versn }, { order: 'VORGA' })[0], { WTGES, WLGES, WTGEV, WLGEV, KALNR, KLVAR, BELTP, MANDT, ...k } = first; db.update('BPGE', k, { WTGEV: r2(WTGEV + v), WLGEV: r2(WLGEV + v) }); } // what was handed down
    if (wrttp === '41') { state(ctx, w.OBJNR, ['I0022']); if (!+up && !db.count('BPHI', { OBJNR: w.OBJNR, WRTTP: '41' })) db.insert('BPHI', { OBJNR: w.OBJNR, WRTTP: '41', HIERA: 'PR', VERSN: '000', AVA_ALL: 'X', AVA: 'X', PRUEF: 'X', KURST: 'M' }); }
  }
  refresh(ctx, [...whole.keys()].map(w => w.OBJNR)); return { belnr, value: r2(sum([...whole.values()], v => v)) };
}
export const budget = (db, pspnr) => r2(sum(db.select('BPGE', { OBJNR: 'PR' + pspnr, WRTTP: '41', VERSN: '000' }, { fields: ['WLGES'] }), x => x.WLGES));
export const planned = (db, pspnr) => r2(sum(db.select('BPGE', { OBJNR: 'PR' + pspnr, WRTTP: '01', VERSN: '000' }, { fields: ['WLGES'] }), x => x.WLGES));
const load = (ctx, items) => items.map(i => { const w = (/^\d{8}$/.test(i.projk) && ctx.db.one('PRPS', { PSPNR: i.projk })) || ctx.db.select('PRPS', { POSID: i.projk })[0] || ctx.error('CJ', '021', `WBS element ${i.projk} does not exist`); return { ...i, w }; });
// CJ40 { items: [{ projk, years: { 2025: amount } }], text }: overall cost plan. Elements above take the sum.
function CJ40(ctx, p) {
  const { db } = ctx, all = new Map(), add = (w, years) => { const x = all.get(w.PSPNR) || { w, years: {} }; for (const [y, v] of Object.entries(years)) x.years[y] = r2((x.years[y] || 0) + v); all.set(w.PSPNR, x); };
  for (const i of load(ctx, p.items)) { if (!i.w.PLAKZ) ctx.error('BP', '551', `WBS element ${i.w.POSID} is not a planning element`); for (let w = i.w; w;) { add(w, i.years); const u = db.one('PRHI', { POSNR: w.PSPNR }).UP; w = +u ? db.one('PRPS', { PSPNR: u }) : null; } }
  return book(ctx, { vorga: 'KSTP', wrttp: '01', text: p.text, items: [...all.values()].sort((a, b) => a.w.STUFE - b.w.STUFE) });
}
// CJ30 original budget, CJ37 supplement, CJ38 return: { items: [{ projk, years }], text }
const money = vorga => (ctx, p) => {
  const { db } = ctx, s = vorga === 'KBR0' ? -1 : 1, items = load(ctx, p.items).map(i => ({ w: i.w, years: Object.fromEntries(Object.entries(i.years).map(([y, v]) => { if (!(v > 0)) ctx.error('BP', '187', 'Please enter a value > 0'); return [y, s * v]; })) })), change = new Map(items.map(i => [i.w.PSPNR, sum(Object.values(i.years), v => v)]));
  for (const { w } of items) { const had = db.count('BPGE', { OBJNR: w.OBJNR, WRTTP: '41', VORGA: 'KBUD' }); if (vorga === 'KBUD' ? had : !had) ctx.error('00', '398', had ? `WBS element ${w.POSID} has an original budget already, enter a supplement` : `WBS element ${w.POSID} has no budget`); }
  const after = x => r2(budget(db, x) + (change.get(x) || 0)), ups = new Set(items.flatMap(i => { const u = db.one('PRHI', { POSNR: i.w.PSPNR }).UP; return +u ? [i.w.PSPNR, u] : [i.w.PSPNR]; }));
  for (const u of ups) { const kids = db.select('PRHI', { UP: u }).map(x => x.POSNR), down = r2(sum(kids, after)); if (down > after(u) + 0.01) ctx.error('BP', '227', `Budget less than distribute budget: ${db.one('PRPS', { PSPNR: u }).POSID} ${down} ${after(u)}`); }
  if (s < 0) for (const i of items) { const used = r2(assigned(db, i.w.PSPNR) + sum(db.select('PRHI', { UP: i.w.PSPNR }), x => change.get(x.POSNR) || 0)); if (used > after(i.w.PSPNR)) ctx.error('BP', '603', `Item ${i.w.POSID} budget exceeded`); }
  return book(ctx, { vorga, wrttp: '41', text: p.text, items });
};
// The element whose budget pays for this one: itself or the next one above that has a budget
export function carrier(db, pspnr) { for (let x = pspnr; x && +x; x = db.one('PRHI', { POSNR: x })?.UP) if (db.count('BPGE', { OBJNR: 'PR' + x, WRTTP: '41' })) return x; return null; }
// Used budget: actual costs, orders and requisitions of everything this budget pays for, and what was handed down to elements with a budget of their own
export function assigned(db, pspnr) {
  const list = [pspnr]; let v = 0; for (let look = [pspnr]; look.length;) { const next = []; for (const k of db.select('PRHI', { UP: look }).map(x => x.POSNR)) if (db.count('BPGE', { OBJNR: 'PR' + k, WRTTP: '41' })) v += budget(db, k); else { list.push(k); next.push(k); } look = next; }
  for (const x of db.select('RPSCO', { OBJNR: objectsOf(db, list), WRTTP: ['04', '21', '22'], BELTP: '1', VORGA: { op: '<>', v: 'KOAO' } })) for (let i = 1; i <= 16; i++) v += x['WLP' + pad(i, 2)]; return r2(v + credit(db, objectsOf(db, list)));
}
// The settlement to an asset in accounting is a credit with business transaction COIN. It does not free any budget.
const credit = (db, objects) => { let v = 0; for (const x of db.select('COSP', { LEDNR: '00', OBJNR: objects, WRTTP: '04', KSTAR: PS.capitalised })) for (const f of WKG) v -= x[f]; return v; };
function assign(ctx, pspnr) { const { db } = ctx, k = { LEDNR: '0001', OBJNR: 'PR' + pspnr, TRGKZ: 'N', WRTTP: '42', VERSN: '000', VORGA: 'KBFC', TWAER: 'INR' }, v = assigned(db, pspnr); if (db.count('BPGE', k)) db.update('BPGE', k, { WTGES: v, WLGES: v }); else if (v) db.insert('BPGE', { ...k, WTGES: v, WLGES: v }); write(db, 'PR' + pspnr); }
/* Availability control. The limits come from TBPFC for the budget profile of the project. Action 1 warns, 2 warns and tells the manager by mail, 3 refuses. Returns the warning, if any. */
export function available(ctx, pspnr, amount) {
  const { db } = ctx, c = carrier(db, pspnr); if (!c || !(amount > 0)) return null; const w = db.one('PRPS', { PSPNR: c }), { BPROF } = db.one('PROJ', { PSPNR: w.PSPHI }), limit = budget(db, c), used = r2(assigned(db, c) + amount), over = r2(used - limit);
  const hit = db.select('TBPFC', { PROFIL: BPROF, APPLIK: 'P', AKTIV: 'X' }, { order: 'ACTION' }).filter(t => t.PROZENT ? used > limit * t.PROZENT / 100 : over > t.WKGXXX).at(-1); if (!hit) return null;
  const text = over > 0 ? `WBS element ${w.POSID} budget exceeded by ${over.toFixed(2)}` : `WBS element ${w.POSID}: ${Math.round(used / limit * 100)} % of the budget used`; if (hit.ACTION === '3') ctx.error('BP', '603', `Item ${w.POSID} budget exceeded`); return { action: hit.ACTION, text, posid: w.POSID, over };
}

// ---------- Accounting: revenue of a project order goes to its WBS element, direct costs are checked against the budget, and the totals follow every posting
hooks.before.push((ctx, { kokrs }, lines) => {
  for (const l of lines) {
    if (l.VBEL2 && !+l.projk && REVENUE.has(l.hkont)) { const o = ctx.db.select('VBAP', { VBELN: l.VBEL2, POSNR: l.POSN2 }, { fields: ['PS_PSP_PNR'] })[0]; if (+o?.PS_PSP_PNR) { const w = ctx.db.one('PRPS', { PSPNR: o.PS_PSP_PNR }); Object.assign(l, { projk: w.PSPNR, objnr: w.OBJNR, prctr: w.PRCTR || l.prctr, costElement: ctx.db.select('CSKB', { KOKRS: kokrs, KSTAR: l.hkont }, { fields: ['KSTAR', 'KATYP'] })[0] || null }); } }
    else if (l.costElement && l.objnr && !l.ebeln && l.shkzg === 'S' && /^(PR|NV)/.test(l.objnr) && l.costElement.KATYP === '01') { const w = available(ctx, wbsOf(ctx.db, l.objnr), l.dmbtr); if (w) (ctx.warnings ||= []).push(w); }
  }
});
hooks.after.push((ctx, id, doc, lines) => { const o = lines.filter(l => l.costElement && /^(PR|NV)/.test(l.objnr || '')).map(l => l.objnr); if (o.length) refresh(ctx, o); });
export const handlers = { CJ30: money('KBUD'), CJ37: money('KBN0'), CJ38: money('KBR0'), CJ40, CJEN };
