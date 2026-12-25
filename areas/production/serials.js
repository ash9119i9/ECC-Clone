// Serial numbers of large machines: every piece has its own number (EQUI), a place in stock (EQBS) and a history of documents (SER01 deliveries, SER02 sales orders and contracts, SER03 goods movements, SER05 production orders, each with its list OBJK).
import { addDays, pad } from '../../core/util.js';
import { followers } from '../../modules/mm-inventory.js';
import { range } from '../kit.js';
import { status, isStatus } from '../co.js';
import { nextKey } from '../maintenance/plant.js';

const END = '99991231', IN_STORE = 'I0184', AT_CUSTOMER = 'I0188', AVAILABLE = 'I0099', KIND = { '': '01', X: '02', S: '07' }, WHOLE = n => Number.isInteger(n) && n > 0;
export const PROFILE = 'RP01', BOUGHT = 'RP02', WARRANTY = { IN: ['GAR-IN-18', 18], EX: ['GAR-EX-12', 12] };
const objectOf = equnr => 'IE' + equnr, months = (d, n) => { const m = +d.slice(4, 6) - 1 + n; return addDays(`${+d.slice(0, 4) + Math.floor(m / 12)}${pad(m % 12 + 1, 2)}${+d.slice(6) > 28 ? '28' : d.slice(6)}`, -1); };

export function settings(sys) {
  const put = (t, r) => { const k = Object.fromEntries(sys.db.table(t).keys.filter(k => k !== 'MANDT').map(k => [k, r[k]])); if (!sys.db.count(t, k)) sys.db.insert(t, r); };
  put('T370T', { EQTYP: 'S', REFTP: 'S', NUMKI: '02', ZEIIN: 'X', SDEQT: 'X' }); put('T370U', { SPRAS: 'E', EQTYP: 'S', TYPTX: 'Customer equipment' }); range(sys, 'EQUIP_NR', '02', '000000000020000000', '000000000029999999'); range(sys, 'OBJK_NR', '01', '0000000001', '0999999999');
  for (const [s, bstvp, text, codes] of [[PROFILE, '1', 'Finished machines', 'PPAU 03,PPRL 02,MMSL 04,SDLS 04,SDRE 03,SDAU 02'], [BOUGHT, '', 'Bought drives', 'MMSL 04,PPAU 02,SDLS 02,SDAU 02']]) {
    put('T377P', { SERAIL: s, SEREX: 'X', EQTYP: 'S', BSTVP: bstvp }); put('T377P_T', { SPRAS: 'E', SERAIL: s, SERAILTXT: text }); for (const x of codes.split(',')) { const [BELEG, SERPFLICHT] = x.split(' '); put('T377', { SERAIL: s, BELEG, SERPFLICHT, EQUIPFL: '01' }); }
  }
  for (const [ISTAT, TXT04, TXT30] of [[AVAILABLE, 'AVLB', 'Available'], [IN_STORE, 'ESTO', 'In the warehouse'], [AT_CUSTOMER, 'ECUS', 'At customer site']]) { put('TJ02', { ISTAT }); put('TJ02T', { ISTAT, SPRAS: 'E', TXT04, TXT30 }); }
}
// Which materials: the two largest sizes of the range, everything that is configured, and the drives that are bought for it. Two master warranties for the customers.
export function assign(sys) {
  const { db } = sys, P = sys.master.production; if (!P?.products) return; const on = (matnr, s) => db.update('MARC', { MATNR: matnr }, { SERNP: s });
  for (const p of P.products) if (p.m?.step >= 6 && p.x) on(p.x.matnr, PROFILE); for (const k of P.configurable || []) { on(k.x.matnr, PROFILE); for (const x of [...k.kits.ex, ...k.kits.vsd]) on(x.matnr, BOUGHT); } for (const v of P.variants || []) on(v.x.matnr, PROFILE);
  for (const [nr, n] of Object.values(WARRANTY)) db.insert('BGMK', { MGANR: nr, GAART: 'O', DATAB: '20180401', DATBI: END, ERDAT: '20180322', ERZEI: '111500', ERNAM: sys.users?.masterData?.[0] || sys.users?.batch, LANGE: 'E', EXGAR: `${n} months` });
}

