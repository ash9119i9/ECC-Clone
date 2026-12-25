// Technical faults: updates that were cancelled (SM13), locks that stay (SM12), jobs that stop for different reasons and recover, work that stopped halfway, and two people who overwrite each other.
import { addDays, pad, r2 } from '../../core/util.js';
import { can, clock, hex, lastWork, plus, seconds, vendor, who, within, work } from './own.js';

const HOST = 'sapprd01_PRD_00', flist = (error, program, include, line) => [['FC', error], ['AP', program], ['AI', include], ['AL', String(line)]].map(([k, v]) => k + pad(v.length, 3) + v).join('');
/* What an update consists of: function modules in the order they run, V1 first. V2 is statistics, the document is there without it.
   range(ctx): the number that was already taken when the user pressed save. */
const UPDATES = {
  FB60: { report: 'SAPMF05A', v1: ['POST_DOCUMENT', 'RWIN_CHECK'], v2: [], program: 'SAPLF005', include: 'LF005F01', range: (x, b, y) => x.number('RF_BELEG', '19', { sub: b, year: y }) },
  FB50: { report: 'SAPMF05A', v1: ['POST_DOCUMENT', 'RWIN_CHECK'], v2: [], program: 'SAPLF005', include: 'LF005F01', range: (x, b, y) => x.number('RF_BELEG', '01', { sub: b, year: y }) },
  MIGO: { report: 'SAPLMIGO', v1: ['MB_POST_DOCUMENT', 'MB_CHANGE_DOCUMENT', 'RWIN_CHECK'], v2: ['MCB_STATISTICS_UPD_V2'], program: 'SAPLMBWL', include: 'LMBWLU21', range: (x, b, y) => x.number('MATBELEG', '02', { year: y }) },
  ME21N: { report: 'SAPLMEPO', v1: ['ME_CREATE_DOCUMENT', 'EINKBELEG_WRITE_DOCUMENT'], v2: ['MCE_STATISTICS_UPD_V2'], program: 'SAPLEINU', include: 'LEINUU01', range: x => x.number('EINKBELEG', '45') },
};
const CAUSES = ['SAPSQL_ARRAY_INSERT_DUPREC', 'DBIF_RSQL_SQL_ERROR', 'DBSQL_SQL_DEADLOCK', 'MESSAGE_TYPE_X', 'TIME_OUT'];

function cancelled(sys, r, e, { tcode, user, cause, statistics, number, bukrs, year }) {
  const { db } = sys, u = UPDATES[tcode], VBKEY = hex(r, 32), list = [...u.v1.map(f => [f, '1']), ...u.v2.map(f => [f, '2'])], bad = statistics ? u.v1.length : 0, at = e.date + e.time, name = 'sapprd01_PRD_00';
  db.insert('VBHDR', { VBKEY, VBMANDT: '800', VBUSR: user, VBREPORT: u.report, VBTCODE: tcode, VBENQKEY: `${at}${pad(r.int(0, 999999), 6)}${pad(r.int(0, 99), 2)}${name}`, VBRC: 2, VBNAME: name, VBCONTEXT: '', VBSTATE: statistics ? 3 : 4, VBLANG: 'E', VBDATFM: '1', VBDCPFM: 'X', VBDATE: at, VBCLINAME: name, VBZONLO: 'INDIA', VBTIMOFF: 19800, VBTRANSID: hex(r, 32) });
  list.forEach(([VBFUNC, VBMODE], i) => { const VBMODCNT = pad(i + 1, 6), failed = i === bad, open = !statistics && i > 0; db.insert('VBMOD', { VBKEY, VBMODCNT, VBFUNC, VBMODE, VBRC: failed ? 2 : open ? 1 : 0, VBDATE: failed || !open ? plus(e.time, 1) && at : '' }); for (let b = 1; b <= (i ? 1 : r.int(1, 3)); b++) db.insert('VBDATA', { VBKEY, VBMODCNT, VBBLKNO: pad(b, 6), VBLEN: r.int(300, 31000) }); });
  db.insert('VBERROR', { VBKEY, VBMODCNT: pad(bad + 1, 6), VBFUNC: list[bad][0], VBREPORT: statistics ? 'SAPLMCB1' : u.program, VBLINE: r.int(40, 900), ARBGB: '00', MSGNR: '671', VARMSGNO: 1, VARMSGVAL: cause });
  if (!statistics) sys.edges.dumps.push({ DATUM: e.date, UZEIT: plus(e.time, 1), AHOST: HOST, UNAME: user, MODNO: r.int(61, 75), SEQNO: '000', FLIST: flist(cause, u.program, u.include, r.int(40, 900)) });
  (sys.edges.updates ??= []).push({ VBKEY, tcode, user, date: e.date, time: e.time, statistics, number, bukrs, year });
}

