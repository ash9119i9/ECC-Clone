// Controlling: cost centres, plans, internal orders with budget and settlement, repostings, monthly allocations.
import { r2, sum, pad } from '../../core/util.js';
import { post, periodOpen } from '../../modules/fi-post.js';
import { coPost, status, isStatus, orderObject, costCentreObject, activityObject } from '../co.js';
import { need, settlementHeader, fromOrder, assetAccount, periodEnd } from './assets.js';
import { assignment, segmentObject } from './copa.js';
const KOKRS = '1000', SETTLED = '0000651000', CAPITALISED = '0000811000', p3 = n => pad(n, 3), WKG = n => 'WKG' + p3(n);

// A cost centre or order that takes or gives costs on that day. how: BKZKP lock for primary, BKZKS for secondary costs.
function object(ctx, o, bukrs, date, how = 'BKZKP') {
  const { db } = ctx; if (o.aufnr) { const a = order(ctx, o.aufnr); if (isStatus(db, a.OBJNR, 'I0046') || a.LOEKZ) ctx.error('RU', '494', `Order ${a.AUFNR} is closed`); if (a.BUKRS !== bukrs) ctx.error('KI', '100', `The CO account assignment object belongs to company code ${a.BUKRS}, not ${bukrs}`); return a.OBJNR; }
  const k = db.select('CSKS', { KOKRS, KOSTL: o.kostl || '', DATBI: { op: '>=', v: date }, DATAB: { op: '<=', v: date } })[0] || ctx.error('KI', '161', `Cost center ${KOKRS}/${o.kostl} does not exist on ${date}.`);
  if (k[how]) ctx.error('KI', how === 'BKZKP' ? '170' : '172', how === 'BKZKP' ? `Cost center ${KOKRS}/${o.kostl} locked for primary postings at this time` : `Cost center ${KOKRS}/${o.kostl} is locked for secondary postings at this time`); if (k.BUKRS !== bukrs) ctx.error('KI', '100', `The CO account assignment object belongs to company code ${k.BUKRS}, not ${bukrs}`); return costCentreObject(o.kostl);
}
const order = (ctx, aufnr) => ctx.db.one('AUFK', { AUFNR: pad(aufnr, 12) }) || ctx.error('KO', '104', `Order ${aufnr} does not exist`);
const element = (ctx, kstar, cats) => { const k = ctx.db.one('CSKB', { KOKRS, KSTAR: kstar }) || ctx.error('KS', '211', `Cost element ${kstar} does not exist`); if (!cats.includes(k.KATYP)) ctx.error('KS', '053', `Cost element category ${k.KATYP} is not allowed`); };
const isOpen = (ctx, bukrs, gjahr, period) => periodOpen(ctx.db, bukrs, '+', gjahr, pad(+period, 2)) || ctx.error('K5', '033', `Period ${p3(period)}/${gjahr} is locked for company code ${bukrs}`);

