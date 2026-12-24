/* Collective releases (ME28, ME54, ME55) and the output of purchasing documents (ME9F). */
import { pad } from '../../core/util.js';
import purchasing, { ME29N } from '../../modules/mm-purchasing.js';
import { need } from './kit.js';
/* ME28 { frgco, documents: [ebeln] }: releases several documents with one code. One that this code can't release stays as it is and is named in the result. If none could be released, that is an error. */
function several(ctx, list, one, none) {
  const done = [], left = []; for (const x of list) { try { done.push(one(x)); } catch (e) { if (!e.sap) throw e; left.push({ document: x, why: e.message }); } } if (!done.length) none(left); return { done, left };
}
function ME28(ctx, p) { need(ctx, p, 'frgco', 'documents'); return several(ctx, p.documents, ebeln => ME29N(ctx, { ebeln, frgco: p.frgco }), () => ctx.error('06', '457', `No items can be released with release code ${p.frgco}`)); }
/* ME54 { banfn, bnfpo, frgco }: one item. ME55 { frgco, items: [{ banfn, bnfpo }] }: the worklist of one release code. */
const ME54 = (ctx, p) => { need(ctx, p, 'banfn', 'frgco'); const b = ctx.db.one('EBAN', { BANFN: p.banfn, BNFPO: pad(p.bnfpo || 10, 5) }); if (b?.FRGZU && b.FRGRL === '') ctx.error('06', '692', `Release already effected for requisition ${p.banfn}, item ${b.BNFPO}, with code ${p.frgco}`); return purchasing.ME54N(ctx, p); };
const ME55 = (ctx, p) => { need(ctx, p, 'frgco', 'items'); return several(ctx, p.items, i => purchasing.ME54N(ctx, { ...i, frgco: p.frgco }), () => ctx.error('06', '457', `No items can be released with release code ${p.frgco}`)); };
/* ME9F { documents: [ebeln], repeat }: prints what waits in NAST. repeat prints a paper again that went out before: a second record with REPET. */
function ME9F(ctx, p) {
  need(ctx, p, 'documents'); const { db } = ctx; let printed = 0; for (const OBJKY of p.documents) {
    if (!db.count('EKKO', { EBELN: OBJKY })) ctx.error('06', '019', `Document ${OBJKY} does not exist`); const w = { KAPPL: 'EF', OBJKY }, all = db.select('NAST', w, { order: 'ERDAT, ERUHR' }), now = { DATVR: ctx.date, UHRVR: ctx.time, VSTAT: '1' };
    const open = all.filter(n => n.VSTAT === '0'); for (const n of open) { db.update('NAST', Object.fromEntries(db.table('NAST').keys.filter(k => k !== 'MANDT').map(k => [k, n[k]])), now); printed++; }
    if (!open.length && p.repeat && all.length) { const n = all.at(-1); db.insert('NAST', { ...n, ERDAT: ctx.date, ERUHR: ctx.time, USNAM: ctx.user, ...now, REPET: '1', MANUE: 'X', NAUTO: '' }); printed++; }
  }
  if (!printed) ctx.error('VB', '627', 'No output was selected'); return { printed };
}
export default { ME28, ME54, ME55, ME9F };