function history(h) {
  h = within(h);
  const { sys, c, U } = h, { db } = sys, X = sys.edges, end = lastWork(h, c.end), firms = [], br = h.rng.fork('bills'); X.dumps ??= [];
  const bill = (f, v, bldat = addDays(f.date, -br.int(1, 5)), user = h.mostly(U.ap)) => h.run(f, 'FB60', user, { bukrs: '1000', lifnr: v.lifnr, bldat, budat: f.date, xblnr: `TS${f.date.slice(2, 4)}/${pad(br.int(1, 9999), 4)}`, bktxt: 'Services as per bill', items: [{ hkont: '0000417000', kostl: '0000101400', wrbtr: br.int(60, 900) * 50 }] });
  // --- 1. Updates that were cancelled after the user saw "document saved". The number is gone, the document isn't there.
  { const r = h.rng.fork('updates'), n = r.int(8, 11), people = { FB60: U.ap, FB50: [U.accountant], MIGO: Object.values(U.warehouse).flat(), ME21N: U.buyers }, bad = work(h, addDays(end, -r.int(40, 160)));
    for (let i = 0; i < n; i++) {
      const again = i === 1 || i > 6, tcode = i < 1 || again ? 'FB60' : r.weighted([['FB60', 3], ['MIGO', 4], ['ME21N', 3], ['FB50', 1]]), full = i >= 3 && i < 6, date = i === 0 ? work(h, addDays(end, -r.int(2, 9))) : full ? bad : work(h, addDays(end, -r.int(3, 230))); if (date > end) continue; // three of them on one evening, when the tablespace was full
      h.q.push(date, again ? clock(r, 11, 15) : `${full ? 19 : r.int(18, 20)}${pad(r.int(0, 59), 2)}${pad(r.int(0, 59), 2)}`, e => { const list = can(sys, people[tcode], tcode); if (!list.length) return; const user = who(sys, h.present(r.pick(list), e.date, tcode), tcode, e.date), bukrs = r.pick(['1000', '1000', '2000']), year = tcode === 'MIGO' ? e.date.slice(0, 4) : +e.date.slice(4, 6) > 3 ? e.date.slice(0, 4) : String(e.date.slice(0, 4) - 1), number = UPDATES[tcode].range(sys.staff.ctx(tcode, user, e.date, e.time), bukrs, year);
        cancelled(sys, r, e, { tcode, user, cause: full ? 'DBIF_RSQL_SQL_ERROR' : r.pick(CAUSES), number, bukrs, year });
        if (again && firms.length) bill({ date: e.date, time: plus(e.time, r.int(150, 900)) }, firms[0], undefined, user); }); // the user looks at SM13 or tries again
    }
    for (let i = r.int(1, 3); i > 0; i--) h.q.push(work(h, addDays(end, -r.int(5, 120))), clock(r, 10, 16), e => { const list = can(sys, people.ME21N, 'ME21N'); if (list.length) cancelled(sys, r, e, { tcode: 'ME21N', user: who(sys, r.pick(list), 'ME21N', e.date), cause: 'DBSQL_SQL_DEADLOCK', statistics: true }); }); }

  // --- 2. A batch input session with monthly provisions that broke off, and the ones that ran to the end
  { const r = h.rng.fork('sessions'), months = r.shuffle(Array.from({ length: 20 }, (_, i) => addDays(end, -r.int(45 + i * 30, 60 + i * 30)))).slice(0, 11), broken = r.int(6, 8), OTHER = [['FREIGHT_DUE', 'FRT', 'Freight still due', ['0000474050']], ['TRAVEL_CLAIM', 'TRV', 'Travel claims', ['0000474100']], ['RENT_POWER', 'RPW', 'Rent and power', ['0000470000', '0000471000']]].filter(x => x[3].every(a => db.count('SKB1', { BUKRS: '1000', SAKNR: a }))), centres = sys.master.costCentres.filter(k => (k.bukrs || '1000') === '1000');
    months.forEach((d, i) => h.q.push(work(h, d), clock(r, 15, 18), e => { const user = who(sys, U.accountant, 'FB50', e.date), n = r.int(9, 26), done = i < broken ? r.int(3, n - 3) : n, [GROUPID, ref, what, accounts] = i < broken && i % 2 && OTHER.length ? OTHER[(i >> 1) % OTHER.length] : ['PROVISIONS', 'PRV', 'Provision', ['0000478000', '0000474100', '0000451000', '0000417000']]; let ok = 0;
      for (let k = 0; k < done; k++) { const x = h.run({ date: e.date, time: plus(e.time, k * r.int(3, 9)) }, 'FB50', U.accountant, { bukrs: '1000', budat: e.date, grpid: GROUPID, tcode: 'FB01', xblnr: `${ref}${e.date.slice(2, 6)}-${pad(k + 1, 2)}`, text: `${what} ${e.date.slice(4, 6)}/${e.date.slice(0, 4)}`, items: [{ hkont: r.pick(accounts), shkzg: 'S', wrbtr: r.int(12, 480) * 100, kostl: r.pick(centres).kostl }, { hkont: '0000193000', shkzg: 'H', wrbtr: 0 }].map((l, j, a) => j ? { ...l, wrbtr: a[0].wrbtr } : l) }); if (x.ok) ok++; }
      if (!ok) return; const last = plus(e.time, done * 9), QID = `${e.date}${e.time}${pad(r.int(0, 999999), 6)}`;
      db.insert('APQI', { DESTSYS: 'PRD', DESTAPP: 'BDC', DATATYP: 'BDC', MANDANT: '800', GROUPID, PROGID: 'RFBIBL00', QID, QSTATE: i < broken ? 'R' : 'F', USERID: user, CREATOR: user, CREDATE: e.date, CRETIME: plus(e.time, -r.int(60, 700)), STARTMODE: 'H', STARTDATE: e.date, STARTTIME: e.time, GETACTIVE: i < broken ? 'X' : '', GETTRANS: ok + (i < broken ? 1 : 0), GETDATE: e.date, GETTIME: last, TRANSCNT: n, TRANSCNTE: 0, TRANSCNTF: ok, QERASE: i < broken ? '' : 'X' });
      for (let k = 1; k <= n; k++) db.insert('APQD', { QID, TRANS: k, BLOCK: 1, SEGMT: 1, MSGCOUNT: r.int(2, 5), VARLEN: r.int(180, 1900) }); sys.use('R', 'RFBIBL00', user, e.date); })); }

  // --- 3. Payment runs in the evening. They posted the payments and stopped before the file for the bank was made: one on the last evening, others in the months before.
  X.notSent = new Set(); for (let no = 0, all = h.rng.fork('payments').int(6, 7); no < all; no++) { const r = h.rng.fork(no ? 'payment' + no : 'payment'), runs = X.notSent, n = no ? r.int(1, 3) : r.int(2, 4), day = no ? work(h, addDays(end, -(no * 55 + r.int(0, 40)))) : end, due = [];
    for (let i = 0; i < n; i++) vendor(h, r, addDays(c.start, r.int(20, no ? 250 : 400)), r.pick(no ? ['Lab Services', 'Couriers', 'Air Compressors', 'Crane Hire', 'Sign Boards', 'Printers'] : ['Transport Services', 'Calibration Lab', 'Electricals', 'Tool Room']), { zterm: 'Z015', then: (e, v) => { if (!no) firms.push(v);
      for (let m = r.int(3, 6), d = addDays(e.date, 12); m > 0 && d < addDays(day, -40); m--, d = addDays(d, r.int(30, 75))) h.q.push(work(h, d), clock(r), f => bill(f, v)); // ordinary bills before, paid by the weekly run
      h.q.push(day, '1' + r.int(0, 5) + pad(r.int(10, 59), 2) + '20', f => { if (bill(f, v, addDays(day, -r.int(17, 30))).ok) due.push(v.lifnr); }); } });
    h.q.push(day, `19${pad(r.int(5, 50), 2)}00`, e => { const laufi = 'N1000', x = due.length && h.run(e, 'F110', h.mostly(U.ap), { laufi, budat: day, nedat: addDays(day, 7), bukrs: ['1000'], lifnr: due }); if (x.ok && x.result.payments.length) runs.add(`${day}|${laufi}`); }); }

  // --- 4. Two people have the same vendor open. The second one saves values that the first has just replaced.
  { const r = h.rng.fork('lost'), n = r.int(10, 11), lost = r.int(6, 8), trades = r.shuffle(['Packaging', 'Fasteners', 'Paints', 'Bearings', 'Castings', 'Gaskets', 'Cables', 'Pallets', 'Lubricants', 'Safety Gear', 'Hand Tools']);
    for (let i = 0; i < n; i++) vendor(h, r, addDays(c.start, r.int(5, 200)), trades[i], { then: (e0, v) => h.q.push(work(h, addDays(e0.date, r.int(20, 420))), clock(r, 10, 16), e => {
      const team = can(sys, [...new Set(U.masterData)], 'FK02'), a = who(sys, team[0], 'FK02', e.date), b = who(sys, team[1] ?? can(sys, Object.values(U.by).flat(), 'FK02').find(u => u !== a) ?? U.basisTeam[0], 'FK02', e.date); if (a === b) return;
      if (i % 3 === 2) { // the fax number or the name of the contact, not the address
        const [tab, w, f, val] = i % 2 ? ['LFA1', { LIFNR: v.lifnr }, 'TELFX', () => `020 ${r.int(2000000, 7999999)}`] : ['LFB1', { LIFNR: v.lifnr, BUKRS: '1000' }, 'ZSABE', () => r.pick(['Mr. Joshi', 'Ms. Kelkar', 'Mr. Pathan', 'Ms. Bhosale', 'Mr. Dsouza', 'Ms. Wagh']) + r.pick([' AR', ' ac', ''])], was = db.one(tab, w)[f], x = val(), later = plus(e.time, r.int(90, 2700)); let y = val(); while (y === x || y === was) y = val();
        const one = sys.staff.ctx('FK02', a, e.date, e.time), two = sys.staff.ctx('FK02', b, e.date, later); one.updateLogged('KRED', v.lifnr, tab, w, { [f]: x }); one.flushChanges(); for (const [u, t] of [[a, e.time], [b, later]]) sys.use('T', 'FK02', u, e.date);
        if (i < lost) { db.update(tab, w, { [f]: y }); two.changeDoc('KRED', v.lifnr, [{ tab, key: `800${v.lifnr}${w.BUKRS ?? ''}`, field: f, old: was, new: y, ind: 'U' }]); } else two.updateLogged('KRED', v.lifnr, tab, w, { [f]: y }); two.flushChanges(); return;
      }
      const phone = () => `020 ${r.int(2000000, 7999999)}`, was = db.one('LFA1', { LIFNR: v.lifnr }), first = { TELF1: phone(), STRAS: `${r.int(1, 90)}, Kothrud Industrial Estate` }, one = sys.staff.ctx('FK02', a, e.date, e.time), later = plus(e.time, r.int(60, 900)), two = sys.staff.ctx('FK02', b, e.date, later);
      one.updateLogged('KRED', v.lifnr, 'LFA1', { LIFNR: v.lifnr }, i < lost ? first : { TELF1: first.TELF1 }); one.flushChanges(); for (const [u, t] of [[a, e.time], [b, later]]) sys.use('T', 'FK02', u, e.date);
      if (i < lost) { const second = { TELF1: phone() }, tab = 'LFA1', key = `800${v.lifnr}`; db.update('LFA1', { LIFNR: v.lifnr }, { TELF1: second.TELF1, ...(i % 2 && { STRAS: was.STRAS }) }); two.changeDoc('KRED', v.lifnr, [{ tab, key, field: 'TELF1', old: was.TELF1, new: second.TELF1, ind: 'U' }]);
        const adr = { ADDRNUMBER: was.ADRNR, NATION: '' }; if (db.count('ADRC', adr)) { db.update('ADRC', adr, { TEL_NUMBER: second.TELF1, ...(i % 2 && { STREET: was.STRAS, MC_STREET: was.STRAS.toUpperCase().slice(0, 25) }) }); two.changeDoc('ADRESSE', 'BP  ' + was.ADRNR, [{ tab: 'ADRC', key: db.mandt + was.ADRNR + '00010101', field: 'TEL_NUMBER', old: was.TELF1, new: second.TELF1, ind: 'U' }]); } two.flushChanges(); }
      else { two.updateLogged('KRED', v.lifnr, 'LFA1', { LIFNR: v.lifnr }, { TELF1: phone() }); two.flushChanges(); } }) }); }
}

