// Row 14, several systems: a development system (DEV, client 100) and a test system (QAS, client 800) next to production. They have the same settings, repository and transport tables, their own names, their own sources and only a few old business records.
// Edge cases: a setting or a program that was changed in production only, requests imported in the wrong order, a request that waits for production since months.
// The database everybody else works on is production (PRD). The two copies are made at the very end and stand in sys.systems.
import { mkdirSync, rmSync } from 'node:fs';
import { Db } from '../../core/db.js';
import { tables as DD, convert } from '../../core/dictionary.js';
import { isView } from '../../core/views.js';
import { addDays, pad, weekday } from '../../core/util.js';
import { build } from '../../landscape/abap/catalogue.js';
import { put } from '../kit.js';

export const CLIENT = { dev: '100', qas: '800' };
const E = { SPRAS: 'E' }, START = /^(\s*START-OF-SELECTION\s*\.[^\n]*\n)/im, day = d => `${d.slice(6)}.${d.slice(4, 6)}.${d.slice(0, 4)}`, q = n => `"${n}"`;
// A newer version of a program: a comment and a message at the start. The version before a repair: one sort or one line less.
const newer = (text, d, by, note) => text.replace(START, (_, s) => `${s}* ${day(d)} ${by} ${note}\n  MESSAGE s001(00) WITH '${note[0].toUpperCase() + note.slice(1, 45)}'.\n`);
const LESS = /^[ \t]*(SORT \w+ BY [\w ]+|ULINE(?:\s*\(\d+\))?)\s*\.[ \t]*\n/im, older = text => text.replace(LESS, '');
const NOTES = ['blocked items left out', 'deleted items left out', 'only released orders', 'reversed documents left out', 'zero lines left out', 'closed orders left out', 'one plant per page', 'test vendors left out', 'sorted by date', 'totals per month', 'column for the plant', 'names in capitals', 'only the open lines', 'old material number shown', 'limit of 500 lines gone', 'weight in tons', 'signs of credits turned', 'faster read', 'heading in bold', 'only the own company', 'free items marked', 'day before instead of today', 'blank line after each group', 'returns shown apart', 'unit next to quantity', 'scrap left out'];
const keysOf = t => DD[t].keys.filter(k => DD[t].byName[k].type !== 'CLNT'), keyOf = (t, r) => [t, ...keysOf(t).map(k => String(r[k]).trim()).filter(Boolean)].join('/'), cell = (t, r) => ('100' + keysOf(t).map(k => String(r[k]).padEnd(DD[t].byName[k].len)).join('')).trimEnd().slice(0, 120);

