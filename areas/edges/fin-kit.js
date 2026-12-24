// Small helpers for the hard cases of rows 03 and 05: transactions that must work, months, partners abroad, posting periods, exchange rates.
import { addDays, daysBetween, fiscal, pad, weekday } from '../../core/util.js';
import { put } from '../kit.js';
import { factor } from '../../modules/fi-post.js';
import { clock, who, work } from './own.js';

export const acc = n => pad(n, 10), GD = d => String(99999999 - +d), per = d => { const f = fiscal(d); return f.gjahr + pad(+f.monat, 3); };
export const lastDay = d => addDays(addDays(d.slice(0, 6) + '28', 4).slice(0, 6) + '01', -1), months = (from, to) => { const l = []; for (let d = from.slice(0, 6) + '01'; d <= to; d = addDays(lastDay(d), 1)) l.push(d); return l; };
// Runs a transaction that has to work. A refusal is remembered, and verify() of the row fails. A test build without the area that brings the transaction leaves the step out.
export function must(h, e, tcode, user, p) { if (!h.sys.handlers[tcode]) return null; const x = h.run(e, tcode, user, p); if (!x.ok) (h.sys.edges.bad ??= []).push(`${tcode} ${e.date} ${user}: ${x.message}`); return x.ok ? x.result : null; }
// Some colleagues do more than others. Drawn from our own random stream, so the rest of the history stays as it is.
export const mostly = (r, list) => r.weighted(list.map((u, i) => [u, 1 / (i + 1.4)]));
// Plans work inside the two years only
export const at = (h, d, t, fn) => { if (d >= h.c.start && d <= h.last) h.q.push(d, t, fn); };
export const day = (h, d) => work(h, d);
// The next working day that isn't a Saturday
export const weekDay = (h, d) => { while (h.off(d) || weekday(d) === 6) d = addDays(d, 1); return d; };

// A supplier abroad (FK01). x: { name, land, ort, plz, street, tel, waers, zterm, bukrs, bankl, digits }
export function supplier(h, r, date, x, then) {
  const v = { ...x }, d = work(h, date), t = clock(r, 10, 12);
  h.q.push(d, t, e => {
    const { db } = h.sys, master = h.U.masterData[0], up = (s, n) => s.toUpperCase().slice(0, n).trim();
    const lfa1 = { ANRED: 'Company', NAME1: x.name, ORT01: x.ort, PSTLZ: x.plz, STRAS: x.street, LAND1: x.land, TELF1: x.tel }, made = must(h, e, 'FK01', master, { ktokk: 'ZIMP', lfa1, lfb1: [x.bukrs].flat().map(b => ({ BUKRS: b, AKONT: acc(161000), ZTERM: x.zterm, ZWELS: 'I', ZUAWA: '012', REPRF: 'X', FDGRV: 'A2' })), lfbk: [{ BANKS: x.land, BANKL: x.bankl, BANKN: String(r.int(1, 9)) + pad(r.int(0, 10 ** (x.digits - 1) - 1), x.digits - 1), KOINH: x.name }] }); if (!made) return;
    v.lifnr = made.lifnr; const z = h.sys.staff.ctx('FK01', who(h.sys, master, 'FK01', e.date), e.date, e.time), a = z.number('ADRNR', '01'); z.newAddress(a); z.flushChanges(); db.update('LFA1', { LIFNR: v.lifnr }, { ADRNR: a });
    db.insert('ADRC', { ADDRNUMBER: a, DATE_FROM: '00010101', DATE_TO: '99991231', TITLE: '0003', NAME1: x.name, CITY1: x.ort, POST_CODE1: x.plz, STREET: x.street, COUNTRY: x.land, LANGU: 'E', SORT1: up(x.name.replace(/[^A-Za-z]/g, ''), 10), TEL_NUMBER: x.tel, ADDR_GROUP: 'BP', MC_NAME1: up(x.name, 25), MC_CITY1: up(x.ort, 25), MC_STREET: up(x.street, 25) }); then?.(e, v);
  }); return v;
}

