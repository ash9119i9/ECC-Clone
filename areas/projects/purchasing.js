// Purchasing for projects. The transactions of purchasing do the work; what is added here is the project on the account assignment, the check of the budget, and the totals of the project afterwards.
import buying from '../../modules/mm-purchasing.js';
import stores from '../../modules/mm-inventory.js';
import checking from '../../modules/mm-invoice.js';
import { pad, r2 } from '../../core/util.js';
import { isStatus } from '../co.js';
import { element } from './structure.js';
import { available, refresh } from './totals.js';

const NOTHING = '0000000000', used = new WeakMap(); // orders with a project, so that all the others cost no time
const blank = v => !v || !+v;
/* The project of an item: { projk } or { nplnr, vornr }. Returns the fields of the account assignment. */
function target(ctx, it) {
  const { db } = ctx; if (it.knttp === 'N' || it.nplnr) {
    const k = db.one('AFKO', { AUFNR: it.nplnr || '' }) || ctx.error('CN', '009', `Network ${it.nplnr || ''} does not exist`), v = db.select('AFVC', { AUFPL: k.AUFPL, VORNR: it.vornr })[0] || ctx.error('CN', '812', `Activity ${it.vornr} does not exist in network ${it.nplnr}`); if (!isStatus(db, v.OBJNR, 'I0002')) ctx.error('BS', '007', `"Purchase order" is not allowed (network activity ${it.nplnr} ${it.vornr})`);
    return { objnr: v.OBJNR, wbs: v.PROJN, hkont: v.SAKTO, set: { NPLNR: it.nplnr, AUFPL: v.AUFPL, APLZL: v.APLZL, PRCTR: v.PRCTR } };
  }
  const w = element(ctx, it.projk || ''); if (!w.BELKZ) ctx.error('CJ', '051', `WBS element ${w.POSID} is not an account assignment element`); if (!isStatus(db, w.OBJNR, 'I0002') || isStatus(db, w.OBJNR, 'I0043')) ctx.error('BS', '007', `"Purchase order" is not allowed (WBS ${w.POSID})`);
  return { objnr: w.OBJNR, wbs: w.PSPNR, set: { PS_PSP_PNR: w.PSPNR, PRCTR: w.PRCTR } };
}
const ours = it => 'NPQ'.includes(it.knttp || '-') && (it.projk || it.nplnr);
// An item made from a requisition takes its project along. Its value (had) is in the assigned budget already.
const from = (ctx, it) => { if (!it.banfn) return it; const k = ctx.db.one('EBKN', { BANFN: it.banfn, BNFPO: it.bnfpo || '00010' }); if (!k || (blank(k.PS_PSP_PNR) && !k.NPLNR)) return it; const b = ctx.db.one('EBAN', { BANFN: k.BANFN, BNFPO: k.BNFPO }), had = r2(b.MENGE * b.PREIS / (b.PEINH || 1)); return ours(it) ? { ...it, had } : { ...it, had, knttp: b.KNTTP, ...(k.NPLNR ? { nplnr: k.NPLNR, vornr: ctx.db.one('AFVC', { AUFPL: k.AUFPL, APLZL: k.APLZL }).VORNR } : { projk: k.PS_PSP_PNR }) }; };
const strip = ({ projk, nplnr, vornr, had, ...it }, t) => ({ ...it, ...(t.hkont && !it.hkont && { hkont: t.hkont }) });

function create(base, table) {
  return (ctx, p) => {
    if (!p.items?.some(i => i.banfn || i.projk || i.nplnr)) return base(ctx, p); const list = p.items.map(i => from(ctx, i)); if (!list.some(ours)) return base(ctx, p);
    const warnings = [], at = list.map(it => { if (!ours(it)) return null; const t = target(ctx, it), w = available(ctx, t.wbs, r2((it.menge || 1) * (it.netpr ?? it.preis ?? 0) / (it.peinh || 1)) - (it.had || 0)); if (w) warnings.push(w); return t; });
    const r = base(ctx, { ...p, items: list.map((it, i) => at[i] ? strip(it, at[i]) : it) }), nr = table === 'EKKN' ? { EBELN: r.ebeln } : { BANFN: r.banfn }; at.forEach((t, i) => { if (t) ctx.db.update(table, { ...nr, [table === 'EKKN' ? 'EBELP' : 'BNFPO']: p.items[i].ebelp || pad((i + 1) * 10, 5) }, t.set); });
    if (table === 'EKKN') known(ctx.db)?.add(r.ebeln); refresh(ctx, at.filter(Boolean).map(t => t.objnr)); return { ...r, ...(warnings.length && { warnings }) };
  };
}
function known(db) { let s = used.get(db); if (!s) used.set(db, s = new Set(db.query('SELECT DISTINCT "EBELN" e FROM "EKKN" WHERE "PS_PSP_PNR"<>\'00000000\' OR "NPLNR"<>\'\'').map(x => x.e))); return s; }
const objects = (db, ebeln) => db.select('EKKN', { EBELN: ebeln }).filter(k => !blank(k.PS_PSP_PNR) || k.NPLNR).map(k => k.NPLNR ? 'NV' + k.AUFPL + k.APLZL : 'PR' + k.PS_PSP_PNR);
// Receipts, invoices, changes: the commitment of the project goes down or up with them.
const follow = (base, orders) => (ctx, p) => { const r = base(ctx, p), all = known(ctx.db), mine = [...new Set(orders(p))].filter(e => all.has(e)); if (mine.length) { refresh(ctx, mine.flatMap(e => objects(ctx.db, e))); if (r?.belnr && p.lifnr) stamp(ctx.db, r); } return r; };
// The invoice names the project too (RBCO).
function stamp(db, r) { for (const x of db.select('RSEG', { BELNR: r.belnr, GJAHR: r.gjahr })) { const k = x.EBELN && db.one('EKKN', { EBELN: x.EBELN, EBELP: x.EBELP, ZEKKN: 1 }); if (k && (!blank(k.PS_PSP_PNR) || k.NPLNR)) db.update('RBCO', { BELNR: r.belnr, GJAHR: r.gjahr, BUZEI: x.BUZEI }, { PS_PSP_PNR: k.PS_PSP_PNR, NPLNR: k.NPLNR, AUFPL: k.AUFPL, APLZL: k.APLZL }); } }
const items = p => [p.ebeln, ...(p.items || []).map(i => i.ebeln)].filter(Boolean), ME21N = create(buying.ME21N, 'EKKN');
export const handlers = {
  ME21N, ME51N: create(buying.ME51N, 'EBKN'), CNMM: ME21N, // project-oriented procurement makes the same orders
  ME22N: follow(buying.ME22N, items), ML81N: follow(buying.ML81N, items), MIGO: follow(stores.MIGO, items), MIRO: follow(checking.MIRO, items), MR11: follow(checking.MR11, items), MR8M: follow(checking.MR8M, p => []),
};
export { NOTHING };