// Settings that a customer changes now and then: [table, a row, what the other systems have (null: the row is not there), what it is]
function choices(sys, c, r) {
  const { db } = sys, pick = l => r.pick(l), rows = (t, w = {}) => db.select(t, w, { order: keysOf(t).join() }), own = new Set((sys.menuCase?.terms || []).map(t => t.zterm)), out = [];
  const some = (l, n = 2) => r.shuffle(l).slice(0, n);
  const g = rows('T169G', { BUKRS: ['1000', '2000'] }).filter(x => x.WERT1 > 0 || x.PROZ1 > 0); for (const x of some(g)) { const f = x.PROZ1 > 0 ? 'PROZ1' : 'WERT1'; out.push(['T169G', x, { [f]: +(x[f] / 2).toFixed(1) }, `limit ${f} of tolerance ${x.TOLSL} for company ${x.BUKRS}`]); }
  const a = rows('T030', { KTOSL: ['PRD', 'GBB'] }).filter(x => x.BKLAS && x.KONTS); if (a.length > 3) for (const x of some(a)) { const y = pick(a.filter(y => y.KONTS !== x.KONTS && y.KTOPL === x.KTOPL)); if (y) out.push(['T030', x, { KONTS: y.KONTS, KONTH: y.KONTH }, `account for ${x.KTOSL} ${x.KOMOK} and valuation class ${x.BKLAS}`]); }
  const l = rows('T001L').filter(x => !['0001', '0002'].includes(x.LGORT)); if (l.length > 2) for (const x of some(l)) { out.push(['T001L', x, null, `storage location ${x.LGORT} of plant ${x.WERKS}`]); }
  const t = rows('T043T', { BUKRS: ['1000', '2000'] }); for (const x of some(t)) { out.push(['T043T', x, { MAXBT: Math.round(x.MAXBT / 10) }, `highest amount per document in company ${x.BUKRS}`]); }
  const z = rows('T052').filter(x => /^Z\d/.test(x.ZTERM) && !own.has(x.ZTERM) && +x.ZTAG1 > 5 && !+x.ZTAG2); for (const x of some(z)) { out.push(['T052', x, { ZTAG1: +x.ZTAG1 - 5 }, `days of payment term ${x.ZTERM}`]); }
  const m = rows('T047A').filter(x => +x.RHYTH > 0); if (m.length) { const x = pick(m); out.push(['T047A', x, { RHYTH: +x.RHYTH + 7 }, `days between two reminders in dunning procedure ${x.MAHNA}`]); }
  const b = rows('TVLS').filter(x => /^\d\d$/.test(x.LIFSP) && x.SPELF === 'X'); if (b.length) { const x = pick(b); out.push(['TVLS', x, { SPELF: '' }, `delivery block ${x.LIFSP}, delivery due list`]); }
  return r.shuffle(out);
}
function master(sys, c) {
  const S = sys.systemsCase = { order: [], waiting: [], recent: [], open: [], code: [], settings: [] }, r = sys.rng.fork('edges/14/requests'), more = sys.moreRequests ??= [], cat = build(sys.seed), end = c.end, work = d => { while (!weekday(d)) d = addDays(d, -1); return d; }, item = o => ['R3TR', 'PROG', o.name], notes = r.shuffle(NOTES);
  const pool = r.shuffle(cat.objects.filter(o => o.t === 'P' && o.use && !o.copy && !o.edge && !o.generated && !o.local && !o.subc && !['form', 'pool'].includes(o.kind) && START.test(o.text) && o.chg < addDays(end, -420))), take = (busy, fits = () => true) => { const i = pool.findIndex(o => !busy.has(o.id) && fits(o)); return i < 0 ? null : pool.splice(i, 1)[0]; };
  // Two requests for one program. The second one is urgent and overtakes the first on the way to production.
  for (let i = r.int(9, 11); i > 0; i--) { const d1 = work(addDays(end, -r.int(70, 370))), d2 = addDays(d1, r.int(2, 9)), x = { first: {}, second: {}, note: notes.pop(), again: i < 4, d1, d2: weekday(d2) ? d2 : addDays(d2, 1) }; S.order.push(x);
    more.push(({ there, open }) => { x.o = take(open); if (!x.o) return; x.u1 = r.pick(there(x.d1)); return [x.d1, x.u1, `Change ${x.o.title}`, [item(x.o)], x.first]; }, ({ there }) => { if (!x.o) return; x.u2 = r.pick(there(x.d2)); return [x.d2, x.u2, `Urgent: ${x.note}`, [item(x.o)], x.second]; }); }
  // Requests that were tested and then forgotten. Others wait only since a few days.
  const list = choices(sys, c, r), n = r.int(6, 7); S.settings = list.slice(0, n).map(([t, row, other, what]) => ({ t, row, other, what }));
  const program = (days, to, text) => { const x = { d: work(addDays(end, -days)), note: notes.pop() || 'new column', ref: {} }; to.push(x); more.push(({ there, open }) => { x.o = take(open); if (!x.o) return; x.u = r.pick(there(x.d)); return [x.d, x.u, `${text} ${x.o.title}`, [item(x.o)], x.ref]; }); };
  const setting = ([t, row, other, what], days, to, state) => { const x = { d: work(addDays(end, -days)), t, row, other, what, ref: {} }; to.push(x); more.push(({ there }) => { const l = [['R3TR', 'TABU', t]]; l.cells = new Map([[t, [cell(t, row)]]]); x.u = r.pick(there(end).filter(u => there(x.d).includes(u))); return x.u && [x.d, x.u, `Change ${what}`, l, x.ref, { KORRDEV: 'CUST', TRFUNCTION: 'W', ...state }]; }); };
  for (let i = r.int(5, 6); i > 0; i--) program(r.int(45, 300), S.waiting, 'Change'); if (list[n]) setting(list[n], r.int(40, 250), S.waiting); for (const text of ['Change', 'New layout', 'Correct']) program(r.int(3, 9), S.recent, text); if (list[n + 1]) setting(list[n + 1], r.int(5, 20), S.open, { TRSTATUS: 'D' }); if (list[n + 2]) setting(list[n + 2], r.int(60, 200), S.waiting);
  more.push(({ open }) => { for (let i = r.int(6, 7); i > 0; i--) { const o = take(open, o => LESS.test(o.text)); if (o) S.code.push({ o, d: work(addDays(end, -r.int(30, 500))) }); } return null; });
  sys.settleTransports = () => settle(sys, c);
}