// The rate that counts on a day: the last one entered up to then. ukurs as in TCURR, stored: for amounts as SAP stores them, unit: for one unit of money (BKPF-KURSF)
export function rateOn(db, from, to, date, strictlyBefore) {
  const x = db.select('TCURR', { KURST: 'M', FCURR: from, TCURR: to, GDATU: { op: strictlyBefore ? '>' : '>=', v: GD(date) } }, { order: 'GDATU', limit: 1 })[0]; if (!x) return null; const unit = x.UKURS * (x.TFACT || 1) / (x.FFACT || 1);
  return { day: String(99999999 - +x.GDATU), ukurs: x.UKURS, unit, stored: +(unit / factor(db, from) * factor(db, to)).toFixed(5) };
}
// Opens a period that is closed, does something, and closes it again as it was. second: the periods 13 to 16 instead of the normal ones.
export function reopened(h, e, user, bukrs, from, to, fn, { second = false, minutes = 25 } = {}) {
  const { db } = h.sys, was = db.one('T001B', { RRCTY: '0', BUKRS: db.one('T001', { BUKRS: bukrs }).OPVAR, MKOAR: '+' }), p = (y, m) => y + pad(+m, 3), now = [p(was.FRYE1, was.FRPE1), p(was.TOYE1, was.TOPE1)], old = [p(was.FRYE2, was.FRPE2), p(was.TOYE2, was.TOPE2)];
  if (!must(h, e, 'OB52', user, second ? { bukrs, from: now[0], to: now[1], from2: from, to2: to } : { bukrs, from, to: to > now[1] ? to : now[1] })) return; const ran = fn({ ...e, time: later(e.time, 6) });
  must(h, { ...e, time: later(e.time, minutes) }, 'OB52', user, { bukrs, from: now[0], to: now[1], ...(second && { from2: old[0], to2: old[1] }) }); return ran;
}
export const later = (t, min) => { const n = Math.min(1439, +t.slice(0, 2) * 60 + +t.slice(2, 4) + min); return pad(Math.floor(n / 60), 2) + pad(n % 60, 2) + t.slice(4); };
// The answer key: an answer, or a look-alike that is fine
export const truth = (sys, kind, sub, expected) => ({ yes: (key, objects, fact, note) => sys.truth.push({ kind, sub, key, objects, fact, expected, note }), no: (key, objects, fact, note) => sys.truth.push({ kind: kind + '_DECOY', sub, key, objects, fact, expected: 'no finding', note }) });
export const bank = (sys, ...rows) => put(sys, 'BNKA', ...rows.map(([BANKS, BANKL, BANKA, ORT01, SWIFT]) => ({ BANKS, BANKL, ERDAT: '20241105', ERNAM: 'BATCHUSER', BANKA, ORT01, SWIFT, BNKLZ: BANKL })));

