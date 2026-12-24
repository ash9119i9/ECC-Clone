// Inquiries, changes to inquiries and quotations, and the credit list.
import { change, create, head, release } from '../sales/orders.js';
import { tx } from '../sales/document.js';

// Same as VA02, for another kind of document.
const OTHER = { A: 'VA12', B: 'VA22', G: 'VA42', E: 'VA32' }, changeOf = kind => tx((ctx, p) => { const h = head(ctx, p.vbeln); if (h.VBTYP !== kind) ctx.error('V1', '355', `Process sales document type ${h.AUART} with transaction ${OTHER[h.VBTYP] || 'VA02'}`); return change(ctx, p); });
export default {
  // VA11: { auart: 'AF', vkorg, vtweg, kunnr, vdatu, items: [{ matnr, menge }] } a customer asks for a price and a date. Nothing is reserved or delivered; a quotation (VA21) can refer to it.
  VA11: tx((ctx, p) => { const t = ctx.db.one('TVAK', { AUART: p.auart || 'AF' }); if (t?.VBTYP !== 'A') ctx.error('V1', '312', `Sales document type ${p.auart} is not defined`); return create(ctx, { ...p, auart: t.AUART }); }),
  VA12: changeOf('A'), VA22: changeOf('B'),
  VKM1: tx(release), // the list of blocked documents: the same release as VKM3
};