const cache = new WeakMap();
// The serial number profile of a material in a plant, or nothing
export function profile(db, matnr, werks) { if (!cache.has(db)) cache.set(db, new Map(db.query(`SELECT "MATNR"||"WERKS" k,"SERNP" s FROM "MARC" WHERE "MANDT"='800' AND "SERNP"<>''`).map(x => [x.k, x.s]))); return cache.get(db).get(matnr + werks); }
const text = (ctx, equnr, on, off) => { const objnr = objectOf(equnr); if (!ctx.db.count('JSTO', { OBJNR: objnr })) ctx.db.insert('JSTO', { OBJNR: objnr, OBTYP: 'IEQ', CHGKZ: 'X' }); status(ctx, objnr, on, off); };

// A new serial number. Our own pieces carry year and running number, bought ones the number of the vendor.
function create(ctx, s, own) {
  const { db } = ctx, equnr = ctx.number('EQUIP_NR', '02', { len: 18 }), n = equnr.slice(-6), sernr = own ? `${s.BUDAT_MKPF.slice(2, 6)}-${n}` : `M${(+n * 7919 + 31337) % 900000 + 100000}-${n.slice(-3)}`, iloan = nextKey(db, 'ILOA', 'ILOAN', 12), day = s.BUDAT_MKPF;
  db.insert('EQUI', { EQUNR: equnr, ERDAT: ctx.date, ERNAM: ctx.user, EQASP: 'E', EQTYP: 'S', OBJNR: objectOf(equnr), MATNR: s.MATNR, SERNR: sernr, HERLD: 'IN', BAUJJ: day.slice(0, 4), BAUMM: day.slice(4, 6), ...(!own && { SERGE: sernr }), S_SERIAL: 'X', S_EQBS: 'X' });
  db.insert('ILOA', { ILOAN: iloan, SWERK: s.WERKS, KOKRS: '1000', BUKRS: s.BUKRS, OWNER: '1' }); db.insert('EQUZ', { EQUNR: equnr, DATBI: END, EQLFN: '001', EQUZN: '001', ERDAT: ctx.date, ERNAM: ctx.user, DATAB: day, IWERK: s.WERKS, ILOAN: iloan }); text(ctx, equnr, [AVAILABLE]); return { equnr, sernr };
}
const place = s => ({ LBBSA: KIND[s.INSMK] || '01', B_WERK: s.WERKS, B_LAGER: s.LGORT, B_CHARGE: s.CHARG || '', SOBKZ: s.SOBKZ || '', KDAUF: s.SOBKZ === 'E' ? s.MAT_KDAUF : '', KDPOS: s.SOBKZ === 'E' ? s.MAT_KDPOS : '000000', PS_PSP_PNR: s.SOBKZ === 'Q' ? s.MAT_PSPNR : '00000000', LIFNR: 'KO'.includes(s.SOBKZ || '-') ? s.LIFNR : '' });
const PICK = 'SELECT q."EQUNR" equnr, q."SERNR" sernr FROM "EQUI" q', FREE = 'NOT EXISTS (SELECT 1 FROM "EQBS" b WHERE b."MANDT"=q."MANDT" AND b."EQUNR"=q."EQUNR")';
const listed = (db, table, where, ...a) => db.query(`SELECT o."EQUNR" equnr, o."SERNR" sernr FROM "${table}" h CROSS JOIN "OBJK" o ON o."MANDT"=h."MANDT" AND o."OBKNR"=h."OBKNR" WHERE h."MANDT"='800' AND ${where} ORDER BY o."OBKNR" DESC, o."OBZAE"`, ...a);
const inStock = (db, equnr) => db.count('EQBS', { EQUNR: equnr }) > 0;

