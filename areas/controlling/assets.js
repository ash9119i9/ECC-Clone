// Asset accounting: values, purchases, retirements, transfers, depreciation, year end.
// Signs in ANLC, ANEP, ANEA and ANLP as in SAP: acquisitions plus, retirements minus, depreciation minus, depreciation taken back plus.
import { r2, sum, pad, addDays, fiscal } from '../../core/util.js';
import { post, clear, periodOpen } from '../../modules/fi-post.js';
import { taxLines, terms } from '../../modules/fi.js';

export const need = (ctx, p, ...names) => { for (const n of names) if (p[n] === undefined || p[n] === '' || (Array.isArray(p[n]) && !p[n].length)) ctx.error('00', '055', 'Fill in all required entry fields'); };
const idOf = (p, s = '') => ({ BUKRS: p.bukrs, ANLN1: pad(p.anln1, 12), ANLN2: p.anln2 || '0000' }), name = a => `${a.ANLN1.replace(/^0+/, '')}-${a.ANLN2}`, objectId = a => a.BUKRS + a.ANLN1 + a.ANLN2;
export const company = (ctx, bukrs) => ctx.db.one('T093C', { BUKRS: bukrs }) || ctx.error('AA', '821', `Company code ${bukrs} is not defined in Asset Accounting`);
const area = '01', BLANK = '00000000', VALUES = ['KANSW', 'KNAFA', 'ANSWL', 'NAFAP', 'NAFAG', 'NAFAV', 'NAFAL'];

// ---------- Values. Months are counted through: fiscal year times 12 plus period.
export const monthNo = (gjahr, period) => +gjahr * 12 + +period - 1;
// What an area says about depreciation: L life in months, s first month, f part of the cost that is depreciated, rate percent of the book value.
const cutoffs = new Map(); // T090NA-ANHWSL: I05 leaves 5 percent. The table of the cutoff keys (T091) is not in our dictionary.
export const termsOf = (b, periv, cut = '') => { const f = b.AFABG === BLANK ? null : fiscal(b.AFABG, periv); return { L: b.NDJAR * 12 + +b.NDPER, rate: b.NAPRZ, f: 1 - (b.SCHRW_PROZ || 0) / 100, s: f ? monthNo(f.gjahr, f.monat) : Infinity }; };
/* Depreciation of one year, month by month: out[p] is the sum up to period p.
   open { cost, acc } at the start of the year, acc positive. moves [{ p, amt, ret, acc }]: ret is a retirement, acc is depreciation that comes along with a transfer.
   Straight-line spreads what is left over the months that are left. The Indian block rates take a full year for additions of the first half, half a year for the rest, and nothing in the year of the sale. */
export function schedule(t, gjahr, open, moves = []) {
  const out = [0]; let gross = open.cost, rem = gross * t.f - open.acc, cum = 0;
  if (t.rate) {
    let base = gross - open.acc, half = 0; for (const m of moves) if (m.ret) { const k = gross ? 1 + m.amt / gross : 0; base *= k; half *= k; gross += m.amt; } else { const v = m.amt - (m.acc || 0); gross += m.amt; if (m.p > 6) half += v; else base += v; }
    const year = t.s === Infinity ? 0 : Math.max(0, base * t.rate / 100 + half * t.rate / 200); for (let p = 1; p <= 12; p++) out.push(p === 12 ? r2(year) : r2(year * p / 12)); return out;
  }
  for (let p = 1; p <= 12; p++) {
    for (const m of moves) if (m.p === p) { if (m.ret) rem *= gross ? 1 + m.amt / gross : 0; else rem += m.amt * t.f - (m.acc || 0); gross += m.amt; }
    const i = monthNo(gjahr, p), left = t.s + t.L - i, d = !t.L || i < t.s ? 0 : Math.max(0, left <= 1 ? rem : rem / left); rem -= d; cum += d; out.push(r2(cum));
  }
  return out;
}
const move = (n, a, periv) => ({ p: +n.PERAF, amt: n.ANBTR, ret: !!a && n.ANBTR < 0, acc: a ? -(a.NAFAV + a.NAFAL) : 0 });
function movesOf(db, id, gjahr, afabe) {
  const w = { ...id, GJAHR: gjahr, AFABE: afabe }, prop = new Map(db.select('ANEA', w).map(a => [a.LNRAN, a])); return db.select('ANEP', w, { order: 'PERAF, LNRAN' }).map(n => move(n, prop.get(n.LNRAN)));
}
const areasOf = (db, id) => db.select('ANLB', { ...id, BDATU: '99991231' }, { order: 'AFABE' });
const opened = v => ({ cost: v.KANSW, acc: -v.KNAFA });
// Works out the year again after a posting, and carries the result into the years that are already open.
export function recalc(ctx, id, gjahr, only) {
  const { db } = ctx, periv = company(ctx, id.BUKRS).PERIV;
  for (const b of only || areasOf(db, id)) for (let y = +gjahr; ; y++) {
    const key = { ...id, GJAHR: y, AFABE: b.AFABE, ZUJHR: 0, ZUCOD: 0 }, v = db.one('ANLC', key); if (!v) break;
    const w = { ...id, GJAHR: y, AFABE: b.AFABE }, prop = db.select('ANEA', w), moves = movesOf(db, id, y, b.AFABE), t = termsOf(b, periv);
    const n = { ANSWL: r2(sum(moves, m => m.amt)), NAFAV: r2(sum(prop, a => a.NAFAV)), NAFAL: r2(sum(prop, a => a.NAFAL)), NAFAP: -schedule(t, y, opened(v), moves)[12], ...(t.s !== Infinity && (x => ({ NDABJ: Math.floor(x / 12), NDABP: x % 12 }))(Math.max(0, monthNo(y, 1) - t.s))) };
    db.update('ANLC', key, n); const next = { ...key, GJAHR: y + 1 }; if (!db.count('ANLC', next)) break;
    db.update('ANLC', next, carry({ ...v, ...n }));
  }
}
const carry = v => ({ KANSW: r2(v.KANSW + v.ANSWL), KNAFA: r2(v.KNAFA + v.NAFAP + v.NAFAV + v.NAFAL) });
// A value record for every year from gjahr to the last open one.
function years(ctx, id, gjahr) {
  const { db } = ctx, last = +company(ctx, id.BUKRS).LGJAHR; if (+gjahr > last) ctx.error('AA', '347', `You cannot post to asset in company code ${id.BUKRS} fiscal year ${gjahr}`);
  if (+gjahr <= +db.one('T093B', { BUKRS: id.BUKRS, AFABE: area }).ABGJA) ctx.error('AA', '362', `Fiscal year ${gjahr} already closed in area ${area}`);
  for (const b of areasOf(db, id)) { let from = null; for (let y = +gjahr; y <= last; y++) { const key = { ...id, GJAHR: y, AFABE: b.AFABE, ZUJHR: 0, ZUCOD: 0 }, v = db.one('ANLC', key); if (!v) db.insert('ANLC', { ...key, ...from }); from = carry(v || { KANSW: 0, KNAFA: 0, ANSWL: 0, NAFAP: 0, NAFAV: 0, NAFAL: 0, ...from }); } }
}

