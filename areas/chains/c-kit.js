// Small helpers for the topics 31 to 39: people who stay, steps that one certain person does, firms with an address and an account of our choice. Not a topic (index.js takes files that begin with two digits).
import { addDays, pad, r2, weekday } from '../../core/util.js';
import { canAct } from '../approvals/org.js';
import { partner } from '../edges/fin-kit.js';
import { clock, plus, who, work } from '../edges/own.js';
import { TOWNS, gstin, next } from '../edges/trade.js';
import { creator } from '../sales/late.js';

export { addDays, clock, pad, plus, r2, work, TOWNS };
export const END = '99991231', dmy = d => `${d.slice(6)}.${d.slice(4, 6)}.${d.slice(0, 4)}`;
export const digits = s => String(s || '').replace(/\D/g, '');
// A working day that isn't a Saturday
export const weekDay = (h, d) => { while (h.off(d) || weekday(d) === 6) d = addDays(d, 1); return d; };
export const monthEnd = d => { const n = addDays(d.slice(0, 6) + '28', 4); return addDays(n.slice(0, 6) + '01', -1); };
// Something that had to work and didn't. verify() of the topic shows it.
export const bad = (sys, text) => (sys.chains.bad ??= []).push(text);
export const nothingBad = nr => (sys, c, assert) => assert.deepEqual((sys.chains.bad || []).filter(x => x.startsWith(nr)), [], `steps of topic ${nr} that were refused`);

// People of a list who keep their job the whole two years and may use these transactions
export function stays(h, list, ...tcodes) { const { sys } = h, moves = new Set((sys.staff?.plan || []).flatMap(p => [p.leaver.id, p.joiner.id, p.mover?.id])); return [...new Set(list)].filter(u => u && !moves.has(u) && tcodes.every(t => sys.allowed(u, t))); }
// People on whom a story of many months hangs: the personnel office doesn't draw them for half a year of maternity leave, nor for those who leave while somebody else goes on with their password (areas/maintenance/people-history.js). Days off and illness stay as they are
export const settled = (h, ...users) => { for (const p of h.sys.master.hr?.staff || []) if (p.user && users.includes(p.user)) p.mother = p.userGone = true; };
// Everybody who has this job for a while: [{ u, from, to }]. Who leaves or moves has it until that day, and the successor from then on. The list can be a part of them, such as one store
export function tenure(h, job, list, ...tcodes) {
  const { sys, c, last } = h, plan = sys.staff?.plan || [], out = new Map(list.map(u => [u, { u, from: c.start, to: last }]));
  for (const p of plan) { const gives = (id, d) => { const x = out.get(id); if (x) x.to = addDays(d, -10); return x; }, takes = (id, d) => out.set(id, { u: id, from: addDays(d, 14), to: last }); if (p.leaver.job === job && gives(p.leaver.id, p.date)) takes(p.mover ? p.mover.id : p.joiner.id, p.date); if (p.mover?.job === job && gives(p.mover.id, p.date)) takes(p.joiner.id, p.date); }
  return [...out.values()].filter(x => tcodes.every(t => sys.allowed(x.u, t)));
}
export const daysIn = (a, b) => Math.round((Date.UTC(+b.slice(0, 4), +b.slice(4, 6) - 1, +b.slice(6)) - Date.UTC(+a.slice(0, 4), +a.slice(4, 6) - 1, +a.slice(6))) / 864e5);
export const there = (h, u, d) => canAct(h, u, d) && !h.sys.master.hr?.gone?.(u, d);
/* One transaction that this person does and nobody else: on a day off it waits for the next working day. then(e, result) follows. free: a refusal is allowed, otherwise verify() reports it. */
export function by(h, nr, e, user, tcode, p, then, { tries = 30, free, days } = {}) {
  if (!there(h, user, e.date) || days?.(e.date) === false) { const d = weekDay(h, addDays(e.date, 1)); if (tries && d <= h.last) h.q.push(d, e.time, f => by(h, nr, f, user, tcode, p, then, { tries: tries - 1, free, days })); return; }
  const x = h.sys.run(tcode, { user, date: e.date, time: e.time }, typeof p === 'function' ? p(e) : p); if (x.ok) then?.(e, x.result); else if (!free) bad(h.sys, `${nr} ${tcode} ${e.date} ${user}: ${x.message}`); return x.ok ? x.result : null;
}
// Plans a step on a working day inside the two years
export const on = (h, d, t, fn) => { d = weekDay(h, d); if (d >= h.c.start && d <= h.last) h.q.push(d, t, fn); };
// Days between two dates, more or less evenly
export const spread = (r, from, days, n) => Array.from({ length: n }, (_, i) => addDays(from, Math.round((i + 0.15 + r.next() * 0.7) * days / n)));