// The import log of production, once legacy has written the usual one: what waits is not imported, what was overtaken comes late.
function settle(sys, c) {
  const { db } = sys, S = sys.systemsCase; if (S.settled) return; S.settled = true;
  const del = db.prep(`DELETE FROM TPALOG WHERE TRKORR=? AND TARSYSTEM='PRD'`); for (const x of [...S.waiting, ...S.recent]) if (x.ref.k) del.run(x.ref.k);
  for (const x of S.order) if (x.o) { let d = addDays(x.d2, 3); if (!weekday(d)) d = addDays(d, 1); x.late = d; db.prep(`UPDATE TPALOG SET TRTIME=?||SUBSTR(TRTIME,9) WHERE TRKORR=? AND TARSYSTEM='PRD'`).run(d, x.first.k);
    // Sometimes somebody noticed it and imported the newer one again
    if (x.again) { let e = addDays(d, 1); if (!weekday(e)) e = addDays(e, 1); if (e <= c.end) db.prep(`INSERT INTO TPALOG (TRTIME,TRKORR,TARSYSTEM,TRCLI,TRSTEP,TRUSER,RETCODE,HOST,ADMIN) SELECT ?||SUBSTR(TRTIME,9),TRKORR,TARSYSTEM,TRCLI,TRSTEP,TRUSER,RETCODE,HOST,ADMIN FROM TPALOG WHERE TRKORR=? AND TARSYSTEM='PRD'`).run(e, x.second.k); else x.again = false; } }
  // What stands in the import queue of production: imported into the test system, not yet into production
  const DOM = db.one('TMSCDOM')?.DOMNAM || 'DOMAIN_DEV'; let n = 0;
  for (const k of db.query(`SELECT h.TRKORR k,h.AS4USER u,h.TRFUNCTION f,t.AS4TEXT t FROM E070 h JOIN E07T t ON t.TRKORR=h.TRKORR AND t.LANGU='E' WHERE h.STRKORR='' AND EXISTS (SELECT 1 FROM TPALOG l WHERE l.TRKORR=h.TRKORR AND l.TARSYSTEM='QAS' AND l.TRSTEP='I') AND NOT EXISTS (SELECT 1 FROM TPALOG l WHERE l.TRKORR=h.TRKORR AND l.TARSYSTEM='PRD' AND l.TRSTEP='I') ORDER BY h.AS4DATE,h.AS4TIME,h.TRKORR`)) { put(sys, 'TMSBUFREQ', { DOMNAM: DOM, SYSNAM: 'PRD', BUFPOS: ++n, BUFLVL: 1, TRKORR: k.k, TARCLI: '800', TRFUNC: k.f }); put(sys, 'TMSBUFTXT', { TRKORR: k.k, OWNER: k.u, TEXT: k.t, COMSYS: 'GROUP_DEV', SRCCLI: '100' }); }
}

