// Row 15, size and age: monthly totals back to April 2014, archive information structures, index definitions, more orders per day as an option (build --size).
// Edge cases: programs that read a big table without an index, logs that nobody deletes, open items that point to an archived document, leftovers of the takeover from the old system in 2014.
import { addDays, fiscal, pad, weekday } from '../../core/util.js';
import { ACC } from '../../setup/company.js';
import { build } from '../../landscape/abap/catalogue.js';
import { statements, outside } from '../../landscape/abap/parse.js';
import { pack } from '../../connector/clusters.js';
import { creator } from '../sales/late.js';
import { acc, glAccount, put } from '../kit.js';
import { olderYears, START } from './age/years.js';
import { clock } from './own.js';

const WHOLE = new Set(['EA', 'PC', 'NOS', 'ST', 'ROL', 'SET']);
const E = { SPRAS: 'E' }, TAKEOVER = [[399991, 'Take-over vendor balances 2014'], [399992, 'Take-over customer balances 2014']];
export const PER_DAY = 9; // orders of one more company of this size on a working day

function customizing(sys, c) {
  const r = sys.rng.fork('edges/15/accounts'), by = d => creator(c, r, d, 'accountant');
  for (const [saknr, text] of TAKEOVER) glAccount(sys, { saknr, text, type: 'B', fstag: 'G006', on: '20140311', by: by('20140311'), bukrs: '1000' });
  for (const [saknr, text] of [[175020, 'Output excise (old)'], [175021, 'Output VAT (old)'], [175022, 'Output CST (old)']]) for (const bukrs of ['1000', '2000']) glAccount(sys, { saknr, text, type: 'B', on: '20140324', by: by('20140324'), bukrs });
}
// The two accounts of the takeover never came to zero. Together they do, so nobody saw it in the balance sheet. simulation/past.js takes the amounts over as an opening balance.
function opening(sys) {
  const r = sys.rng.fork('edges/15/takeover'), v = Math.round(r.int(21000, 94000) * 100 + r.int(1, 99)) / 100, { gjahr, monat } = fiscal('20241130');
  TAKEOVER.forEach(([a], i) => { const x = i ? v : -v; sys.db.insert('GLT0', { RLDNR: '00', RRCTY: '0', RVERS: '001', RBUSA: '', RPMAX: '016', BUKRS: '1000', RYEAR: gjahr, RACCT: acc(a), RTCUR: 'INR', DRCRK: i ? 'S' : 'H', ['HSL' + monat]: x, ['TSL' + monat]: x }); });
}

// A larger company: size 2 brings another nine purchase orders on every working day, with receipts, bills and payments. They are bought for departments, so stock and production stay as they are.
function history(h) {
  const { sys, q, rng, last, off, mats, vendors, order, stock } = h, more = Math.max(0, (sys.size || 1) - 1); if (!more) return;
  const ready = (x, d) => !x?.from || x.from <= d, fit = stock.rows.filter(x => x.year && x.src.length && vendors.get(x.src[0].lifnr).group !== 'ZIMP'); if (!fit.length) return;
  let owed = 0;
  for (let d = h.c.start; d <= last; d = addDays(d, 1)) {
    if (off(d)) continue; owed += PER_DAY * more * (weekday(d) === 6 ? 0.15 : 1) * (0.7 + rng.next() * 0.6);
    for (; owed >= 1; owed--) q.push(d, clock(rng, 9, 17), e => {
      const x = rng.pick(fit), s = x.src.find(s => ready(s, e.date) && ready(vendors.get(s.lifnr), e.date) && ready(mats.get(s.matnr), e.date)); if (!s) return;
      const others = rng.shuffle(fit.filter(y => y !== x && y.werks === x.werks && y.src.some(t => t.lifnr === s.lifnr))).slice(0, rng.weighted([[0, 6], [1, 3], [3, 1]]));
      const want = [x, ...others].map(y => { const t = y.src.find(t => t.lifnr === s.lifnr), m = mats.get(t.matnr), n = Math.exp(rng.next() * 3) * 1500 / (t.netpr / (t.peinh || 1)); return { s: t, menge: WHOLE.has(m.meins) ? Math.max(1, Math.round(n)) : Math.max(1, Math.round(n * 10) / 10) }; });
      if (order(e, { want, knttp: 'K' })) sys.edges.more = (sys.edges.more || 0) + 1;
    });
  }
}