/* KS02 { kostl, set: { lock: true or false, to: last day, text, head: person responsible } } */
function KS02(ctx, p) {
  need(ctx, p, 'kostl', 'set'); const { db } = ctx, k = db.select('CSKS', { KOKRS, KOSTL: p.kostl }, { order: 'DATBI DESC', limit: 1 })[0] || ctx.error('KS', '210', `Cost center ${p.kostl} does not exist`), key = { KOKRS, KOSTL: p.kostl, DATBI: k.DATBI }, id = KOKRS + p.kostl;
  if (p.set.lock !== undefined) ctx.updateLogged('KOSTL', id, 'CSKS', key, { BKZKP: p.set.lock ? 'X' : '' }); if (p.set.head) ctx.updateLogged('KOSTL', id, 'CSKS', key, { VERAK: p.set.head.slice(0, 20).trim() }); if (p.set.text) ctx.updateLogged('KOSTL', id, 'CSKT', { ...key, SPRAS: 'E' }, { LTEXT: p.set.text, KTEXT: p.set.text.slice(0, 20).trim() });
  if (p.set.to) { if (db.query('SELECT 1 FROM "COEP" h JOIN "COBK" k ON k."KOKRS"=h."KOKRS" AND k."BELNR"=h."BELNR" WHERE h."OBJNR"=? AND k."BUDAT">? LIMIT 1', costCentreObject(p.kostl), p.set.to).length) ctx.error('KS', '134', 'Field change DATBI is not possible (transaction data already exists)'); ctx.updateLogged('KOSTL', id, 'CSKS', key, { DATBI: p.set.to }); db.update('CSKT', key, { DATBI: p.set.to }); } return key;
}
// A document inside controlling that moves no money: plans and key figures.
function paper(ctx, vrgng, lines, x) {
  const BELNR = ctx.number('RK_BELEG', '01', { sub: KOKRS }); ctx.db.insert('COBK', { KOKRS, BELNR, VRGNG: vrgng, ORGVG: vrgng, BLDAT: ctx.date, BUDAT: ctx.date, CPUDT: ctx.date, CPUTM: ctx.time, USNAM: ctx.user, SUMBZ: lines, KURST: 'M', KWAER: 'INR', REFBT: 'K', REFBN: BELNR, AWTYP: 'COBK', ...x }); return BELNR;
}
/* KP06 { gjahr, versn, plans: [{ kostl | aufnr, kstar, lstar, months: [12 values] }] }: plan costs, value type 01. With an activity type they are variable costs of that activity (object KL), else fixed costs. A new plan replaces the old one. One document per object with a line in COEJ for each cost element that changes, and in COKP how the year was spread. */
function KP06(ctx, p) {
  need(ctx, p, 'gjahr', 'plans'); const { db } = ctx, versn = p.versn || '000'; if (!db.one('TKA09', { KOKRS, VERSN: versn })?.PLANNING) ctx.error('KP', '202', `Version ${versn} is not allowed for planning`); const seen = new Set(), by = new Map(), year = (months, fixed) => Object.fromEntries(months.flatMap((v, i) => [...['WTG', 'WOG', 'WKG'].map(f => [f + p3(i + 1), r2(v)]), ['WKF' + p3(i + 1), fixed ? r2(v) : 0]]));
  for (const x of p.plans) {
    if (x.lstar && !db.count('COKL', { LEDNR: '00', OBJNR: activityObject(x.kostl, x.lstar), GJAHR: p.gjahr, VERSN: '000' })) ctx.error('KP', '573', `Activity type ${x.lstar} for cost center ${x.kostl}, fiscal year ${p.gjahr}, is not planned.`);
    if (!seen.has(x.kstar)) { element(ctx, x.kstar, ['01']); seen.add(x.kstar); } const OBJNR = x.aufnr ? order(ctx, x.aufnr).OBJNR : x.lstar ? activityObject(x.kostl, x.lstar) : costCentreObject(x.kostl), spread = x.months.every(v => v === x.months[0]) ? '1' : '0', key = { LEDNR: '00', OBJNR, GJAHR: p.gjahr, WRTTP: '01', VERSN: versn, KSTAR: x.kstar, VRGNG: 'RKP1', BEKNZ: 'S', TWAER: 'INR', PERBL: '016' };
    const old = db.one('COSP', key), change = x.months.map((v, i) => r2(v - (old?.[WKG(i + 1)] || 0))); db.delete('COSP', key); if (sum(x.months)) db.insert('COSP', { ...key, ...year(x.months, !x.lstar) }); const { PERBL, ...control } = key; db.delete('COKP', control); if (sum(x.months)) db.insert('COKP', { ...control, FCWKF: x.lstar ? '' : spread, FCWKV: x.lstar ? spread : '', FCWKG: spread }); if (change.some(Boolean)) by.set(OBJNR, [...(by.get(OBJNR) || []), { ...key, ...year(change, !x.lstar) }]);
  }
  for (const list of by.values()) { const BELNR = paper(ctx, 'RKP1', list.length, { GJAHR: p.gjahr, VERSN: versn, PERAB: 1, PERBI: 12 }); list.forEach((l, i) => db.insert('COEJ', { KOKRS, BELNR, BUZEI: i + 1, ...l })); }
  return { lines: p.plans.length, documents: by.size };
}
// Statistical key figures. Fixed values (GRTYP 1) count from their period to the end of the year, totals (2) only in their period. add() writes the totals in COSR.
const figures = (ctx, stagr) => ctx.db.one('TKA03', { KOKRS, STAGR: stagr }) || ctx.error('KS', '304', `Statistical key figure ${stagr} does not exist`);
function addFigure(ctx, f, kostl, x, months) {
  const { db } = ctx, key = { LEDNR: '00', OBJNR: costCentreObject(kostl), GJAHR: x.gjahr, WRTTP: x.wrttp, VERSN: x.versn || '000', STAGR: f.STAGR, VRGNG: x.vrgng, PERBL: '016' }, old = db.one('COSR', key), set = Object.fromEntries(months.flatMap((v, i) => v === undefined ? [] : [['SME' + p3(i + 1), v], ['SMA' + p3(i + 1), v]])); if (old) db.update('COSR', key, set); else db.insert('COSR', { ...key, MEINH: f.MSEHI, ...set });
}
/* KB31N { bukrs, budat, lines: [{ kostl, stagr, menge }] }: actual key figures. */
function KB31N(ctx, p) {
  need(ctx, p, 'bukrs', 'budat', 'lines'); const { gjahr, monat } = ctx.fiscal(p.bukrs, p.budat); isOpen(ctx, p.bukrs, gjahr, monat);
  for (const l of p.lines) { object(ctx, { kostl: l.kostl }, p.bukrs, p.budat, 'none'); if (!(l.menge >= 0)) ctx.error('M7', '040', 'Enter a quantity'); const f = figures(ctx, l.stagr); addFigure(ctx, f, l.kostl, { gjahr, wrttp: '04', vrgng: 'RKS' }, Array.from({ length: 12 }, (_, i) => i + 1 === +monat || (f.GRTYP === '1' && i + 1 > +monat) ? l.menge : undefined)); }
  return { belnr: paper(ctx, 'RKS', p.lines.length, { GJAHR: gjahr, VERSN: '000', PERAB: monat, PERBI: monat, BLDAT: p.budat, BUDAT: p.budat }) };
}
/* KP46 { gjahr, plans: [{ kostl, stagr, months: [12 values] }] }: planned key figures, with line items in COEJR. */
function KP46(ctx, p) {
  need(ctx, p, 'gjahr', 'plans'); const BELNR = paper(ctx, 'RKP4', p.plans.length, { GJAHR: p.gjahr, VERSN: '000', PERAB: 1, PERBI: 12 });
  p.plans.forEach((x, i) => { const f = figures(ctx, x.stagr); addFigure(ctx, f, x.kostl, { gjahr: p.gjahr, wrttp: '01', vrgng: 'RKP4' }, x.months); ctx.db.insert('COEJR', { KOKRS, BELNR, BUZEI: i + 1, PERBL: '016', ...Object.fromEntries(x.months.flatMap((v, m) => [['SME' + p3(m + 1), v], ['SMA' + p3(m + 1), v]])), MEINH: f.MSEHI, GRTYP: f.GRTYP, LEDNR: '00', OBJNR: costCentreObject(x.kostl), GJAHR: p.gjahr, WRTTP: '01', VERSN: '000', STAGR: x.stagr, VRGNG: 'RKP4' }); });
  return { belnr: BELNR };
}