// ---------- Master data
export function asset(ctx, id, { posting } = {}) {
  const a = ctx.db.one('ANLA', id) || ctx.error('AA', '001', `Asset ${id.ANLN1} ${id.ANLN2} not in company code ${id.BUKRS}`);
  if (posting && a.XLOEV) ctx.error('AA', '907', `Asset ${name(id)} is marked for deletion`); if (posting && a.XSPEB) ctx.error('AA', '334', `You cannot post to this asset (Asset ${id.ANLN1} ${id.ANLN2} blocked for acquisitions)`);
  if (posting && a.DEAKT !== BLANK) ctx.error('AA', '303', `You cannot post to this asset (Asset ${id.ANLN1} ${id.ANLN2} deactivated)`); return a;
}
const accounts = (ctx, a) => { const { KTOPL } = ctx.db.one('T001', { BUKRS: a.BUKRS }), k = { KTOPL, KTOGR: a.KTOGR, AFABE: area }; return { ...(ctx.db.one('T095', k) || ctx.error('KM', '863', `No account found for account determination key ${a.KTOGR} in chart of accounts ${KTOPL}`)), ...ctx.db.one('T095B', k) }; };
export const placeOf = (db, id, date) => db.select('ANLZ', { ...id, BDATU: { op: '>=', v: date } }, { order: 'BDATU', limit: 1 })[0];
const areaOf = (db, bukrs) => db.one('TKA02', { BUKRS: bukrs, GSBER: '' })?.KOKRS || '1000', costCentreOn = (db, kostl, date, bukrs) => db.select('CSKS', { KOKRS: areaOf(db, bukrs), KOSTL: kostl, DATBI: { op: '>=', v: date }, DATAB: { op: '<=', v: date } })[0];
const FIELDS = { txt50: 'TXT50', txa50: 'TXA50', sernr: 'SERNR', invnr: 'INVNR', herst: 'HERST', typbz: 'TYPBZ', ivdat: 'IVDAT', lifnr: 'LIFNR', liefe: 'LIEFE', menge: 'MENGE', meins: 'MEINS', ord41: 'ORD41', bstdt: 'BSTDT', eaufn: 'EAUFN', gplab: 'GPLAB' }, PLACE = { kostl: 'KOSTL', werks: 'WERKS', stort: 'STORT', raumn: 'RAUMN', caufn: 'CAUFN', pernr: 'PERNR', kfzkz: 'KFZKZ' };
const pickFields = (p, map) => Object.fromEntries(Object.entries(map).filter(([k]) => p[k] !== undefined).map(([k, f]) => [f, p[k]]));

/* AS01 { bukrs, anlkl, txt50, kostl, werks, stort, invnr, sernr, herst, typbz, lifnr, menge, meins, anln1 (then a sub-number is made, AS11), terms: { '01': { ndjar, ndper, afasl } } } -> { anln1, anln2 } */
function create(ctx, p, more = {}) {
  need(ctx, p, 'bukrs', 'anlkl', 'txt50'); const { db } = ctx, c = company(ctx, p.bukrs), k = db.one('ANKA', { ANLKL: p.anlkl }) || ctx.error('F4', '134', `Asset class ${p.anlkl} is not defined`);
  if (k.XSPEA) ctx.error('AA', '217', `Asset class ${p.anlkl} blocked (Enter another class)`); if (!more.old && p.kostl && costCentreOn(db, p.kostl, ctx.date, p.bukrs)?.BUKRS !== p.bukrs) ctx.error('KS', '210', `Cost center ${p.kostl} does not exist`);
  const main = p.anln1 ? db.one('ANLH', { BUKRS: p.bukrs, ANLN1: pad(p.anln1, 12) }) || ctx.error('AA', '001', `Asset ${p.anln1} 0000 not in company code ${p.bukrs}`) : null, who = { ERNAM: more.by || ctx.user, ERDAT: more.on || ctx.date };
  const id = { BUKRS: p.bukrs, ANLN1: main?.ANLN1 || ctx.number('ANLAGENNUM', k.NUMKR, { sub: p.bukrs, len: 12 }), ANLN2: main ? pad(+main.LUNTN + 1, 4) : '0000' };
  if (main) db.update('ANLH', { BUKRS: id.BUKRS, ANLN1: id.ANLN1 }, { LUNTN: id.ANLN2 }); else db.insert('ANLH', { BUKRS: id.BUKRS, ANLN1: id.ANLN1, LUNTN: '0000', FUNTN: '0000', ANLHTXT: p.txt50 });
  db.insert('ANLA', { ...id, ANLKL: p.anlkl, KTOGR: k.KTOGR, FELEI: k.FELEI, XOPVW: k.XOPVW, XAKTIV: k.XAKTIV, INKEN: k.INKEN, ...who, SPRAS: 'E', XLTXID: '', OBJNR: 'AN' + objectId(id), MCOA1: p.txt50.toUpperCase().slice(0, 30).trim(), MEINS: p.menge ? p.meins || k.MEINS : k.MEINS, ...pickFields(p, FIELDS) });
  db.insert('ANLT', { SPRAS: 'E', ...id, TXT50: p.txt50, TXA50: p.txa50 }); db.insert('ANLZ', { ...id, BDATU: '99991231', ADATU: '19000101', ...pickFields(p, PLACE), PRCTR: '' });
  for (const b of db.select('ANKB', { ANLKL: p.anlkl, AFAPL: c.AFAPL, BDATU: '99991231' }, { order: 'AFABE' })) {
    const t = p.terms?.[b.AFABE] || {}, cut = /^I(\d\d)$/.exec(db.one('T090NA', { AFAPL: c.AFAPL, AFASL: t.afasl || b.AFASL })?.ANHWSL || '');
    db.insert('ANLB', { ...id, AFABE: b.AFABE, BDATU: '99991231', ADATU: '19000101', ...who, AFASL: t.afasl || b.AFASL, NDJAR: t.ndjar ?? b.NDJAR, NDPER: t.ndper ?? b.NDPER, NAPRZ: b.NAPRZ, XGWGK: b.XGWGK, SCHRW_PROZ: cut ? +cut[1] : 0 });
  }
  return { ...p, bukrs: id.BUKRS, anln1: id.ANLN1, anln2: id.ANLN2, id };
}
function AS01(ctx, p) {
  const { id } = create(ctx, p); years(ctx, id, company(ctx, p.bukrs).LGJAHR); ctx.changeDoc('ANLA', objectId(id), [{ tab: 'ANLA', key: ctx.db.mandt + objectId(id), ind: 'I' }]); return { anln1: id.ANLN1, anln2: id.ANLN2 };
}
/* AS02 { bukrs, anln1, anln2, set: { field: value }, from }: master data at once, cost centre and place from a day on (a new time interval in ANLZ). */
function AS02(ctx, p) {
  need(ctx, p, 'bukrs', 'anln1', 'set'); const { db } = ctx, id = idOf(p), a = asset(ctx, id), oid = objectId(id), head = pickFields(p.set, FIELDS), place = pickFields(p.set, PLACE); if (p.set.txt50) head.MCOA1 = p.set.txt50.toUpperCase().slice(0, 30).trim();
  if (Object.keys(head).length) { ctx.updateLogged('ANLA', oid, 'ANLA', id, head); if (head.TXT50) db.update('ANLT', { SPRAS: 'E', ...id }, { TXT50: head.TXT50 }); }
  if (Object.keys(place).length) {
    const from = p.from || ctx.date, now = placeOf(db, id, '99991231'); if (place.KOSTL && costCentreOn(db, place.KOSTL, from, p.bukrs)?.BUKRS !== p.bukrs) ctx.error('KS', '210', `Cost center ${place.KOSTL} does not exist`);
    const change = Object.entries(place).filter(([f, v]) => now[f] !== v); if (!change.length) return id;
    if (now.ADATU >= from) ctx.updateLogged('ANLA', oid, 'ANLZ', { ...id, BDATU: '99991231' }, place);
    else { db.update('ANLZ', { ...id, BDATU: '99991231' }, { BDATU: addDays(from, -1) }); db.insert('ANLZ', { ...now, ...place, ADATU: from }); ctx.changeDoc('ANLA', oid, change.map(([f, v]) => ({ tab: 'ANLZ', key: db.mandt + oid + '99991231', field: f, old: now[f], new: v, ind: 'U' }))); }
  }
  if (p.set.ndjar !== undefined) { ctx.updateLogged('ANLA', oid, 'ANLB', { ...id, AFABE: area }, { NDJAR: p.set.ndjar }); if (a.DEAKT === BLANK) recalc(ctx, id, company(ctx, p.bukrs).LGJAHR); }
  return id;
}
/* AS91 take-over of an asset: like AS01, with values at the end of a closed year. { ..., aktiv, year, cost, by, on, acc: { '01': n, '15': n, '20': n } }. The ledger gets its side with OASV. */
function AS91(ctx, p) {
  const { db } = ctx, { id } = create(ctx, p, { old: true, by: p.by, on: p.on }), c = company(ctx, p.bukrs), f = p.aktiv && fiscal(p.aktiv, c.PERIV), auc = db.one('ANKA', { ANLKL: p.anlkl }).XOPVW;
  if (+p.year !== +c.LGJAHR) ctx.error('AA', '935', `Legacy data transfer date ${p.year}1231 inconsistent w/ last closed fiscal year ${c.LGJAHR}`);
  db.update('ANLA', id, { ZUGDT: p.aktiv, AKTIV: auc ? '' : p.aktiv, ZUJHR: f.gjahr, ZUPER: f.monat, ...(p.ivdat && { IVDAT: p.ivdat }) });
  for (const b of areasOf(db, id)) { db.update('ANLB', { ...id, AFABE: b.AFABE }, { AFABG: auc ? '' : p.aktiv }); db.insert('ANLC', { ...id, GJAHR: p.year, AFABE: b.AFABE, KANSW: p.cost, KNAFA: -(p.acc?.[b.AFABE] || 0), AFBLPE: 12 }); }
  return { anln1: id.ANLN1, anln2: id.ANLN2 };
}
/* OASV { bukrs, budat, offset: [{ hkont, share }] }: brings the taken-over balances of the assets into the general ledger. */
function OASV(ctx, p) {
  need(ctx, p, 'bukrs', 'budat', 'offset'); const { db } = ctx, c = company(ctx, p.bukrs), by = new Map(), add = (k, v) => k && by.set(k, r2((by.get(k) || 0) + v)), acc = new Map();
  const cls = new Map(db.select('ANLA', { BUKRS: p.bukrs }, { fields: ['ANLN1', 'ANLN2', 'KTOGR', 'BUKRS'] }).map(a => [a.ANLN1 + a.ANLN2, a]));
  for (const v of db.select('ANLC', { BUKRS: p.bukrs, GJAHR: c.LGJAHR, AFABE: area }, { order: 'ANLN1, ANLN2' })) { const a = cls.get(v.ANLN1 + v.ANLN2); if (!acc.has(a.KTOGR)) acc.set(a.KTOGR, accounts(ctx, a)); add(acc.get(a.KTOGR).KTANSW, v.KANSW); add(acc.get(a.KTOGR).KTNAFB, v.KNAFA); }
  const lines = [...by].filter(x => x[1]).map(([hkont, v]) => ({ bschl: v > 0 ? '70' : '75', shkzg: v > 0 ? 'S' : 'H', koart: 'A', hkont, wrbtr: Math.abs(v), sgtxt: 'Take-over of asset values' })), net = r2(sum(lines, l => l.shkzg === 'S' ? l.wrbtr : -l.wrbtr)); let left = net;
  p.offset.forEach((o, i) => { const v = i === p.offset.length - 1 ? left : r2(net * o.share); left = r2(left - v); lines.push({ bschl: '50', shkzg: 'H', hkont: o.hkont, wrbtr: v, sgtxt: 'Take-over of asset values' }); });
  return post(ctx, { bukrs: p.bukrs, blart: 'UE', bldat: p.budat, budat: p.budat, bktxt: 'Asset balances', opening: true, lines });
}