// One document header with its list of serial numbers
function record(ctx, table, head, list) {
  const { db } = ctx; let old = table === 'SER05' && db.one('SER05', { PPAUFNR: head.PPAUFNR, PPPOSNR: head.PPPOSNR }), nr = old?.OBKNR, from = old ? db.count('OBJK', { OBKNR: nr }) : 0; if (!list.length) return;
  if (old) db.update('SER05', { OBKNR: nr }, { ANZSN: old.ANZSN + list.length }); else { nr = Number(ctx.number('OBJK_NR', '01')); db.insert('SER00', { OBKNR: nr }); db.insert(table, { OBKNR: nr, ANZSN: list.length, ...head }); }
  list.forEach((x, i) => db.insert('OBJK', { OBKNR: nr, OBZAE: from + i + 1, EQUNR: x.equnr, SERNR: x.sernr, MATNR: x.matnr, DATUM: ctx.date, TASER: table }));
}
/* Serial numbers on a sales order or a maintenance contract: { vbeln, posnr, equnr: [] }. Only what stands at that customer. */
export function onOrder(ctx, k, posnr, equnrs) {
  const { db } = ctx, list = equnrs.map(e => { const q = db.select('EQUI', { EQUNR: e }, { fields: ['EQUNR', 'SERNR', 'MATNR', 'KUNDE'], limit: 1 })[0]; if (!q || q.KUNDE !== k.KUNNR) ctx.error('IO', '231', `Stock data of serial number ${q?.SERNR || e} not suitable for movement`); return { equnr: e, sernr: q.SERNR, matnr: q.MATNR }; });
  record(ctx, 'SER02', { SDAUFNR: k.VBELN, POSNR: posnr, DATUM: ctx.date, KUNDE: k.KUNNR, VORGANG: 'SDAU', VBTYP: k.VBTYP, SD_AUART: k.AUART, VKORG: k.VKORG, VTWEG: k.VTWEG, SPART: k.SPART }, list);
}
export const atCustomer = (db, kunnr, limit = 50) => db.query(`${PICK} WHERE q."MANDT"='800' AND q."KUNDE"=? AND ${FREE} ORDER BY q."AULDT" DESC, 1 LIMIT ?`, kunnr, limit);

/* IQ01 { matnr, werks, kunnr, date, menge }: machines that a customer has got before this system knew serial numbers */
export function IQ01(ctx, p) {
  const { db } = ctx, werks = p.werks || '1010', own = profile(db, p.matnr, werks) || ctx.error('IO', '217', `Serial number profile of material ${p.matnr} does not allow serial numbers`); const list = Array.from({ length: p.menge || 1 }, () => create(ctx, { MATNR: p.matnr, WERKS: werks, BUKRS: '1000', BUDAT_MKPF: p.date }, own === PROFILE));
  if (p.kunnr) handOver(ctx, { KUNNR: p.kunnr }, list, p.date); return { equnr: list.map(x => x.equnr) };
}