const NAMES = 'Aarambh Ashtavinayak Bhramari Chaturang Darpan Dwarkesh Ganaraj Hansdhwani Indradhanu Jeevandhara Kalpavruksha Lakshyavedh Manomay Nakshatra Omprasad Panchratna Quilon Rajyog Saptashrungi Trinetra Udyogini Vastuved Yashwardhan Arunodaya Bhagyashree Chandrabhaga Devdaru Gajanan Hridaya Jyotirling Kamalkunj Mahalaxmi Nilkamal Parnakuti Rajhans Shubhankar Tarabai Vedant Ameya Chinmay Dipanjali Gandhar Kartikeya Mangalmurti Padmanabh Ruturaj Sanskruti Vakratund Abhirami Bilvapatra Dakshayani Ekdant Falguni Giridhar Haridas Ishwari Janhavi Kaveri Lalita Muktangan Nilambari Ojaswi Pallavi Revati Sahyadri Tanmay Ujwala Vaidehi Yamuna Anandvan Bakul Champak Deodar Gulmohar Hemkunt Jaswandi Kadamba Mogra Parijat Sayali Aditi Ambika Annapurna Avadhoot Bhargavi Bramhakamal Chandrika Damini Dhanashree Divyajyoti Ganesha Godavari Harshada Indrayu Jagannath Jyotsna Kadambini Kedarnath Kshiti Lokpriya Madhavi Mayuresh Meenakshi Mukund Narayani Nandadeep Ovee Pavitra Prabhakar Purandar Rajmudra Rohini Samarth Satvik Shailaja Sharayu Shravani Siddhivinayak Suryoday Swarajya Tejasvi Trimurti Uttung Vasundhara Vighnesh Vishwakarma Yashoda Yugantar Zankar Ankur Bhupali Chaitanyam Dhruva Gaurishankar'.split(' ');
export const firmName = (sys, r, trade) => { const taken = sys.chains.names ??= new Set(), l = r.shuffle(NAMES), n = l.find(x => !taken.has(x)) ?? l.find(x => !taken.has(`${x} ${trade}`)); taken.add(n).add(`${n} ${trade}`); return `${n} ${trade}`; };
export const town = r => { const [city, regio, gst, post, std] = r.pick(TOWNS); return { city, regio, gst, pstlz: post + pad(r.int(1, 48), 2), std }; };
export const account = (sys, r) => ({ bankl: r.pick(sys.db.select('BNKA', { BANKS: 'IN' }, { order: 'BANKL', fields: ['BANKL'] })).BANKL, bankn: String(r.int(10, 98)) + pad(r.int(0, 999999999), 10) });
const STREETS = ['MIDC Phase II', 'Industrial Estate', 'Station Road', 'Market Yard Road', 'Udyog Nagar', 'Link Road'];
/* A supplier made with FK01 by somebody of the master data team. x: { trade | name, street, city, pstlz, regio, phone, bank, koinh, pernr, bukrs, zterm, lfm1, user }. What is missing is made up.
   then(e, v) follows when the workflow for new suppliers is through: v = { lifnr, name, bank, taxCode }. */