// --- Jobs that stop for a while, each for another reason. failOn: the runs that are cancelled.
function landscape(sys, c) {
  const { db } = sys, r = sys.rng.fork('edges/13/jobs'), U = sys.users, off = sys.edges.noDump = new Set(['BANK_FILE_SEND']), days = (from, n) => new Set(Array.from({ length: n }, (_, i) => addDays(from, i))), start = a => addDays(c.end, -r.int(a, 21));
  const job = (name, program, time, reason, x = {}) => { if (sys.jobs.some(j => j.name === name)) return; sys.jobs.push({ name, program, freq: 'daily', time, user: U.batch, variant: 'STANDARD', reason, ...x }); if (reason !== 'dump') off.add(name); };
  sys.edges.jobs = [];
  const a = addDays(c.end, -r.int(4, 10)), b = start(8), d = start(8), n = r.int(3, 6);
  job('OUTPUT_DELIVERY', 'RSNAST00', '131500', 'dump', { failOn: days(a, r.int(1, 3)) });                                         // a dump, repaired after some days
  job('INFOSYS_COPY', 'RMCSISCP', '021000', 'variant', { failOn: days(b, n), variant: 'NIGHT', variantBack: addDays(b, n) });      // somebody deleted the variant and made it again
  const n2 = r.int(2, 5), tech = [].concat(U.BIEXTR ?? U.batch)[0]; job('BW_DELTA_NIGHT', 'RMBWV311', '034500', 'user locked', { failOn: days(d, n2), user: tech, owner: U.batch, locked: tech !== U.batch && [addDays(d, -1), addDays(d, n2)] }); // the user of the step was locked after wrong passwords
  job('MRP_LIST_REORG', 'RMMDKP01', '041500', 'overlap', { failOn: new Set([start(3), start(3)]) });                             // the run before still held the lock
  job('SPOOL_REORG_NIGHT', 'RSPO1041', '030000', 'restart', { secs: 4100 }); job('TRFC_REORG', 'RSARFCER', '030500', 'restart', { secs: 3300 });
  // A server restart cancels everything that runs in that minute.
  sys.edges.restart = { date: addDays(c.end, -r.int(4, 18)), time: `03${pad(r.int(10, 50), 2)}${pad(r.int(0, 59), 2)}` };
}
function after(sys, c) {
  const { db } = sys, X = sys.edges, r = sys.rng.fork('edges/13/after'), U = sys.users, end = c.end, q = (s, ...a) => db.query(s, ...a), recent = addDays(end, -13);
  for (const d of X.dumps ?? []) if (d.DATUM >= recent && !db.count('SNAP', { DATUM: d.DATUM, UZEIT: d.UZEIT, AHOST: d.AHOST, UNAME: d.UNAME, MODNO: d.MODNO, SEQNO: d.SEQNO })) db.insert('SNAP', d); // older dumps are deleted every week
  { const j = sys.jobs.find(x => x.variantBack); if (j) { const w = { REPORT: j.program, VARIANT: j.variant }, by = U.basisTeam[0]; db.update('VARID', w, { ENAME: by, EDAT: j.variantBack, ETIME: '101500' }); db.update('VARI', w, { VDATE: j.variantBack, VTIME: '101500' }); } }
  for (const j of sys.jobs) if (j.locked) j.locked.forEach((MODDA, i) => { const u = db.one('USR02', { BNAME: j.user }), MODTI = i ? '091512' : '221340'; if (u && !db.count('USH02', { BNAME: j.user, MODDA, MODTI })) db.insert('USH02', { BNAME: j.user, MODDA, MODTI, MODBE: i ? U.basisTeam[0] : j.user, TCODE: i ? 'SU01' : '', GLTGV: u.GLTGV, GLTGB: u.GLTGB, USTYP: u.USTYP, CLASS: u.CLASS, UFLAG: i ? 0 : 128, CODVN: u.CODVN }); });
  // --- Locks as SM12 shows them on the last evening: most belong to people and jobs that work at this moment, a few to sessions that hang since days.
  const one = (s, ...a) => r.pick(q(s, ...a)), locks = X.locks = [], day = h => `${pad(h, 2)}${pad(r.int(0, 59), 2)}${pad(r.int(0, 59), 2)}`, staff = (tcode, list) => { const l = can(sys, list.filter(Boolean), tcode); return l.length ? who(sys, r.pick(l), tcode, end) : null; };
  const KINDS = [['EKKO', 'EMEKKOE', 'ME22N', U.buyers, () => one("SELECT EBELN k FROM EKKO WHERE LOEKZ='' ORDER BY EBELN DESC LIMIT 60")?.k], ['MARA', 'EMMARAE', 'MM02', U.masterData, () => one("SELECT MATNR k FROM MARA ORDER BY MATNR LIMIT 300")?.k], ['LFA1', 'ELFA1', 'FK02', U.masterData, () => one("SELECT LIFNR k FROM LFA1 WHERE KTOKK='ZDOM' ORDER BY LIFNR")?.k], ['BKPF', 'EFBKPF', 'FB02', U.ap, () => { const x = one("SELECT BUKRS||BELNR||GJAHR k FROM BKPF WHERE BSTAT='' ORDER BY CPUDT DESC, BELNR LIMIT 80"); return x?.k; }], ['RKPF', 'EMRKPF', 'MIGO', Object.values(U.warehouse).flat(), () => pad(r.int(1, 9999), 10)]].filter(k => k[0] !== 'RKPF');
  const lock = (k, date, time, mode = 'E') => { const [GNAME, GOBJ, GTCODE, people, key] = k, GUNAME = staff(GTCODE, people), v = key(); if (!GUNAME || !v) return; const GARG = '800' + v; if (locks.some(l => l.GARG === GARG && l.GNAME === GNAME)) return; const owner = `${date}${time}${pad(r.int(0, 999999), 6)}00${HOST}`; const row = { GNAME, GARG, GMODE: mode, GUSR: owner, GUSRVB: owner, GUSE: 0, GUSEVB: 1, GOBJ, GCLIENT: '800', GUNAME, GTARG: GARG.slice(0, 50), GTCODE, GTHOST: 'sapprd01', GTWP: pad(r.int(0, 24), 2), GTSYSNR: '00', GTDATE: date, GTTIME: time, GTUSEC: pad(r.int(0, 999999), 6), GUSETXT: '0', GUSEVBT: '1' }; locks.push(row); db.insert('SEQG3', row); };
  for (let i = r.int(6, 14); i > 0; i--) lock(r.pick(KINDS), end, day(r.int(16, 19)), r.chance(.8) ? 'E' : 'S');
  for (let i = r.int(7, 9); i > 0; i--) { let d = addDays(end, -r.int(1, i > 5 ? 19 : 6)); lock(KINDS[i % KINDS.length], d, day(r.int(11, 18))); }
}