// What came back is one of the pieces that the customer got with the delivery the return refers to
function returned(db, s) {
  const o = db.query(`SELECT p."VGBEL" b, p."VGPOS" i FROM "LIPS" l JOIN "VBAP" p ON p."MANDT"=l."MANDT" AND p."VBELN"=l."VGBEL" AND p."POSNR"=l."VGPOS" WHERE l."MANDT"='800' AND l."VBELN"=? AND l."POSNR"=?`, s.VBELN_IM, s.VBELP_IM)[0], f = o && db.query(`SELECT "VGBEL" v, "VGPOS" p FROM "VBRP" WHERE "MANDT"='800' AND "VBELN"=? AND "POSNR"=?`, o.b, o.i)[0];
  return [...(f ? listed(db, 'SER01', 'h."LIEF_NR"=? AND h."POSNR"=?', f.v, f.p) : []), ...db.query(`${PICK} WHERE q."MANDT"='800' AND q."MATNR"=? AND q."KUNDE"=? AND ${FREE} ORDER BY q."AULDT" DESC, 1`, s.MATNR, s.KUNNR)];
}
function candidates(ctx, s) {
  const { db } = ctx; if (+s.SMBLN) return listed(db, 'SER03', 'h."MBLNR"=? AND h."MJAHR"=? AND h."ZEILE"=?', s.SMBLN, s.SJAHR, s.SMBLP);
  if (s.VBELN_IM) return ['651', '653'].includes(s.BWART) ? returned(db, s) : [];
  if (s.EBELN) { // from another plant, or from the factory to the company that exports
    const sent = db.query(`SELECT o."EQUNR" equnr, o."SERNR" sernr FROM "EKBE" e CROSS JOIN "MSEG" m ON m."MANDT"=e."MANDT" AND m."MBLNR"=e."BELNR" AND m."MJAHR"=e."GJAHR" AND m."ZEILE"=e."BUZEI" AND m."SHKZG"='H' CROSS JOIN "SER03" h ON h."MANDT"=m."MANDT" AND h."MBLNR"=m."MBLNR" AND h."MJAHR"=m."MJAHR" AND h."ZEILE"=m."ZEILE" CROSS JOIN "OBJK" o ON o."MANDT"=h."MANDT" AND o."OBKNR"=h."OBKNR" WHERE e."MANDT"='800' AND e."EBELN"=? AND e."EBELP"=? AND e."VGABE" IN ('1','6') ORDER BY 1`, s.EBELN, s.EBELP); if (sent.length) return sent;
    const buyer = db.one('T001W', { WERKS: s.WERKS })?.KUNNR; return buyer ? db.query(`${PICK} WHERE q."MANDT"='800' AND q."MATNR"=? AND q."KUNDE"=? AND ${FREE} ORDER BY q."AULDT", 1`, s.MATNR, buyer) : [];
  }
  if (s.AUFNR && s.KZBEW !== 'F') return db.query(`SELECT o."EQUNR" equnr, o."SERNR" sernr FROM "MSEG" m JOIN "SER03" h ON h."MANDT"=m."MANDT" AND h."MBLNR"=m."MBLNR" AND h."MJAHR"=m."MJAHR" AND h."ZEILE"=m."ZEILE" JOIN "OBJK" o ON o."MANDT"=h."MANDT" AND o."OBKNR"=h."OBKNR" WHERE m."MANDT"='800' AND m."AUFNR"=? AND m."MATNR"=? AND m."SHKZG"='H' ORDER BY 1`, s.AUFNR, s.MATNR);
  if (s.BWART === '701') return db.query(`${PICK} WHERE q."MANDT"='800' AND q."MATNR"=? AND q."KUNDE"='' AND ${FREE} ORDER BY 1`, s.MATNR); return [];
}
function into(ctx, s, held) {
  const { db } = ctx, out = [], used = new Set(), own = profile(db, s.MATNR, s.WERKS) === PROFILE, take = x => { if (out.length < s.MENGE && !used.has(x.equnr) && !inStock(db, x.equnr)) { used.add(x.equnr); out.push(x); } };
  while (held.length && out.length < s.MENGE) take(held.shift()); if (out.length < s.MENGE) candidates(ctx, s).forEach(take); while (out.length < s.MENGE) out.push(create(ctx, s, own));
  for (const x of out) { db.insert('EQBS', { EQUNR: x.equnr, ...place(s) }); db.update('EQUI', { EQUNR: x.equnr }, { WERK: s.WERKS, LAGER: s.LGORT, KUNDE: '' }); text(ctx, x.equnr, [IN_STORE], isStatus(db, objectOf(x.equnr), AT_CUSTOMER) ? [AT_CUSTOMER] : []); } return out;
}
function outOf(ctx, s) {
  const { db } = ctx, p = place(s), keys = Object.keys(p), back = +s.SMBLN ? listed(db, 'SER03', 'h."MBLNR"=? AND h."MJAHR"=? AND h."ZEILE"=?', s.SMBLN, s.SJAHR, s.SMBLP).map(x => x.equnr) : [];
  let here = db.query(`${PICK} CROSS JOIN "EQBS" b ON b."MANDT"=q."MANDT" AND b."EQUNR"=q."EQUNR" WHERE q."MANDT"='800' AND q."MATNR"=? AND ${keys.map(k => `b."${k}"=?`).join(' AND ')} ORDER BY +q."KUNDE", 1`, s.MATNR, ...keys.map(k => p[k] || (k === 'KDPOS' ? '000000' : k === 'PS_PSP_PNR' ? '00000000' : '')));
  if (back.length) here = [...here.filter(x => back.includes(x.equnr)), ...here.filter(x => !back.includes(x.equnr))]; const out = here.slice(0, s.MENGE); while (out.length < s.MENGE) out.push(create(ctx, s, profile(db, s.MATNR, s.WERKS) === PROFILE)); // stock that never got a number gets one now
  for (const x of out) { db.delete('EQBS', { EQUNR: x.equnr }); if (isStatus(db, objectOf(x.equnr), IN_STORE)) text(ctx, x.equnr, [], [IN_STORE]); } return out;
}
// The piece is with the customer now, and the warranty begins
function handOver(ctx, s, list, date) {
  const { db } = ctx, land = db.select('KNA1', { KUNNR: s.KUNNR }, { fields: ['LAND1'], limit: 1 })[0]?.LAND1, [nr, n] = WARRANTY[land === 'IN' ? 'IN' : 'EX'], end = months(date, n);
  for (const x of list) { db.update('EQUI', { EQUNR: x.equnr }, { KUNDE: s.KUNNR, AULDT: date, WERK: '', LAGER: '', GWLDT: date, GWLEN: end, MGANR: nr }); text(ctx, x.equnr, [AT_CUSTOMER]); const k = { J_OBJNR: objectOf(x.equnr), GAART: 'O' }; if (db.count('BGMKOBJ', k)) db.update('BGMKOBJ', k, { MGANR: nr, GWLDT: date, GWLEN: end }); else db.insert('BGMKOBJ', { ...k, MGANR: nr, GWLDT: date, GWLEN: end, ERDAT: ctx.date, ERZEI: ctx.time }); }
}
followers.push((ctx, doc) => {
  const { db } = ctx, segs = doc.segs.filter(s => s.LGORT && WHOLE(s.MENGE) && !'WV'.includes(s.SOBKZ || '-') && profile(db, s.MATNR, s.WERKS)); if (!segs.length) return;
  const held = new Map(), pool = m => { if (!held.has(m)) held.set(m, []); return held.get(m); };
  for (const s of [...segs.filter(s => s.SHKZG === 'H'), ...segs.filter(s => s.SHKZG === 'S')]) {
    const out = s.SHKZG === 'H', list = (out ? outOf(ctx, s) : into(ctx, s, pool(s.MATNR))).map(x => Object.assign(x, { matnr: s.MATNR })); if (out && segs.some(x => x.SHKZG === 'S' && x.MATNR === s.MATNR)) pool(s.MATNR).push(...list); let shown = list;
    record(ctx, 'SER03', { MBLNR: s.MBLNR, MJAHR: s.MJAHR, ZEILE: s.ZEILE, BLART: doc.vgart === 'WL' ? 'WL' : 'WA', BWART: s.BWART, SHKZG: s.SHKZG, DATUM: doc.budat, UZEIT: ctx.time, VORGANG: 'MMSL', LIEFERANT: s.LIFNR, KUNDE: s.KUNNR, WERK: s.WERKS, LAGERORT: s.LGORT, CHARGE: s.CHARG }, list);
    if (s.VBELN_IM) {
      const o = db.select('LIKP', { VBELN: s.VBELN_IM }, { fields: ['VKORG', 'KUNNR', 'KUNAG', 'VBTYP'], limit: 1 })[0], k = { LIEF_NR: s.VBELN_IM, POSNR: s.VBELP_IM }, was = db.one('SER01', k); if (was) { db.delete('OBJK', { OBKNR: was.OBKNR }); for (const t of ['SER01', 'SER00']) db.delete(t, { OBKNR: was.OBKNR }); }
      if (ctx.misread && out) { const other = outRest(ctx, s, list); if (other) shown = [{ ...other, matnr: s.MATNR }, ...list.slice(1)]; }
      if (!+s.SMBLN) { record(ctx, 'SER01', { ...k, DATUM: doc.budat, UZEIT: ctx.time, KUNDE: s.KUNNR || o?.KUNNR, VORGANG: out ? 'SDLS' : 'SDRE', VBTYP: o?.VBTYP, BWART: s.BWART, VKORG: o?.VKORG }, shown); db.update('LIPS', { VBELN: s.VBELN_IM, POSNR: s.VBELP_IM }, { ANZSN: shown.length }); if (out) handOver(ctx, { ...s, KUNNR: s.KUNNR || o?.KUNNR }, shown, doc.budat); }
    }
    if (s.KZBEW === 'F' && !out && !+s.SMBLN) record(ctx, 'SER05', { PPAUFNR: s.AUFNR, PPPOSNR: '0001', DATUM: ctx.date, UZEIT: ctx.time, VORGANG: 'PPAU', PPAUTYP: '10', PPAUFART: db.select('AUFK', { AUFNR: s.AUFNR }, { fields: ['AUART'], limit: 1 })[0]?.AUART, PPWERK: s.WERKS }, list);
  }
});
// The next piece on the same shelf: its number was read instead of the one that left
const outRest = (ctx, s, list) => ctx.db.query(`${PICK} JOIN "EQBS" b ON b."MANDT"=q."MANDT" AND b."EQUNR"=q."EQUNR" WHERE q."MANDT"='800' AND q."MATNR"=? AND q."KUNDE"='' AND b."B_WERK"=? AND b."B_LAGER"=? AND b."LBBSA"='01' AND b."SOBKZ"='' ORDER BY 1 LIMIT 1`, s.MATNR, s.WERKS, s.LGORT)[0];
