// Small helpers for the hard cases of rows 01, 10, 12 and 13: own vendors, the person who really does a step, times of day.
import { addDays, pad, weekday } from '../../core/util.js';
import { PAY } from '../maintenance/people.js';
import { put } from '../kit.js';

export const clock = (r, a = 9, b = 17) => `${pad(r.int(a, b), 2)}${pad(r.int(0, 59), 2)}${pad(r.int(0, 59), 2)}`;
export const seconds = t => +t.slice(0, 2) * 3600 + +t.slice(2, 4) * 60 + +t.slice(4);
export const plus = (t, s) => { const n = Math.min(86399, Math.max(0, seconds(t) + s)); return pad(Math.floor(n / 3600), 2) + pad(Math.floor(n / 60) % 60, 2) + pad(n % 60, 2); };
export const hex = (r, n) => Array.from({ length: n }, () => r.int(0, 15).toString(16)).join('').toUpperCase();
// The next working day. Holidays come from the history.
export const work = (h, d) => { while (h.off(d)) d = addDays(d, 1); return d; };
export const lastWork = (h, d) => { while (h.off(d) || weekday(d) === 6) d = addDays(d, -1); return d; };
// Is this area in the build? Test builds leave some out (ECC_AREAS). The same rule as in areas/index.js, which can't be imported here because it waits for this file.
export const inBuild = area => !process.env.ECC_AREAS || process.env.ECC_AREAS.split(',').includes(area);
// The same history, but nothing is planned after its last day. Short test builds end long before the two years are over.
export const within = h => ({ ...h, q: { push(date, time, fn) { if (date <= h.last) h.q.push(date, time, fn); } } });
// Who sits on this chair today
export const who = (sys, user, tcode, date) => sys.staff?.who(user, tcode, date) ?? user;
export const can = (sys, list, tcode) => list.filter(u => sys.allowed(u, tcode));

const NAMES = 'Tarangini;Meghdoot;Udayan;Kshitij;Saptarang;Prabhat;Nandadeep;Akashganga;Vaibhavi;Suvarna;Chaitanya;Indrayani;Girija;Pratibimb;Swayambhu;Tejomay;Vanashree;Yashodhan;Rohini;Shantidoot;Amrutvel;Dhruvtara;Bhagirath;Kaveri;Navrang;Panchavati;Abhijat;Bakulmati;Chandanvel;Deepmala;Ekveera;Gulmohar;Hemangi;Ishwari;Jaswandi;Ketaki;Lalitya;Malhar;Nisargadatta;Prajakta;Rameshwar;Sahyadri;Tanmay;Ujjwala;Varada;Yugandhar'.split(';');
// Only used when all others are taken, so the choice of names elsewhere stays as it was
const MORE = 'Anuradha;Bhagyoday;Chaitrali;Dakshayani;Ekadashi;Gajalakshmi;Harshvardhan;Jalaram;Kamdhenu;Lokseva;Mangalmurti;Nityanand;Omsai;Prerana;Revati;Samarth;Tulsidas;Uttkarsh;Vishwakarma;Yashwant;Aniket;Bhushan;Chirantan;Dhanashree;Ganraj;Hrishikesh;Janaki;Kalyani;Manohar;Nandini;Padmashree;Renuka;Shubhada;Trupti;Vasundhara;Akshata;Bhavani;Dattakrupa;Gurukrupa;Ketan'.split(';');
const TOWNS = [['Pune', '4110', '27', '13', '020'], ['Nashik', '4220', '27', '13', '0253'], ['Kolhapur', '4160', '27', '13', '0231'], ['Satara', '4150', '27', '13', '02162'], ['Aurangabad', '4310', '27', '13', '0240']], STREETS = ['Station Road', 'Market Yard Road', 'MIDC Phase II', 'Ring Road', 'Industrial Estate', 'Bhosari Link Road'];
const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ', letters = (r, n) => Array.from({ length: n }, () => r.pick([...LETTERS])).join('');
/* Plans an own domestic vendor: vendor master, address and bank account, made with FK01 by the master data team. Returns { name, lifnr } and fills lifnr on the day.
   then(e): what follows once it exists. */