// ---------- Postings
// One line item: ANEK once, ANEP per area, ANEA when depreciation goes with it. acc(b) gives { v, l }: depreciation of earlier years and of this year that is taken back (plus) or comes along (minus).
function item(ctx, id, x) {
  const { db } = ctx, f = ctx.fiscal(id.BUKRS, x.bzdat), key = { ...id, GJAHR: f.gjahr }; if (f.gjahr !== ctx.fiscal(id.BUKRS, x.budat).gjahr) ctx.error('AW', '380', 'Asset value date must be in fiscal year of posting date');
  years(ctx, id, f.gjahr); const h = db.one('ANLH', { BUKRS: id.BUKRS, ANLN1: id.ANLN1 }), nr = pad((db.query('SELECT MAX("LNRAN") n FROM "ANEK" WHERE "MANDT"=? AND "BUKRS"=? AND "ANLN1"=? AND "ANLN2"=? AND "GJAHR"=?', db.mandt, ...Object.values(id), f.gjahr)[0].n || 0) * 1 + 1, 5); if (+h.LANEP < +nr) db.update('ANLH', { BUKRS: id.BUKRS, ANLN1: id.ANLN1 }, { LANEP: nr });
  const d = x.doc, key2 = { ...key, LNRAN: nr };
  db.insert('ANEK', { ...key2, BLDAT: x.bldat || x.budat, BUDAT: x.budat, MONAT: ctx.fiscal(id.BUKRS, x.budat).monat, CPUDT: ctx.date, CPUTM: ctx.time, USNAM: ctx.user, TCODE: ctx.tcode, XBLNR: (x.xblnr || '').slice(0, 16), SGTXT: (x.text || '').slice(0, 50), MENGE: x.menge || 0, MEINS: x.menge ? x.meins || 'EA' : '', ANLU1: x.other?.ANLN1, ANLU2: x.other?.ANLN2, GLVOR: 'RFBU', BELNR: x.awkey?.slice(0, 10) || d.belnr, BUZEI: x.buzei, BZDAT: x.bzdat, XANTEI: x.acc ? 1 : 0, AWTYP: x.awtyp || 'AMBU', AWORG: (x.awkey || d.belnr + d.bukrs + d.gjahr).slice(10), ZUONR: x.zuonr, OBART: x.from?.slice(0, 2), OBJID: x.from?.slice(2), STBLG: x.stblg, STJAH: x.stjah });
  for (const b of areasOf(db, id)) {
    const w = { ...key2, AFABE: b.AFABE }, before = db.one('ANLC', { ...key, AFABE: b.AFABE }).NAFAP, a = x.acc?.(b);
    db.insert('ANEP', { ...w, PERAF: f.monat, BELNR: d.belnr, BUZEI: x.buzei, BZDAT: x.bzdat, BWASL: x.bwasl, ANBTR: x.amt, XANTW: a ? 'X' : '', LNSAN: x.reverses }); if (a) db.insert('ANEA', { ...w, NAFAV: a.v, NAFAL: a.l, ERLBT: b.AFABE === area ? x.revenue || 0 : 0 });
    recalc(ctx, id, f.gjahr, [b]); const on = r2(db.one('ANLC', { ...key, AFABE: b.AFABE }).NAFAP - before); if (on) db.update('ANEP', w, { NAFAB: on });
  }
  return nr;
}
// The first acquisition gives the asset its dates. start: a transfer keeps the start of the old asset.
function capitalize(ctx, a, id, bzdat, { lifnr, start = {}, first = bzdat, value } = {}) {
  const { db } = ctx, f = ctx.fiscal(id.BUKRS, bzdat); if (a.ZUGDT !== BLANK) return;
  db.update('ANLA', id, { ZUGDT: bzdat, ZUJHR: f.gjahr, ZUPER: f.monat, ...(a.XAKTIV && { AKTIV: first }), ...(lifnr && !a.LIFNR && { LIFNR: lifnr }) }); if (a.XAKTIV) for (const b of areasOf(db, id)) db.update('ANLB', { ...id, AFABE: b.AFABE }, { AFABG: start[b.AFABE] || first });
}
const checkLow = (ctx, a, amt, menge) => { const b = ctx.db.one('ANLB', { BUKRS: a.BUKRS, ANLN1: a.ANLN1, ANLN2: a.ANLN2, AFABE: area }), max = ctx.db.one('T093B', { BUKRS: a.BUKRS, AFABE: area }).GWGWRT; if (+b.XGWGK && amt / (menge || 1) > max) ctx.error('AA', '614', 'Low value asset max.amount exceeded. No posting allowed'); };

