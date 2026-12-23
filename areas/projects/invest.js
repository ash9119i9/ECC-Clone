// Investment management: programme with its positions and budget, appropriation requests, and the asset under construction of a WBS element.
import { pad, r2, sum } from '../../core/util.js';
import assets from '../controlling/assets.js';
import { BUKRS, KOKRS, PLANT } from './settings.js';
import { element, project, state } from './structure.js';
import { rule } from './results.js';
export const PROGRAM = 'RPCAPEX';
const position = (ctx, gjahr, posid) => ctx.db.select('IMPR', { PRNAM: PROGRAM, GJAHR: gjahr, POSID: posid })[0] || ctx.error('IM', '710', `Program position ${posid} does not exist in program ${PROGRAM}/${gjahr}`);
/* IM01 { gjahr, text, vernr }: the programme of a year. IM11 { gjahr, items: [{ posid, text, up, kostl }] }: its positions. */
function IM01(ctx, p) { const { db } = ctx; if (db.count('IMTP', { PRNAM: PROGRAM, GJAHR: p.gjahr })) ctx.error('AP', '004', `Investment program ${PROGRAM}/${p.gjahr} already exists`); const v = p.vernr && db.one('TCJ04', { VERNR: p.vernr }); db.insert('IMTP', { PRNAM: PROGRAM, GJAHR: p.gjahr, VERNR: p.vernr, VERNA: v?.VERNA, PERIV: 'V3', WAERS: 'INR', PRART: 'ZCAP', UDATU: ctx.date, SPRAS: 'E', KURSTO: 'M' }); return { program: PROGRAM, gjahr: p.gjahr }; }
function IM11(ctx, p) {
  const { db } = ctx, ids = {}, last = {}; if (!db.count('IMTP', { PRNAM: PROGRAM, GJAHR: p.gjahr })) ctx.error('AP', '003', `Investment program ${PROGRAM}/${p.gjahr} does not exist`);
  for (const x of p.items) {
    const nr = ids[x.posid] = ctx.number('IMPR', '01', { len: 8 }), up = x.up ? ids[x.up] || position(ctx, p.gjahr, x.up).POSNR : '00000000'; if (db.count('IMPR', { PRNAM: PROGRAM, GJAHR: p.gjahr, POSID: x.posid })) ctx.error('AP', '049', `Program position ${x.posid} already exists`);
    db.insert('IMPR', { POSNR: nr, GJAHR: p.gjahr, POSID: x.posid, ABJHR: p.gjahr, BIJHR: p.gjahr, PRNAM: PROGRAM, PPRIO: '1', OBJNR: 'IP' + nr, ERNAM: ctx.user, ERDAT: ctx.date, BUKRS, KOKRS, KOSTL: x.kostl, WERKS: PLANT, XPLAN: 'X', XBUDG: 'X', PARNR: up, LEFNR: last[up] || '00000000', OWAERS: 'INR' }); last[up] = nr; db.insert('IMPU', { SPRAS: 'E', POSNR: nr, GJAHR: p.gjahr, POST1: x.text.slice(0, 40), MACOD: x.text.toUpperCase().slice(0, 40) }); state(ctx, 'IP' + nr, ['I0001']);
  } return ids;
}
// IM32 { gjahr, items: [{ posid, value }], supplement }: budget of positions (value type 47)
function IM32(ctx, p) {
  const { db } = ctx, vorga = p.supplement ? 'KBN0' : 'KBUD', belnr = ctx.number('BPBK', '01'), f = ctx.fiscal(BUKRS, ctx.date); db.insert('BPBK', { BELNR: belnr, GJAHR: f.gjahr, VORGA: vorga, CPUDT: ctx.date, USNAM: ctx.user, BUDAT: ctx.date, PERIO: pad(f.monat, 3), BLDAT: ctx.date, SGTEXT: p.text || 'Investment budget', SUMBZ: p.items.length, SUM_BPJA: p.items.length, SUM_BPGE: p.items.length, SVERSN: '000' });
  p.items.forEach((x, i) => { const n = position(ctx, p.gjahr, x.posid), key = { LEDNR: '0001', OBJNR: n.OBJNR, TRGKZ: 'N', WRTTP: '47', VERSN: '000', VORGA: vorga, TWAER: 'INR' }, y = { ...key, GJAHR: p.gjahr, GNJHR: p.gjahr }, add = (t, k, v) => { const o = db.one(t, k); if (o) db.update(t, k, Object.fromEntries(Object.entries(v).map(([a, b]) => [a, r2(o[a] + b)]))); else db.insert(t, { ...k, ...v }); }; db.insert('BPEJ', { BELNR: belnr, BUZEI: i + 1, WTJHR: x.value, WLJHR: x.value, ...y, PLDAT: ctx.date, KURST: 'M' }); add('BPJA', y, { WTJHR: x.value, WLJHR: x.value }); add('BPGE', key, { WTGES: x.value, WLGES: x.value }); state(ctx, n.OBJNR, ['I0022']); });
  return { belnr, value: r2(sum(p.items, x => x.value)) };
}
/* IMA11 { text, posid, gjahr, value, plan: capital value, back: years } creates a request with one variant; { posnr, approve | refuse } decides it; { posnr, pspid } replaces it by a project, which also goes under the position of the programme. */
function IMA11(ctx, p) {
  const { db } = ctx; if (!p.posnr) {
    const nr = ctx.number('IMAK', '01', { len: 12 }); db.insert('IMAK', { POSNR: nr, IVART: '1', POSID: `AR-${p.gjahr}-${nr.slice(-3)}`, OBJNR: 'IQ' + nr, WAERS: 'INR', ERNAM: ctx.user, ERDAT: ctx.date, VKOKRS: KOKRS, ABUKRS: BUKRS, VBUKRS: BUKRS, WERKS: PLANT, WDATU: p.wish || '', PRIORI: p.prio || '2', VKOSTL: p.kostl, GJAHR: p.gjahr }); db.insert('IMAKT', { SPRAS: 'E', POSNR: nr, TXT50: p.text.slice(0, 50), MCOA: p.text.toUpperCase().slice(0, 50) });
    db.insert('IMAV', { POSNR: nr, VARNT: '0001', ERDAT: ctx.date, ERNAM: ctx.user, OBJNR: 'IV' + nr + '0001', XGENEH: '', IZFUS: p.rate || 12, KAPWRT: p.plan || 0, AMORT: p.back || 0 }); state(ctx, 'IQ' + nr, ['I0001']); const n = position(ctx, p.gjahr, p.posid); db.insert('IMZO', { POSNR: n.POSNR, OBJNR: 'IQ' + nr, IPPOS: '', GJAHR: p.gjahr, BAPRZ: 100, PROZU: 100 });
    const k = { LEDNR: '0001', OBJNR: 'IV' + nr + '0001', TRGKZ: 'N', WRTTP: '39', VERSN: '000', VORGA: 'KSTP', TWAER: 'INR' }; db.insert('BPGE', { ...k, WTGES: p.value, WLGES: p.value }); return { posnr: nr };
  }
  const a = db.one('IMAK', { POSNR: p.posnr }) || ctx.error('AP', '212', `Appropriation request ${p.posnr} does not exist`); if (p.approve) { ctx.db.update('IMAV', { POSNR: a.POSNR, VARNT: '0001' }, { XGENEH: 'X', FDATU: ctx.date, AENAM: ctx.user, AEDAT: ctx.date }); state(ctx, a.OBJNR, ['I0002'], ['I0001']); } if (p.refuse) state(ctx, a.OBJNR, ['I0046'], ['I0001']);
  if (p.pspid) { const w = project(ctx, p.pspid), first = db.select('PRPS', { PSPHI: w.PSPNR, STUFE: 1 })[0], z = db.select('IMZO', { OBJNR: a.OBJNR })[0]; db.update('IMAK', { POSNR: a.POSNR }, { PSPNR: first.PSPNR, PROFIDPROJ: w.PROFL, AENAM: ctx.user, AEDAT: ctx.date }); db.insert('IMZO', { POSNR: z.POSNR, OBJNR: first.OBJNR, IPPOS: '', GJAHR: z.GJAHR, BAPRZ: 100, PROZU: 100 }); } return { posnr: a.POSNR };
}
/* When an investment project is released, each element that takes costs gets its asset under construction (ANLI) and is settled there. An element with a cost centre only (small things that are no asset) is settled to that. */
export function construction(ctx, pspid) {
  const { db } = ctx, h = project(ctx, pspid); if (!h.IMPRF) return; for (const e of db.select('PRPS', { PSPHI: h.PSPNR, BELKZ: 'X' }, { order: 'PSPNR' })) {
    if (db.count('COBRB', { OBJNR: e.OBJNR })) continue; if (!e.IMPRF) { state(ctx, e.OBJNR, ['I0028']); db.insert('COBRA', { OBJNR: e.OBJNR, ERNAM: ctx.user, ERDAT: ctx.date, APROF: 'ZPS_IM' }); db.insert('COBRB', { OBJNR: e.OBJNR, BUREG: 0, LFDNR: 1, PERBZ: 'PER', PROZS: 100, KONTY: 'KS', KOKRS, BUKRS, KOSTL: e.AKSTL, REC_OBJNR1: 'KS' + KOKRS + e.AKSTL, AVORG: 'KOAO' }); continue; }
    const a = assets.AS01(ctx, { bukrs: BUKRS, anlkl: '00004000', txt50: `${e.POSID} ${e.POST1}`.slice(0, 50).trim(), werks: PLANT }); db.insert('ANLI', { OBJNR: e.OBJNR, URSCH: 'AA', URZUO: '000', BUKRS, ANLN1: a.anln1, ANLN2: a.anln2 }); rule(ctx, e.OBJNR, a);
  }
}
export const auc = (db, posid) => { const e = db.select('PRPS', { POSID: posid })[0], a = db.select('ANLI', { OBJNR: e.OBJNR })[0]; return a && { bukrs: BUKRS, anln1: a.ANLN1, anln2: a.ANLN2 }; };
export const handlers = { IM01, IM11, IM32, IMA11 };
export { element };