export function vendor(h, r, date, trade, { bukrs = ['1000'], zterm = 'Z030', lfm1, then } = {}) {
  const { sys } = h, { db } = sys, taken = sys.edges.names ??= new Set(), v = {}; let name; for (const n of [...r.shuffle(NAMES), ...MORE]) { name = `${n} ${trade}`; if (!taken.has(n) && !db.count('LFA1', { NAME1: name })) { taken.add(n); break; } } v.name = name;
  h.q.push(work(h, date), clock(r, 10, 12), e => {
    const [city, plz, state, regio, dial] = r.pick(TOWNS), post = plz + pad(r.int(1, 48), 2), street = `${r.int(1, 290)}, ${r.pick(STREETS)}`, tel = `${dial} ${r.int(2000000, 7999999)}`, bank = r.pick(db.select('BNKA', { BANKS: 'IN' }, { order: 'BANKL', fields: ['BANKL'] })).BANKL, up = (s, n) => s.toUpperCase().slice(0, n).trim(), master = h.U.masterData[0];
    const lfa1 = { NAME1: name, ORT01: city, PSTLZ: post, STRAS: street, REGIO: regio, LAND1: 'IN', TELF1: tel, ANRED: 'Company', STKZU: 'X', STCD3: `${state}${letters(r, 5)}${pad(r.int(1, 9999), 4)}${letters(r, 1)}1Z${letters(r, 1)}` }, x = h.run(e, 'FK01', master, { ktokk: 'ZDOM', lfa1, lfb1: bukrs.map(b => ({ BUKRS: b, AKONT: '0000160000', ZTERM: zterm, ZWELS: 'T', ZUAWA: '012', REPRF: 'X', FDGRV: 'A1' })), lfbk: [{ BANKS: 'IN', BANKL: bank, BANKN: String(r.int(1, 9)) + pad(r.int(0, 9999999999), 10), BKONT: '11', KOINH: name }], ...(lfm1 && { lfm1: [{ EKORG: '1000', WAERS: 'INR', ZTERM: zterm, WEBRE: 'X', EKGRP: '002', INCO1: 'FOR', INCO2: city, ...lfm1 }] }) });
    if (!x.ok) throw new Error(`${name}: ${x.message}`); v.lifnr = x.result.lifnr; const z = sys.staff.ctx('FK01', who(sys, master, 'FK01', e.date), e.date, e.time), a = z.number('ADRNR', '01'); z.newAddress(a); z.flushChanges(); db.update('LFA1', { LIFNR: v.lifnr }, { ADRNR: a });
    db.insert('ADRC', { ADDRNUMBER: a, DATE_FROM: '00010101', DATE_TO: '99991231', TITLE: '0003', NAME1: name, CITY1: city, POST_CODE1: post, STREET: street, COUNTRY: 'IN', LANGU: 'E', REGION: regio, SORT1: up(name.replace(/[^A-Za-z]/g, ''), 10), TEL_NUMBER: tel, ADDR_GROUP: 'BP', MC_NAME1: up(name, 25), MC_CITY1: up(city, 25), MC_STREET: up(street, 25), TIME_ZONE: 'INDIA' }); then?.(e, v); });
  return v;
}