// ---------- Internal orders
/* KO01 { auart, bukrs, text, kostv responsible cost centre, kostl cost centre, werks, by applicant, release, rules } -> { aufnr } */
function KO01(ctx, p) {
  need(ctx, p, 'auart', 'bukrs', 'text'); const { db } = ctx, t = db.one('T003O', { AUART: p.auart }); if (t?.AUTYP !== '01') ctx.error('KO', '120', `Order type ${p.auart} is not valid for internal orders`); if (p.kostv) object(ctx, { kostl: p.kostv }, p.bukrs, ctx.date);
  const AUFNR = ctx.number('AUFTRAG', t.NUMKR, { len: 12 }), OBJNR = orderObject(AUFNR), { PRCTR = '' } = p.kostv ? db.select('CSKS', { KOKRS, KOSTL: p.kostv }, { order: 'DATBI DESC', limit: 1 })[0] : {};
  db.insert('AUFK', { AUFNR, AUART: p.auart, AUTYP: '01', ERNAM: ctx.user, ERDAT: ctx.date, KTEXT: p.text.slice(0, 40).trim(), BUKRS: p.bukrs, WERKS: p.werks, KOKRS, KOSTV: p.kostv, WAERS: db.one('T001', { BUKRS: p.bukrs }).WAERS, ASTNR: 0, STDAT: ctx.date, PHAS0: 'X', OBJNR, PRCTR, SCOPE: t.SCOPE, USER0: p.by?.slice(0, 20), KALSM: '', PLGKZ: '' });
  status(ctx, OBJNR, ['I0001']); if (p.rules) rules(ctx, OBJNR, p.rules, p.bukrs); if (p.release) release(ctx, AUFNR, OBJNR); return { aufnr: AUFNR };
}
const release = (ctx, AUFNR, OBJNR) => { status(ctx, OBJNR, ['I0002'], ['I0001']); ctx.db.update('AUFK', { AUFNR }, { PHAS1: 'X', PHAS0: '', IDAT1: ctx.date }); };
// Settlement rule. konty as SAP keeps it: KS cost centre, OR order, AN asset, SK G/L account, EO profitability segment (paobjnr, or pa: { its characteristics }). The screen names CTR, ORD, FXA, G/L and PSG are understood too.
const KIND = { CTR: 'KS', CT: 'KS', KS: 'KS', ORD: 'OR', OR: 'OR', FXA: 'AN', FX: 'AN', AN: 'AN', 'G/L': 'SK', GL: 'SK', SK: 'SK', MAT: 'MA', MA: 'MA', PSG: 'EO', EO: 'EO' };
function rules(ctx, OBJNR, list, bukrs) {
  const { db } = ctx; if (list.some(x => x.prozs !== undefined) && r2(sum(list, x => x.prozs || 0)) > 100) ctx.error('GA', '027', 'The total percentage must not exceed 100%');
  if (db.count('COBRA', { OBJNR })) db.update('COBRA', { OBJNR }, { AENAM: ctx.user, AEDAT: ctx.date }); else db.insert('COBRA', { OBJNR, ERNAM: ctx.user, ERDAT: ctx.date, APROF: 'RPOH' }); db.delete('COBRB', { OBJNR });
  list.forEach((x, i) => { if (KIND[x.konty] === 'EO' && x.pa) x = { ...x, paobjnr: assignment(ctx, { BUKRS: bukrs, ...x.pa }, { vrgng: 'KOAO' }).acct }; const k = KIND[x.konty] || ctx.error('AW', '603', `Settlement to receiver type ${x.konty} not allowed`), anln2 = x.anln2 || '0000', nr = { KS: ['KOSTL', x.kostl], OR: ['AUFNR', x.aufnr && pad(x.aufnr, 12)], AN: ['ANLN1', x.anln1 && pad(x.anln1, 12)], SK: ['HKONT', x.hkont], EO: ['PAOBJNR', x.paobjnr] }[k]; if (!nr?.[1]) ctx.error('KD', '058', 'Enter a receiver');
    db.insert('COBRB', { OBJNR, BUREG: 0, LFDNR: i + 1, PERBZ: x.perbz || 'GES', PROZS: x.prozs ?? 100, KONTY: k, KOKRS, BUKRS: bukrs, [nr[0]]: nr[1], ...(k === 'AN' && { ANLN2: anln2 }), REC_OBJNR1: { KS: costCentreObject(x.kostl || ''), OR: 'OR' + nr[1], AN: 'AN' + bukrs + nr[1] + anln2, SK: '', EO: segmentObject(x.paobjnr || 0) }[k], AVORG: 'KOAO' }); }); status(ctx, OBJNR, ['I0028']);
}
/* KO02 { aufnr, release, teco, close, reopen, text, rules } */
function KO02(ctx, p) {
  need(ctx, p, 'aufnr'); const { db } = ctx, a = order(ctx, p.aufnr), { AUFNR, OBJNR } = a, set = s => ctx.updateLogged('ORDER', AUFNR, 'AUFK', { AUFNR }, { ...s, AENAM: ctx.user, AEDAT: ctx.date }), closed = isStatus(db, OBJNR, 'I0046'); if (a.AUTYP !== '01') ctx.error('KO', '101', `Order ${AUFNR} is not an internal order`); if (closed && !p.reopen) ctx.error('RU', '494', `Order ${AUFNR} is closed`);
  if (p.reopen) { status(ctx, OBJNR, closed ? ['I0045'] : ['I0002'], [closed ? 'I0046' : 'I0045']); set(closed ? { PHAS3: '', IDAT3: '', PHAS2: 'X' } : { PHAS2: '', IDAT2: '', PHAS1: 'X' }); }
  if (p.text) set({ KTEXT: p.text.slice(0, 40).trim() }); if (p.rules) rules(ctx, OBJNR, p.rules, a.BUKRS); if (p.release) release(ctx, AUFNR, OBJNR);
  if (p.teco) { status(ctx, OBJNR, ['I0045'], ['I0002']); set({ PHAS2: 'X', PHAS1: '', IDAT2: ctx.date }); }
  if (p.close) { const left = total(db, OBJNR); if (left) ctx.error('KO', '467', 'Balance for the order is not zero'); status(ctx, OBJNR, ['I0046'], ['I0045', 'I0002']); set({ PHAS3: 'X', PHAS2: '', PHAS1: '', IDAT3: ctx.date }); }
  return { aufnr: AUFNR };
}
// KO22 original budget, KO24 supplement: { aufnr, gjahr, value }. Total value in BPGE, by year in BPJA, value type 41.
const budget = vorga => (ctx, p) => {
  need(ctx, p, 'aufnr', 'gjahr', 'value'); const { db } = ctx, a = order(ctx, p.aufnr), k = { OBJNR: a.OBJNR, WRTTP: '41', VERSN: '000' }, had = db.count('BPGE', { ...k, VORGA: 'KBUD' }); if (vorga === 'KBUD' ? had : !had) ctx.error('00', '398', had ? 'An original budget exists already, enter a supplement' : `Order ${a.AUFNR} has no budget`);
  const key = { ...k, LEDNR: '0001', POSIT: '', TRGKZ: 'N', VORGA: vorga, TWAER: a.WAERS }, add = (t, w, f) => { const o = db.one(t, w), v = r2(p.value); if (o) db.update(t, w, Object.fromEntries(f.map(x => [x, r2(o[x] + v)]))); else db.insert(t, { ...w, ...Object.fromEntries(f.map(x => [x, v])) }); };
  add('BPGE', key, ['WTGES', 'WLGES']); add('BPJA', { ...key, GJAHR: p.gjahr, GNJHR: p.gjahr }, ['WTJHR', 'WLJHR']); if (!db.count('BPTR', { ...k, TRGKZ: 'N' })) db.insert('BPTR', { ...k, TRGKZ: 'N', ERNAM: ctx.user, ERDAT: ctx.date }); status(ctx, a.OBJNR, ['I0022']); return { value: budgetOf(db, a.OBJNR) };
};
export const budgetOf = (db, objnr) => r2(sum(db.select('BPGE', { OBJNR: objnr, WRTTP: '41' }), x => x.WLGES));
// What was charged to an order, before any settlement.
export const charged = (db, objnr) => r2(db.query('SELECT COALESCE(SUM("WKGBTR"),0) v FROM "COEP" WHERE "OBJNR"=? AND "WRTTP"=\'04\' AND "VRGNG"<>\'KOAO\' AND "KSTAR"<>?', objnr, CAPITALISED)[0].v);
const total = (db, objnr, gjahr, period) => r2(db.query('SELECT COALESCE(SUM("WKGBTR"),0) v FROM "COEP" WHERE "OBJNR"=? AND "WRTTP"=\'04\'' + (gjahr ? ' AND ("GJAHR"<? OR ("GJAHR"=? AND "PERIO"<=?))' : ''), objnr, ...(gjahr ? [gjahr, gjahr, period] : []))[0].v);