// ---- The copies ----
const MASTER = { MATNR: ['MARA', 'ERSDA', 'MAKT MARC MVKE MARM'], LIFNR: ['LFA1', 'ERDAT', 'LFB1 LFM1'], KUNNR: ['KNA1', 'ERDAT', 'KNB1 KNVV'] }, ALSO = 'CSKS CSKT CSKA CSKB CSKU CEPC CEPCT USR02 USR21 USR01 USR05 ADRP TMSCSYS TMSCDOM TMSCNFS TMSMCONF TCEVERS TCETRAL TCERELE TCEDELI TCESYST TPALOG TMSBUFREQ TMSBUFTXT E070 E07T E070C E070CREATE E071 E071K TLOCK VRSD UVERS PAT03'.split(' ');
const LOG = 'DBTABLOG'; // the log of changes belongs to one system
function copy(sys, c, name, path) {
  const from = sys.db, client = CLIENT[name], to = new Db(path, { create: true, mandt: client }), up = name.toUpperCase(), fix = s => s.includes('PRDCLNT800') ? s.replaceAll('PRDCLNT800', `${up}CLNT${client}`) : s;
  const move = (t, where = '', ...args) => {
    if (isView(t.name)) return; const cl = t.fields[0]?.type === 'CLNT' && t.name !== 'T000' && client !== '800', st = from.sql.prepare(`SELECT * FROM ${q(t.name)}${where}`); st.setReturnArrays(true); const ins = to.sql.prepare(`INSERT INTO ${q(t.name)} VALUES (${t.fields.map(() => '?').join(',')})`), named = 'CGE'.includes(t.delivery);
    for (const row of st.iterate(...args)) { if (cl && row[0] === '800') row[0] = client; if (named) for (let i = 1; i < row.length; i++) if (typeof row[i] === 'string') row[i] = fix(row[i]); ins.run(...row); } };
  to.sql.exec('BEGIN'); for (const t of Object.values(DD)) if (t.name !== LOG && ('CGESW-'.includes(t.delivery || '-') || ALSO.includes(t.name))) move(t);
  // Old business records. The test system was once copied from production, the development system has only a few records to try things.
  const day = S => name === 'qas' ? addDays(c.start, 25) : '20151231', few = name === 'qas' ? 100000 : 40;
  for (const [f, [t, on, rest]] of Object.entries(MASTER)) { const w = ` WHERE ${f} IN (SELECT ${f} FROM ${t} WHERE ${on}<=? ORDER BY ${on},${f} LIMIT ${few})`; for (const x of [t, ...rest.split(' ')]) move(DD[x], w, day()); }
  { const w = ` WHERE EBELN IN (SELECT EBELN FROM EKKO WHERE BSTYP='F' AND AEDAT<=? ORDER BY AEDAT,EBELN LIMIT ${name === 'qas' ? 2000 : 15})`, d = addDays(c.start, 25); for (const x of ['EKKO', 'EKPO', 'EKET']) move(DD[x], w, d); if (name === 'qas') { const v = ` WHERE BUKRS||BELNR||GJAHR IN (SELECT BUKRS||BELNR||GJAHR FROM BKPF WHERE CPUDT<=? ORDER BY CPUDT,BUKRS,BELNR LIMIT 3000)`; for (const x of ['BKPF', 'BSEG']) move(DD[x], v, d); } }
  // Who the system is
  const text = { dev: 'Development', qas: 'Quality assurance' }[name]; to.delete('T000', { MANDT: '800' }); to.insert('T000', { ...from.one('T000', { MANDT: '800' }), MANDT: client, MTEXT: `${text} ${c.name}`.slice(0, 25), CCCATEGORY: name === 'dev' ? 'C' : 'T', CCCORACTIV: name === 'dev' ? '1' : '2', CCNOCLIIND: name === 'dev' ? '' : '3', LOGSYS: `${up}CLNT${client}` });
  for (const x of to.select('RFCDES', {})) { const o = fix(x.RFCOPTIONS).replaceAll('wmsprd01', 'wmstst01').replaceAll('bankgw01', 'bankgw-uat'); if (o !== x.RFCOPTIONS) to.update('RFCDES', { RFCDEST: x.RFCDEST }, { RFCOPTIONS: o }); }
  for (const x of to.query(`SELECT DISTINCT GDATU g FROM TCURR ORDER BY 1 LIMIT ${name === 'dev' ? 9 : 4}`)) to.delete('TCURR', { GDATU: x.g }); // nobody types the newest rates in here
  to.buffer.clear(); return to;
}
function change(db, { t, row, other }) { const k = Object.fromEntries(keysOf(t).map(f => [f, row[f]])); if (other) db.update(t, k, other); else { db.delete(t, k); } }