/* F-90 purchase of assets from a vendor. { bukrs, lifnr, bldat, budat, bzdat, xblnr, zterm, mwskz, text, werks (the plant that gets them, for its business place), items: [{ anln1, anln2, wrbtr, menge }], more: [{ hkont, kostl, aufnr, wrbtr }] } */
function F90(ctx, p) {
  need(ctx, p, 'bukrs', 'lifnr', 'bldat', 'budat', 'items'); const { db } = ctx, b = db.one('LFB1', { LIFNR: p.lifnr, BUKRS: p.bukrs }) || ctx.error('F5', '104', `Vendor ${p.lifnr} is not defined in company code ${p.bukrs}`), bzdat = p.bzdat || p.budat, xblnr = (p.xblnr || '').slice(0, 16);
  const items = p.items.map(i => { const id = idOf({ ...i, bukrs: p.bukrs }), a = asset(ctx, id, { posting: true }); checkLow(ctx, a, i.wrbtr, i.menge); return { ...i, id, a, hkont: accounts(ctx, a).KTANSW }; });
  const net = r2(sum([...items, ...(p.more || [])], i => i.wrbtr)), tax = p.mwskz ? taxLines(ctx, p.bukrs, p.mwskz, net, p.budat) : [], gross = r2(net + sum(tax, t => t.hwste));
  if (b.REPRF && xblnr) for (const t of ['BSIK', 'BSAK']) { const d = db.select(t, { BUKRS: p.bukrs, LIFNR: p.lifnr, XBLNR: xblnr, BLDAT: p.bldat, WRBTR: gross, SHKZG: 'H' }, { limit: 1 })[0]; if (d) ctx.error('F5', '117', `Check whether document has already been entered under number ${d.BUKRS} ${d.BELNR} ${d.GJAHR}`); }
  const doc = post(ctx, { bukrs: p.bukrs, blart: p.blart || 'ZA', bldat: p.bldat, budat: p.budat, xblnr, bktxt: p.text, taxes: tax.map(t => ({ ...t, shkzg: 'S' })), lines: [{ bschl: '31', shkzg: 'H', koart: 'K', lifnr: p.lifnr, wrbtr: gross, mwskz: p.mwskz, ...terms(ctx, p.zterm ?? b.ZTERM, p), sgtxt: p.text },
    ...items.map(i => ({ bschl: '70', shkzg: 'S', koart: 'A', anln1: i.id.ANLN1, anln2: i.id.ANLN2, hkont: i.hkont, wrbtr: i.wrbtr, mwskz: p.mwskz, sgtxt: i.a.TXT50, ANBWA: '100', BZDAT: bzdat, kostl: undefined, ...(p.werks && { werks: p.werks }) })), ...(p.more || []).map(i => ({ bschl: '40', shkzg: 'S', hkont: i.hkont, kostl: i.kostl, aufnr: i.aufnr, wrbtr: i.wrbtr, mwskz: p.mwskz, sgtxt: i.text || p.text })), ...tax.map(t => ({ bschl: '40', shkzg: 'S', hkont: t.hkont, ktosl: t.ktosl, wrbtr: t.hwste, mwskz: t.mwskz, XAUTO: 'X' }))] });
  items.forEach((i, n) => { capitalize(ctx, i.a, i.id, bzdat, { lifnr: p.lifnr }); item(ctx, i.id, { ...p, doc, awtyp: 'BKPF', buzei: pad(n + 2, 3), bwasl: '100', amt: i.wrbtr, bzdat, menge: i.menge }); });
  return { ...doc, gross };
}
/* ABZON acquisition with automatic offsetting entry. { bukrs, anln1, anln2, wrbtr, budat, bzdat, bwasl, text }. Also used for a credit memo (bwasl 105, wrbtr negative). */
function ABZON(ctx, p) {
  need(ctx, p, 'bukrs', 'anln1', 'wrbtr', 'budat'); const id = idOf(p), a = asset(ctx, id, { posting: true }), k = accounts(ctx, a), bzdat = p.bzdat || p.budat, up = p.wrbtr > 0, v = Math.abs(r2(p.wrbtr)), bwasl = p.bwasl || '100'; checkLow(ctx, a, p.wrbtr, p.menge);
  if (!ctx.db.one('TABW', { BWASL: bwasl })) ctx.error('AA', '710', `Transaction type ${bwasl} is not defined`);
  const doc = post(ctx, { bukrs: p.bukrs, blart: 'AA', bldat: p.bldat || p.budat, budat: p.budat, xblnr: p.xblnr, bktxt: p.text, awtyp: 'AMBU', glvor: 'RFBU', lines: [{ bschl: up ? '70' : '75', shkzg: up ? 'S' : 'H', koart: 'A', anln1: id.ANLN1, anln2: id.ANLN2, hkont: k.KTANSW, wrbtr: v, ANBWA: bwasl, BZDAT: bzdat, sgtxt: p.text || a.TXT50 }, { bschl: up ? '50' : '40', shkzg: up ? 'H' : 'S', hkont: p.hkont || k.KTANSG, wrbtr: v, zuonr: id.ANLN1 + id.ANLN2, sgtxt: p.text || a.TXT50 }] });
  capitalize(ctx, a, id, bzdat); item(ctx, id, { ...p, doc, buzei: '001', bwasl, amt: r2(p.wrbtr), bzdat }); return doc;
}
// Cost and depreciation of an asset on a day, per area. The month of the retirement gets no depreciation any more.
function standing(ctx, id, bzdat) {
  const { db } = ctx, { gjahr, monat } = ctx.fiscal(id.BUKRS, bzdat), periv = company(ctx, id.BUKRS).PERIV; years(ctx, id, gjahr);
  return Object.fromEntries(areasOf(db, id).map(b => { const v = db.one('ANLC', { ...id, GJAHR: gjahr, AFABE: b.AFABE }), t = termsOf(b, periv), moves = movesOf(db, id, gjahr, b.AFABE); return [b.AFABE, { cost: r2(v.KANSW + v.ANSWL), old: v.KANSW, now: v.ANSWL, v: r2(-v.KNAFA + sum(moves, m => m.ret ? 0 : m.acc || 0)), l: t.rate ? 0 : schedule(t, gjahr, opened(v), moves)[+monat - 1], b }]; }));
}
// The whole asset leaves. receipt: lines for the money, revenue: net sales price.
function retire(ctx, p, { type, revenue = 0, before = [], taxes = [], blart = 'AA', awtyp = 'AMBU', kind }) {
  const { db } = ctx, id = idOf(p), a = asset(ctx, id, { posting: true }), bzdat = p.bzdat || p.budat, s = standing(ctx, id, bzdat), k = accounts(ctx, a), { cost, v, l } = s[area]; if (!cost) ctx.error('AA', '396', `Retirement/transfer on asset ${id.ANLN1} ${id.ANLN2} takes place with no values`); if (bzdat < a.ZUGDT) ctx.error('AA', '246', `Asset value date ${bzdat} cannot be before ${a.ZUGDT}`);
  if (ctx.fiscal(id.BUKRS, a.ZUGDT).gjahr === ctx.fiscal(id.BUKRS, bzdat).gjahr && !s[area].old) type = db.one('TABW', { BWASL: type }).BWASLN || type;
  const acc = r2(v + l), result = r2(revenue - (cost - acc)), text = p.text || a.TXT50, own = { koart: 'A', anln1: id.ANLN1, anln2: id.ANLN2, sgtxt: text }, n = before.length + 1;
  const lines = [...before, { ...own, bschl: '75', shkzg: 'H', hkont: k.KTANSW, wrbtr: cost, ANBWA: type, BZDAT: bzdat }, ...(acc ? [{ ...own, bschl: '70', shkzg: 'S', hkont: k.KTNAFB, wrbtr: acc, ANBWA: type, BZDAT: bzdat }] : []), ...(revenue ? [{ bschl: '40', shkzg: 'S', hkont: k.KTERLW, wrbtr: revenue, sgtxt: text }] : []), ...(result ? [{ bschl: result > 0 ? '50' : '40', shkzg: result > 0 ? 'H' : 'S', hkont: result > 0 ? k.KTMEHR : revenue ? k.KTMIND : k.KTREST, wrbtr: Math.abs(result), sgtxt: text }] : [])];
  const doc = post(ctx, { bukrs: p.bukrs, blart, bldat: p.bldat || p.budat, budat: p.budat, xblnr: p.xblnr, bktxt: p.text, awtyp, lines, taxes });
  item(ctx, id, { ...p, doc, awtyp, buzei: pad(n, 3), bwasl: type, amt: -cost, bzdat, revenue, acc: b => ({ v: s[b.AFABE].v, l: s[b.AFABE].l }) });
  ctx.updateLogged('ANLA', objectId(id), 'ANLA', id, { DEAKT: bzdat, ABGDT: bzdat }); for (const b of areasOf(db, id)) db.update('ANLB', { ...id, AFABE: b.AFABE }, { ABGDAT_B: bzdat });
  return { ...doc, cost, acc, result };
}
const ABAVN = (ctx, p) => { need(ctx, p, 'bukrs', 'anln1', 'budat'); return retire(ctx, p, { type: p.bwasl || '200' }); };
const ABAON = (ctx, p) => { need(ctx, p, 'bukrs', 'anln1', 'budat', 'revenue'); return retire(ctx, p, { type: p.bwasl || '210', revenue: r2(p.revenue) }); };
// F-92 sale to a customer: { bukrs, kunnr, anln1, anln2, budat, revenue (net), mwskz }. The revenue account and its clearing line cancel out.
function F92(ctx, p) {
  need(ctx, p, 'bukrs', 'kunnr', 'anln1', 'budat', 'revenue'); const b = ctx.db.one('KNB1', { KUNNR: p.kunnr, BUKRS: p.bukrs }) || ctx.error('F5', '102', `Customer ${p.kunnr} is not defined in company code ${p.bukrs}`), v = r2(p.revenue), tax = p.mwskz ? taxLines(ctx, p.bukrs, p.mwskz, v, p.budat) : [], t = b.ZTERM && ctx.db.count('T052', { ZTERM: b.ZTERM }) ? terms(ctx, b.ZTERM, { bldat: p.bldat || p.budat, budat: p.budat }) : { zfbdt: p.budat };
  return retire(ctx, p, { type: p.bwasl || '210', revenue: v, blart: 'DR', awtyp: 'BKPF', taxes: tax.map(x => ({ ...x, shkzg: 'H' })), before: [{ bschl: '01', shkzg: 'S', koart: 'D', kunnr: p.kunnr, wrbtr: r2(v + sum(tax, x => x.hwste)), mwskz: p.mwskz, ...t, sgtxt: p.text }, { bschl: '50', shkzg: 'H', hkont: '0000820000', wrbtr: v, mwskz: p.mwskz, sgtxt: p.text }, ...tax.map(x => ({ bschl: '50', shkzg: 'H', hkont: x.hkont, ktosl: x.ktosl, wrbtr: x.hwste, mwskz: x.mwskz, XAUTO: 'X' }))] });
}
/* ABUMN transfer to another asset in the same company code: other class, or a part that was booked wrongly. { bukrs, anln1, anln2, to: { anln1, anln2 }, budat, bzdat, text }. Cost and depreciation move together. */
function ABUMN(ctx, p) {
  need(ctx, p, 'bukrs', 'anln1', 'to', 'budat'); const { db } = ctx, id = idOf(p), to = idOf({ ...p.to, bukrs: p.bukrs }), a = asset(ctx, id, { posting: true }), z = asset(ctx, to, { posting: true }), bzdat = p.bzdat || p.budat, s = standing(ctx, id, bzdat), { cost, v, l, old } = s[area]; if (!cost) ctx.error('AA', '396', `Retirement/transfer on asset ${id.ANLN1} ${id.ANLN2} takes place with no values`);
  const type = old ? '300' : '320', off = db.one('TABW', { BWASL: type }).BWASLG, acc = r2(v + l), k = accounts(ctx, a), q = accounts(ctx, z), text = p.text || a.TXT50, one = (i, bschl, hkont, wrbtr, ANBWA) => ({ bschl, shkzg: bschl === '70' ? 'S' : 'H', koart: 'A', anln1: i.ANLN1, anln2: i.ANLN2, hkont, wrbtr, ANBWA, BZDAT: bzdat, sgtxt: text });
  const doc = post(ctx, { bukrs: p.bukrs, blart: 'AA', bldat: p.budat, budat: p.budat, bktxt: p.text, awtyp: 'AMBU', lines: [one(id, '75', k.KTANSW, cost, type), one(to, '70', q.KTANSW, cost, off), ...(acc ? [one(id, '70', k.KTNAFB, acc, type), one(to, '75', q.KTNAFB, acc, off)] : [])] }), x = { ...p, doc, bzdat, text };
  item(ctx, id, { ...x, buzei: '001', bwasl: type, amt: -cost, other: to, acc: b => ({ v: s[b.AFABE].v, l: s[b.AFABE].l }) });
  capitalize(ctx, z, to, bzdat, { start: Object.fromEntries(Object.entries(s).map(([k, y]) => [k, y.b.AFABG])), first: a.AKTIV }); item(ctx, to, { ...x, buzei: '002', bwasl: off, amt: cost, other: id, acc: b => ({ v: -s[b.AFABE].v || 0, l: -s[b.AFABE].l || 0 }) });
  ctx.updateLogged('ANLA', objectId(id), 'ANLA', id, { DEAKT: bzdat, ABGDT: bzdat }); db.update('ANLA', to, { AIBN1: id.ANLN1, AIBN2: id.ANLN2, AIBDT: a.ZUGDT, URJHR: a.ZUJHR, URWRT: cost }); return { ...doc, cost, acc };
}

