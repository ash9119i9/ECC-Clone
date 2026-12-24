// End of the month: results analysis of customer projects (KKA2) and settlement (CJ88) of all projects.
import { pad, r2, sum } from '../../core/util.js';
import { post, periodOpen } from '../../modules/fi-post.js';
import { coPost, isStatus } from '../co.js';
import { settlementHeader, fromOrder, assetAccount } from '../controlling/assets.js';
import { BUKRS, KOKRS, PS } from './settings.js';
import { element, project, state } from './structure.js';
import { actual, budget, commitments, objectsOf, planned, refresh, wholeOf } from './totals.js';

const p3 = n => pad(n, 3), until = (ctx, budat) => { const f = ctx.fiscal(BUKRS, budat); return { ...f, stop: f.gjahr + p3(f.monat) }; }, WLP = Array.from({ length: 16 }, (_, i) => 'WLP' + pad(i + 1, 2));
const top = (db, pspid) => { const p = db.select('PROJ', { PSPID: pspid })[0]; return p && db.select('PRPS', { PSPHI: p.PSPNR, STUFE: 1 })[0]; };
export const order = (db, pspnr) => db.select('VBAP', { PS_PSP_PNR: pspnr, ABGRU: '' }, { fields: ['VBELN', 'NETWR'] })[0];
/* Revenue of a project up to a period. When revenue is no cost element (no profitability analysis) it is not inside controlling and comes from the lines of accounting. */
export function revenue(ctx, pspnr, stop = '9999999') {
  const { db } = ctx, inside = -actual(db, ['PR' + pspnr], 'revenue', stop); if (db.count('CSKB', { KOKRS, KSTAR: PS.revenue })) return r2(inside);
  return r2(inside + db.query(`SELECT COALESCE(SUM(CASE WHEN "SHKZG"='H' THEN "DMBTR" ELSE -"DMBTR" END),0) v FROM "BSEG" b WHERE b."MANDT"=? AND b."PROJK"=? AND b."HKONT"=? AND EXISTS(SELECT 1 FROM "BKPF" k WHERE k."MANDT"=b."MANDT" AND k."BUKRS"=b."BUKRS" AND k."BELNR"=b."BELNR" AND k."GJAHR"=b."GJAHR" AND k."GJAHR"||'0'||k."MONAT"<=?)`, db.mandt, pspnr, PS.revenue, stop)[0].v);
}
const RESULT = { wip: '51', reserve: '54', loss: '60' }; // categories of results analysis: work in process, reserve for unrealised costs, imminent loss
export const analysed = (db, objnr, stop = '9999999') => { const out = { wip: 0, reserve: 0, loss: 0 }; for (const x of db.select('RPSCO', { OBJNR: objnr, WRTTP: '32' })) { const k = Object.keys(RESULT).find(k => RESULT[k] === x.ABKAT); if (k) WLP.forEach((f, i) => { if (x.GJAHR + p3(i + 1) <= stop) out[k] = r2(out[k] + x[f]); }); } return out; };
/* KKA2 { pspid, budat }: results analysis by the revenue. Costs that belong to the invoiced share of the contract are cost of sales. What was spent above that is work in process, what is missing is a reserve. A contract that will not cover its costs needs a provision. */
export function KKA2(ctx, p) {
  const { db } = ctx, w = top(db, p.pspid) || ctx.error('CJ', '011', `Project ${p.pspid} does not exist`); if (!w.ABGSL) ctx.error('KJ', '629', 'The object has no results analysis key'); const { gjahr, monat, stop } = until(ctx, p.budat), o = order(db, w.PSPNR); if (!o) return { value: 0 };
  const all = objectsOf(db, wholeOf(db, w.PSPNR)), cost = actual(db, all, 'cost', stop), rev = revenue(ctx, w.PSPNR, stop), plan = Math.max(planned(db, w.PSPNR), 1), ready = ['I0045', 'I0046'].some(s => isStatus(db, w.OBJNR, s)), share = Math.min(1, rev / o.NETWR), calc = ready ? cost : r2(Math.max(plan, cost) * share);
  const now = { wip: r2(Math.max(0, cost - calc)), reserve: r2(Math.max(0, calc - cost)), loss: ready ? 0 : r2(Math.max(0, Math.max(plan, cost) - o.NETWR) * (1 - share)) }, old = analysed(db, w.OBJNR); 
  for (const [k, abkat] of Object.entries(RESULT)) { const d = r2(now[k] - old[k]); if (!d) continue; const key = { OBJNR: w.OBJNR, LEDNR: '0001', WRTTP: '32', TRGKZ: 'N', GJAHR: gjahr, VERSN: '000', ABKAT: abkat, VORGA: 'KABG', TWAER: 'INR', PERBL: '016' }, f = pad(monat, 2), r = db.select('RPSCO', key)[0]; if (r) db.update('RPSCO', key, { ['WLP' + f]: r2(r['WLP' + f] + d), ['WTP' + f]: r2(r['WTP' + f] + d) }); else db.insert('RPSCO', { ...key, BELTP: '1', ['WLP' + f]: d, ['WTP' + f]: d }); }
  return { ...now, cost, revenue: rev, calculated: calc };
}
/* CJ88 { pspid | projk, budat }. A customer project: the cost of sales and the revenue of the month go to profitability analysis, the change of work in process, reserve and provision to accounting. After the last invoice of a completed project all its objects are emptied.
   An investment project: each element goes to its asset under construction. */