// Tables that every system has for itself: names of systems, connections, current settings
const OWN = new Set('T000 TBDLS TBDLST RFCDES RFCATTRIB EDPP1 EDP12 EDP13 EDP21 EDIPOA EDIPOD EDIPORT TBD05 TBD06 T001B TCURR NRIV MARV T009Y T093B T093D TVARVC ROOSPRMSC ROOSPRMSF RSBASIDOC'.split(' '));
export function settingDifferences(a, b) {
  const out = [], read = (db, t) => { const cl = t.fields[0]?.type === 'CLNT', ks = keysOf(t.name), st = db.sql.prepare(`SELECT * FROM ${q(t.name)}${cl ? ` WHERE ${q(t.fields[0].name)}=?` : ''}`); return new Map(st.all(...(cl ? [db.mandt] : [])).map(r => { if (cl) delete r[t.fields[0].name]; return [ks.map(k => r[k]).join('\0'), r]; })); };
  for (const t of Object.values(DD)) { if (!'CG'.includes(t.delivery || '-') || isView(t.name) || OWN.has(t.name)) continue; const x = read(a, t), y = read(b, t); for (const [k, r] of x) { const s = y.get(k); if (!s) out.push([t.name, r, 'only in the first']); else { const f = Object.keys(r).filter(f => r[f] !== s[f] && !(typeof r[f] === 'string' && r[f].includes('CLNT'))); if (f.length) out.push([t.name, r, f.map(f => `${f} ${r[f]} here, ${s[f]} there`).join(', ')]); } } for (const [k, r] of y) if (!x.has(k)) out.push([t.name, r, 'only in the second']); }
  return out;
}