// ---------- Assets under construction
/* AIAB: rules for the settlement of an asset under construction. { bukrs, anln1, anln2, rules: [{ konty: 'AN' asset | 'KS' cost centre, anln1, anln2, kostl, prozs }] } */
function AIAB(ctx, p) {
  need(ctx, p, 'bukrs', 'anln1', 'rules'); const { db } = ctx, id = idOf(p), a = asset(ctx, id, { posting: true }); if (!a.XOPVW) ctx.error('AW', '050', `Line item settlement is not possible for asset ${id.ANLN1} ${id.ANLN2} ${id.BUKRS}`); if (r2(sum(p.rules, x => x.prozs)) !== 100) ctx.error('KD', '562', 'Settlement type PER: Total percentage in distribution rules <> 100%');
  db.delete('COBRB', { OBJNR: a.OBJNR }); db.delete('COBRA', { OBJNR: a.OBJNR }); db.insert('COBRA', { OBJNR: a.OBJNR, ERNAM: ctx.user, ERDAT: ctx.date, APROF: 'RPAUC', KTEXT: a.TXT50.slice(0, 40).trim() });
  p.rules.forEach((x, i) => { const to = x.konty === 'KS' ? null : idOf({ ...x, bukrs: p.bukrs }); if (to) asset(ctx, to, { posting: true }); db.insert('COBRB', { OBJNR: a.OBJNR, BUREG: 1, LFDNR: i + 1, PERBZ: 'GES', PROZS: x.prozs, KONTY: to ? 'AN' : 'KS', BUKRS: p.bukrs, KOKRS: '1000', ANLN1: to?.ANLN1, ANLN2: to?.ANLN2, KOSTL: x.kostl, REC_OBJNR1: to ? 'AN' + objectId(to) : 'KS1000' + x.kostl, AVORG: 'KOAO' }); }); return { rules: p.rules.length };
}
// AIBU { bukrs, anln1, anln2, budat, bzdat }: settles the whole balance to the receivers. Costs of earlier years and of this year stay apart.
function AIBU(ctx, p) {
  need(ctx, p, 'bukrs', 'anln1', 'budat'); const { db } = ctx, id = idOf(p), a = asset(ctx, id, { posting: true }), rules = db.select('COBRB', { OBJNR: a.OBJNR }, { order: 'BUREG, LFDNR' }), bzdat = p.bzdat || p.budat, s = standing(ctx, id, bzdat)[area], k = accounts(ctx, a); if (!rules.length) ctx.error('KD', '086', 'No settlement rule is defined'); if (!s.cost) ctx.error('AW', '002', 'Asset has no line items to settle');
  const parts = []; for (const [amt, out, into] of [[s.old, '340', '341'], [s.now, '345', '346']]) { let left = amt; if (amt) rules.forEach((x, i) => { const v = i === rules.length - 1 ? left : r2(amt * x.PROZS / 100); left = r2(left - v); if (v) parts.push({ x, v, out, into }); }); }
  const sender = v => ({ koart: 'A', anln1: id.ANLN1, anln2: id.ANLN2, hkont: k.KTANSW, BZDAT: bzdat, bschl: v > 0 ? '75' : '70', shkzg: v > 0 ? 'H' : 'S' }), text = p.text || a.TXT50, lines = [], items = [];
  for (const [amt, type] of [[s.old, '340'], [s.now, '345']]) if (amt) { lines.push({ ...sender(amt), wrbtr: Math.abs(amt), ANBWA: type, sgtxt: text }); items.push([id, { bwasl: type, amt: -amt, buzei: pad(lines.length, 3), acc: () => ({ v: 0, l: 0 }) }]); }
  for (const { x, v, into } of parts) {
    const S = { shkzg: v > 0 ? 'S' : 'H', wrbtr: Math.abs(v), sgtxt: text }; if (x.KONTY !== 'AN') { lines.push({ ...S, bschl: v > 0 ? '40' : '50', hkont: k.KTCOAB, kostl: x.KOSTL }); continue; }
    const to = { BUKRS: id.BUKRS, ANLN1: x.ANLN1, ANLN2: x.ANLN2 }, z = asset(ctx, to, { posting: true }); lines.push({ ...S, bschl: v > 0 ? '70' : '75', koart: 'A', anln1: to.ANLN1, anln2: to.ANLN2, hkont: accounts(ctx, z).KTANSW, ANBWA: into, BZDAT: bzdat }); items.push([to, { bwasl: into, amt: v, buzei: pad(lines.length, 3), other: id, first: true }]);
  }
  const nr = settlementHeader(ctx, { objnr: a.OBJNR, budat: p.budat, bukrs: p.bukrs, perbz: 'GES' }), awkey = nr + '1000', doc = post(ctx, { bukrs: p.bukrs, blart: 'AA', bldat: p.budat, budat: p.budat, bktxt: (p.text || 'Settlement of AuC').slice(0, 25), awtyp: 'AUAK', awkey, lines });
  for (const [to, x] of items) { if (x.first) capitalize(ctx, asset(ctx, to), to, bzdat); item(ctx, to, { ...p, text, doc, bzdat, awtyp: 'AUAK', awkey, ...x }); }
  ctx.updateLogged('ANLA', objectId(id), 'ANLA', id, { DEAKT: bzdat, ABGDT: bzdat }); return { ...doc, cost: s.cost };
}
export function settlementHeader(ctx, { objnr, budat, bukrs, perbz = 'PER', kstar }) {
  const nr = ctx.number('CO_ABRECHN', '01'), { gjahr, monat } = ctx.fiscal(bukrs, budat); ctx.db.insert('AUAK', { BELNR: nr, KOKRS: '1000', BUDAT: budat, BZDAT: budat, BLDAT: budat, CPUDT: ctx.date, WSDAT: budat, KURST: 'M', GJAHR: gjahr, PERIO: pad(monat, 3), PERBZ: perbz, OBJNR: objnr, KSTAR: kstar, SAPRL: '700', BUPERIO: pad(monat, 3), BUGJAHR: gjahr, VERSN: '000', WRTTP: '04' }); return nr;
}
// Settlement of an order to an asset (KO88): only the asset side. The accounting document exists already.
export function fromOrder(ctx, { bukrs, anln1, anln2, amt, doc, buzei, budat, objnr, awkey, text }) { const id = idOf({ bukrs, anln1, anln2 }), a = asset(ctx, id, { posting: true }); capitalize(ctx, a, id, budat); item(ctx, id, { doc, awtyp: 'AUAK', awkey, buzei, bwasl: '115', amt, bzdat: budat, budat, from: objnr, text }); }
export const assetAccount = (ctx, p) => { const id = idOf(p); return accounts(ctx, asset(ctx, id, { posting: true })).KTANSW; };