// ---------- What twelve years leave behind ----------
// Indexes that SAP delivers besides the key. A read that names none of their first fields goes through the whole table.
const INDEXES = { MSEG: [['M', 'MANDT MATNR WERKS LGORT BWART SOBKZ'], ['R', 'MANDT RSNUM']], COEP: [['1', 'MANDT LEDNR OBJNR GJAHR WRTTP KSTAR']], EKPO: [['1', 'MANDT MATNR WERKS BSTYP LOEKZ ELIKZ MATKL']], EKKO: [['1', 'MANDT LIFNR EKORG EKGRP BEDAT']], BKPF: [['1', 'MANDT BUKRS BSTAT XBLNR'], ['2', 'MANDT BUKRS BSTAT BUDAT BLART']], RBKP: [['2', 'MANDT LIFNR BLDAT']], MKPF: [['BUD', 'MANDT BUDAT MBLNR']], AUFK: [['B', 'MANDT OBJNR']] };
// The key fields that lead: bseg and cdpos are cluster tables and have no index of their own at all
const BIG = { MSEG: ['MBLNR'], BSEG: ['BUKRS'], COEP: ['KOKRS'], CDPOS: ['OBJECTCLAS'], EDID4: ['DOCNUM'], EDIDS: ['DOCNUM'] };
const SKIP = new Set(['MANDT', 'LEDNR']);
// Reads of a big table whose condition names no first field: [table, fields in the condition]
export function slowReads(text, indexed) {
  const out = []; for (const s of statements(text)) {
    const t = outside(s.text, x => x.toUpperCase()), m = /^SELECT\b.*?\bFROM (\w+)(?: AS (\w+))?/.exec(t); if (!m || !BIG[m[1]] || / JOIN /.test(t)) continue;
    const where = /\bWHERE (.*)$/.exec(t)?.[1] || '', fields = [...where.matchAll(/(?:^|[\s(])(?:\w+~)?([A-Z]\w*)\s*(?:=|EQ|IN|LIKE|BETWEEN|<>|NE|>=|<=|>|<|GE|LE|GT|LT)(?=[\s(])/g)].map(x => x[1]), exact = [...where.matchAll(/(?:^|[\s(])(?:\w+~)?([A-Z]\w*)\s*(?:=|EQ|IN)(?=[\s(])/g)].map(x => x[1]);
    if (![...BIG[m[1]], ...(indexed.get(m[1]) || [])].some(f => exact.includes(f))) out.push([m[1], [...new Set(fields)]]);
  } return out;
}
export const firstFields = db => { const out = new Map(), seen = new Set(); for (const x of db.select('DD17S', { AS4LOCAL: 'A' }, { order: 'SQLTAB, INDEXNAME, POSITION' })) { const k = x.SQLTAB + '/' + x.INDEXNAME; if (SKIP.has(x.FIELDNAME) || seen.has(k)) continue; seen.add(k); out.set(x.SQLTAB, [...(out.get(x.SQLTAB) || []), x.FIELDNAME]); } return out; };

// SARI: which archive files can be searched by document. The tables behind them are made by SAP in each system.
const STRUCTURES = [['SAP_FI_DOC_002', 'FI_DOCUMNT', 'SAP_FI_DOC_002', 'ZARIXFI1', 'BUKRS BELNR GJAHR BLART BLDAT BUDAT XBLNR'], ['SAP_MATBEL_MKPF', 'MM_MATBEL', 'SAP_MATBEL_MKPF', 'ZARIXMM1', 'MBLNR MJAHR BLDAT BUDAT'], ['SAP_SD_VBAK_001', 'SD_VBAK', 'SAP_SD_VBAK_001', 'ZARIXSD1', 'VBELN KUNNR ERDAT AUART'], ['SAP_SD_VBRK_001', 'SD_VBRK', 'SAP_SD_VBRK_001', 'ZARIXSD2', 'VBELN KUNRG FKDAT FKART']];
const OF = { FI_DOCUMNT: 'BKPF', MM_MATBEL: 'MKPF', SD_VBAK: 'VBAK', SD_VBRK: 'VBRK' };

const GROUPS = [['MIG_MATERIAL', 'MM', 2], ['MIG_ROUTINGS', 'PP', 1], ['MIG_DEALERS', 'SD', 1], ['MIG_COSTCTR', 'CO', 1]]; // session, area of the load program, how many
function after(sys, c) {
  const { db } = sys, r = sys.rng.fork('edges/15'), end = c.end, A = sys.age = {};
  A.years = olderYears(sys, Math.max(START, +end.slice(0, 4) + 1 - (sys.years || 13)));
  for (const [t, list] of Object.entries(INDEXES)) for (const [n, fields] of list) { put(sys, 'DD12L', { SQLTAB: t, INDEXNAME: n, AS4LOCAL: 'A', AS4USER: 'SAP', AS4DATE: '20130412' }); fields.split(' ').forEach((FIELDNAME, i) => put(sys, 'DD17S', { SQLTAB: t, INDEXNAME: n, POSITION: pad(i + 1, 4), AS4LOCAL: 'A', FIELDNAME })); }
  for (const [n, obj, key, gen, fields] of STRUCTURES) if (db.count('ADMI_RUN', { OBJECT: obj })) { put(sys, 'AIND_STR1', { ARCHINDEX: n, ITYPE: 'I', OTYP: 'O', OBJECT: obj, SKEY: key, FILEFIELD: 'D', OFFSFIELD: 'D' }); put(sys, 'AIND_STR2', { ARCHINDEX: n, ACTIVE: 'X', GENTAB: gen, PROGID: `/1BCDWB/${gen}`, RW_ENABLED: 'X' }); fields.split(' ').forEach((f, i) => put(sys, 'AIND_STR3', { ARCHINDEX: n, ITYPE: 'I', FLDNR: pad(i + 1, 4), FIELDNAME: f, KEYFLAG: i < 2 ? 'X' : '', REFTAB: OF[obj], REFFIELD: f })); }

  // Logs that were written to stay for ever, and they do: first the price list that goes to the dealers every week.
  const O = { OBJECT: 'ZPRICELIST' }, ALPROG = db.query("SELECT NAME n FROM TRDIR WHERE NAME LIKE 'Z%APPL_LOG%CP'")[0]?.n || 'SAPMSSY1'; put(sys, 'BALOBJ', O); put(sys, 'BALOBJT', { ...E, ...O, OBJTXT: 'Price list for the dealers' }); let nr = 1000;
  for (let d = addDays('20150105', r.int(0, 3) * 7); d <= end; d = addDays(d, 7)) {
    const n = r.int(180, 420), t = `0${r.int(2, 4)}${pad(r.int(0, 59), 2)}${pad(r.int(0, 59), 2)}`, bad = r.chance(0.15), LOG_HANDLE = Array.from({ length: 22 }, () => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'[r.int(0, 61)]).join(''), msgs = [['S', '00', '001', `${n} prices sent`], ...(bad ? [['W', '00', '001', `${r.int(1, 9)} materials without a price`]] : [])];
    db.insert('BALHDR', { LOGNUMBER: pad(nr += r.int(5, 20), 20), ...O, ALDATE: d, ALTIME: t, ALUSER: sys.users.batch, ALPROG, ALMODE: 'B', ALDATE_DEL: '99991231', LOG_HANDLE, MSG_CNT_AL: msgs.length, MSG_CNT_W: bad ? 1 : 0, MSG_CNT_S: 1, LAST_MSGNR: msgs.length, CLIENT_CRE: '800', DB_VERSION: '0001', TIM_STMP: +(d + t) });
    const hex = pack(msgs).join(''); for (let i = 0, s = 0; i < hex.length; i += 1024, s++) db.insert('BALDAT', { RELID: 'AL', LOG_HANDLE, BLOCK: 0, SRTF2: s, CLUSTR: Math.min(512, (hex.length - i) / 2), CLUSTD: hex.slice(i, i + 1024) });
  }

  for (const [OBJECT, text, from, step, warn, msg, keep] of [['ZSCALE', 'Lorry scale', '20170612', 3, 1, 'weighings read'], ['ZBANKSTMT', 'Bank statement', '20180409', 4, 1, 'lines of the statement booked'], ['ZDEALERSTK', 'Stock of the dealers', '20190701', 5, .4, 'stock reports read'], ['ZMRPMAIL', 'Mail to the planners', '20160905', 7, 1, 'mails to planners sent'], ['ZEWAYBILL', 'E-way bills', '20180601', 4, .5, 'e-way bills made'], ['ZLABEL', 'Label printer', '', 6, 1, 'labels printed', 60], ['ZGATE', 'Gate register', '', 4, 1, 'lorries at the gate', 45]]) {
    const o = { OBJECT }, s = r.fork(OBJECT); if (from && s.chance(.08)) continue; put(sys, 'BALOBJ', o); put(sys, 'BALOBJT', { ...E, ...o, OBJTXT: text }); // keep: these expire
    for (let d = from ? addDays(from, s.int(0, 90)) : addDays(end, -keep); d <= end; d = addDays(d, step + s.int(0, 2))) { const LOG_HANDLE = Array.from({ length: 22 }, () => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'[s.int(0, 61)]).join(''), t = `${pad(s.int(0, 22), 2)}${pad(s.int(0, 59), 2)}${pad(s.int(0, 59), 2)}`, bad = s.chance(warn * .1);
      db.insert('BALHDR', { LOGNUMBER: pad(nr += s.int(1, 3), 20), ...o, ALDATE: d, ALTIME: t, ALUSER: sys.users.batch, ALPROG, ALMODE: 'B', ALDATE_DEL: from ? '99991231' : addDays(d, 90), LOG_HANDLE, MSG_CNT_AL: 1, MSG_CNT_W: +bad, MSG_CNT_S: +!bad, LAST_MSGNR: 1, CLIENT_CRE: '800', DB_VERSION: '0001', TIM_STMP: +(d + t) });
      const hex = pack([[bad ? 'W' : 'S', '00', '001', `${s.int(2, 90)} ${msg}`]]).join(''); db.insert('BALDAT', { RELID: 'AL', LOG_HANDLE, BLOCK: 0, SRTF2: 0, CLUSTR: hex.length / 2, CLUSTD: hex }); } }

  // Later charges of suppliers for a bill of the year before, which is in the archive
  const old = db.query(`SELECT * FROM BSIK WHERE BUKRS IN ('1000','2000') AND BLART='KR' AND REBZG='' AND UMSKZ='' AND BUDAT BETWEEN '20240401' AND '20241130' AND LIFNR>='0000100000' ORDER BY DMBTR, BELNR LIMIT 24`), used = new Set();
  for (const i of r.shuffle(old).slice(0, r.int(6, 8))) {
    let nr; do nr = pad(1900000000 + r.int(200, 2900), 10); while (used.has(nr) || db.count('BKPF', { BUKRS: i.BUKRS, BELNR: nr, GJAHR: '2023' })); used.add(nr);
    const k = { BUKRS: i.BUKRS, BELNR: i.BELNR, GJAHR: i.GJAHR, BUZEI: i.BUZEI }, x = { REBZG: nr, REBZJ: '2023', REBZZ: '001' }; db.update('BSIK', { ...k, LIFNR: i.LIFNR, UMSKS: i.UMSKS, UMSKZ: i.UMSKZ, AUGDT: i.AUGDT, AUGBL: i.AUGBL, ZUONR: i.ZUONR }, x); db.update('BSEG', k, x);
  }

  // Sessions of the takeover. Two groups were made and never run.
  const loads = build(sys.seed).objects.filter(o => o.t === 'P' && o.once);
  for (const [GROUPID, area, n] of r.shuffle(GROUPS).filter(g => loads.some(o => o.area === g[1])).slice(0, 2)) for (let k = 0; k < n; k++) {
    const o = loads.find(o => o.area === area), day = o.on > '20140318' ? o.on : '20140318', t = r.int(12, 60), QID = `${day}${clock(r, 10, 18)}${pad(r.int(0, 999999), 6)}`;
    db.insert('APQI', { DESTSYS: 'PRD', DESTAPP: 'BDC', DATATYP: 'BDC', MANDANT: '800', GROUPID, PROGID: o.name, QATTRIB: '', QID, QSTATE: '', USERID: o.by, CREATOR: o.by, CREDATE: day, CRETIME: QID.slice(8, 14), TRANSCNT: t, TRANSCNTE: 0, TRANSCNTF: 0, QERASE: 'X' });
    for (let x = 1; x <= t; x++) db.insert('APQD', { QID, TRANS: x, BLOCK: 1, SEGMT: 1, MSGCOUNT: r.int(2, 5), VARLEN: r.int(180, 1900) });
  }
}

// ---------- The rules ----------
const num = v => Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2 });
function derive(sys, c) {
  const { db } = sys, q = (s, ...a) => db.query(s, ...a), add = (kind, sub, key, objects, fact, expected) => sys.truth.push({ kind, sub, key, objects, fact, expected }), ago = addDays(c.end, -730);
  const indexed = firstFields(db), ran = new Set([...sys.usage.keys()].map(k => k.split('|')).filter(k => k[0] === 'R').map(k => k[1])), size = new Map(Object.keys(BIG).map(t => [t, db.count(t)]));
  for (const o of build(sys.seed).objects) if (o.t === 'P' && ran.has(o.name)) {
    const slow = slowReads(o.text, indexed); if (slow.length) add('SLOW_READ', 'code', o.name, [o.name, ...new Set(slow.map(x => x[0]))], `${o.title}: reads ${[...new Set(slow.map(([t, f]) => `${t} (${size.get(t).toLocaleString('en-IN')} rows) by ${f.join(', ') || 'nothing'}`))].join(' and ')}. No key and no index begins with these fields, so every run goes through the whole table`, 'read by a key or index field');
    else if (o.edge?.slowFine) add('SLOW_READ_DECOY', 'code', o.name, [o.name, o.edge.slowFine], `Reads ${o.edge.slowFine} by document number and year, the first fields of its key`, 'fine');
  }
  const log = (key, objects, n, first, text) => { if (n > 100) add('LOG_NOT_CLEANED', 'software', key, objects, `${n.toLocaleString('en-IN')} entries are older than two years, the oldest from ${first}. ${text}`, 'archive or delete before the conversion'); };
  { const x = q('SELECT COUNT(*) n, MIN(LOGDATE) d FROM DBTABLOG WHERE LOGDATE<?', ago)[0]; if (!q("SELECT COUNT(*) n FROM TBTCP WHERE PROGNAME IN ('RSTBPDEL','RSARCHD')")[0].n) log('DBTABLOG', ['DBTABLOG', 'RSTBPDEL'], x.n, x.d, 'No job deletes the log of table changes (RSTBPDEL) and no archive run took it'); }
  for (const x of q('SELECT OBJECT o, COUNT(*) n, SUM(ALDATE<?) old, MIN(ALDATE) d, MAX(ALDATE_DEL) e FROM BALHDR GROUP BY 1 ORDER BY 1', ago)) if (x.old > 100) log(`BALHDR/${x.o}`, ['BALHDR', x.o], x.old, x.d, 'The logs never expire (ALDATE_DEL 31.12.9999), so the deletion run (SBAL_DELETE) leaves them'); else if (x.d > addDays(c.end, -100)) add('LOG_NOT_CLEANED_DECOY', 'software', `BALHDR/${x.o}`, ['BALHDR', x.o], `The oldest of ${x.n} logs is from ${x.d}, each expires after 90 days`, 'fine');
  let fine = 0; for (const [t, p] of [['BSIK', 'LIFNR'], ['BSID', 'KUNNR']]) for (const x of q(`SELECT BUKRS b, BELNR n, GJAHR y, BUZEI z, ${p} p, REBZG o, REBZJ oy, DMBTR v, WAERS w, (SELECT COUNT(*) FROM BKPF k WHERE k.MANDT=i.MANDT AND k.BUKRS=i.BUKRS AND k.BELNR=i.REBZG AND k.GJAHR=i.REBZJ) there FROM ${t} i WHERE REBZG<>'' ORDER BY 1,3,2,4`)) {
    const key = `${x.b}/${x.n}/${x.y}/${x.z}`, objects = [`${x.b}/${x.n}/${x.y}`, x.p, x.o]; if (!x.there) add('ARCHIVED_REFERENCE', 'transactions', key, objects, `The open item of ${x.p} belongs to document ${x.o} of ${x.oy}, which is only in the archive (run to 30.11.2024, object FI_DOCUMNT)`, 'clear it, or take the archived document along for reading'); else if (fine++ < 3) add('ARCHIVED_REFERENCE_DECOY', 'transactions', key, objects, `Document ${x.o} of ${x.oy} is still in the system`, 'fine');
  }
  // The takeover of 2014
  const year = q("SELECT MAX(RYEAR) y FROM GLT0 WHERE BUKRS='1000'")[0].y, sums = ['VT', ...Array.from({ length: 16 }, (_, i) => pad(i + 1, 2))].map(m => 'HSL' + m).join('+'), balance = a => q(`SELECT ROUND(COALESCE(SUM(${sums}),0),2) v FROM GLT0 WHERE BUKRS='1000' AND RYEAR=? AND RACCT=?`, year, a)[0].v;
  for (const x of q("SELECT t.SAKNR a, t.TXT50 t FROM SKAT t JOIN SKB1 b ON b.MANDT=t.MANDT AND b.SAKNR=t.SAKNR AND b.BUKRS='1000' WHERE t.SPRAS='E' AND t.KTOPL='RPCA' AND lower(t.TXT50) LIKE '%take-over%' ORDER BY 1")) { const v = balance(x.a); if (v) add('MIGRATION_LEFTOVER', 'master', `SKB1/1000/${x.a}`, [x.a], `Account ${x.a} (${x.t}) still has ${num(v)} INR. It was only for the takeover and should be zero`, 'clear the difference before the conversion'); else add('MIGRATION_LEFTOVER_DECOY', 'master', `SKB1/1000/${x.a}`, [x.a], `${x.t}: used for the opening stock and back to zero`, 'fine'); }
  for (const x of q("SELECT GROUPID g, COUNT(*) n, SUM(TRANSCNT) t, MIN(CREDATE) d FROM APQI WHERE QSTATE='' GROUP BY 1 ORDER BY 1")) if (x.d < '20150101') add('MIGRATION_LEFTOVER', 'interfaces', `APQI/${x.g}`, [x.g], `${x.n} batch input session${x.n > 1 ? 's' : ''} of the takeover with ${x.t} transactions, from ${x.d}, never run. Somebody could still start ${x.n > 1 ? 'them' : 'it'} in SM35`, 'delete'); else if (x.d > addDays(c.end, -60)) add('MIGRATION_LEFTOVER_DECOY', 'interfaces', `APQI/${x.g}`, [x.g], `New sessions of ${x.d} that wait for the person who runs them`, 'fine');
  const names = q("SELECT LIFNR k, NAME1 n, SPERR s, LOEVM l FROM LFA1 WHERE NAME1 LIKE '%DO NOT USE%' OR NAME1 LIKE '% - OLD' ORDER BY 1"); for (const x of names.filter(x => !x.s && !x.l).slice(0, 4)) add('MIGRATION_LEFTOVER', 'master', `LFA1/${x.k}`, [x.k], `"${x.n}" is marked as old in the name only. Nothing stops an order or a payment`, 'block or merge'); for (const x of names.filter(x => x.s).slice(0, 4)) add('MIGRATION_LEFTOVER_DECOY', 'master', `LFA1/${x.k}`, [x.k], `"${x.n}" is old and also blocked for posting`, 'fine');
}
function verify(sys, c, assert) {
  const { db } = sys, q = s => db.query(s), HSL = Array.from({ length: 16 }, (_, i) => 'HSL' + pad(i + 1, 2));
  for (const { BUKRS, first, base } of sys.age?.years || []) {
    for (const x of q(`SELECT RYEAR y,${['HSLVT', ...HSL].map(f => `ROUND(SUM(${f}),2) ${f}`)} FROM GLT0 WHERE BUKRS='${BUKRS}' AND RYEAR<'${base}' GROUP BY 1`)) for (const f of ['HSLVT', ...HSL]) assert.ok(Math.abs(x[f]) < 0.01, `ledger of ${BUKRS} ${x.y} does not balance in ${f}: ${x[f]}`);
    for (let y = first + 1; y <= base; y++) { const bad = q(`SELECT a, ROUND(SUM(v),2) v FROM (SELECT CASE WHEN s.GVTYP<>'' THEN '${ACC.retained}' ELSE g.RACCT END a, HSLVT+${HSL.join('+')} v FROM GLT0 g JOIN SKA1 s ON s.SAKNR=g.RACCT AND s.KTOPL='RPCA' WHERE g.BUKRS='${BUKRS}' AND g.RYEAR='${y - 1}' UNION ALL SELECT RACCT, -HSLVT FROM GLT0 WHERE BUKRS='${BUKRS}' AND RYEAR='${y}') GROUP BY 1 HAVING ABS(SUM(v))>0.01`); assert.equal(bad.length, 0, `opening of ${BUKRS} ${y}: ${JSON.stringify(bad.slice(0, 5))}`); }
  }
}
// age/check.js builds with size 2 and counts the orders. In a normal build this only says how many the option adds.
const covers = {
  build: { 'A larger build': (db, sys) => sys.size > 1 ? sys.edges.more : PER_DAY, 'Ten or more years of old data': db => { /* fiscal years with totals */ const n = db.query("SELECT COUNT(DISTINCT RYEAR) n FROM GLT0 WHERE BUKRS='1000'")[0].n; return n >= 13 ? n : 0; } },
  edges: { 'Very slow reads': ['SLOW_READ', 'LOG_NOT_CLEANED'], 'Archived documents': ['ARCHIVED_REFERENCE'], 'Leftovers from an old migration': ['MIGRATION_LEFTOVER'] },
};
export default { customizing, opening, history, after, derive, verify, tables: 'AIND_STR1 AIND_STR2 AIND_STR3 DD12L DD17S BALHDR BALOBJ BALOBJT DBTABLOG ADMI_RUN ADMI_FILES APQI GLT0 LFC1 KNC1 COSP'.split(' '), covers };