/* KO88 { aufnr, budat }: settles what is on any order (internal, maintenance, ...) up to the period, by its rule in COBRB or to the cost centre in AUFK-KOSTL. Nothing to settle is no error: amount 0.
   Amount rules (BETRR) first, then percentages (PROZS) or equivalence numbers (AQZIF). Cost centres and orders get a controlling document, assets and G/L accounts an accounting document. */
function KO88(ctx, p) { need(ctx, p, 'aufnr', 'budat'); return settle(ctx, order(ctx, p.aufnr), p.budat, p.text); }
function settle(ctx, a, budat, text = '') {
  const { db } = ctx, { OBJNR, BUKRS: bukrs } = a, { gjahr, monat } = ctx.fiscal(bukrs, budat), now = +gjahr * 1000 + +monat, amount = total(db, OBJNR, gjahr, p3(monat)); if (isStatus(db, OBJNR, 'I0046')) ctx.error('RU', '494', `Order ${a.AUFNR} is closed`); if (!amount) return { amount: 0, settled: [] };
  let list = db.select('COBRB', { OBJNR }, { order: 'BUREG, LFDNR' }).filter(x => (!+x.GABJA || +x.GABJA * 1000 + +x.GABPE <= now) && (!+x.GBISJ || +x.GBISJ * 1000 + +x.GBISP >= now)); if (!list.length && a.KOSTL) list = [{ KONTY: 'KS', KOSTL: a.KOSTL, PROZS: 100 }]; if (!list.length) ctx.error('KD', '023', `No settlement rule exists for object number OR${a.AUFNR}`);
  // Who gets how much. The last one takes the rounding, unless the rule leaves a rest on the order.
  const parts = [], fixed = list.filter(x => x.BETRR && !x.PROZS), share = list.filter(x => !fixed.includes(x)), weight = share.some(x => x.PROZS) ? 'PROZS' : 'AQZIF', all = weight === 'PROZS' ? 100 : sum(share, x => x.AQZIF); let left = amount;
  for (const x of fixed) { const v = Math.sign(amount) * Math.min(Math.abs(left), x.BETRR); parts.push([x, v]); left = r2(left - v); }
  if (left && share.length) { const base = left, full = r2(sum(share, x => x[weight])) === r2(all); share.forEach((x, i) => { const v = full && i === share.length - 1 ? left : r2(base * x[weight] / all); parts.push([x, v]); left = r2(left - v); }); }
  const kinds = parts.filter(x => r2(x[1])).map(([x, v]) => [KIND[x.KONTY] || (x.KOSTL ? 'KS' : x.ANLN1 ? 'AN' : x.AUFNR ? 'OR' : 'SK'), x, v]); for (const [k] of kinds) if (k === 'MA') ctx.error('KD', '237', 'The order cannot be settled');
  const nr = settlementHeader(ctx, { objnr: OBJNR, budat, bukrs, kstar: SETTLED }), awkey = nr + KOKRS, note = (text || a.KTEXT).slice(0, 50).trim(), inside = kinds.filter(([k]) => ['KS', 'OR', 'EO'].includes(k)), outside = kinds.filter(([k]) => k === 'AN' || k === 'SK'), res = { amount: r2(amount - left), nr, settled: kinds.map(([k, x, v]) => ({ konty: k, value: v })) };
  if (inside.length) res.co = coPost(ctx, { bukrs, budat, vrgng: 'KOAO', text: note, awtyp: 'AUAK', awkey, lines: inside.map(([k, x, v]) => ({ from: OBJNR, to: k === 'EO' ? segmentObject(x.PAOBJNR) : object(ctx, k === 'KS' ? { kostl: x.KOSTL } : { aufnr: x.AUFNR }, bukrs, budat, 'BKZKS'), kstar: a.KSTAR && !db.one('CSKB', { KOKRS, KSTAR: a.KSTAR })?.KATYP?.startsWith('0') ? a.KSTAR : SETTLED, value: v })) });
  if (outside.length) {
    const debit = outside.map(([k, x, v]) => ({ shkzg: v > 0 ? 'S' : 'H', wrbtr: Math.abs(v), sgtxt: note, ...(k === 'AN' ? { bschl: v > 0 ? '70' : '75', koart: 'A', anln1: x.ANLN1, anln2: x.ANLN2 || '0000', hkont: assetAccount(ctx, { bukrs, anln1: x.ANLN1, anln2: x.ANLN2 }), ANBWA: '115', BZDAT: budat } : { bschl: v > 0 ? '40' : '50', hkont: x.HKONT, kostl: x.KOSTL }) })), out = r2(sum(outside, x => x[2]));
    res.fi = post(ctx, { bukrs, blart: 'AA', bldat: budat, budat, bktxt: 'Settlement ' + a.AUFNR.replace(/^0+/, ''), awtyp: 'AUAK', awkey, lines: [...debit, { bschl: out > 0 ? '50' : '40', shkzg: out > 0 ? 'H' : 'S', hkont: CAPITALISED, wrbtr: Math.abs(out), aufnr: a.AUFNR, sgtxt: note }].filter(l => l.wrbtr) });
    outside.forEach(([k, x, v], i) => { if (k === 'AN') fromOrder(ctx, { bukrs, anln1: x.ANLN1, anln2: x.ANLN2, amt: v, doc: res.fi, buzei: p3(i + 1), budat, objnr: OBJNR, awkey, text: note }); });
  }
  for (const [, x] of kinds) if (x.OBJNR) db.update('COBRB', { OBJNR, BUREG: x.BUREG, LFDNR: x.LFDNR }, { LETJA: gjahr, LETPE: p3(monat) }); if (db.count('COBRA', { OBJNR })) db.update('COBRA', { OBJNR }, { LETJA: gjahr, LETPE: p3(monat) }); return res;
}
/* KO8G { bukrs, budat, auart }: settles all internal orders with a rule. What cannot be settled is listed and stays. */
function KO8G(ctx, p) {
  need(ctx, p, 'bukrs', 'budat'); const { db } = ctx, done = [], errors = [], { gjahr, monat } = ctx.fiscal(p.bukrs, p.budat);
  for (const a of db.query(`SELECT a.* FROM "AUFK" a WHERE a."MANDT"=? AND a."BUKRS"=? AND a."AUTYP"='01' AND a."LOEKZ"='' AND EXISTS (SELECT 1 FROM "COBRB" b WHERE b."MANDT"=a."MANDT" AND b."OBJNR"=a."OBJNR") AND NOT EXISTS (SELECT 1 FROM "JEST" s WHERE s."MANDT"=a."MANDT" AND s."OBJNR"=a."OBJNR" AND s."STAT"='I0046' AND s."INACT"='') ORDER BY a."AUFNR"`, db.mandt, p.bukrs)) {
    if (p.auart && ![p.auart].flat().includes(a.AUART) || !total(db, a.OBJNR, gjahr, p3(monat))) continue; db.sql.exec('SAVEPOINT one'); // each order on its own
    try { done.push({ aufnr: a.AUFNR, ...settle(ctx, a, p.budat) }); db.sql.exec('RELEASE one'); } catch (e) { db.rollback('ROLLBACK TO one; RELEASE one'); if (!e.sap) throw e; errors.push({ aufnr: a.AUFNR, text: e.message }); }
  }
  return { orders: done.length, amount: r2(sum(done, x => x.amount)), errors };
}