/* AB08 reversal of an asset document that brought an acquisition: ABZON, or F-90 as long as the vendor item is open. { bukrs, belnr, gjahr, budat, stgrd } */
function AB08(ctx, p) {
  need(ctx, p, 'bukrs', 'belnr', 'gjahr', 'stgrd'); const { db } = ctx, key = { BUKRS: p.bukrs, BELNR: p.belnr, GJAHR: p.gjahr }, h = db.one('BKPF', key) || ctx.error('F5A', '397', `Document ${p.belnr} ${p.bukrs} does not exist in fiscal year ${p.gjahr}`), lines = db.select('BSEG', key, { order: 'BUZEI' }), budat = p.budat || h.BUDAT;
  if (h.STBLG) ctx.error('F5', '361', 'Document was already reversed'); if (lines.some(l => l.AUGBL)) ctx.error('F5', '308', 'Document includes already cleared items - reversal not possible');
  const moves = lines.filter(l => l.ANLN1).map(l => ({ l, id: { BUKRS: p.bukrs, ANLN1: l.ANLN1, ANLN2: l.ANLN2 } })); if (!moves.length) ctx.error('AA', '028', 'Asset has no corresponding line items'); for (const m of moves) { asset(ctx, m.id, { posting: true }); m.n = db.one('ANEP', { ...m.id, GJAHR: p.gjahr, AFABE: area, BELNR: p.belnr, BUZEI: m.l.BUZEI }); if (!m.n || m.n.ANBTR <= 0) ctx.error('AA', '462', 'You cannot reverse this transaction ...'); }
  const flip = { 31: '21', 40: '50', 50: '40', 70: '75', 75: '70' }, back = { S: 'H', H: 'S' };
  const doc = post(ctx, { bukrs: p.bukrs, blart: h.BLART === 'ZA' ? 'KA' : h.BLART, bldat: h.BLDAT, budat, xblnr: h.XBLNR, bktxt: h.BKTXT, awtyp: h.AWTYP, stblg: p.belnr, stjah: p.gjahr, stgrd: p.stgrd, taxes: db.select('BSET', key).map(t => ({ mwskz: t.MWSKZ, hkont: t.HKONT, shkzg: back[t.SHKZG], hwbas: t.HWBAS, hwste: t.HWSTE, ktosl: t.KTOSL, kschl: t.KSCHL, kbetr: t.KBETR })),
    lines: lines.map(l => ({ bschl: flip[l.BSCHL] || ctx.error('F5', '522', `Reverse posting key specification is missing for posting key ${l.BSCHL}`), shkzg: back[l.SHKZG], koart: l.KOART, hkont: l.HKONT, lifnr: l.LIFNR, wrbtr: l.WRBTR, dmbtr: l.DMBTR, mwskz: l.MWSKZ, ktosl: l.KTOSL, kostl: l.KOSTL, aufnr: l.AUFNR, anln1: l.ANLN1, anln2: l.ANLN2, zuonr: l.ZUONR, sgtxt: l.SGTXT, zfbdt: l.ZFBDT, zterm: l.ZTERM, ANBWA: l.ANBWA, BZDAT: l.BZDAT, XAUTO: l.XAUTO })) });
  for (const { l, id, n } of moves) item(ctx, id, { budat, bldat: h.BLDAT, bzdat: n.BZDAT < `${ctx.fiscal(p.bukrs, budat).gjahr}` ? budat : n.BZDAT, doc, awtyp: h.AWTYP, buzei: l.BUZEI, bwasl: n.BWASL, amt: -n.ANBTR, reverses: n.LNRAN, text: l.SGTXT, stblg: p.belnr, stjah: p.gjahr });
  for (const l of lines) if (l.KOART === 'K') clear(ctx, [{ table: 'BSIK', bukrs: p.bukrs, belnr: p.belnr, gjahr: p.gjahr, buzei: l.BUZEI }, { table: 'BSIK', ...doc, buzei: l.BUZEI }], { augbl: doc.belnr, augdt: budat }); return doc;
}