// ---------- Company codes of their own ----------
// A new company code: every setting of company 2000 is copied, as SAP's own copy function (EC01) does. x: { bukrs, name, town, plz, street, regio, bank, bankn, period: first open period, werks, plant }
export function copyCompany(sys, x) {
  const { db } = sys, from = '2000', { bukrs, by, on } = x, up = (s, n) => s.toUpperCase().slice(0, n).trim(), old = db.one('T012', { BUKRS: from }).HBKID, id = `${x.bank.slice(0, 4)}1`, house = v => v === old ? id : v, copy = (t, f = 'BUKRS', set = () => ({})) => { for (const r of db.select(t, { [f]: from })) put(sys, t, { ...r, [f]: bukrs, ...set(r) }); };
  const adr = pad(+db.one('NRIV', { OBJECT: 'ADRNR', NRRANGENR: '01' }).NRLEVEL + 1, 10); db.update('NRIV', { OBJECT: 'ADRNR', NRRANGENR: '01' }, { NRLEVEL: pad(+adr, 20) });
  db.insert('ADRC', { ADDRNUMBER: adr, DATE_FROM: '00010101', DATE_TO: '99991231', NAME1: x.name, CITY1: x.town, POST_CODE1: x.plz, STREET: x.street, COUNTRY: 'IN', REGION: x.regio, LANGU: 'E', SORT1: up(x.name, 20), ADDR_GROUP: 'CA01', MC_NAME1: up(x.name, 25), MC_CITY1: up(x.town, 25), TIME_ZONE: 'INDIA' });
  put(sys, 'T001', { ...db.one('T001', { BUKRS: from }), BUKRS: bukrs, BUTXT: x.name.slice(0, 25), ORT01: x.town, OPVAR: bukrs, RCOMP: 'C' + bukrs, ADRNR: adr, XNEGP: x.negative ? 'X' : '' }); put(sys, 'T880', { RCOMP: 'C' + bukrs }); put(sys, 'TKA02', { BUKRS: bukrs, KOKRS: '1000' });
  copy('T001B', 'BUKRS', () => ({ FRYE1: x.period[0].slice(0, 4), FRPE1: x.period[0].slice(4), TOYE1: x.period[1].slice(0, 4), TOPE1: x.period[1].slice(4), FRYE2: '0000', FRPE2: '000', TOYE2: '0000', TOPE2: '000' }));
  for (const t of ['T001CM', 'T043T', 'T043G', 'T043S', 'T001D', 'T001Q', 'J_1IEWT_CUST', 'J_1IEWT_CERT', 'T169G', 'T169P', 'T169V', 'T169K', 'T053R', 'T053S', 'T047']) copy(t);
  copy('SKB1', 'BUKRS', r => ({ HBKID: house(r.HBKID), ERDAT: on, ERNAM: by })); bank(sys, ['IN', x.bank, x.bankName, x.town]); copy('T012', 'BUKRS', () => ({ HBKID: id, BANKL: x.bank, NAME1: x.town })); copy('T012K', 'BUKRS', () => ({ HBKID: id, BANKN: x.bankn })); copy('T012T', 'BUKRS', () => ({ HBKID: id }));
  copy('T042', 'BUKRS', () => ({ ZBUKR: bukrs, ABSBU: bukrs })); copy('T042B', 'ZBUKR'); copy('T042E', 'ZBUKR'); copy('T042I', 'ZBUKR', r => ({ HBKID: house(r.HBKID) }));
  for (const n of db.select('NRIV', { OBJECT: 'RF_BELEG', SUBOBJECT: from })) put(sys, 'NRIV', { ...n, SUBOBJECT: bukrs, NRLEVEL: pad(0, 20) });
  // One plant and sales organisation, so that tax and addresses have a place
  const pa = db.one('T001W', { WERKS: '2010' }); put(sys, 'T001W', { ...pa, WERKS: x.werks, NAME1: x.plant, ORT01: x.town, BWKEY: x.werks, VKORG: bukrs, REGIO: x.regio, ADRNR: adr, KUNNR: '' }); put(sys, 'T001K', { ...db.one('T001K', { BWKEY: '2010' }), BWKEY: x.werks, BUKRS: bukrs });
  put(sys, 'TVKO', { ...db.one('TVKO', { VKORG: from }), VKORG: bukrs, BUKRS: bukrs, ADRNR: adr, VKOAU: bukrs, KUNNR: '' }); for (const b of db.select('J_1BBRANCH', { BUKRS: from })) put(sys, 'J_1BBRANCH', { ...b, BUKRS: bukrs, NAME: `${x.town}, Maharashtra`, ADRNR: adr, STCD1: x.gstin, GSTIN: x.gstin });
  for (const g of db.select('T882G', { RBUKRS: from, RLDNR: '0L' })) put(sys, 'T882G', { ...g, RBUKRS: bukrs, OPVAR: bukrs });
  profitCentre(sys, { prctr: 'PC' + bukrs, text: x.name, segment: x.segment, head: x.head, from: x.from, by, on }); return { hbkid: id };
}
export function profitCentre(sys, { prctr, text, segment, head, from, by, on }) {
  put(sys, 'CEPC', { PRCTR: prctr, DATBI: '99991231', KOKRS: '1000', DATAB: from, ERSDA: on, USNAM: by, VERAK: (head || '').slice(0, 20), WAERS: 'INR', KHINR: 'PCSTD', LAND1: 'IN', SPRAS: 'E', SEGMENT: segment }); put(sys, 'CEPCT', { SPRAS: 'E', PRCTR: prctr, DATBI: '99991231', KOKRS: '1000', KTEXT: text.slice(0, 20).trim(), LTEXT: text.slice(0, 40), MCTXT: text.toUpperCase().slice(0, 20).trim() });
}
export function costCentre(sys, { kostl, text, bukrs, kosar, werks = '', prctr, head, khinr, from, by, on, more = {} }) {
  const k = acc(kostl); put(sys, 'CSKS', { KOKRS: '1000', KOSTL: k, DATBI: '99991231', DATAB: from, ERSDA: on, USNAM: by, BUKRS: bukrs, KOSAR: kosar, VERAK: head.slice(0, 20), WAERS: 'INR', LAND1: 'IN', SPRAS: 'E', KHINR: khinr, OBJNR: 'KS1000' + k, PRCTR: prctr, WERKS: werks, ...more });
  put(sys, 'CSKT', { SPRAS: 'E', KOKRS: '1000', KOSTL: k, DATBI: '99991231', KTEXT: text.slice(0, 20).trim(), LTEXT: text.slice(0, 40), MCTXT: text.toUpperCase().slice(0, 20).trim() }); return k;
}
/* A supplier or customer (D) as FK01 and FD01 write it. Before the two years the number of the change document fits the date.
   x: { D, nr, group, name, town: a row of TOWNS, bukrs, akont, zterm, altkn, date, time, user, vbund, gstin, street, tel, plz, bankl, bankn } */