// ---------- Repostings
/* KB11N { bukrs, budat, text, lines: [{ from: { kostl | aufnr }, to: { kostl | aufnr }, kstar, value }] } */
function KB11N(ctx, p) {
  need(ctx, p, 'bukrs', 'budat', 'lines'); const f = ctx.fiscal(p.bukrs, p.budat); isOpen(ctx, p.bukrs, f.gjahr, f.monat);
  return coPost(ctx, { bukrs: p.bukrs, budat: p.budat, vrgng: 'RKU1', text: p.text, lines: p.lines.map(l => { element(ctx, l.kstar, ['01']); if (!(l.value > 0)) ctx.error('F5', '696', 'Enter an amount'); return { from: object(ctx, l.from, p.bukrs, p.budat), to: object(ctx, l.to, p.bukrs, p.budat), kstar: l.kstar, value: l.value }; }) });
}
/* KB61 { bukrs, budat, belnr, buzei (line of the controlling document that came from accounting), to: { kostl | aufnr }, value } */
function KB61(ctx, p) {
  need(ctx, p, 'bukrs', 'budat', 'belnr', 'buzei', 'to'); const { db } = ctx, f = ctx.fiscal(p.bukrs, p.budat), l = db.one('COEP', { KOKRS, BELNR: p.belnr, BUZEI: p.buzei }) || ctx.error('BK', '027', `The document numbered ${p.belnr} does not exist`), h = db.one('COBK', { KOKRS, BELNR: p.belnr }), v = r2(p.value ?? l.WKGBTR); isOpen(ctx, p.bukrs, f.gjahr, f.monat);
  if (l.VRGNG !== 'COIN' || h.STOKZ || h.STFLG) ctx.error('BK', '241', `Document ${p.belnr}, row ${p.buzei} cannot be reposted`); if (v <= 0 || v > l.WKGBTR) ctx.error('BK', '114', 'The amount entered is larger than the amount to be reposted');
  const to = object(ctx, p.to, p.bukrs, p.budat); if (to === l.OBJNR) ctx.error('BP', '052', 'Sender and receiver are identical'); return coPost(ctx, { bukrs: p.bukrs, budat: p.budat, vrgng: 'RKU3', text: p.text || l.SGTXT, lines: [{ from: l.OBJNR, to, kstar: l.KSTAR, value: v, text: l.SGTXT }] });
}

