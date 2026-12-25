// Fields that SAP offers and doesn't ask for: who fills them, and with what. One clerk writes everything down, the next one nothing.
// luck() starts afresh for every document, so nobody else's random numbers move. How often each field is filled is our own choice, not measured.
import { addDays, daysBetween, pad } from '../core/util.js';

export const luck = (ctx, key) => ctx.sys.rng.fork('habits/' + key);
// Interfaces and jobs have no habits.
export const typed = ctx => !/USER$|PORTAL$/.test(ctx.user);
// share: part of the people who have the habit. They fill the field nine times out of ten, the others hardly ever.
export const keen = (ctx, what, share, key) => typed(ctx) && luck(ctx, `${what}/${key}`).chance(luck(ctx, `${what}/${ctx.user}`).chance(share) ? 0.9 : 0.05);
const set = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v)), own = (ctx, what, list) => luck(ctx, `${what}/style/${ctx.user}`).pick(list); // everybody has one way of writing it

// Requirement tracking number of a requisition. Everybody uses it for something else.
export const tracking = (ctx, banfn) => { if (!keen(ctx, 'bednr', 0.35, banfn)) return ''; const r = luck(ctx, 'bednr/no/' + banfn); return own(ctx, 'bednr', [() => 'IND/' + r.int(100, 999), () => 'EXT ' + luck(ctx, 'ext/' + ctx.user).int(4101, 4899), () => r.pick(['URGENT', 'NORMAL', 'NORMAL', 'STOCK']), () => 'M' + ctx.date.slice(4, 6) + '-' + r.int(1, 99)])(); };
// The vendor's quotation and our own sign on an order. Some buyers type the number of the quotation into "Your reference".
export function references(ctx, ebeln, bedat) {
  if (!typed(ctx)) return {}; const r = luck(ctx, 'quote/' + ebeln), nr = own(ctx, 'quote', ['Q-', 'QTN ', '']) + r.int(101, 9899), out = {};
  if (keen(ctx, 'quote', 0.4, ebeln)) Object.assign(out, own(ctx, 'quotein', [1, 2, 2]) === 1 ? { IHREZ: nr } : { ANGNR: nr, IHRAN: addDays(bedat, -r.int(1, 25)) });
  if (keen(ctx, 'unsez', 0.25, ebeln)) out.UNSEZ = own(ctx, 'unsez', ['PUR/', 'MATLS/', 'PO/']) + bedat.slice(2, 6); return out;
}
// Goods receipt: number of the lorry receipt, version of the receipt slip (1 one slip for each item, 3 one for the document) and a remark on the line.
export const receipt = (ctx, mblnr) => typed(ctx) ? set({ WEVER: own(ctx, 'wever', ['1', '3', '3']), FRBNR: keen(ctx, 'frbnr', 0.4, mblnr) && own(ctx, 'frbnr', ['LR ', 'LR', '']) + luck(ctx, 'lr/' + mblnr).int(100201, 989899) }) : {};
export const remark = (ctx, key) => keen(ctx, 'remark', 0.12, key) ? luck(ctx, 'remark/text/' + key).pick(['Checked OK', 'With test certificate', 'Kept near gate', 'Tempo unloaded after lunch', 'Counted twice', 'TC to follow', 'Packing wet, material OK', 'Rack 4']) : undefined;
/* What an accounts clerk writes next to a vendor's bill: the day it came in (asked for since small suppliers must be paid within 45 days), the number in the register of incoming post, a text.
   German bills carry a payment reference. The result has BKPF, RBKP and BSEG field names. */