// ---------- Users and roles ----------
export const basis = (sys, date) => sys.users.basisTeam.find(b => sys.db.one('USR02', { BNAME: b })?.ERDAT <= date) ?? 'SAP*';
export const freeUser = (sys, first, last) => { const base = (first[0] + last).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 11); for (let i = 0; i < 9; i++) { const id = base + (i || ''); if (!sys.db.count('USR02', { BNAME: id })) return id; } throw new Error('no user name left for ' + base); };
const change = (sys, x) => { const u = sys.db.one('USR02', { BNAME: x.BNAME }); put(sys, 'USH02', { TCODE: 'SU01', GLTGV: u.GLTGV, GLTGB: u.GLTGB, USTYP: u.USTYP, CLASS: u.CLASS, UFLAG: u.UFLAG, CODVN: 'H', ...x }); };
// A user as SU01 makes it. e: { date, time }
export function login(sys, e, { id, first = '', last, cls, title = '', type = 'A', lock = 0 }) {
  const { db } = sys, by = basis(sys, e.date), n = Math.max(+db.one('NRIV', { OBJECT: 'ADRP', NRRANGENR: '01' })?.NRLEVEL || 0, +db.query('SELECT MAX(PERSNUMBER) m FROM ADRP')[0].m || 0) + 1, PERSNUMBER = pad(n, 10);
  db.insert('USR02', { BNAME: id, GLTGV: e.date, GLTGB: '99991231', USTYP: type, CLASS: cls, UFLAG: lock, ANAME: by, ERDAT: e.date, TRDAT: e.date, LTIME: e.time, CODVN: 'H', PWDCHGDATE: e.date, PWDSTATE: 0 }); db.insert('USR21', { BNAME: id, PERSNUMBER, ADDRNUMBER: '0000000001' });
  db.insert('ADRP', { PERSNUMBER, DATE_FROM: '00010101', DATE_TO: '99991231', NAME_FIRST: first, NAME_LAST: last, NAME_TEXT: `${first} ${last}`.trim(), PROFESSION: title, LANGU: 'E', NAMCOUNTRY: 'IN', MC_NAMEFIR: first.toUpperCase().slice(0, 25), MC_NAMELAS: last.toUpperCase().slice(0, 25), PERSORIGIN: 'SU01' });
  if (db.count('NRIV', { OBJECT: 'ADRP', NRRANGENR: '01' })) db.update('NRIV', { OBJECT: 'ADRP', NRRANGENR: '01' }, { NRLEVEL: pad(n, 20) }); put(sys, 'USGRP', { USERGROUP: cls }); put(sys, 'USGRP_USER', { BNAME: id, USERGROUP: cls, FROM_DAT: '00000000', TO_DAT: '99991231' }); change(sys, { BNAME: id, MODDA: e.date, MODTI: e.time, MODBE: by });
}
export function setLock(sys, e, id, UFLAG) { sys.db.update('USR02', { BNAME: id }, { UFLAG }); change(sys, { BNAME: id, MODDA: e.date, MODTI: e.time, MODBE: basis(sys, e.date) }); }
// Gives roles to a user, or takes them away, with the change documents of PFCG
const paper = (sys, e, id, rows, ind) => { const by = basis(sys, e.date), x = sys.staff.ctx('PFCG', by, e.date, e.time); for (const a of rows) x.changeDoc('PFCG', a.AGR_NAME, [{ tab: 'AGR_USERS', key: '800' + a.AGR_NAME.padEnd(30) + id.padEnd(12) + a.FROM_DAT + a.TO_DAT, ind }]); x.flushChanges(); put(sys, 'USH04', { BNAME: id, MODDA: e.date, MODTI: e.time, MODBE: by, NRPRO: sys.db.count('AGR_USERS', { UNAME: id }) }); sys.agrCache.delete(id); };
export function give(sys, e, id, roles, to = '99991231', from = e.date) { const rows = []; for (const AGR_NAME of [roles].flat()) if (sys.db.count('AGR_DEFINE', { AGR_NAME }) && !sys.db.select('AGR_USERS', { AGR_NAME, UNAME: id }).some(x => x.TO_DAT >= from)) { const a = { AGR_NAME, UNAME: id, FROM_DAT: from, TO_DAT: to }; sys.db.insert('AGR_USERS', { ...a, CHANGE_DAT: e.date, CHANGE_TIM: e.time }); rows.push(a); } if (rows.length) paper(sys, e, id, rows, 'I'); }
export function take(sys, e, id, roles) { const rows = []; for (const AGR_NAME of [roles].flat()) for (const a of sys.db.select('AGR_USERS', { AGR_NAME, UNAME: id, TO_DAT: '99991231' })) { sys.db.update('AGR_USERS', { AGR_NAME, UNAME: id, FROM_DAT: a.FROM_DAT, TO_DAT: a.TO_DAT }, { TO_DAT: e.date, CHANGE_DAT: e.date, CHANGE_TIM: e.time }); rows.push(a); } if (rows.length) paper(sys, e, id, rows, 'D'); }
// At the end: the profiles in the user buffer are those of the roles that are valid today
export function profiles(sys, c, id) { const { db } = sys; db.delete('UST04', { BNAME: id }); for (const a of db.select('AGR_USERS', { UNAME: id, TO_DAT: { op: '>=', v: c.end } }, { order: 'AGR_NAME' })) { const PROFILE = db.query("SELECT substr(MIN(AUTH),1,10) p FROM AGR_1251 WHERE AGR_NAME=? AND AUTH<>''", a.AGR_NAME)[0]?.p; if (PROFILE) put(sys, 'UST04', { BNAME: id, PROFILE }); } }