export function firm(h, nr, r, date, x, then) {
  const { sys } = h, { db } = sys, v = {}, t = town(r), a = { name: x.name || firmName(sys, r, x.trade), street: `${r.pick(['Gala', 'Office', 'Unit'])} ${r.int(1, 260)}, ${r.pick(STREETS)}`, city: t.city, pstlz: t.pstlz, regio: t.regio, phone: `${t.std} ${r.int(2000000, 7999999)}`, bank: account(sys, r), bukrs: '1000', zterm: 'Z015', ...x }, team = stays(h, h.U.masterData, 'FK01'), user = x.user || r.pick(team) || h.U.masterData[0]; settled(h, ...team, user);
  on(h, date, clock(r, 10, 16), e => by(h, nr, e, user, 'FK01', { ktokk: 'ZDOM', lfa1: { ANRED: 'Company', NAME1: a.name, STRAS: a.street, ORT01: a.city, PSTLZ: a.pstlz, REGIO: a.regio, LAND1: 'IN', TELF1: a.phone, STKZU: 'X', STCD3: gstin(r, t.gst, a.name) }, lfb1: [a.bukrs].flat().map(b => ({ BUKRS: b, AKONT: '0000160000', ZTERM: a.zterm, ZWELS: 'T', ZUAWA: '012', REPRF: 'X', FDGRV: 'A1', ...(a.pernr && { PERNR: a.pernr }) })), lfbk: [{ BANKS: 'IN', BANKL: a.bank.bankl, BANKN: a.bank.bankn, BKONT: '11', KOINH: (a.koinh || a.name).slice(0, 60) }], ...(a.lfm1 && { lfm1: [{ EKORG: '1000', WAERS: 'INR', ZTERM: a.zterm, EKGRP: '003', INCO1: 'FOR', INCO2: a.city, ...a.lfm1 }] }) }, (f, o) => {
    v.lifnr = o.lifnr; sys.other && (sys.other.slow ??= new Set()).add(v.lifnr) /* no step of the workflow is refused, because the correction would change the telephone */; Object.assign(v, a, { from: f.date }); const z = sys.staff.ctx('FK01', who(sys, user, 'FK01', f.date), f.date, f.time), n = z.number('ADRNR', '01'), up = (s, k) => s.toUpperCase().slice(0, k).trim(); z.newAddress(n); z.flushChanges(); db.update('LFA1', { LIFNR: v.lifnr }, { ADRNR: n });
    db.insert('ADRC', { ADDRNUMBER: n, DATE_FROM: '00010101', DATE_TO: '99991231', TITLE: '0003', NAME1: a.name, CITY1: a.city, POST_CODE1: a.pstlz, STREET: a.street, COUNTRY: 'IN', LANGU: 'E', REGION: a.regio, SORT1: up(a.name.replace(/[^A-Za-z]/g, ''), 10), TEL_NUMBER: a.phone, ADDR_GROUP: 'BP', MC_NAME1: up(a.name, 25), MC_CITY1: up(a.city, 25), MC_STREET: up(a.street, 25), TIME_ZONE: 'INDIA' });
    if (then) sys.other?.vendorReady ? sys.other.vendorReady(f, v.lifnr, g => then(g, v)) : then(f, v);
  }));
  return v;
}
// A supplier that was there before the two years. x as in firm(), for the setup. Gives { lifnr, name, short, waers, land, webre, mwskz } as offer() of areas/edges/supply.js needs it.
export function oldFirm(sys, c, r, x) {
  const { db } = sys, t = town(r), on = sys.edges?.lastSupplier || addDays(c.start, -30), by = creator(c, r, on, 'master'), name = x.name || firmName(sys, r, x.trade), a = { name, street: `${r.pick(['Gala', 'Plot', 'Unit'])} ${r.int(1, 260)}, ${r.pick(STREETS)}`, city: t.city, plz: t.pstlz, regio: t.regio, tel: `${t.std} ${r.int(2000000, 7999999)}`, ...account(sys, r), ...x }, lifnr = next(db, 'KREDITOR');
  partner(sys, c, { nr: lifnr, group: 'ZDOM', name, town: [a.city, a.regio], bukrs: '1000', zterm: 'Z030', date: on, time: clock(r, 10, 16), user: by, gstin: gstin(r, t.gst, name), street: a.street, tel: a.tel, plz: a.plz, bankl: a.bankl, bankn: a.bankn }); db.insert('LFM1', { LIFNR: lifnr, EKORG: '1000', ERDAT: on, ERNAM: by, WAERS: 'INR', ZTERM: 'Z030', WEBRE: 'X', EKGRP: '001', INCO1: 'FOR', INCO2: a.city });
  return { lifnr, short: name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10), waers: 'INR', land: 'IN', webre: 'X', mwskz: 'V0', no: r.int(100, 4000), ...a };
}
// Changes the bank account of a supplier with FK02
// The old account is read when the step runs, because the daily work of others changes accounts too. It stays in v.was for the way back.
export const swap = (h, nr, e, user, v, to, then, o) => by(h, nr, e, user, 'FK02', () => { const b = h.sys.db.one('LFBK', { LIFNR: v.lifnr }); v.was = { bankl: b.BANKL, bankn: b.BANKN, koinh: b.KOINH }; return { lifnr: v.lifnr, bank: { old: { banks: 'IN', bankl: b.BANKL, bankn: b.BANKN }, new: { banks: 'IN', bankl: to.bankl, bankn: to.bankn, bkont: '11', koinh: to.koinh || v.name } } }; }, (f, x) => { v.bank = to; then?.(f, x); }, o);