export function bill(ctx, { bukrs, lifnr, bldat, xblnr, land }) {
  if (!typed(ctx) || !xblnr || bldat > ctx.date) return {}; const key = `${bukrs}/${lifnr}/${xblnr}`, r = luck(ctx, 'bill/' + key), days = daysBetween(bldat, ctx.date), india = land === 'IN', month = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+bldat.slice(4, 6) - 1];
  return set({ REINDAT: keen(ctx, 'reindat', !india ? 0.3 : ctx.date < '20250401' ? 0.3 : 0.75, key) && addDays(bldat, Math.min(days, r.int(0, Math.min(days, 9)))), XREF3: india && keen(ctx, 'inward', 0.3, key) && own(ctx, 'inward', ['INW ', 'IN/']) + ctx.date.slice(2, 4) + '/' + pad(r.int(1, 9999), 4),
    KIDNO: !india && keen(ctx, 'kidno', 0.5, key) && pad(r.int(1e5, 999999), 6) + ' ' + pad(r.int(1, 9999), 4), SGTXT: keen(ctx, 'billtext', 0.25, key) && (india ? r.pick([`Supply ${month} ${bldat.slice(0, 4)}`, 'As per PO', 'Bill passed by stores', `Bill ${xblnr}`]) : r.pick([`Rechnung ${xblnr}`, `Lieferung ${bldat.slice(4, 6)}/${bldat.slice(0, 4)}`])) });
}
// A bill that is parked: most people say in the text what it waits for.
export function parkedBill(ctx, x) {
  const note = bill(ctx, x), key = `${x.bukrs}/${x.lifnr}/${x.xblnr}`; if (!typed(ctx) || !keen(ctx, 'parkedtext', 0.6, key)) return note;
  return { ...note, SGTXT: luck(ctx, 'parkedtext/why/' + key).pick(x.land === 'IN' ? ['Original bill awaited', 'Receipt slip not here yet', 'Rate to be checked with buyer', 'Quantity to be checked by stores', 'Test certificate awaited', 'GSTIN on the bill is wrong', 'Pending - PO copy'] : ['Originalrechnung fehlt', 'Lieferschein fehlt', 'Preis wird geprüft', 'Menge wird geprüft']) };
}
// Most clerks let SAP calculate the tax (XMWST), a few type the amount from the bill.
export const taxed = (ctx, key) => !typed(ctx) || !luck(ctx, `xmwst/${key}`).chance(luck(ctx, `xmwst/${ctx.user}`).chance(0.2) ? 0.7 : 0.05) ? 'X' : '';
// A sales order: who ordered at the customer, with a phone number, and the ship-to party's own order number.
export function orderedBy(ctx, { vbeln, kunnr, kunwe, bstdk }) {
  if (!typed(ctx)) return {}; const r = luck(ctx, 'order/' + vbeln), k = keen(ctx, 'bname', 0.45, vbeln) && ctx.db.select('KNVK', { KUNNR: kunnr }, { fields: ['NAMEV', 'NAME1', 'TELF1'], order: 'PARNR', limit: 1 })[0];
  return { head: k ? set({ BNAME: `${k.NAMEV} ${k.NAME1}`.trim(), TELF1: r.chance(0.6) && k.TELF1 }) : {}, terms: { ...(keen(ctx, 'yourref', 0.2, vbeln) && { IHREZ: r.pick(['PUR/', 'STORES/', 'PROJ/']) + r.int(10, 999) }), ...(kunwe !== kunnr && keen(ctx, 'shipno', 0.35, vbeln) && { BSTKD_E: 'SITE/' + r.int(100, 9999), BSTDK_E: bstdk || ctx.date }) } };
}
// The item number in the customer's order: always there when the order came over an interface, now and then typed in. Some customers count 1, 2, 3, others 10, 20, 30.
export const customerItem = (ctx, { kunnr, vbeln, bsark, i }) => ['EDI', 'PORT'].includes(bsark) || keen(ctx, 'posex', 0.3, vbeln) ? pad((i + 1) * (luck(ctx, 'posex/' + kunnr).chance(0.6) ? 10 : 1), 6) : '';
// What the personnel office notes down about a person besides the required fields: work contract (T542A), birthplace, father's or husband's first name in the middle, district, kilometres to work.
export const contract = persk => persk === 'TR' ? '03' : '01';
export function personal(ctx, p, { towns, men, districts }) {
  const r = luck(ctx, 'person/' + p.pernr), old = p.hire < '20140401', some = share => r.chance(old ? share * 0.5 : share), worker = p.persk[0] === 'W', of = t => (p.family || []).filter(f => f.type === t), other = r.pick(men), name = some(0.7) && (of('11')[0]?.first || other), born = some(0.6) && (r.chance(0.5) ? p.city : r.pick(towns)), km = some(worker ? 0.6 : 0.25) && r.int(1, 38), area = some(0.5) && r.pick(p.city === 'Pune' ? districts : ['Camp', 'Civil Lines', 'Old Town', 'Station Road']), child = of('2').map(f => f.birth).sort()[0], since = p.married && some(0.4) && (child ? addDays(child, -r.int(300, 900)) : addDays(p.birth, r.int(22 * 365, 31 * 365)));
  return { PA0002: { ...(name && { MIDNM: name, INITS: `${p.first[0]}${name[0]}${p.last[0]}` }), ...(born && { GBORT: born }), ...(since && since > addDays(p.birth, 21 * 365) && since < p.hire && { FAMDT: since }) }, PA0006: { ...(km && { ENTKM: km }), ...(area && { ORT02: area }) } };
}