// ---------- Allocations. KSV5 distributes under the original cost elements, KSU5 assesses under one of category 42. { cycle, gjahr, period }. Every segment has its own senders, receivers and rule.
const cycle = (kind, vrgng) => (ctx, p) => {
  need(ctx, p, 'cycle', 'gjahr', 'period'); const { db } = ctx, y = db.select('T811C', { TAB: 'CCSS', CYCLE: p.cycle })[0]; if (y?.ALART !== kind) ctx.error('GA', '504', `Cycle ${p.cycle} has not been created`);
  const id = { TAB: 'CCSS', CYCLE: p.cycle, SDATE: y.SDATE }, segments = db.select('T811S', { ...id, ACTIVE: '' }, { order: 'SEQNR' }), part = (g, kind) => db.select('T811K', { ...id, SEQNR: g.SEQNR, SETKIND: kind }, { order: 'POS' }).map(k => [k.VALMIN, k.VALMAX || k.VALMIN]), first = part(segments[0], '2')[0][0];
  const bukrs = db.select('CSKS', { KOKRS, KOSTL: first })[0].BUKRS, budat = periodEnd(ctx, bukrs, p.gjahr, p.period), per = p3(p.period), note = `Cycle ${p.cycle}`, lines = []; isOpen(ctx, bukrs, p.gjahr, p.period);
  if (db.count('COBK', { VRGNG: vrgng, GJAHR: p.gjahr, PERAB: per, BLTXT: note, STOKZ: '' })) ctx.error('GA', '007', `Postings exist for cycle ${p.cycle}, starting date ${y.SDATE}`);
  // Costs of the sender and what its activities passed on already (KL objects). A cumulative cycle looks at all periods since the first one.
  const begin = ctx.fiscal(bukrs, y.SDATE), start = y.KUMUFLAG ? (begin.gjahr === String(p.gjahr) ? +begin.monat : 1) : +p.period, spans = Array.from({ length: +p.period - start + 1 }, (_, i) => WKG(start + i));
  const costs = (kostl, ranges) => { const m = new Map(), objects = [costCentreObject(kostl), ...db.select('CSLA', { KOKRS, DATBI: '99991231' }, { fields: ['LSTAR'] }).map(l => `KL${KOKRS}${kostl}${l.LSTAR}`)]; for (const t of ['COSP', 'COSS']) for (const x of db.select(t, { LEDNR: '00', OBJNR: objects, GJAHR: p.gjahr, WRTTP: '04' }, { fields: ['KSTAR', ...spans] })) { const v = sum(spans, f => x[f]); if (v && ranges.some(([a, b]) => x.KSTAR >= a && x.KSTAR <= b)) m.set(x.KSTAR, r2((m.get(x.KSTAR) || 0) + v)); } return m; };
  const takes = k => { const c = db.select('CSKS', { KOKRS, KOSTL: k, DATBI: { op: '>=', v: budat }, DATAB: { op: '<=', v: budat } })[0]; return c && !c.BKZKS && c.BUKRS === bukrs; };
  for (const g of segments) {
    const weights = new Map(db.select('T811F', { ...id, SEQNR: g.SEQNR, SRFLAG: 'R' }, { order: 'FPOS' }).map(f => [f.ELEMENT1, +f.VALUE])), stagr = part(g, '4')[0]?.[0], figure = k => sum(db.select('COSR', { LEDNR: '00', OBJNR: costCentreObject(k), GJAHR: p.gjahr, WRTTP: '04', VERSN: '000', STAGR: stagr }, { fields: ['SME' + per] }), x => x['SME' + per]);
    const share = part(g, '3').map(x => x[0]).filter(takes).map(k => [k, g.RRULE === '1' ? figure(k) * (weights.get(k) ?? 100) : weights.get(k) || 0]).filter(x => x[1] > 0); if (!share.length) ctx.error('GA', '717', 'No receiver tracing factors defined'); if (g.ASACC) element(ctx, g.ASACC, ['42']);
    for (const [s] of part(g, '2')) {
      const m = costs(s, part(g, '1')), list = g.ASACC ? [[g.ASACC, r2(sum([...m.values()]))]] : [...m].sort(), to = share.filter(x => x[0] !== s), all = sum(to, x => x[1]);
      if (g.ASACC && list[0][1] <= 0) continue; // it passed on at least what it cost, so there is nothing to spread
      for (const [kstar, v] of list) { let left = v; to.forEach(([k, w], i) => { const x = i === to.length - 1 ? left : r2(v * w / all); left = r2(left - x); if (x) lines.push({ from: costCentreObject(s), to: costCentreObject(k), kstar, value: x }); }); }
    }
  }
  if (!lines.length) return { amount: 0 }; return { ...coPost(ctx, { bukrs, budat, vrgng, text: note, lines }), amount: r2(sum(lines, l => l.value)) };
};
export default { KS02, KP06, KP46, KB31N, KO01, KO02, KO22: budget('KBUD'), KO24: budget('KBN0'), KO88, KO8G, KB11N, KB61, KSV5: cycle('V', 'RKIV'), KSU5: cycle('U', 'RKIU') };
