// Row 04, module settings: the settings menu (SPRO) with the tables behind it, the small tables SAP delivers filled, the factory calendar, the log of changes to settings.
// Edge cases: two settings that contradict each other, rules nobody uses, a term of payment that was changed in the middle of a year.
import { addDays, fiscal, pad, weekday } from '../../core/util.js';
import { creator } from '../sales/late.js';
import { homeTax } from '../../modules/fi-gst.js';
import { tables as DD } from '../../core/dictionary.js';
import { put } from '../kit.js';
import { clock, vendor, work } from './own.js';
import { calendar, works } from './settings/calendar.js';
import { menu } from './settings/menu.js';
import { standard } from './settings/standard.js';

const E = { SPRAS: 'E' }, words = { T052: 'term of payment', T042A: 'bank ranking', TVST: 'shipping point', T012K: 'house bank account', T043G: 'tolerance group', T047A: 'dunning procedure', T056: 'interest indicator', GB93: 'validation rule' };
const term = (n, p = 0, first = 0) => p ? { ZTAG1: first, ZPRZ1: p, ZTAG2: n } : { ZTAG1: n }, say = (n, p = 0, first = 0) => p ? `within ${first} days ${p} % cash discount, ${n} days net` : `within ${n} days due net`;
const daysOf = t => +t.ZTAG3 || +t.ZTAG2 || +t.ZTAG1;
const setTerm = (db, zterm, t, text, old) => { const row = { ZTERM: zterm, ZDART: 'B', XSCRC: '', ZTAG1: 0, ZPRZ1: 0, ZTAG2: 0, ZPRZ2: 0, ZTAG3: 0, ...t }; if (old) { db.update('T052', { ZTERM: zterm }, row); db.update('T052U', { ...E, ZTERM: zterm }, { TEXT1: text }); } else { db.insert('T052', row); db.insert('T052U', { ...E, ZTERM: zterm, TEXT1: text }); } };