// A piece of work bought the normal way: order, release, receipt, bill, each by the person whose turn it is. x: { text, value, kostl, werks, bukrs, days, buyer, hkont }
export function service(h, r, e, v, x, then) {
  const { sys, U } = h, werks = x.werks || '1010', bukrs = x.bukrs || '1000', buyer = x.buyer || U.buyers[+v.lifnr % U.buyers.length], a = h.run(e, 'ME21N', buyer, { bukrs, ekorg: '1000', ekgrp: '003', lifnr: v.lifnr, items: [{ txz01: x.text, matkl: '09003', menge: 1, meins: 'LE', netpr: r2(x.value), werks, eindt: addDays(e.date, 20), mwskz: 'V0', knttp: 'K', kostl: x.kostl || '0000101400', hkont: x.hkont || '0000417000' }] }); if (!a.ok) return bad(sys, `kit ME21N ${e.date}: ${a.message}`);
  const { ebeln } = a.result, w = U.warehouse[werks]; h.release(e, { ebeln, bukrs }, f => h.plan(f, x.days || r.int(5, 20), g => {
    const m = h.run(g, 'MIGO', r.pick(w), { bwart: '101', budat: g.date, bldat: g.date, xblnr: 'WC' + pad(r.int(1, 99999), 5), items: [{ ebeln, ebelp: 10, menge: 1 }] }); if (!m.ok) return;
    h.plan(g, r.int(2, 9), k => { const i = sys.db.one('EKPO', { EBELN: ebeln, EBELP: '00010' }), z = h.run(k, 'MIRO', h.mostly(U.ap), { bukrs, lifnr: v.lifnr, bldat: addDays(k.date, -r.int(0, 2)), budat: k.date, xblnr: x.xblnr || `${v.name.slice(0, 2).toUpperCase()}/${k.date.slice(2, 4)}/${r.int(100, 2900)}`, items: [{ ebeln, ebelp: 10, menge: 1, wrbtr: i.NETPR, mwskz: 'V0', ...(i.WEBRE && { lfbnr: m.result.mblnr, lfgja: m.result.mjahr, lfpos: '0001' }) }] }); if (z.ok) then?.(k, { ebeln, ...z.result }); });
  }), { quick: true });
}

// ---------- Pay ----------
export const nextMonth = m => addDays(m + '28', 4).slice(0, 6);
// The four days of the monthly payroll as in areas/maintenance: calculated, posted, sent to the bank, paid
export const payDays = (h, m) => { const l = []; for (let d = m + '15'; d <= monthEnd(m + '01'); d = addDays(d, 1)) if (!h.off(d)) l.push(d); return l.slice(-4); };
// The short build for tests has no monthly payroll. On the afternoon of the day it should have been calculated this looks whether it was, and does the work when nobody did.
export function payroll(h) {
  const { sys, U } = h, { db } = sys, who = U.by.payroll[0], done = sys.chains.payroll; if (done) return; sys.chains.payroll = true; const plan = (d, t, fn) => { if (d <= h.last) h.q.push(d, t, fn); };
  for (let m = h.c.start.slice(0, 6); m + '01' <= h.last; m = nextMonth(m)) { const [calc, book, bank, payday] = payDays(h, m), month = m;
    plan(calc, '140000', e => { for (const [abkrs, bukrs] of [['RP', '1000'], ['RX', '2000']]) { const t = db.one('T569V', { ABKRS: abkrs, VWSAZ: '01' }), q = db.one('T549Q', { PERMO: '01', PABRJ: t.PABRJ, PABRP: t.PABRP }); if (q.BEGDA.slice(0, 6) >= month) continue;
      const go = (f, tcode, p) => { const x = h.run(f, tcode, who, p); if (!x.ok) bad(sys, `kit ${tcode} ${f.date}: ${x.message}`); }; go(e, 'PA03', { abkrs, do: 'release' }); go(e, 'PC00_M40_CALC', { abkrs, month }); go({ ...e, time: '160000' }, 'PA03', { abkrs, do: 'exit' });
      plan(book, '110000', f => go(f, 'PC00_M99_CIPE', { abkrs, month, budat: f.date })); plan(bank, '113000', f => go(f, 'PC00_M99_CDTA', { abkrs, month, zaldt: payday })); plan(payday, '120500', f => go(f, 'F-07', { bukrs, hkont: '0000176000', budat: f.date, upto: monthEnd(month + '01'), text: 'Net salaries', xblnr: abkrs + month, only: abkrs + month }));
      plan(addDays(monthEnd(month + '01'), 6), '121000', f => { for (const hkont of ['0000176400', '0000176500', '0000176600', '0000176300', '0000177100']) if (db.count('BSIS', { BUKRS: bukrs, HKONT: hkont, ZUONR: abkrs + month, AUGBL: '' })) h.run(f, 'F-07', who, { bukrs, hkont, budat: f.date, upto: monthEnd(month + '01'), text: 'Dues on salaries', xblnr: abkrs + month }); }); } }); }
}