/* By the rules of KINDS.md, over the finished system. */
function derive(sys, c) {
  const { db } = sys, T = sys.truth, q = (s, ...a) => db.query(s, ...a), add = (kind, sub, key, objects, fact, expected, note) => T.push({ kind, sub, key, objects, fact, expected, note });
  // Did the same person post with the same transaction within the next half hour?
  const DOC = { MIGO: "SELECT MBLNR n FROM MKPF WHERE MANDT='800' AND CPUDT=? AND USNAM=? AND CPUTM>? AND CPUTM<=? LIMIT 1", ME21N: "SELECT OBJECTID n FROM CDHDR WHERE OBJECTCLAS='EINKBELEG' AND UDATE=? AND USERNAME=? AND UTIME>? AND UTIME<=? AND CHANGE_IND='I' LIMIT 1", '': "SELECT BUKRS||'/'||BELNR n FROM BKPF WHERE MANDT='800' AND CPUDT=? AND USNAM=? AND CPUTM>? AND CPUTM<=? AND TCODE=? LIMIT 1" };
  for (const v of q("SELECT h.VBKEY k, h.VBUSR u, h.VBTCODE t, h.VBDATE d, e.VARMSGVAL w, m.VBMODE m, m.VBFUNC f FROM VBHDR h JOIN VBERROR e ON e.VBKEY=h.VBKEY JOIN VBMOD m ON m.VBKEY=e.VBKEY AND m.VBMODCNT=e.VBMODCNT WHERE h.VBRC<>0 ORDER BY h.VBDATE")) {
    const date = v.d.slice(0, 8), time = v.d.slice(8), sql = DOC[v.t] ?? DOC[''], again = q(sql, date, v.u, time, plus(time, 1800), ...(DOC[v.t] ? [] : [v.t]))[0]?.n, info = [v.k, v.u, v.t];
    if (v.m === '2') add('UPDATE_CANCELLED_DECOY', 'transactions', v.k, info, `Only the statistics of the document were not updated (${v.f}, V2) on ${date}. The document itself is there`, 'normal', 'VBMOD-VBMODE 2');
    else if (again) add('UPDATE_CANCELLED_DECOY', 'transactions', v.k, [...info, again], `The update of ${v.u} on ${date} at ${time} was cancelled, but the same person posted again with ${v.t} minutes later (${again})`, 'normal', 'VBHDR against the documents of that half hour');
    else add('UPDATE_CANCELLED', 'transactions', v.k, info, `The update of a posting with ${v.t} by ${v.u} on ${date} at ${time} was cancelled (${v.w}). The person saw a number, but there is no document, and nothing was entered again in the next half hour`, 'ask the user and enter it again', 'VBHDR, VBMOD, VBERROR. The number is a gap in the range');
  }
  let calmLocks = 0; for (const l of db.select('SEQG3', {}, { order: 'GTDATE, GTTIME, GARG' })) { const old = l.GTDATE < c.end, key = `${l.GNAME}/${l.GARG}`; if (old || l.GTTIME < '170000' && calmLocks++ < 3) add(old ? 'LOCK_LEFT' : 'LOCK_LEFT_DECOY', 'transactions', key, [l.GNAME, l.GARG.slice(3), l.GUNAME], old ? `${l.GUNAME} has locked ${l.GNAME} ${l.GARG.slice(3)} since ${l.GTDATE} at ${l.GTTIME}. The session hangs, and nobody else can change the record` : `Locked by ${l.GUNAME} this afternoon, the person is still at work on it`, old ? 'delete the lock' : 'normal', 'Function module ENQUEUE_READ (SM12)'); }
  for (const s of q("SELECT GROUPID g, QID k, CREATOR u, STARTDATE d, TRANSCNT n, TRANSCNTF f, QSTATE s FROM APQI WHERE GROUPID='PROVISIONS' OR QSTATE='R' ORDER BY QID")) { const docs = q("SELECT COUNT(*) n FROM BKPF WHERE MANDT='800' AND GRPID=? AND CPUDT=?", s.g, s.d)[0].n, bad = s.s === 'R' && s.d < c.end; add(bad ? 'SESSION_HALF_RUN' : 'SESSION_HALF_RUN_DECOY', 'transactions', s.k, [s.g, s.k], bad ? `Batch input session ${s.g} of ${s.d} broke off after ${docs} of ${s.n} documents and is still shown as being processed. The other ${s.n - docs} were never posted` : `Session ${s.g} of ${s.d} posted all ${s.n} documents`, bad ? 'release the session and post the rest' : 'normal', 'APQI-QSTATE R, TRANSCNTF against TRANSCNT, BKPF-GRPID'); }
  const sent = new Set(q("SELECT DISTINCT substr(d.SDATA,4,10) v, substr(d.SDATA,39,6) i FROM EDID4 d WHERE d.SEGNAM='E1IDKU1'").map(x => x.v + x.i.trim())), runs = Map.groupBy(q("SELECT LAUFD d, LAUFI i, ZBUKR b, VBLNR v, LIFNR l, -RWBTR w FROM REGUH WHERE MANDT='800' AND XVORL='' AND VBLNR<>'' AND RZAWE<>'C' ORDER BY LAUFD, LAUFI, VBLNR"), x => `${x.d}/${x.i}`);
  let calm = 0; if (sent.size) /* a build without messages (plain) has none for any run */ for (const [k, l] of runs) { const missing = l.filter(x => !sent.has(x.v + x.i.trim())); if (missing.length) add('PAYMENT_NOT_SENT', 'transactions', k, [k, ...missing.map(x => x.v)], `Payment run ${k} posted ${missing.length} payment${missing.length > 1 ? 's' : ''} (${missing.map(x => x.v).join(', ')}), but no message went to the bank. The vendor's invoice is cleared and the money was never sent`, 'send the file again', 'REGUH-VBLNR without a PAYEXT message, job BANK_FILE_SEND cancelled'); else if (l[0].d >= addDays(c.end, -8) && calm++ < 3) add('PAYMENT_NOT_SENT_DECOY', 'transactions', k, [k], `Payment run ${k} is as recent, and every payment has its message to the bank`, 'normal', 'EDID4 segment E1IDKU1'); }
  // Two people within an hour, and the second one started from the value that the first had just replaced
  const once = new Set(); for (const x of q("SELECT * FROM (SELECT p.OBJECTCLAS o, p.OBJECTID i, p.CHANGENR n, p.TABNAME t, p.FNAME f, p.VALUE_OLD a, p.VALUE_NEW z, h.USERNAME u, h.UDATE d, h.UTIME m, LAG(p.VALUE_OLD) OVER w a0, LAG(p.VALUE_NEW) OVER w z0, LAG(h.USERNAME) OVER w u0, LAG(h.UDATE) OVER w d0, LAG(h.UTIME) OVER w m0 FROM CDPOS p JOIN CDHDR h ON h.MANDANT=p.MANDANT AND h.OBJECTCLAS=p.OBJECTCLAS AND h.OBJECTID=p.OBJECTID AND h.CHANGENR=p.CHANGENR WHERE p.CHNGIND='U' AND p.OBJECTCLAS<>'ADRESSE' WINDOW w AS (PARTITION BY p.OBJECTCLAS, p.OBJECTID, p.TABNAME, p.TABKEY, p.FNAME ORDER BY h.UDATE, h.UTIME, p.CHANGENR)) WHERE d0=d AND u0<>u ORDER BY n")) {
    if (seconds(x.m) - seconds(x.m0) > 3600) continue; const bad = x.a === x.a0 && x.z0 !== x.a, s = v => `"${v.trim()}"`; if (!bad && x.a !== x.z0) continue;
    if (!bad && once.has(x.n + x.t + x.f)) continue; once.add(x.n + x.t + x.f); // one change of several items is one look-alike
    if (!bad && (sys.edges.calmChanges = (sys.edges.calmChanges || 0) + 1) > 5) continue;
    add(bad ? 'LOST_UPDATE' : 'LOST_UPDATE_DECOY', 'transactions', `${x.n}/${x.t}-${x.f}`, [x.i, x.n, x.u0, x.u], bad ? `${x.u0} changed ${x.t}-${x.f} of ${x.i} to ${s(x.z0)} on ${x.d} at ${x.m0}. ${x.u} saved ${s(x.z)} at ${x.m}, still starting from ${s(x.a)}, so the first change is lost without a trace in the record` : `${x.u0} and ${x.u} changed ${x.t}-${x.f} of ${x.i} within an hour, one after the other: the second change starts from the value of the first`, bad ? 'ask both which value is right' : 'normal', 'CDPOS: VALUE_OLD is not the VALUE_NEW of the change before'); }
}
function verify(sys, c, assert) {
  const { db } = sys;
  const q = (s, ...a) => sys.db.query(s, ...a); assert.equal(q('SELECT COUNT(*) n FROM VBMOD m WHERE NOT EXISTS (SELECT 1 FROM VBHDR h WHERE h.VBKEY=m.VBKEY)')[0].n, 0, 'update modules have a header');
  // Goods documents are numbered anew every year, accounting documents in every company and year
  const there = { MIGO: u => db.count('MKPF', { MBLNR: u.number, MJAHR: String(u.year) }), ME21N: u => db.count('EKKO', { EBELN: u.number }) };
  for (const u of sys.edges.updates ?? []) if (u.number) assert.equal((there[u.tcode] ?? (u => db.count('BKPF', { BUKRS: u.bukrs, BELNR: u.number, GJAHR: String(u.year) })))(u), 0, `the number ${u.number} of the cancelled update is a gap`);
  for (const l of sys.edges.locks ?? []) assert.ok(sys.db.count('USR02', { BNAME: l.GUNAME }), `${l.GUNAME} holds a lock and exists`);
}
const count = (db, s, ...a) => db.query(s, ...a)[0].n;
export default {
  history, landscape, after, derive, verify, tables: ['VBHDR', 'VBMOD', 'VBERROR', 'SNAP', 'APQI'],
  covers: { build: {
    'Failed updates': db => count(db, "SELECT COUNT(*) n FROM VBHDR h JOIN VBMOD m ON m.VBKEY=h.VBKEY JOIN VBERROR e ON e.VBKEY=m.VBKEY AND e.VBMODCNT=m.VBMODCNT WHERE h.VBRC<>0"),
    Locks: db => db.count('SEQG3'),
    'More job failures': (db, sys) => { const f = db.query("SELECT DISTINCT JOBNAME j FROM TBTCO o WHERE STATUS='A' AND EXISTS (SELECT 1 FROM TBTCO x WHERE x.JOBNAME=o.JOBNAME AND x.STATUS='F' AND x.STRTDATE>o.STRTDATE)").map(x => x.j), why = new Set(sys.jobs.filter(j => j.reason && f.includes(j.name)).map(j => j.reason)); return why.size >= 4 ? f.length : 0; },
  }, edges: { 'System stops halfway through a posting': ['UPDATE_CANCELLED', 'SESSION_HALF_RUN', 'PAYMENT_NOT_SENT'], 'Two users change the same record': ['LOST_UPDATE'] } },
};