function customizing(sys, c) {
  const { db } = sys, r = sys.rng.fork('edges/04/settings'), by = creator(c, r, '20140312', 'basis'), L = sys.menuCase = { terms: [], conflicts: [] };
  calendar(sys, c, by); for (const w of db.select('T001W', {})) db.update('T001W', { WERKS: w.WERKS }, { FABKL: w.LAND1 === 'DE' ? 'DE' : 'IN' });
  // The bank ranking of the payment program and the money it may use, which every company with payments needs
  for (const i of db.select('T042I', {}, { order: 'ZBUKR, ZLSCH, HBKID' })) { put(sys, 'T042A', { ZBUKR: i.ZBUKR, ZLSCH: i.ZLSCH, WAERS: i.WAERS, RANGF: 1, HBKID: i.HBKID }); put(sys, 'T042D', { BUKRS: i.ZBUKR, HBKID: i.HBKID, HKTID: i.HKTID, BISTG: 999, WAERS: i.WAERS, BETRA: 9999999999, BETRE: 0 }); }
  const free = r.shuffle(['Z020', 'Z025', 'Z035', 'Z050', 'Z055', 'Z075', 'Z080', 'Z090', 'Z100', 'Z310', 'Z314', 'Z407', 'Z012', 'Z018', 'Z028', 'Z033', 'Z040', 'Z065', 'Z070', 'Z085', 'Z095', 'Z110']).filter(z => !db.count('T052', { ZTERM: z })), next = () => free.pop();

  // Terms whose own text says something else than the days. Somebody changed one and forgot the other.
  const T = () => { const zterm = next(), n = +zterm.slice(1) > 200 ? 45 : +zterm.slice(1), wrong = r.pick([n + 15, n + 10, Math.max(7, n - 5)]); setTerm(db, zterm, term(wrong), say(n)); L.conflicts.push(['T052', zterm]); L.terms.push({ zterm, use: true }); };
  const bank = () => { // a second house bank stands in the ranking, but no account of it is assigned to the payment method
    const i = r.pick(db.select('T042I', { ZBUKR: ['1000', '2000'] }, { order: 'ZBUKR, ZLSCH' }).filter(i => !db.count('T042A', { ZBUKR: i.ZBUKR, ZLSCH: i.ZLSCH, WAERS: i.WAERS, RANGF: 2 }))), [HBKID, name] = r.pick([['AXIS1', 'Second bank, Pune main branch'], ['KOTK1', 'Second bank, industrial estate']].filter(([k]) => !db.count('T012', { HBKID: k }))), b = r.pick(db.select('BNKA', { BANKS: 'IN' }, { order: 'BANKL' }));
    db.insert('T012', { BUKRS: i.ZBUKR, HBKID, BANKS: 'IN', BANKL: b.BANKL, NAME1: name.slice(0, 30), SPRAS: 'E' }); db.insert('T042A', { ZBUKR: i.ZBUKR, ZLSCH: i.ZLSCH, WAERS: i.WAERS, RANGF: 2, HBKID }); };
  const account = (waers, other) => { // a foreign currency account at the house bank
    const co = r.pick(['1000', '2000']), k = db.one('T012K', { BUKRS: co }), HKTID = 'CUR' + waers.slice(0, 2), saknr = pad(113100 + { USD: 60, EUR: 70, GBP: 80 }[waers], 10); if (db.count('T012K', { BUKRS: co, HBKID: k.HBKID, HKTID }) || db.count('SKB1', { BUKRS: co, SAKNR: saknr })) return;
    const on = '20160419', who = creator(c, r, on, 'accountant'), main = db.one('SKB1', { BUKRS: co, SAKNR: k.HKONT }), text = `Bank account ${waers} export earnings`;
    if (!db.count('SKA1', { KTOPL: 'RPCA', SAKNR: saknr })) { db.insert('SKA1', { KTOPL: 'RPCA', SAKNR: saknr, XBILK: 'X', KTOKS: db.one('SKA1', { KTOPL: 'RPCA', SAKNR: k.HKONT }).KTOKS, ERDAT: on, ERNAM: who, MCOD1: text.toUpperCase().slice(0, 25) }); db.insert('SKAT', { ...E, KTOPL: 'RPCA', SAKNR: saknr, TXT20: `Bank ${waers}`, TXT50: text, MCOD1: text.toUpperCase().slice(0, 25) }); }
    db.insert('SKB1', { BUKRS: co, SAKNR: saknr, ERDAT: on, ERNAM: who, FSTAG: main.FSTAG, WAERS: other || waers, XKRES: 'X', ZUAWA: '001', HBKID: k.HBKID, HKTID }); db.insert('T012K', { BUKRS: co, HBKID: k.HBKID, HKTID, BANKN: String(r.int(1, 8)) + pad(r.int(0, 9999999999), 10), BKONT: '11', WAERS: waers, HKONT: saknr }); if (!db.count('T012T', { ...E, BUKRS: co, HBKID: k.HBKID, HKTID })) db.insert('T012T', { ...E, BUKRS: co, HBKID: k.HBKID, HKTID, TEXT1: text.slice(0, 50) }); };
  L.shipping = r.chance(0.8); for (let i = r.int(3, 4); i > 0; i--) T(); bank(); if (r.chance(0.5)) bank(); const w = r.shuffle(['USD', 'EUR', 'GBP']); account(w[0], 'INR'); if (r.chance(0.5)) account(w[1], 'INR'); account(w[2]);
  for (const text of ['two months after the invoice date', 'net, two months']) { const zterm = next(); setTerm(db, zterm, term(60), text); L.terms.push({ zterm, use: true }); } // says the same in words

  // Rules somebody made and nobody uses, and one that a single vendor uses
  const spare = r.shuffle([
    () => { put(sys, 'T043G', { BUKRS: '1000', TOGRU: 'KEYC', BETRS: 500, BETRH: 500, PROZS: 1, PROZH: 1, TOLER: 5 }); put(sys, 'T043GT', { ...E, BUKRS: '1000', TOGRU: 'KEYC', TXT30: 'Key customers' }); },
    () => { put(sys, 'T047A', { MAHNA: '0010', RHYTH: 7, MIVRZ: 3, KULEP: 1, MAHNR: '0010', MAHNS: 2 }); put(sys, 'T047B', { MAHNA: '0010', MAHNS: 1, VERTG: 5 }, { MAHNA: '0010', MAHNS: 2, VERTG: 15, XZINS: 'X' }); },
    () => { put(sys, 'T056', { VZSKZ: 'Z2', KENNZ: 'P' }); put(sys, 'T056X', { ...E, VZSKZ: 'Z2', VTEXT: 'Late dealers 18 %' }); put(sys, 'T056Z', { VZSKZ: 'Z2', WAERS: 'INR', DATAB: String(99999999 - 20160401), ZINSO: 18, ZINHA: 0 }); },
    () => { const on = '20170711', u = creator(c, r, on, 'accountant'), stamp = { GBOPCREATE: u, GBDTCREATE: on, GBTMCREATE: '161200' }, id = 'RPVAL09'; put(sys, 'GB93', { VALID: id, BOOLCLASS: '009', MSGID: 'ZFI', ...stamp }); put(sys, 'GB931', { VALID: id, VALSEQNR: '001', CONDID: '1RPVAL09001', CHECKID: '2RPVAL09001', VALSEVERE: 'W', VALMSG: '009' }); },
  ]).slice(0, r.int(2, 3)); for (const f of spare) f();
  put(sys, 'T043G', { BUKRS: '1000', TOGRU: 'MSME', BETRS: 5, BETRH: 5, PROZS: 0.1, PROZH: 0.1, TOLER: 0 }); put(sys, 'T043GT', { ...E, BUKRS: '1000', TOGRU: 'MSME', TXT30: 'Small enterprises, pay in full' });
  // Terms that change: in the middle of the year, or on the first day of a new one
  const last = c.end, days = [...'x'.repeat(r.int(6, 8))].map(() => addDays(c.start, r.int(150, 610))).map(d => ['03', '04', '05'].includes(d.slice(4, 6)) ? addDays(d, 95) : d).filter(d => d < addDays(last, -90));
  const change = (on, k) => { const zterm = next(), n = r.pick([20, 25, 35, 40, 50]), p = r.pick([0, 0, 2]), a = p ? [n, p, 10] : [n], b = p ? [n, p - 0.5, 10] : [n + r.pick([15, 20, 25])]; setTerm(db, zterm, term(...a), say(...a)); L.terms.push({ zterm, on, to: b, k }); };
  for (const d of days.length ? days : ['20250811']) change(d, 'mid'); change('20250331', 'year'); change('20260331', 'year'); { const zterm = next(); setTerm(db, zterm, term(30), say(30)); L.terms.push({ zterm, k: 'hand' }); }
}
// The new version of a term comes with a request, like every setting
function master(sys, c) {
  const { db } = sys, L = sys.menuCase, r = sys.rng.fork('edges/04/requests'), last = d => { while (!weekday(d)) d = addDays(d, -1); return d; };
  for (const t of L.terms) if (t.to) { t.sent = last(addDays(t.on, -1)); t.on = addDays(t.sent, 1); }
  if (L.shipping) { const p = r.pick(db.select('TVST', { VSTEL: ['1020', '2010'] }, { order: 'VSTEL' })); if (p) db.update('TVST', { VSTEL: p.VSTEL }, { FABKL: 'I5' }); }
  for (const t of L.terms.filter(t => t.to)) (sys.moreRequests ??= []).push(({ there }) => { const d = t.sent, list = [['R3TR', 'TABU', 'T052'], ['R3TR', 'TABU', 'T052U']]; list.cells = new Map([['T052', ['100' + t.zterm + '00']], ['T052U', ['100E' + t.zterm + '00']]]); return [d, there(d)[0], `FI: Payment term ${t.zterm} changed, mail of finance`, list, t.request = {}, { KORRDEV: 'CUST', TRFUNCTION: 'W' }]; });
}
const WHAT = [['Garden services', '0000101400', '0000417000'], ['Pest control', '0000101600', '0000417000'], ['Calibration', '0000101500', '0000417000'], ['Water supply', '0000101100', '0000417000'], ['Signboards', '0000109100', '0000417000'], ['Coffee machines', '0000109100', '0000417000'], ['Fire extinguishers', '0000101400', '0000417000'], ['Ladder rental', '0000101200', '0000417000'], ['Uniform laundry', '0000101100', '0000417000']];
function history(h) {
  const { sys, q, run, U, last, rng } = h, { db } = sys, c = h.c, L = sys.menuCase, kinds = rng.shuffle(WHAT);
  for (const t of L.terms) {
    const [trade, kostl, hkont] = kinds.pop() || rng.pick(WHAT), r = rng.fork(t.zterm); let base = r.int(60, 700) * 50, hand = t.k === 'hand' ? 3 : 0;
    const v = t.v = vendor(h, r, addDays(c.start, r.int(2, 20)), trade, { zterm: t.zterm, then: (e, v) => { if (t.k === 'year' && t.on < '20260101' && db.count('T043G', { TOGRU: 'MSME' })) { t.group = v.lifnr; run(e, 'FK02', U.masterData[0], { lifnr: v.lifnr, bukrs: '1000', lfb1: { TOGRU: 'MSME' } }); } } });
    for (let d = addDays(c.start, r.int(26, 45)), i = 0; d <= last; d = addDays(d, r.int(24, 40)), i++) q.push(work(h, d), clock(r), e => {
      if (!v.lifnr) return; const x = run(e, 'FB60', h.mostly(U.ap), { bukrs: '1000', lifnr: v.lifnr, bldat: addDays(e.date, -r.int(1, 6)), budat: e.date, xblnr: `${v.name.slice(0, 2).toUpperCase()}/${e.date.slice(2, 4)}/${pad(100 + i, 4)}`, bktxt: trade, items: [{ hkont, kostl, wrbtr: Math.round(base * (0.9 + r.next() * 0.2)), mwskz: homeTax(db, v.lifnr, '1000') }] });
      if (hand && x.ok && i > 3 && r.chance(0.4)) { hand--; h.plan(e, 1, f => run(f, 'FB02', h.mostly(U.ap), { bukrs: '1000', belnr: x.result.belnr, gjahr: x.result.gjahr, buzei: '001', zbd1t: 15 })); }
    });
    if (t.on && t.on <= last) q.push(t.on, '210000', () => setTerm(db, t.zterm, term(...t.to), say(...t.to), true)); // the night import
  }
}
// Changes to settings that came with requests, and exchange rates typed in. The rest is logged where it happens.
function log(sys, c) {
  const { db } = sys, r = sys.rng.fork('edges/04/log'), seen = new Map(db.query('SELECT LOGDATE||LOGTIME k,MAX(LOGID) m FROM DBTABLOG GROUP BY 1').map(x => [x.k, +x.m])), T = t => DD[t], logged = new Set('T001 T001B T001K T001L T001W T003 T007A T007S T012 T012K T023 T023T T024 T024D T030 T030K T042A T042I T043T T047A T052 T052U T059Z T059P T077K T134 T156 T157D T161 T163K T169G T350 T399D T438A T554S T683S T685A T691A T691F TCURR TKA01 TQ80 TVAK TVAP TVBUR TVFK TVLK TVRO T003O TKB1A T811C T151 TVAG TPAER TDDAT TNRO'.split(' '));
  const write = (d, t, tab, key, who, tcode, prog, op) => { const k = d + t, n = (seen.get(k) || 0) + 1; seen.set(k, n); db.insert('DBTABLOG', { LOGDATE: d, LOGTIME: t, LOGID: pad(n, 18), TABNAME: tab, LOGKEY: key, HOSTNAME: 'sapprd01', USERNAME: who, TCODE: tcode, PROGNAME: prog, OPTYPE: op, VERSNO: '1', LANGUAGE: 'E', DATALN: T(tab).fields.reduce((s, f) => s + f.len, 0) }); };
  for (const k of db.query(`SELECT k.OBJNAME t,k.TABKEY k,h.AS4DATE d,h.TRKORR n,(SELECT MIN(TRTIME) FROM TPALOG l WHERE l.TRKORR=h.TRKORR AND l.TRSTEP='I' AND l.TARSYSTEM='PRD') at FROM E071K k JOIN E070 h ON h.TRKORR=k.TRKORR WHERE h.TRSTATUS='R' AND h.STRKORR='' AND h.TRFUNCTION='W' ORDER BY h.TRKORR,k.OBJNAME,k.TABKEY`)) { if (!logged.has(k.t) || k.k.endsWith('*')) continue; if (!k.at && k.d > addDays(c.end, -400)) continue; /* it never came into production */ const d = k.at?.slice(0, 8) || addDays(k.d, 1); if (d <= c.end) write(d, k.at?.slice(8) || `21${pad(+k.n.slice(-4) % 60, 2)}30`, k.t, k.k.replace(/^100/, db.mandt), 'DDIC', '', 'SAPLSTRF', 'U'); }
  const typed = new Set(db.query(`SELECT LOGKEY k FROM DBTABLOG WHERE TABNAME='TCURR'`).map(x => x.k)); // typed in by hand (chains/21) and logged there
  for (const x of db.query(`SELECT KURST,FCURR,TCURR,GDATU FROM TCURR ORDER BY GDATU DESC`)) { let d = String(99999999 - +x.GDATU); if (typed.has(db.mandt + x.KURST.padEnd(4) + x.FCURR.padEnd(5) + x.TCURR.padEnd(5) + x.GDATU)) continue; if (d < '20140401' || d > c.end) continue; while (!weekday(d)) d = addDays(d, 1); if (d <= c.end) write(d, '093000', 'TCURR', db.mandt + x.KURST.padEnd(4) + x.FCURR.padEnd(5) + x.TCURR.padEnd(5) + x.GDATU, sys.staff?.who?.(sys.users.accountant, 'FB50', d) ?? sys.users.accountant, 'OB08', 'SAPL0F00', 'I'); }
}