// ---------- For the answers ----------
export const doc = x => `BKPF:${x.BUKRS}/${x.BELNR}/${x.GJAHR}`;
// chain: at most n steps, without repeats. When it is longer, steps are left out in the middle, never the first four or the last.
export const chain = (list, n = 38) => { const l = [...new Set(list.filter(Boolean))]; return l.length <= n ? l : [...l.slice(0, n - 1), l.at(-1)]; };
/* Everything that connects suppliers and employees: account, telephone, address. links: [{ lifnr, pernr, how, row (the employee's record), via? (the second supplier) }] */
export function links(db) {
  const place = (s, z) => s && z ? s.toUpperCase().replace(/[^A-Z0-9]/g, '') + z : '', tel = s => digits(s).length >= 7 ? digits(s) : '', ppl = new Map(), add = (m, k, v) => { if (!k) return; const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };
  for (const p of db.select('PA0009', {}, { fields: ['PERNR', 'BANKL', 'BANKN'], order: 'PERNR, BEGDA' })) add(ppl, `bank ${p.BANKL}/${p.BANKN}`, { pernr: p.PERNR, row: 'PA0009:' + p.PERNR, how: 'the same bank account' });
  for (const p of db.select('PA0006', {}, { fields: ['PERNR', 'STRAS', 'PSTLZ', 'TELNR'], order: 'PERNR, BEGDA' })) { add(ppl, tel(p.TELNR) && 'tel ' + tel(p.TELNR), { pernr: p.PERNR, row: 'PA0006:' + p.PERNR, how: 'the same telephone' }); add(ppl, place(p.STRAS, p.PSTLZ) && 'at ' + place(p.STRAS, p.PSTLZ), { pernr: p.PERNR, row: 'PA0006:' + p.PERNR, how: 'the same address' }); }
  const firms = new Map(), marks = new Map(), before = new Set(), OLD = 'according to its change documents ', mark = (k, lifnr, how) => { if (!k) return; add(firms, k, { lifnr, how }); add(marks, lifnr, k); }, was = (k, lifnr, how) => { if (!k || marks.get(lifnr)?.includes(k)) return; before.add(k + '|' + lifnr); mark(k, lifnr, OLD + how); };
  for (const a of db.select('LFA1', { LAND1: 'IN' }, { fields: ['LIFNR', 'STRAS', 'PSTLZ', 'TELF1'], order: 'LIFNR' })) { mark(tel(a.TELF1) && 'tel ' + tel(a.TELF1), a.LIFNR, 'the same telephone'); mark(place(a.STRAS, a.PSTLZ) && 'at ' + place(a.STRAS, a.PSTLZ), a.LIFNR, 'the same address'); }
  // A supplier may have changed its telephone or its bank account since. The change documents still know the old one.
  for (const x of db.query(`SELECT OBJECTID v, VALUE_OLD o FROM CDPOS WHERE OBJECTCLAS='KRED' AND TABNAME='LFA1' AND FNAME='TELF1' AND VALUE_OLD<>'' ORDER BY OBJECTID, CHANGENR`)) was(tel(x.o) && 'tel ' + tel(x.o), x.v, 'the same telephone');
  for (const b of db.select('LFBK', { BANKS: 'IN' }, { fields: ['LIFNR', 'BANKL', 'BANKN'], order: 'LIFNR' })) mark(`bank ${b.BANKL}/${b.BANKN}`, b.LIFNR, 'the same bank account');
  for (const x of db.query(`SELECT OBJECTID v, TABKEY k FROM CDPOS WHERE OBJECTCLAS='KRED' AND TABNAME='LFBK' AND CHNGIND='D' ORDER BY OBJECTID, CHANGENR`)) if (x.k.slice(13, 16).trim() === 'IN') was(`bank ${x.k.slice(16, 31).trim()}/${x.k.slice(31).trim()}`, x.v, 'the same bank account');
  const near = lifnr => (marks.get(lifnr) || []).flatMap(k => (firms.get(k) || []).filter(x => x.lifnr !== lifnr)), people = lifnr => (marks.get(lifnr) || []).flatMap(k => (ppl.get(k) || []).map(p => before.has(k + '|' + lifnr) ? { ...p, how: OLD + p.how } : p));
  return { near, people, direct: people, any: lifnr => { const d = people(lifnr); if (d.length) return d; return near(lifnr).flatMap(n => people(n.lifnr).map(p => ({ ...p, via: n.lifnr, first: n.how }))); } };
}
