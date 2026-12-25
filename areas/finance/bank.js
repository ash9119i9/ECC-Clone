// The bank statement (FF_5) and what is left over from it (FEBAN). The bank itself lives outside SAP: sys.bank[bukrs].events holds what it will report, filled by the history.
import { addDays, pad, r2, sum } from '../../core/util.js';
import { openItem, post } from '../../modules/fi-post.js';
import fi, { chequeMethod, companyCode, houseBank, need } from '../../modules/fi.js';
import { cashed, clearing } from './post.js';
import { A } from './setup.js';

// Told about money of customers that was cleared here: (ctx, { bukrs, kunnr, dmbtr })
export const onCleared = [];
// Contra accounts per internal transaction. In SAP they are in T033F and T033G, which are not in the dictionary.
const RULES = { CUST: A.unknown, UNKN: A.unknown, RETN: A.unknown, DEBI: A.unknown, CHRG: A.charges, INTR: A.interest };
// Our own account as the bank sees it: money in is a credit (H), money out a debit (S).
const side = v => v >= 0 ? 'H' : 'S';

export function FF_5(ctx, p) {
  need(ctx, p, 'bukrs', 'budat');
  const { db, sys } = ctx, { bukrs, budat } = p, t001 = companyCode(ctx, bukrs), h = houseBank(ctx, bukrs), acct = db.one('T028B', { BANKL: h.t012.BANKL, KTONR: h.BANKN }); if (!acct) return fi.FF_5(ctx, p); // no electronic statement for this bank
  const world = (sys.bank ||= {})[bukrs] ||= { events: [] }, rules = new Map(db.select('T028G', { VGTYP: acct.VGTYP }).map(x => [x.VGINT + x.VOZPM, x])), prev = db.select('FEBKO', { BUKRS: bukrs, HBKID: h.HBKID, HKTID: h.HKTID }, { order: 'KUKEY DESC', limit: 1, fields: ['ESBTR', 'AZNUM', 'AZDAT'] })[0];
  if (prev?.AZDAT >= budat) ctx.error('FD', '320', `Bank statement already exists: ${bukrs} ${h.HBKID} ${h.HKTID} ${budat}`);
  const balance = () => r2(sum(db.select('GLT0', { BUKRS: bukrs, RYEAR: ctx.fiscal(bukrs, budat).gjahr, RACCT: h.bank }), g => sum(Object.keys(g).filter(k => /^HSL(VT|\d)/.test(k)), k => g[k]))), onBank = () => db.select('BSIS', { BUKRS: bukrs, HKONT: h.bank, BUDAT: { op: '>=', v: addDays(budat, -45) } }, { fields: ['BELNR', 'GJAHR', 'BUZEI', 'SHKZG', 'DMBTR', 'SGTXT', 'VALUT', 'BUDAT'], order: 'BUDAT, GJAHR, BELNR, BUZEI' }), id = r => r.GJAHR + r.BELNR + r.BUZEI;
  const start = prev ? +prev.ESBTR : balance(), kukey = pad(+db.one('NRIV', { OBJECT: 'FEBKO', SUBOBJECT: '', NRRANGENR: '01', TOYEAR: '0000' }).NRLEVEL + 1, 8), number = prev && prev.AZDAT.slice(0, 4) === budat.slice(0, 4) ? +prev.AZNUM + 1 : 1, lines = [], xblnr = kukey;
  const line = (int, amount, text, x = {}) => { const g = rules.get(int + (amount < 0 ? '-' : '+')) || {}; lines.push({ int, amount, text, ext: g.VGEXT || '', intag: g.INTAG || '000', ...x }); return lines.at(-1); };
  // 1. What people posted straight to the bank account since the last statement. It is on the statement too, but needs no posting.
  if (prev) for (const r of onBank()) if (!world.seen.has(id(r))) line('MANU', r.SHKZG === 'S' ? r.DMBTR : -r.DMBTR, [r.SGTXT || 'Payment'], { valut: r.VALUT && +r.VALUT ? r.VALUT : r.BUDAT, done: true });
  // 2. Our transfers, carried out by the bank
  const byCheque = new Set(db.select('T042I', { ZBUKR: bukrs, HBKID: h.HBKID, HKTID: h.HKTID }).filter(x => db.one('T042Z', { LAND1: t001.LAND1, ZLSCH: x.ZLSCH })?.XSCHK).map(x => x.UKONT));
  for (const out of h.all) if (!byCheque.has(out)) for (const i of db.select('BSIS', { BUKRS: bukrs, HKONT: out, XOPVW: 'X', BUDAT: { op: '<=', v: budat } }, { order: 'GJAHR, BELNR, BUZEI' })) {
    const s = i.SHKZG === 'S', amount = s ? i.DMBTR : -i.DMBTR, d = clearing(ctx, { bukrs, budat, blart: 'SA', xblnr: i.BELNR, valut: budat, text: 'Bank statement', items: [{ table: 'BSIS', belnr: i.BELNR, gjahr: i.GJAHR, buzei: i.BUZEI }], lines: [{ hkont: h.bank, shkzg: s ? 'S' : 'H', wrbtr: i.WRBTR, dmbtr: i.DMBTR, valut: budat }], kursf: Math.round(i.DMBTR / i.WRBTR * 1e5) / 1e5 });
    line('TROU', amount, [`${bukrs} ${i.BELNR} ${i.BUDAT}`, i.SGTXT || ''], { doc: d, done: true, xblnr: i.BELNR, ...(i.WAERS !== t001.WAERS && { fwaer: i.WAERS, fwbtr: i.WRBTR }) });
  }
  // 3. Cheques that came in, money received, charges
  const due = world.events.filter(e => e.date <= budat); world.events = world.events.filter(e => e.date > budat);
  for (const e of due) {
    if (e.chect) { const k = db.one('PAYR', { ZBUKR: bukrs, HBKID: h.HBKID, HKTID: h.HKTID, RZAWE: chequeMethod(db, bukrs), CHECT: e.chect }); if (!k || k.XBANC || +k.VOIDR) continue; const d = cashed(ctx, { bukrs, chect: e.chect, hbkid: h.HBKID, hktid: h.HKTID, date: e.date, budat, bank: h.bank, xblnr }); line('CHOU', -d.amount, [`CHQ ${e.chect}`], { doc: d, done: true, chect: e.chect, valut: e.date }); continue; }
    const amount = r2(e.amount), kokrs = db.one('TKA02', { BUKRS: bukrs })?.KOKRS, cost = RULES[e.int] === A.charges && ownCentre(db, kokrs, bukrs, A.charges), contra = cost === null ? A.unknown : RULES[e.int], text = e.text[0]?.slice(0, 50);
    const d = post(ctx, { bukrs, blart: 'SA', bldat: e.date, budat, xblnr, bktxt: 'Bank statement', lines: [{ shkzg: amount > 0 ? 'S' : 'H', hkont: h.bank, wrbtr: Math.abs(amount), VALUT: e.date, sgtxt: text }, { shkzg: amount > 0 ? 'H' : 'S', hkont: contra, wrbtr: Math.abs(amount), kostl: cost || undefined, zuonr: kukey + pad(lines.length + 1, 5), VALUT: e.date, sgtxt: text }] });
    const l = line(e.int, amount, e.text, { doc: d, valut: e.date, partner: e.partner, done: contra !== A.unknown }); e.found = { kukey, esnum: lines.length, ...d };
    if (e.int === 'CUST') { const own = match(ctx, bukrs, e.text.join(' '), amount, budat); if (own) { const c = clearing(ctx, { bukrs, budat, blart: 'DZ', auglv: 'EINGZAHL', xblnr, text: 'Incoming payment', items: [{ table: 'BSIS', ...d, buzei: '002' }, ...own.items], lines: own.lines }); Object.assign(l, { done: true, nbbln: c.belnr, kunnr: own.kunnr }); for (const f of onCleared) f(ctx, { bukrs, kunnr: own.kunnr, dmbtr: amount + r2(sum(own.lines, x => x.wrbtr)) }); } }
  }
  world.seen = new Set(onBank().map(id)); if (!lines.length && prev) { return { lines: 0, documents: [] }; }
  ctx.number('FEBKO', '01', { len: 8 });
  const plus = r2(sum(lines, l => Math.max(l.amount, 0))), minus = r2(sum(lines, l => Math.max(-l.amount, 0))), end = r2(start + plus - minus), done = lines.every(l => l.done);
  db.insert('FEBKO', { ANWND: '0001', ABSND: h.t012.BANKL.padEnd(15) + h.BANKN.padEnd(18) + t001.WAERS, AZIDT: budat.slice(0, 4) + pad(number, 5), EMKEY: '', KUKEY: kukey, ASTAT: done ? '8' : '7', VB1OK: 'X', VB2OK: done ? 'X' : '', HKONT: h.bank, KTONR: h.BANKN, AZNUM: number, AZDAT: budat, BUKRS: bukrs, KTOPL: t001.KTOPL, WAERS: t001.WAERS, SSVOZ: side(start), SSBTR: start, SUMSO: minus, SUMHA: plus, ESVOZ: side(end), ESBTR: end, ANZES: lines.length, VGTYP: acct.VGTYP, EFART: 'E', HBKID: h.HBKID, HKTID: h.HKTID, EUSER: ctx.user, EDATE: ctx.date, ETIME: ctx.time });
  lines.forEach((l, i) => { const key = { KUKEY: kukey, ESNUM: i + 1 };
    db.insert('FEBEP', { ...key, EPERL: l.done ? 'X' : '', VB1OK: 'X', VB2OK: l.done ? 'X' : '', BELNR: l.doc?.belnr, GJAHR: l.doc?.gjahr, BVDAT: budat, BUDAT: budat, VALUT: l.valut || budat, KWAER: t001.WAERS, KWBTR: Math.abs(l.amount), FWAER: l.fwaer, FWBTR: l.fwbtr || 0, EPVOZ: side(l.amount), VGEXT: l.ext, VGINT: l.int, INTAG: +l.intag, XBLNR: l.xblnr, CHECT: l.chect, NBBLN: l.nbbln, AVKOA: l.kunnr ? 'D' : '', AVKON: l.kunnr, PARTN: l.partner, SGTXT: (l.text[0] || '').slice(0, 50), ZUONR: l.done ? '' : kukey + pad(i + 1, 5) });
    l.text.filter(Boolean).forEach((t, n) => db.insert('FEBRE', { ...key, RSNUM: n + 1, VWEZW: t.slice(0, 65) })); });
  return { kukey, lines: lines.length, open: lines.filter(l => !l.done).length, documents: lines.filter(l => l.doc).map(l => l.doc.belnr) };
}
// The default cost centre of a cost element (OKB9 is not in the dictionary). null: it belongs to another company code, so a clerk has to decide.
function ownCentre(db, kokrs, bukrs, kstar) { const kostl = db.one('CSKB', { KOKRS: kokrs, KSTAR: kstar, DATBI: '99991231' })?.KOSTL; return kostl && db.count('CSKS', { KOKRS: kokrs, KOSTL: kostl, BUKRS: bukrs }) ? kostl : null; }
// Finds open customer invoices by the reference numbers in the text. They must be of one customer and match the amount, a discount in time included.
function match(ctx, bukrs, text, amount, budat) {
  const items = text.split(/[^A-Z0-9]+/).filter(w => /\d{5}/.test(w)).flatMap(w => ctx.db.select('BSID', { BUKRS: bukrs, XBLNR: w, UMSKZ: '', BSTAT: '' }, { fields: ['KUNNR', 'BELNR', 'GJAHR', 'BUZEI', 'SHKZG', 'WRBTR', 'ZBD1P', 'BUDAT', 'WAERS'] })); if (!items.length || new Set(items.map(i => i.KUNNR)).size > 1 || items.some(i => i.BUDAT > budat)) return null;
  const gross = r2(sum(items, i => i.SHKZG === 'S' ? i.WRBTR : -i.WRBTR)), disc = r2(gross - amount), most = r2(sum(items, i => i.WRBTR * i.ZBD1P / 100)); if (disc < 0 || disc > most + 0.01 * items.length) return null;
  return { kunnr: items[0].KUNNR, items: items.map(i => ({ table: 'BSID', belnr: i.BELNR, gjahr: i.GJAHR, buzei: i.BUZEI })), lines: disc ? [{ hkont: ctx.db.one('T030', { KTOPL: companyCode(ctx, bukrs).KTOPL, KTOSL: 'SKT', KOMOK: '', BKLAS: '' })?.KONTS || ctx.error('F5', '597', `Rules for act determination for transaction SKT in ch/acts ${companyCode(ctx, bukrs).KTOPL} do not exist`), shkzg: 'S', wrbtr: disc, ktosl: 'SKT' }] : [] };
}
// FEBAN: a clerk finishes a line that the program could not assign. { kukey, esnum, items, lines } as in F-51; the item on the clearing account comes along by itself.
export function FEBAN(ctx, p) {
  need(ctx, p, 'kukey', 'esnum', 'budat'); const { db } = ctx, key = { KUKEY: p.kukey, ESNUM: p.esnum }, l = db.one('FEBEP', key), k = db.select('FEBKO', { KUKEY: p.kukey })[0]; if (!l || !k) ctx.error('FB', '774', 'No account statement exists for the specified key'); if (l.EPERL) ctx.error('FV', '613', `Item was already posted with document number ${l.NBBLN || l.BELNR}`);
  const own = { bukrs: k.BUKRS, belnr: l.BELNR, gjahr: l.GJAHR, buzei: '002' }; if (!openItem(db, 'BSIS', own)) ctx.error('F5', '189', `No changes saved - line item ${l.BELNR} was cleared in the meantime`);
  const d = clearing(ctx, { bukrs: k.BUKRS, budat: p.budat, blart: p.blart || 'SA', auglv: p.auglv, xblnr: p.kukey, text: p.text, items: [{ table: 'BSIS', ...own }, ...(p.items || [])], lines: p.lines });
  if (p.kunnr) for (const f of onCleared) f(ctx, { bukrs: k.BUKRS, kunnr: p.kunnr, dmbtr: l.EPVOZ === 'H' ? l.KWBTR : -l.KWBTR });
  db.update('FEBEP', key, { EPERL: 'X', VB2OK: 'X', NBBLN: d.belnr, ...(p.kunnr && { AVKOA: 'D', AVKON: p.kunnr }) }); if (!db.count('FEBEP', { KUKEY: p.kukey, EPERL: '' })) db.update('FEBKO', { KUKEY: p.kukey }, { ASTAT: '8', VB2OK: 'X' });
  return d;
}
export default { FF_5, FEBAN };