function derive(sys, c) {
  const { db } = sys, S = sys.systemsCase, r = sys.rng.fork('edges/14/end'), truth = (kind, sub, x) => sys.truth.push({ kind, sub, ...x }), end = c.end; if (!sys.sources) return; settle(sys, c);
  const basis = [].concat(sys.users.basisTeam)[0], src = { dev: new Map(sys.sources), qas: new Map(sys.sources) }, edit = (names, n, f) => { for (const s of names) if (src[s].has(n)) src[s].set(n, f(src[s].get(n))); }, all = ['dev', 'qas'];
  // Sources of the other systems. Production keeps what it has.
  for (const x of S.order) if (x.o) edit(all, x.o.name, t => newer(t, x.d2, x.u2, x.note)); for (const x of [...S.waiting, ...S.recent]) if (x.o) edit(all, x.o.name, t => newer(t, x.d, x.u, x.note)); for (const x of S.code) edit(all, x.o.name, older);
  // Somebody works on the objects of the open requests, but only in development
  for (const x of db.query(`SELECT DISTINCT e.OBJ_NAME n,h.AS4USER u,h.AS4DATE d FROM E071 e JOIN E070 h ON h.TRKORR=e.TRKORR WHERE h.TRSTATUS='D' AND e.OBJECT='PROG' ORDER BY 1`)) edit(['dev'], x.n, t => newer(t, x.d, x.u, 'test'));
  const made = sys.systems = {}; for (const n of all) { const dir = sys.home && `${sys.home}${n}/`; if (dir) { mkdirSync(dir, { recursive: true }); rmSync(dir + 'ecc.db', { force: true }); } const to = copy(sys, c, n, dir ? dir + 'ecc.db' : ':memory:'); made[n] = { db: to, mandt: CLIENT[n], dir, sources: src[n], usage: [] }; for (const x of [...S.settings, ...S.waiting.filter(x => x.t)]) change(to, x); if (n === 'dev') for (const x of S.open) if (x.u) change(to, x); }
  // Production: the last import wins. Version management and the program directory show that.
  for (const x of S.order) if (x.o && !x.again) { const v = k => db.query(`SELECT * FROM VRSD WHERE OBJNAME=? AND KORRNUM=?`, x.o.name, k)[0], a = v(x.first.k), b = v(x.second.k); if (a && b) { const w = { OBJTYPE: 'REPS', OBJNAME: x.o.name }, set = y => ({ KORRNUM: y.KORRNUM, AUTHOR: y.AUTHOR, DATUM: y.DATUM, ZEIT: y.ZEIT }); db.update('VRSD', { ...w, VERSNO: a.VERSNO }, set(b)); db.update('VRSD', { ...w, VERSNO: b.VERSNO }, set(a)); } db.update('TRDIR', { NAME: x.o.name }, { UDAT: x.d1, UNAM: x.u1, SDATE: x.d1, IDATE: x.d1 }); }
  for (const x of [...S.waiting, ...S.recent]) if (x.o) { db.delete('VRSD', { OBJTYPE: 'REPS', OBJNAME: x.o.name, KORRNUM: x.ref.k }); const v = db.query(`SELECT AUTHOR a,DATUM d FROM VRSD WHERE OBJNAME=? ORDER BY VERSNO DESC LIMIT 1`, x.o.name)[0]; const d = v?.d || x.o.chg, u = v?.a || x.o.by; db.update('TRDIR', { NAME: x.o.name }, { UDAT: d, UNAM: u, SDATE: d, IDATE: d }); }
  // Repairs in production have requests of production
  S.code.sort((a, b) => a.d < b.d ? -1 : 1).forEach((x, i) => { const k = `PRDK9000${pad(11 + i * 2, 2)}`, t = `PRDK9000${pad(12 + i * 2, 2)}`, at = `${pad(r.int(19, 22), 2)}${pad(r.int(10, 59), 2)}00`, by = r.pick([basis, x.o.by].filter(u => db.query(`SELECT 1 FROM USR02 WHERE BNAME=? AND ERDAT<=?`, u, x.d).length)) || basis, text = `Repair in PRD: ${x.o.title}`.slice(0, 60), h = { TRSTATUS: 'R', KORRDEV: 'SYST', AS4USER: by, AS4DATE: x.d, AS4TIME: at }; x.k = k; x.by = by;
    db.insert('E070', { TRKORR: k, TRFUNCTION: 'K', ...h }); db.insert('E070', { TRKORR: t, TRFUNCTION: 'R', STRKORR: k, ...h }); for (const n of [k, t]) { db.insert('E07T', { TRKORR: n, LANGU: 'E', AS4TEXT: text }); db.insert('E070C', { TRKORR: n }); db.insert('E070CREATE', { TRKORR: n, CRE_DATE: x.d, CRE_TIME: '184500', CRE_USER: by }); db.insert('E071', { TRKORR: n, AS4POS: 1, PGMID: 'R3TR', OBJECT: 'PROG', OBJ_NAME: x.o.name }); }
    const v = db.query(`SELECT MAX(VERSNO) v,MAX(RELS) r FROM VRSD WHERE OBJTYPE='REPS' AND OBJNAME=?`, x.o.name)[0]; db.insert('VRSD', { OBJTYPE: 'REPS', OBJNAME: x.o.name, VERSNO: +(v.v || 0) + 1, KORRNUM: k, AUTHOR: by, DATUM: x.d, ZEIT: at, RELS: '750' }); db.update('TRDIR', { NAME: x.o.name }, { UDAT: x.d, UNAM: by, SDATE: x.d, IDATE: x.d }); });
  // Settings changed in production itself: the client was opened for a few minutes, and the table log saw it
  for (const x of S.settings) { let d = addDays(c.start, r.int(40, 640)); while (d > addDays(end, -20) || !weekday(d)) d = addDays(d, -1); x.d = d; const h = r.int(10, 18), log = (t, min, tab, key, op) => { const at = { LOGDATE: d, LOGTIME: `${pad(h, 2)}${pad(min, 2)}${pad(r.int(0, 59), 2)}` }; db.insert('DBTABLOG', { ...at, LOGID: pad(db.count('DBTABLOG', at) + 1, 18), TABNAME: tab, LOGKEY: key, HOSTNAME: 'sapprd01', USERNAME: basis, TCODE: t, PROGNAME: t === 'SCC4' ? 'SAPL0SZZ' : 'SAPMSVMA', OPTYPE: op, VERSNO: '1', LANGUAGE: 'E', DATALN: DD[tab].fields.reduce((s, f) => s + f.len, 0) }); }, m = r.int(2, 40); log('SCC4', m, 'T000', '800', 'U'); log('SM30', m + 4, x.t, db.mandt + cell(x.t, x.row).slice(3), x.other ? 'U' : 'I'); log('SCC4', m + 9, 'T000', '800', 'U'); }

  // ---- Answers, by comparing the systems ----
  const dev = made.dev.db, open = new Set(db.query(`SELECT DISTINCT k.OBJNAME||'/'||k.TABKEY x FROM E071K k JOIN E070 h ON h.TRKORR=k.TRKORR WHERE h.TRSTATUS='D' OR k.TRKORR IN (SELECT TRKORR FROM TMSBUFREQ WHERE SYSNAM='PRD')`).map(x => x.x));
  for (const [t, row, how] of settingDifferences(db, dev)) { const key = keyOf(t, row), x = [...S.settings, ...S.waiting, ...S.open].find(x => x.t === t && keyOf(t, x.row) === key), base = { key, objects: [t, ...keysOf(t).map(k => String(row[k])).filter(Boolean)] }, said = how.replaceAll(' here', ' in production').replaceAll(' there', ' in development').replace('only in the first', 'the entry is only in production').replace('only in the second', 'the entry is only in development');
    if (open.has(`${t}/${cell(t, row)}`)) { if (S.open.includes(x)) truth('SYSTEM_SETTING_DIFFERS_DECOY', 'settings', { ...base, fact: `${x.what}: ${said}. Request ${x.ref.k} is still in work`, expected: 'normal work' }); continue; }
    const log = db.query(`SELECT LOGDATE d,USERNAME u,TCODE t FROM DBTABLOG WHERE TABNAME=? AND LOGKEY=? AND TCODE<>'' ORDER BY LOGDATE DESC LIMIT 1`, t, db.mandt + cell(t, row).slice(3))[0]; truth('SYSTEM_SETTING_DIFFERS', 'settings', { ...base, fact: `${x ? x.what + ': ' : ''}${said}. ${log ? `${log.u} changed it in production with ${log.t} on ${log.d}. ` : ''}No request explains it`, expected: 'decide which one is right and bring the systems together' }); }
  for (const d of ['WMS_PRD', 'BANK_H2H']) if (db.count('RFCDES', { RFCDEST: d })) truth('SYSTEM_SETTING_DIFFERS_DECOY', 'settings', { key: `RFCDES/${d}`, objects: ['RFCDES', d], fact: 'Each system has its own partner systems, so the host differs', expected: 'fine' });
  { const x = db.query(`SELECT KURST,FCURR,TCURR,GDATU FROM TCURR ORDER BY GDATU,KURST,FCURR,TCURR LIMIT 1`)[0]; if (x) truth('SYSTEM_SETTING_DIFFERS_DECOY', 'settings', { key: keyOf('TCURR', x), objects: ['TCURR'], fact: 'Exchange rates are data of production. Nobody types them into the other systems', expected: 'fine' }); }
  // Requests: the import log and the queue of production
  const wrong = new Set(), items = Map.groupBy(db.query(`SELECT DISTINCT e.PGMID||' '||e.OBJECT||' '||e.OBJ_NAME o,e.OBJ_NAME n,h.TRKORR k,h.AS4DATE||h.AS4TIME d,l.t,l.x FROM E070 h JOIN E071 e ON e.TRKORR=h.TRKORR AND e.OBJFUNC='' JOIN (SELECT TRKORR,MAX(TRTIME) t,MAX(rowid) x FROM TPALOG WHERE TARSYSTEM='PRD' AND TRSTEP='I' GROUP BY 1) l ON l.TRKORR=h.TRKORR WHERE h.STRKORR='' ORDER BY 1,4,3`), x => x.o), late = new Map(); for (const x of S.order) if (x.o && x.again) truth('TRANSPORT_ORDER_WRONG_DECOY', 'code', { key: x.first.k, objects: [x.first.k, x.second.k, x.o.name], fact: `It came into production after the newer request ${x.second.k}, but ${x.second.k} was imported again the day after`, expected: 'fine' });
  for (const l of items.values()) { const won = l.toSorted((a, b) => a.t < b.t ? -1 : a.t > b.t ? 1 : a.x - b.x).at(-1), newest = l.at(-1); if (won.k !== newest.k) { wrong.add(won.n); late.set(won.k, [...(late.get(won.k) || []), [won, newest]]); } }
  for (const [k, l] of late) { const [a, b] = l[0]; truth('TRANSPORT_ORDER_WRONG', 'code', { key: k, objects: [k, b.k, ...l.map(x => x[0].n)], fact: `${l.map(x => x[0].n).join(', ')}: request ${b.k} is newer, but ${k} came into production after it (${a.t.slice(0, 8)} after ${b.t.slice(0, 8)}). So production has the old version`, expected: `import ${b.k} again` }); }
  const queue = db.query(`SELECT b.TRKORR k,h.AS4DATE d,h.AS4USER u,t.AS4TEXT t FROM TMSBUFREQ b JOIN E070 h ON h.TRKORR=b.TRKORR JOIN E07T t ON t.TRKORR=h.TRKORR AND t.LANGU='E' WHERE b.SYSNAM='PRD' ORDER BY 1`); for (const x of queue) { const old = x.d < addDays(end, -30), objects = [x.k, ...db.select('E071', { TRKORR: x.k }).map(y => y.OBJ_NAME)]; truth(old ? 'TRANSPORT_NOT_MOVED' : 'TRANSPORT_NOT_MOVED_DECOY', 'code', { key: x.k, objects, fact: old ? `"${x.t}" of ${x.u} was released on ${x.d} and tested in QAS, but it still waits in the queue of production` : `Released on ${x.d}. It goes to production with the next import`, expected: old ? 'import or delete' : 'normal work' }); }
  // Programs
  const waits = new Set(queue.flatMap(x => db.select('E071', { TRKORR: x.k }).map(y => y.OBJ_NAME))), busy = new Set(db.query(`SELECT DISTINCT e.OBJ_NAME n FROM E071 e JOIN E070 h ON h.TRKORR=e.TRKORR WHERE h.TRSTATUS='D'`).map(x => x.n));
  let same = 0; for (const [n, t] of sys.sources) { if (made.dev.sources.get(n) === t || waits.has(n) || wrong.has(n)) continue; if (busy.has(n)) { if (++same <= 4) truth('SYSTEM_CODE_DIFFERS_DECOY', 'code', { key: n, objects: [n], fact: 'Development is ahead, because the program is in a request that is not released yet', expected: 'normal work' }); continue; } const x = S.code.find(x => x.o.name === n); truth('SYSTEM_CODE_DIFFERS', 'code', { key: n, objects: [n, ...(x ? [x.k] : [])], fact: `The program in production is not the one in development${x ? `. ${x.by} repaired it in production on ${x.d} (request ${x.k}), and nobody brought the change back` : ''}`, expected: 'bring the repair back to development' }); }
}
function verify(sys, c, assert) {
  const { db } = sys, S = sys.systems; if (!S) return; /* a build without code has no other systems */ for (const n of ['dev', 'qas']) { const d = S[n].db; assert.equal(d.one('T000', { MANDT: CLIENT[n] }).LOGSYS, `${n.toUpperCase()}CLNT${CLIENT[n]}`); assert.ok(d.count('T001') >= 2 && d.count('TADIR') > 1000 && d.count('EKKO') > 0 && d.count('EKKO') < db.count('EKKO'), `${n} is not a small copy`); assert.equal(d.query(`SELECT COUNT(*) n FROM EKPO p WHERE NOT EXISTS (SELECT 1 FROM EKKO k WHERE k.MANDT=p.MANDT AND k.EBELN=p.EBELN)`)[0].n, 0); }
  // Development and the test system differ only by what is still in work
  assert.ok(settingDifferences(S.dev.db, S.qas.db).length <= 1 + 0, 'DEV and QAS have other settings');
}
export default {
  master, derive, verify, tables: ['TMSBUFREQ', 'TMSBUFTXT', 'TPALOG', 'VRSD'],
  covers: { build: { 'Development copy': (db, sys) => sys.systems?.dev.db.count('T001'), 'Test copy': (db, sys) => sys.systems?.qas.db.count('T001') }, edges: { 'Setting differs between systems': ['SYSTEM_SETTING_DIFFERS', 'SYSTEM_CODE_DIFFERS'], 'Transport in the wrong order': ['TRANSPORT_ORDER_WRONG'], 'Transport never moved': ['TRANSPORT_NOT_MOVED'] } },
};