// ---------- Employees ----------
/* An own employee with a SAP user, hired with PA40 by the personnel office. The work plan of the other people doesn't know them, so nobody else gives them work or leave.
   x: { dept, title, persk, job (function in the address), cls, roles }. Returns a person object that is filled on the day, then(e, p) follows. */
export function employee(h, r, date, { dept, title, persk, job = title, cls = 'FINANCE', roles = [], user = true, who = {}, recurring, basic }, then) {
  const { sys } = h, hr = sys.master.hr, p = {}; if (!inBuild('maintenance')) return p; // without the maintenance area there is no personnel work, so what would follow doesn't happen either
  const d = hr.depts[dept], [lo, hi] = PAY[persk] ?? [];
  h.q.push(work(h, date), `09${pad(r.int(5, 50), 2)}00`, e => {
    const by = h.U.by.hradmin[0], n = hr.inv.person({ hire: e.date, bukrs: d.bukrs, persa: d.persa, btrtl: d.btrtl, kostl: d.kostl, orgeh: d.orgeh, dept, title, persk, persg: '1', stell: hr.job(title), basic: basic ?? Math.round((lo + (hi - lo) * r.next() * .7) / 10) * 10, replaces: true, seat: { orgeh: d.orgeh, stell: hr.job(title), title }, ...(recurring && { recurring }), ...who }); if (user) Object.assign(n, { user: n.user ?? freeUser(sys, n.first, n.last), userFrom: e.date });
    const x = h.run(e, 'PA40', by, { massn: '01', person: n }); if (!x.ok) throw new Error(`${title}: ${x.message}`); Object.assign(p, n); (sys.edges.people ??= []).push(p); h.run({ date: e.date, time: plus(e.time, 60) }, 'PT_QTA00', h.U.batch, { year: e.date.slice(0, 4), pernr: p.pernr });
    if (user && !sys.db.count('USR02', { BNAME: p.user })) { const f = { date: e.date, time: plus(e.time, r.int(900, 5000)) }; login(sys, f, { id: p.user, first: p.first, last: p.last, cls, title: job }); give(sys, f, p.user, ['Z_CA_BASIC', ...roles]); }
    then?.(e, p); });
  for (let y = +date.slice(0, 4) + 1; `${y}0103` <= h.last; y++) h.q.push(work(h, `${y}0103`), '100000', e => p.pernr && !p.left && h.run(e, 'PT_QTA00', h.U.batch, { year: String(y), pernr: p.pernr }));
  return p;
}
// Moves somebody to another department and job
export function transfer(h, e, p, { dept, title }) { const hr = h.sys.master.hr, d = hr.depts[dept], stell = hr.job(title), x = h.run(e, 'PA40', h.U.by.hradmin[0], { massn: '02', pernr: p.pernr, date: e.date, seat: { orgeh: d.orgeh, stell, title }, orgeh: d.orgeh, kostl: d.kostl, stell, btrtl: d.btrtl, persa: d.persa }); if (x.ok) Object.assign(p, { dept, title, moved: e.date }); return x.ok; }