export function partner(sys, c, x) {
  const { db } = sys, { D, nr } = x, [T, f, cls, tcode] = D ? ['KNA1', 'KUNNR', 'DEBI', 'FD01'] : ['LFA1', 'LIFNR', 'KRED', 'FK01'], ctx = sys.staff.ctx(tcode, x.user, x.date, x.time), adr = ctx.number('ADRNR', '01'), up = (s, n) => s.toUpperCase().slice(0, n).trim(), sort = up(x.name.replace(/[^A-Za-z]/g, ''), 10), [city, regio] = x.town, E = { ERDAT: x.date, ERNAM: x.user };
  db.insert(T, { [f]: nr, [D ? 'KTOKD' : 'KTOKK']: x.group, ANRED: 'Company', LAND1: 'IN', NAME1: x.name, ORT01: city, PSTLZ: x.plz, REGIO: regio, STRAS: x.street, TELF1: x.tel, SORTL: sort, MCOD1: up(x.name, 25), MCOD3: up(city, 25), SPRAS: 'E', ADRNR: adr, STCD3: x.gstin, STKZU: 'X', VBUND: x.vbund || '', ...E });
  db.insert('ADRC', { ADDRNUMBER: adr, DATE_FROM: '00010101', DATE_TO: '99991231', TITLE: '0003', NAME1: x.name, CITY1: city, POST_CODE1: x.plz, STREET: x.street, COUNTRY: 'IN', REGION: regio, LANGU: 'E', SORT1: sort, TEL_NUMBER: x.tel, ADDR_GROUP: 'BP', MC_NAME1: up(x.name, 25), MC_CITY1: up(city, 25), MC_STREET: up(x.street, 25), TIME_ZONE: 'INDIA' });
  if (D) { db.insert('KNB1', { KUNNR: nr, BUKRS: x.bukrs, AKONT: acc(x.akont || 140000), ZTERM: x.zterm, ZUAWA: '001', BUSAB: '01', XZVER: 'X', FDGRV: 'E1', ALTKN: x.altkn || '', ZWELS: 'T', ...E }); put(sys, 'KNKK', { KUNNR: nr, KKBER: '1000', KLIMK: x.limit || 2500000, CTLPC: '100', KNKLI: nr, GRUPP: '0001', SBGRP: '001', ...E }); }
  else { db.insert('LFB1', { LIFNR: nr, BUKRS: x.bukrs, AKONT: acc(160000), ZTERM: x.zterm, ZWELS: 'T', ZUAWA: '012', REPRF: 'X', FDGRV: 'A1', ALTKN: x.altkn || '', ...E }); db.insert('LFBK', { LIFNR: nr, BANKS: 'IN', BANKL: x.bankl, BANKN: x.bankn, BKONT: '11', KOINH: x.name }); }
  if (x.date >= c.start) { ctx.changeDoc(cls, nr, [{ tab: T, key: db.mandt + nr, field: 'KEY', old: '', new: '', ind: 'I' }]); ctx.newAddress(adr); ctx.flushChanges(); return nr; }
  const top = +db.one('NRIV', { OBJECT: 'AENDBELEG', NRRANGENR: '01' }).NRLEVEL; let k = Math.floor((top - 2000) * daysBetween('20140301', x.date) / daysBetween('20140301', c.start)); while (db.count('CDHDR', { CHANGENR: pad(k, 10) })) k++;
  db.insert('CDHDR', { OBJECTCLAS: cls, OBJECTID: nr, CHANGENR: pad(k, 10), USERNAME: x.user, UDATE: x.date, UTIME: x.time, TCODE: tcode, CHANGE_IND: 'I', LANGU: 'E' }); db.insert('CDPOS', { OBJECTCLAS: cls, OBJECTID: nr, CHANGENR: pad(k, 10), TABNAME: T, TABKEY: db.mandt + nr, FNAME: 'KEY', CHNGIND: 'I' }); return nr;
}
/* What input and output GST of a company come to at the end of last month: the lines that settle it, the rest over the bank */
export function gstDue(db, bukrs, until) {
  const bal = new Map(db.query(`SELECT b."HKONT" a,ROUND(SUM(CASE b."SHKZG" WHEN 'S' THEN b."DMBTR" ELSE -b."DMBTR" END),2) v FROM "BSEG" b JOIN "BKPF" k ON k."MANDT"=b."MANDT" AND k."BUKRS"=b."BUKRS" AND k."BELNR"=b."BELNR" AND k."GJAHR"=b."GJAHR" WHERE b."MANDT"=? AND b."BUKRS"=? AND b."HKONT" BETWEEN '0000154010' AND '0000175012' AND k."BUDAT"<=? AND k."BSTAT"='' GROUP BY 1`, db.mandt, bukrs, until).map(x => [x.a, x.v])), items = []; let pay = 0;
  for (const i of [0, 1, 2]) { const input = Math.max(0, bal.get(acc(154010 + i)) || 0), out = Math.max(0, -(bal.get(acc(175010 + i)) || 0)), use = Math.min(input, out); if (out) items.push({ hkont: acc(175010 + i), shkzg: 'S', wrbtr: out }); if (use) items.push({ hkont: acc(154010 + i), shkzg: 'H', wrbtr: use }); pay = +(pay + out - use).toFixed(2); }
  if (pay) items.push({ hkont: acc(113100), shkzg: 'H', wrbtr: pay }); return items;
}