// ---------- Depreciation run and year end
// Last day of a period, whatever the fiscal year variant.
export function periodEnd(ctx, bukrs, gjahr, period) { for (let y = +gjahr, m = 1; y <= +gjahr + 1; m === 12 ? (y++, m = 1) : m++) { const f = ctx.fiscal(bukrs, `${y}${pad(m, 2)}01`); if (+f.gjahr === +gjahr && +f.monat === +period) return addDays(m === 12 ? `${y + 1}0101` : `${y}${pad(m + 1, 2)}01`, -1); } }
/* AFAB { bukrs, gjahr, peraf, repeat }: posts for every asset what is planned up to the period and not posted yet. An asset with an unusable cost centre is listed and left out; the next run catches up. */
function AFAB(ctx, p) {
  need(ctx, p, 'bukrs', 'gjahr', 'peraf'); const { db } = ctx, c = company(ctx, p.bukrs), d = db.one('T093D', { BUKRS: p.bukrs, AFABER: area }), last = monthNo(d.AFBLGJ, d.AFBLPE), want = monthNo(p.gjahr, p.peraf), per = pad(p.peraf, 3);
  if (want !== last + (p.repeat ? 0 : 1)) ctx.error('AA', p.repeat ? '686' : '683', p.repeat ? `Repeat run only possible in ${pad(last % 12 + 1, 3)} ${Math.floor(last / 12)}` : `According to posting cycle, you should post period ${pad((last + 1) % 12 + 1, 3)} next`);
  const budat = periodEnd(ctx, p.bukrs, p.gjahr, p.peraf), run = p.repeat ? +d.AFBANZ + 1 : 1, w = { BUKRS: p.bukrs }, k = r => r.ANLN1 + r.ANLN2, by = (t, where, fields) => Map.groupBy(db.select(t, where, { fields }), k); if (!periodOpen(db, p.bukrs, 'A', p.gjahr, pad(p.peraf, 2))) ctx.error('F5', '201', `Posting period ${p.peraf} ${p.gjahr} is not open`);
  const year = { ...w, GJAHR: p.gjahr, AFABE: area }, prop = new Map(db.select('ANEA', year).map(a => [k(a) + a.LNRAN, a])), items = Map.groupBy(db.select('ANEP', year, { order: 'PERAF, LNRAN' }), k), terms1 = new Map(db.select('ANLB', { ...w, AFABE: area, BDATU: '99991231' }).map(b => [k(b), b])), masters = new Map(db.select('ANLA', w, { fields: ['ANLN1', 'ANLN2', 'KTOGR', 'BUKRS', 'ANLKL'] }).map(a => [k(a), a]));
  const places = new Map(db.select('ANLZ', { ...w, BDATU: { op: '>=', v: budat }, ADATU: { op: '<=', v: budat } }, { fields: ['ANLN1', 'ANLN2', 'KOSTL', 'CAUFN'] }).map(z => [k(z), z])), centres = new Map(), acc = new Map(), credit = new Map(), debit = new Map(), rows = [], errors = [], plus = (m, i, v) => m.set(i, r2((m.get(i) || 0) + v));
  const centre = kostl => { if (!centres.has(kostl)) { const x = costCentreOn(db, kostl, budat, p.bukrs), at = areaOf(db, p.bukrs); centres.set(kostl, !x ? `Cost center ${at}/${kostl} does not exist on ${budat}` : x.BKZKP ? `Cost center ${at}/${kostl} locked for primary postings` : x.BUKRS !== p.bukrs ? `Cost center ${kostl} belongs to company code ${x.BUKRS}` : x); } return centres.get(kostl); };
  for (const v of db.select('ANLC', year, { order: 'ANLN1, ANLN2' })) {
    const b = terms1.get(k(v)), cum = schedule(termsOf(b, c.PERIV), p.gjahr, opened(v), (items.get(k(v)) || []).map(n => move(n, prop.get(k(n) + n.LNRAN))))[+p.peraf], due = r2(cum + v.NAFAG); if (!due) continue;
    const a = masters.get(k(v)), z = places.get(k(v)), x = centre(z?.KOSTL); if (typeof x === 'string') { errors.push({ anln1: v.ANLN1, anln2: v.ANLN2, text: x }); continue; }
    if (!acc.has(a.KTOGR)) acc.set(a.KTOGR, accounts(ctx, a)); const t = acc.get(a.KTOGR); plus(credit, t.KTNAFB, due); plus(debit, t.KTNAFG + '|' + z.KOSTL, due); rows.push({ v, a, b, z, x, due });
  }
  const text = `Depreciation ${per}/${p.gjahr}`, side = v => ({ shkzg: v > 0 ? 'S' : 'H', wrbtr: Math.abs(v), sgtxt: text }); let doc = null;
  if (rows.length) {
    const lines = [...[...credit].sort().map(([hkont, v]) => ({ ...side(-v), bschl: v > 0 ? '75' : '70', koart: 'A', hkont })), ...[...debit].sort().map(([i, v]) => { const [hkont, kostl] = i.split('|'); return { ...side(v), bschl: v > 0 ? '40' : '50', hkont, kostl }; })].filter(l => l.wrbtr);
    doc = lines.length ? post(ctx, { bukrs: p.bukrs, blart: c.AFBLRT, bldat: budat, budat, xblnr: `AFB${area}${p.gjahr}${per}${pad(run, 4)}`, awtyp: 'AMDP', glvor: 'RFBU', lines }) : null;
    for (const { v, a, b, z, x, due } of rows) {
      const id = { ...w, ANLN1: v.ANLN1, ANLN2: v.ANLN2 }; db.insert('ANLP', { ...id, GJAHR: p.gjahr, PERAF: per, AFBNR: run, AFABER: area, NAFAP: v.NAFAP, NAFAG: v.NAFAG, NAFAZ: -due, ANSWL: v.ANSWL, KTOGR: a.KTOGR, AFASL: b.AFASL, KOSTL: z.KOSTL, CAUFN: z.CAUFN, PRCTR: x.PRCTR, BELNR: doc?.belnr });
      db.update('ANLC', { ...id, GJAHR: p.gjahr, AFABE: area, ZUJHR: 0, ZUCOD: 0 }, { NAFAG: r2(v.NAFAG - due), AFBLPE: per, AFBANZ: run });
    }
  }
  db.update('T093D', { BUKRS: p.bukrs, AFABER: area }, { AFBLGJ: p.gjahr, AFBLPE: per, AFBANZ: run, STATUS: errors.length ? 2 : 0, CPUDT: ctx.date, CPUTM: ctx.time }); return { ...doc, assets: rows.length, errors };
}
// AJRW { bukrs, gjahr }: opens the new year. Every asset that is still there gets its value record.
function AJRW(ctx, p) {
  need(ctx, p, 'bukrs', 'gjahr'); const { db } = ctx, c = company(ctx, p.bukrs), old = +p.gjahr - 1; if (+p.gjahr !== +c.LGJAHR + 1) ctx.error('AA', '704', 'The target fiscal year is not the next fiscal year'); const start = addDays(periodEnd(ctx, p.bukrs, old, 12), 1); if (ctx.date < addDays(start, -31)) ctx.error('AA', '701', `Parameter 'New fiscal year' entered incorrectly`); let n = 0;
  const a = new Map(db.select('ANLA', { BUKRS: p.bukrs }, { fields: ['ANLN1', 'ANLN2', 'DEAKT'] }).map(x => [x.ANLN1 + x.ANLN2, x.DEAKT])), terms1 = new Map(db.select('ANLB', { BUKRS: p.bukrs, BDATU: '99991231' }).map(b => [b.ANLN1 + b.ANLN2 + b.AFABE, b]));
  for (const v of db.select('ANLC', { BUKRS: p.bukrs, GJAHR: old }, { order: 'ANLN1, ANLN2, AFABE' })) {
    const gone = a.get(v.ANLN1 + v.ANLN2); if (gone !== BLANK && gone < start) continue; const from = carry(v), t = termsOf(terms1.get(v.ANLN1 + v.ANLN2 + v.AFABE), c.PERIV), x = t.s === Infinity ? 0 : Math.max(0, monthNo(p.gjahr, 1) - t.s);
    db.insert('ANLC', { BUKRS: p.bukrs, ANLN1: v.ANLN1, ANLN2: v.ANLN2, GJAHR: p.gjahr, AFABE: v.AFABE, ...from, NAFAP: -schedule(t, p.gjahr, opened(from))[12], NDABJ: Math.floor(x / 12), NDABP: x % 12 }); if (v.AFABE === area) n++;
  }
  db.update('T093C', { BUKRS: p.bukrs }, { LGJAHR: p.gjahr }); return { assets: n };
}
// AJAB { bukrs, gjahr }: closes a year. Only when everything planned has been posted.
function AJAB(ctx, p) {
  need(ctx, p, 'bukrs', 'gjahr'); const { db } = ctx, c = company(ctx, p.bukrs), d = db.one('T093D', { BUKRS: p.bukrs, AFABER: area }), closed = +db.one('T093B', { BUKRS: p.bukrs, AFABE: area }).ABGJA; if (+p.gjahr !== closed + 1) ctx.error('AU', +p.gjahr <= closed ? '067' : '119', +p.gjahr <= closed ? `No year-end close is necessary for company code ${p.bukrs}` : `Fiscal year ${closed + 1} is still open in company code ${p.bukrs}`); if (+c.LGJAHR <= +p.gjahr) ctx.error('00', '398', 'Carry out the fiscal year change first'); if (monthNo(d.AFBLGJ, d.AFBLPE) < monthNo(p.gjahr, 12)) ctx.error('AU', '075', 'Asset balance sheet values not completely posted');
  const open = db.select('ANLC', { BUKRS: p.bukrs, GJAHR: p.gjahr, AFABE: area }, { fields: ['ANLN1', 'ANLN2', 'NAFAP', 'NAFAG'] }).filter(v => r2(v.NAFAP - v.NAFAG)); if (open.length) ctx.error('AU', '070', `Asset ${open[0].ANLN1}-${open[0].ANLN2} in company code ${open[0].ANLN2} (depreciation incomplete)`);
  db.update('T093B', { BUKRS: p.bukrs }, { ABGJA: p.gjahr }); return { closed: p.gjahr };
}
export const values = VALUES;
export default { AS01, AS11: AS01, AS02, AS91, OASV, 'F-90': F90, ABZON, ABAVN, ABAON, 'F-92': F92, ABUMN, AIAB, AIBU, AB08, AFAB, AJRW, AJAB };