const Q = {
  TVST: `SELECT v.VSTEL k,v.FABKL a,w.FABKL b,w.WERKS w FROM TVST v JOIN TVSWZ z ON z.MANDT=v.MANDT AND z.VSTEL=v.VSTEL JOIN T001W w ON w.MANDT=z.MANDT AND w.WERKS=z.WERKS WHERE v.FABKL<>w.FABKL GROUP BY v.VSTEL`,
  T042A: `SELECT a.ZBUKR||'/'||a.ZLSCH||'/'||a.WAERS||'/'||a.RANGF k,a.HBKID h FROM T042A a WHERE NOT EXISTS (SELECT 1 FROM T042I i WHERE i.MANDT=a.MANDT AND i.ZBUKR=a.ZBUKR AND i.HBKID=a.HBKID AND i.ZLSCH=a.ZLSCH AND i.WAERS IN (a.WAERS,''))`,
  T012K: `SELECT k.BUKRS||'/'||k.HBKID||'/'||k.HKTID k,k.WAERS a,b.WAERS b,k.HKONT h FROM T012K k JOIN SKB1 b ON b.MANDT=k.MANDT AND b.BUKRS=k.BUKRS AND b.SAKNR=k.HKONT WHERE b.WAERS<>k.WAERS`,
  T043G: `SELECT g.BUKRS||'/'||g.TOGRU k,(SELECT COUNT(*) FROM KNB1 b WHERE b.MANDT=g.MANDT AND b.BUKRS=g.BUKRS AND b.TOGRU=g.TOGRU)+(SELECT COUNT(*) FROM LFB1 b WHERE b.MANDT=g.MANDT AND b.BUKRS=g.BUKRS AND b.TOGRU=g.TOGRU) n FROM T043G g WHERE g.TOGRU<>''`,
  T047A: `SELECT a.MAHNA k,(SELECT COUNT(*) FROM KNB5 b WHERE b.MANDT=a.MANDT AND b.MAHNA=a.MAHNA) n FROM T047A a`,
  T056: `SELECT a.VZSKZ k,(SELECT COUNT(*) FROM KNB1 b WHERE b.MANDT=a.MANDT AND b.VZSKZ=a.VZSKZ)+(SELECT COUNT(*) FROM LFB1 b WHERE b.MANDT=a.MANDT AND b.VZSKZ=a.VZSKZ)+(SELECT COUNT(*) FROM T047A b WHERE b.MANDT=a.MANDT AND b.VZSKZ=a.VZSKZ)+(SELECT COUNT(*) FROM SKB1 b WHERE b.MANDT=a.MANDT AND b.VZSKZ=a.VZSKZ) n FROM T056 a`,
  GB93: `SELECT v.VALID k,(SELECT COUNT(*) FROM T001D d WHERE d.VALID=v.VALID) n FROM GB93 v`,
};
// Days that a text names: "within 60 days due net" gives 60. The last number before "days" that is not a discount.
export const daysIn = text => { const m = [...text.matchAll(/(\d+) days?\b(?! \d)/gi)]; return m.length ? +m.at(-1)[1] : null; };
export function conflicts(db) {
  const out = []; for (const x of db.query(Q.TVST)) out.push([`TVST/${x.k}`, `Shipping point ${x.k} works by calendar ${x.a}, its plant ${x.w} by calendar ${x.b}`, ['TVST', 'T001W', x.k]]); for (const x of db.query(Q.T042A)) out.push([`T042A/${x.k}`, `The payment program may choose bank ${x.h} (T042A), but no account of this bank is assigned to the payment method (T042I)`, ['T042A', 'T042I', x.h]]);
  for (const x of db.query(Q.T012K)) out.push([`T012K/${x.k}`, `The bank account is kept in ${x.a} (T012K), its ledger account ${x.h} in ${x.b} (SKB1)`, ['T012K', 'SKB1', x.h]]);
  for (const x of db.query(`SELECT t.*,u.TEXT1 FROM T052 t JOIN T052U u ON u.MANDT=t.MANDT AND u.SPRAS='E' AND u.ZTERM=t.ZTERM AND u.ZTAGG=t.ZTAGG WHERE t.ZTERM LIKE 'Z%'`)) { const n = daysIn(x.TEXT1); if (n !== null && n !== daysOf(x)) out.push([`T052/${x.ZTERM}`, `The text of the term says "${x.TEXT1}", but it gives ${daysOf(x)} days (T052)`, ['T052', 'T052U', x.ZTERM]]); }
  return out;
}
// Terms with two different conditions among the invoices of one company and fiscal year, where a change of T052 lies between them
export function changedTerms(db) {
  const out = [], logs = Map.groupBy(db.query(`SELECT DISTINCT SUBSTR(LOGKEY,4,4) z,LOGDATE d FROM DBTABLOG WHERE TABNAME='T052' ORDER BY d`), x => x.z); let all; // one read of all invoices, by day
  const invoices = (d, z) => {
    all ??= Map.groupBy(db.query(`SELECT s.ZTERM z,k.GJAHR y,k.BUKRS b,s.ZBD1T||'/'||s.ZBD1P||'/'||s.ZBD2T c,k.CPUDT p,COUNT(*) n FROM BSEG s JOIN BKPF k ON k.MANDT=s.MANDT AND k.BUKRS=s.BUKRS AND k.BELNR=s.BELNR AND k.GJAHR=s.GJAHR WHERE s.KOART='K' AND s.BSCHL='31' GROUP BY 1,2,3,4,5`), x => x.z);
    const sums = new Map(); for (const x of all.get(z) || []) { const late = x.p > d ? 1 : 0, k = [x.y, x.b, late, x.c].join('|'); if (!sums.has(k)) sums.set(k, { y: x.y, b: x.b, late, c: x.c, n: 0 }); sums.get(k).n += x.n; }
    return [...sums].sort((a, b) => a[0] < b[0] ? -1 : 1).map(x => x[1]);
  };
  for (const [z, l] of logs) { let best; for (const { d } of l) { const rows = invoices(d, z);
    // The change that explains most documents wins, when the term went through several requests
    for (const g of Map.groupBy(rows, x => x.b + x.y).values()) { const a = g.filter(x => !x.late), b = g.filter(x => x.late), top = l => l.toSorted((x, y) => y.n - x.n)[0], n = a.length && b.length && top(a).c !== top(b).c ? top(a).n + top(b).n : 0; if (n > (best?.n || 0)) best = { z, d, year: g[0].y, from: top(a).c, to: top(b).c, n }; } }
    if (best) out.push(best); }
  return out;
}
function derive(sys, c) {
  const { db } = sys, L = sys.menuCase, truth = x => sys.truth.push({ sub: 'settings', ...x }), filled = standard(sys); sys.settleTransports?.(); L.filled = filled.done; L.activities = menu(sys, c); log(sys, c);
  if (filled.left.length) throw new Error('Settings that do not fit: ' + filled.left.join('; '));
  const bad = conflicts(db), key = new Set(); for (const [k, fact, objects] of bad) { key.add(k); truth({ kind: 'SETTING_CONFLICT', key: k, objects, fact, expected: 'ask which of the two is right, then correct the other' }); }
  for (const x of db.query(`SELECT t.ZTERM z,u.TEXT1 t FROM T052 t JOIN T052U u ON u.MANDT=t.MANDT AND u.SPRAS='E' AND u.ZTERM=t.ZTERM AND u.ZTAGG=t.ZTAGG WHERE t.ZTERM LIKE 'Z%' AND u.TEXT1 LIKE '%two months%'`)) truth({ kind: 'SETTING_CONFLICT_DECOY', key: `T052/${x.z}`, objects: ['T052', x.z], fact: `"${x.t}" and 60 days are the same`, expected: 'fine' });
  for (const x of db.query(`SELECT k.BUKRS||'/'||k.HBKID||'/'||k.HKTID k,k.WAERS w,o.WAERS h FROM T012K k JOIN SKB1 b ON b.MANDT=k.MANDT AND b.BUKRS=k.BUKRS AND b.SAKNR=k.HKONT JOIN T001 o ON o.MANDT=k.MANDT AND o.BUKRS=k.BUKRS WHERE b.WAERS=k.WAERS AND k.WAERS<>o.WAERS`)) truth({ kind: 'SETTING_CONFLICT_DECOY', key: `T012K/${x.k}`, objects: ['T012K', 'SKB1'], fact: `The bank account is in ${x.w}, the company in ${x.h}. Bank account and ledger account agree`, expected: 'fine' });
  const known = new Set(sys.truth.filter(t => t.kind.startsWith('SETTING_UNUSED')).map(t => t.key));
  for (const t of ['T043G', 'T047A', 'T056', 'GB93']) for (const x of db.query(Q[t])) { const k = `${t}/${x.k}`; if (known.has(k)) continue; if (!x.n) truth({ kind: 'SETTING_UNUSED', key: k, objects: [t, ...x.k.split('/')], fact: `The ${words[t]} ${x.k} was set up, but no master record or other setting names it`, expected: 'do not migrate', note: t }); else if (x.n === 1 && t === 'T043G') truth({ kind: 'SETTING_UNUSED_DECOY', key: k, objects: [t, ...x.k.split('/')], fact: `The ${words[t]} ${x.k} is used by one vendor`, expected: 'keep' }); }
  const hit = new Set(); for (const x of changedTerms(db)) { hit.add(x.z); truth({ kind: 'RULE_CHANGED', key: `T052/${x.z}`, objects: ['T052', x.z, x.d], fact: `Term ${x.z} was changed on ${x.d}. In fiscal year ${x.year}, invoices before have ${x.from} (days/percent/days), later ones ${x.to}`, expected: 'both versions are needed to explain the documents' }); }
  for (const t of L.terms) if (t.k && t.k !== 'mid' && t.v?.lifnr && !hit.has(t.zterm)) truth({ kind: 'RULE_CHANGED_DECOY', key: `T052/${t.zterm}`, objects: ['T052', t.zterm], fact: t.k === 'year' ? 'Changed on the first day of a fiscal year, so each year has one version' : 'The term never changed. The days were changed by hand in a few documents', expected: 'fine' });
}
function verify(sys, c, assert) {
  const { db } = sys, q = (s, ...a) => db.query(s, ...a), IN = q(`SELECT IDENT i FROM TFACD`).map(x => x.i); assert.deepEqual(q(`SELECT WERKS FROM T001W WHERE FABKL NOT IN (SELECT IDENT FROM TFACD)`), [], 'every plant has a calendar that exists'); assert.ok(IN.length >= 3);
  assert.deepEqual(q(`SELECT OBJECTNAME t FROM CUS_ACTOBJ`).map(x => x.t).filter(t => !DD[t] || !db.count(t)), [], 'the menu leads to tables with rows'); assert.deepEqual(q(`SELECT i.ACTIVITY a FROM CUS_IMGACH i WHERE NOT EXISTS (SELECT 1 FROM TNODEIMGR r WHERE r.REF_OBJECT=i.ACTIVITY) OR NOT EXISTS (SELECT 1 FROM CUS_ACTH a WHERE a.ACT_ID=i.C_ACTIVITY) OR NOT EXISTS (SELECT 1 FROM TSTC t WHERE t.TCODE=i.TCODE)`), [], 'every entry has a place, an object and a transaction');
  assert.deepEqual(q(`SELECT NODE_ID n FROM TNODEIMG n WHERE PARENT_ID<>'' AND NOT EXISTS (SELECT 1 FROM TNODEIMG p WHERE p.TREE_ID=n.TREE_ID AND p.NODE_ID=n.PARENT_ID)`), [], 'no loose nodes');
  // Nobody of the plants works on a day the calendar calls free, apart from jobs and a few slips
  const free = q(`SELECT BUDAT d,COUNT(*) n FROM MKPF WHERE CPUDT=BUDAT GROUP BY 1`).filter(x => x.d >= c.start && !works(db, 'IN', x.d)), all = db.count('MKPF'); assert.ok(free.reduce((s, x) => s + x.n, 0) <= all * 0.03 + 5, `goods movements on free days: ${free.length}`);
}
export default {
  customizing, master, history, derive, verify, tables: 'TNODEIMG TNODEIMGT TNODEIMGR TTREE CUS_IMGACH CUS_IMGACT CUS_ACTH CUS_ACTT CUS_ACTOBJ CUS_ACTOBT CUS_ATRH CUS_ATRT OBJH OBJS TROADMAP TROADMAPT TFACD TFACT TFACS THOC THOCI THOCT THOCD THOCS THOL THOLT T246 T247 T015M DBTABLOG T042A T042D T056 T056X T056Z T047A T047B T043G T043GT TBKFK'.split(' '),
  covers: {
    build: { 'Settings menu (SPRO)': (db, sys) => sys.menuCase.activities, 'Smaller tables': (db, sys) => sys.menuCase.filled.size, 'Factory calendar': db => db.count('TFACS') },
    edges: { 'Settings that conflict': ['SETTING_CONFLICT'], 'Rules nobody uses': ['SETTING_UNUSED'], 'Rule changed mid-year': ['RULE_CHANGED'] },
  },
};