function CJ88(ctx, p) {
  const { db } = ctx, w = p.projk ? element(ctx, p.projk) : top(db, p.pspid) || ctx.error('CJ', '011', `Project ${p.pspid} does not exist`), f = until(ctx, p.budat); if (isStatus(db, w.OBJNR, 'I0046')) ctx.error('BS', '007', `"Settle" is not allowed (WBS ${w.POSID})`); if (!periodOpen(db, BUKRS, '+', f.gjahr, f.monat)) ctx.error('F5', '201', `Posting period ${f.monat} ${f.gjahr} is not open`);
  return w.IMPRF || !w.ABGSL ? toAssets(ctx, w, p.budat, f) : toResult(ctx, w, p.budat, f);
}
const PAIR = [['wip', PS.wip, PS.wipChange, 1], ['reserve', PS.reserve, PS.reserveChange, -1], ['loss', PS.loss, PS.lossChange, -1]];
// What stands on an account for a project: its lines carry the project in the assignment field
export const onAccount = (db, hkont, pspid) => r2(db.query('SELECT COALESCE(SUM(CASE WHEN "SHKZG"=\'S\' THEN "DMBTR" ELSE -"DMBTR" END),0) v FROM "BSIS" WHERE "MANDT"=? AND "BUKRS"=? AND "HKONT"=? AND "ZUONR"=?', db.mandt, BUKRS, hkont, pspid)[0].v);
function toResult(ctx, w, budat, f) {
  const { db } = ctx, head = db.one('PROJ', { PSPNR: w.PSPHI }), all = objectsOf(db, wholeOf(db, w.PSPNR)), res = analysed(db, w.OBJNR, f.stop), text = `Settlement ${head.PSPID}`, ready = ['I0045', 'I0046'].some(s => isStatus(db, w.OBJNR, s)), out = { pspid: head.PSPID };
  const lines = PAIR.flatMap(([k, bs, pl, s]) => { const d = r2(s * res[k] - onAccount(db, bs, head.PSPID)); return d ? [{ bschl: d > 0 ? '40' : '50', shkzg: d > 0 ? 'S' : 'H', hkont: bs, wrbtr: Math.abs(d), zuonr: head.PSPID, sgtxt: text }, { bschl: d > 0 ? '50' : '40', shkzg: d > 0 ? 'H' : 'S', hkont: pl, wrbtr: Math.abs(d), zuonr: head.PSPID, prctr: w.PRCTR, sgtxt: text }] : []; });
  // The balance of the whole project after the settlement is its work in process less its reserve.
  const cost = r2(actual(db, all, 'cost', f.stop) - res.wip + res.reserve + settledSo(db, w.OBJNR, 'cost', f.stop)), rev = r2(actual(db, ['PR' + w.PSPNR], 'revenue', f.stop) + settledSo(db, w.OBJNR, 'revenue', f.stop));
  if (lines.length || cost || rev) {
    const nr = settlementHeader(ctx, { objnr: w.OBJNR, budat, bukrs: BUKRS, kstar: PS.settle }), awkey = nr + KOKRS; if (lines.length) out.fi = post(ctx, { bukrs: BUKRS, blart: 'SA', bldat: budat, budat, bktxt: text, awtyp: 'AUAK', awkey, lines }); const to = segment(ctx, w), line = (value, field) => ({ from: w.OBJNR, to, kstar: PS.settle, value, field, text: field === 'ERLOS' ? 'Revenue' : 'Cost of sales' });
    if (cost || rev) out.co = coPost(ctx, { bukrs: BUKRS, budat, vrgng: 'KOAO', text, awtyp: 'AUAK', awkey, lines: [...(rev ? [line(rev, 'ERLOS')] : []), ...(cost ? [line(cost, 'VVPRO')] : [])] }); state(ctx, w.OBJNR, ['I0028']);
  }
  // Completed and all invoiced: the costs of the elements and activities below move up, so that nothing stays on them.
  if (ready && !res.wip && !res.reserve) { const from = all.filter(o => o !== w.OBJNR).map(o => [o, actual(db, [o], 'all', f.stop)]).filter(([, v]) => v); if (from.length) coPost(ctx, { bukrs: BUKRS, budat, vrgng: 'KOAO', text, awtyp: 'AUAK', awkey: settlementHeader(ctx, { objnr: w.OBJNR, budat, bukrs: BUKRS, perbz: 'GES', kstar: PS.settle }) + KOKRS, lines: from.map(([o, value]) => ({ from: o, to: w.OBJNR, kstar: PS.settle, value, text: 'To the element above' })) }); }
  refresh(ctx, all); return { ...out, cost, revenue: rev, balance: actual(db, all, 'all', f.stop) };
}
// What was settled before, from the line items: a minus relieved the project
function settledSo(db, objnr, what, stop) { return r2(db.query(`SELECT COALESCE(SUM("WKGBTR"),0) v FROM "COEP" WHERE "OBJNR"=? AND "VRGNG"='KOAO' AND "SGTXT"=? AND "GJAHR"||"PERIO"<=?`, objnr, what === 'cost' ? 'Cost of sales' : 'Revenue', stop)[0].v + taken(db, objnr, what)); }
// Settlements before the first line items of this system: what the totals have more than the line items. Billed revenue was always settled in full, the rest was cost.
const rest = (db, objnr, coss, more, where, ...a) => { let v = 0; for (const x of db.select(coss, { LEDNR: '00', OBJNR: objnr, WRTTP: '04', ...more })) for (let i = 1; i <= 16; i++) v += x['WKG' + p3(i)]; return r2(v - db.query(`SELECT COALESCE(SUM("WKGBTR"),0) v FROM "COEP" WHERE "OBJNR"=? AND "WRTTP"='04' AND ${where}`, objnr, ...a)[0].v); };
const taken = (db, objnr, what) => { const revenue = -rest(db, objnr, 'COSP', { KSTAR: PS.revenue }, '"KSTAR"=?', PS.revenue) || 0; return what === 'revenue' ? revenue : r2(rest(db, objnr, 'COSS', { VRGNG: 'KOAO' }, `"VRGNG"='KOAO'`) - revenue); };
let copa; import('../controlling/copa.js').then(m => { copa = m; }).catch(() => {});
// The profitability segment of the project, when profitability analysis is active. It is written into the settlement rule.
export function segment(ctx, w) {
  const { db } = ctx, { gjahr } = ctx.fiscal(BUKRS, ctx.date); rule(ctx, w.OBJNR); if (!copa?.concern(db, KOKRS, gjahr)) return ''; const r = db.select('COBRB', { OBJNR: w.OBJNR })[0]; if (r?.PAOBJNR && +r.PAOBJNR) return copa.segmentObject(r.PAOBJNR);
  const o = order(db, w.PSPNR), k = db.one('VBAK', { VBELN: o.VBELN }), i = db.select('VBAP', { VBELN: o.VBELN }, { fields: ['MATNR', 'WERKS'] })[0], a = copa.assignment(ctx, { KNDNR: k.KUNNR, ARTNR: i.MATNR, VKORG: k.VKORG, VTWEG: k.VTWEG, WERKS: i.WERKS, BUKRS, PRCTR: w.PRCTR, PSPNR: w.PSPNR }, { vrgng: 'KOAO' });
  db.update('COBRB', { OBJNR: w.OBJNR }, { PAOBJNR: a.acct, REC_OBJNR1: copa.segmentObject(a.acct) }); return copa.segmentObject(a.acct);
}
export function rule(ctx, objnr, to) {
  const { db } = ctx; if (db.count('COBRB', { OBJNR: objnr })) { if (!to) return; db.delete('COBRB', { OBJNR: objnr }); } if (!db.count('COBRA', { OBJNR: objnr })) db.insert('COBRA', { OBJNR: objnr, ERNAM: ctx.user, ERDAT: ctx.date, APROF: to ? 'ZPS_IM' : 'ZPS_CO' });
  db.insert('COBRB', { OBJNR: objnr, BUREG: 0, LFDNR: 1, PERBZ: to ? 'PER' : 'PER', PROZS: 100, KONTY: to ? 'AN' : 'EO', KOKRS, BUKRS, ...(to && { ANLN1: to.anln1, ANLN2: to.anln2 || '0000', REC_OBJNR1: 'AN' + BUKRS + to.anln1 + (to.anln2 || '0000') }), AVORG: 'KOAO' }); state(ctx, objnr, ['I0028']);
}
function toAssets(ctx, w, budat, f) {
  const { db } = ctx, out = []; for (const x of wholeOf(db, w.PSPNR)) {
    const e = db.one('PRPS', { PSPNR: x }), list = objectsOf(db, [x]); let v = actual(db, list, 'all', f.stop); if (!v) continue; const r = db.select('COBRB', { OBJNR: e.OBJNR })[0]; if (!r) ctx.error('KD', '023', `No settlement rule exists for object number ${e.POSID}`);
    const text = `Settlement ${e.POSID}`.slice(0, 50), nr = settlementHeader(ctx, { objnr: e.OBJNR, budat, bukrs: BUKRS, kstar: PS.capitalised }), awkey = nr + KOKRS, s = x => x > 0;
    if (r.KONTY === 'KS') { coPost(ctx, { bukrs: BUKRS, budat, vrgng: 'KOAO', text, awtyp: 'AUAK', awkey, lines: list.map(o => ({ from: o, to: 'KS' + KOKRS + r.KOSTL, kstar: PS.settle, value: actual(db, [o], 'all', f.stop) })).filter(l => l.value) }); out.push({ posid: e.POSID, value: v }); refresh(ctx, list); continue; }
    const from = list.map(o => [o, actual(db, [o], 'all', f.stop)]).filter(([, a]) => a), net = o => o.startsWith('NV') ? { ...activity(db, o) } : { projk: x };
    const doc = post(ctx, { bukrs: BUKRS, blart: 'AA', bldat: budat, budat, bktxt: `Settlement ${e.POSID}`.slice(0, 25), awtyp: 'AUAK', awkey, lines: [{ bschl: s(v) ? '70' : '75', shkzg: s(v) ? 'S' : 'H', koart: 'A', anln1: r.ANLN1, anln2: r.ANLN2, hkont: assetAccount(ctx, { bukrs: BUKRS, anln1: r.ANLN1, anln2: r.ANLN2 }), wrbtr: Math.abs(v), ANBWA: '115', BZDAT: budat, sgtxt: text }, ...from.map(([o, a]) => ({ bschl: s(a) ? '50' : '40', shkzg: s(a) ? 'H' : 'S', hkont: PS.capitalised, wrbtr: Math.abs(a), sgtxt: text, ...net(o) }))] });
    fromOrder(ctx, { bukrs: BUKRS, anln1: r.ANLN1, anln2: r.ANLN2, amt: v, doc, buzei: '001', budat, objnr: e.OBJNR, awkey, text }); refresh(ctx, list); out.push({ posid: e.POSID, value: v, belnr: doc.belnr });
  }
  return { settled: out };
}
const activity = (db, o) => { const k = { aufpl: o.slice(2, 12), aplzl: o.slice(12) }; return { ...k, aufnr: db.select('AFKO', { AUFPL: k.aufpl })[0].AUFNR }; };
export const handlers = { KKA2, CJ88 };
export { budget, commitments, project, sum };
