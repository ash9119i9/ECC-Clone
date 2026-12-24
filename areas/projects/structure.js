// Projects, WBS elements, networks and milestones: create, release, complete, close, confirm.
import { addDays, daysBetween, pad, r2, r3, sum } from '../../core/util.js';
import { activityObject, coPost, isStatus, orderObject } from '../co.js';
import { ACTIVITY, KOKRS, NETWORK, PS } from './settings.js';
import { openCommitment, projectBalance, refresh } from './totals.js';

const BLANK = '00000000', NONE = '00000000';
const need = (ctx, p, ...f) => { for (const x of f) if (p[x] === undefined || p[x] === '') ctx.error('00', '055', 'Fill in all required entry fields'); };
const OBTYP = { PR: 'PRN', PD: 'PDN', NV: 'NPN', OR: 'NPH', IP: 'IPN', IQ: 'IQN' };
// Status with the right object type. System status (I) and user status (E) are kept in the same tables.
export function state(ctx, objnr, on = [], off = [], stsma = '') {
  const { db } = ctx; if (!db.count('JSTO', { OBJNR: objnr })) db.insert('JSTO', { OBJNR: objnr, OBTYP: OBTYP[objnr.slice(0, 2)], STSMA: stsma, CHGKZ: 'X' });
  for (const [list, inact] of [[off, 'X'], [on, '']]) for (const s of list) {
    const k = { OBJNR: objnr, STAT: s }, r = db.one('JEST', k), log = (nr, ind) => db.insert('JCDS', { ...k, CHGNR: nr, USNAM: ctx.user, UDATE: ctx.date, UTIME: ctx.time, TCODE: ctx.tcode.length > 4 ? '' : ctx.tcode, CDTCODE: ctx.tcode, INACT: inact, CHIND: ind });
    if (!r) { if (!inact) { db.insert('JEST', { ...k, INACT: '', CHGNR: '001' }); log('001', 'I'); } } else if (r.INACT !== inact) { const nr = pad(+r.CHGNR + 1, 3); db.update('JEST', k, { INACT: inact, CHGNR: nr }); log(nr, 'U'); }
  }
}
export const project = (ctx, id) => ctx.db.select('PROJ', { PSPID: id })[0] || ctx.error('CJ', '011', `Project ${id} does not exist`);
export const element = (ctx, id) => (/^\d{8}$/.test(id) && ctx.db.one('PRPS', { PSPNR: id })) || ctx.db.select('PRPS', { POSID: id })[0] || ctx.error('CJ', '021', `WBS element ${id} does not exist`);
export const below = (db, pspnr) => { const out = []; for (let list = [pspnr]; list.length;) { const kids = db.select('PRHI', { UP: list }, { order: 'POSNR' }).map(x => x.POSNR); out.push(...kids); list = kids; } return out; };
export const parentOf = (db, pspnr) => { const u = db.one('PRHI', { POSNR: pspnr })?.UP; return +u ? u : null; };
export const networksOf = (db, list) => list.length ? db.select('AUFK', { PSPEL: list, AUTYP: '20' }, { order: 'AUFNR' }) : [];
export const activitiesOf = (db, aufnr) => { const k = db.one('AFKO', { AUFNR: aufnr }); return db.select('AFVC', { AUFPL: k.AUFPL }, { order: 'APLZL' }); };
const person = (ctx, nr, table, f) => +nr ? ctx.db.one(table, { [f]: pad(nr, 8) }) || ctx.error('AP', '017', `There is no responsible person with the number ${nr}`) : null;

/* CJ20N, CJ01: { pspid, text, profile, vernr, astnr, start, end, spsnr, wbs: [{ posid, text, up, acct, bill, plan, vernr, start, end, prart, cc, prctr }] } -> { pspnr, wbs: { posid: pspnr } }
   Elements come in the order of the hierarchy, a parent before its children. */
export function create(ctx, p) {
  need(ctx, p, 'pspid', 'text', 'profile', 'start', 'end', 'wbs'); const { db } = ctx, f = db.one('TCJ41', { PROFIDPROJ: p.profile }) || ctx.error('CJ', '351', `Project profile ${p.profile} does not exist.`);
  if (db.count('PROJ', { PSPID: p.pspid })) ctx.error('CJ', '010', `Project ${p.pspid} already exists`); if (p.end < p.start) ctx.error('CJ', '563', 'Finish date is earlier than start date');
  const v = person(ctx, p.vernr, 'TCJ04', 'VERNR'), a = person(ctx, p.astnr, 'TCJ05', 'ASTNR'), nr = ctx.number('PROJ_NR', '01', { len: 8 }), by = { ERNAM: ctx.user, ERDAT: ctx.date }, bukrs = p.bukrs || f.BUKRS, prctr = p.prctr || f.PRCTR;
  db.insert('PROJ', { PSPNR: nr, PSPID: p.pspid, POST1: p.text.slice(0, 40).trim(), OBJNR: 'PD' + nr, ...by, KIMSK: p.mask || 'XX-000000-00-00', STSPD: f.STSPD, STSPR: f.STSPR, VERNR: v?.VERNR, VERNA: v?.VERNA, ASTNR: a?.ASTNR, ASTNA: a?.ASTNA, VBUKR: bukrs, VKOKR: KOKRS, PRCTR: prctr, PWHIE: 'INR', PLFAZ: p.start, PLSEZ: p.end, WERKS: f.WERKS, KALID: f.KALID, VGPLF: f.VGPLF, EWPLF: f.EWPLF, ZTEHT: f.ZTEHT, PLNAW: f.PLNAW, PROFL: p.profile, BPROF: f.BPROF, VPROF: f.VPROF, IMPRF: f.IMPRF, SPSNR: p.spsnr, BESTA: f.BESTA, KZBWS: f.KZBWS, POSTU: p.text.toUpperCase().slice(0, 40).trim(), TXTSP: 'E' });
  state(ctx, 'PD' + nr, ['I0001', ...(f.STSPD ? ['E0001'] : [])], [], f.STSPD);
  const ids = {}, links = new Map(), level = {}; for (const w of p.wbs) {
    const id = ids[w.posid] = ctx.number('PRPS_NR', '01', { len: 8 }), up = w.up ? ids[w.up] || ctx.error('CJ', '021', `WBS element ${w.up} does not exist`) : NONE; if (db.count('PRPS', { POSID: w.posid })) ctx.error('CJ', '020', `WBS element ${w.posid} already exists`);
    level[id] = up === NONE ? 1 : level[up] + 1; if (f.LEVELS && level[id] > f.LEVELS) ctx.error('00', '398', `Not more than ${f.LEVELS} levels are allowed in project profile ${p.profile}`);
    const x = 'vernr' in w ? person(ctx, w.vernr, 'TCJ04', 'VERNR') : v, start = w.start || p.start, end = w.end || p.end, days = daysBetween(start, end) + 1;
    db.insert('PRPS', { PSPNR: id, POSID: w.posid, POST1: w.text.slice(0, 40).trim(), OBJNR: 'PR' + id, PSPHI: nr, POSKI: w.posid.replace(/^[A-Z]+-[A-Z]?\d+-?/, '') || w.posid.slice(0, 16), ...by, VERNR: x?.VERNR, VERNA: x?.VERNA, ASTNR: a?.ASTNR, ASTNA: a?.ASTNA, PBUKR: bukrs, PKOKR: KOKRS, PRCTR: w.prctr || prctr, PRART: w.prart || f.PRART, STUFE: level[id], PLAKZ: w.plan ? 'X' : '', BELKZ: w.acct ? 'X' : '', FAKKZ: w.bill ? 'X' : '', AKOKR: w.cc ? KOKRS : '', AKSTL: w.cc, FKOKR: w.cc ? KOKRS : '', FKSTL: w.cc, ABGSL: w.bill ? f.ABGSL : '', IMPRF: w.acct && !w.cc ? f.IMPRF : '', EVGEW: w.weight || 0, WERKS: f.WERKS, FABKL: f.KALID, KZBWS: f.KZBWS, POSTU: w.text.toUpperCase().slice(0, 40).trim(), TXTSP: 'E', IZWEK: w.izwek, STORT: w.stort });
    db.insert('PRTE', { POSNR: id, PSPHI: nr, PSTRT: start, PENDE: end, PDAUR: days, PEINH: 'TAG', ESTRT: start, EENDE: end, EDAUR: days, EEINH: 'TAG' });
    const old = links.get(up)?.last; links.set(id, { up, left: old || NONE, right: NONE, down: NONE }); if (old) links.get(old).right = id; if (up !== NONE && !old) links.get(up).down = id; links.set(up, { ...(links.get(up) || {}), last: id });
    state(ctx, 'PR' + id, ['I0001', ...(f.STSPR ? ['E0001'] : [])], [], f.STSPR);
  }
  for (const [id, x] of links) if (id !== NONE) db.insert('PRHI', { POSNR: id, PSPHI: nr, UP: x.up, DOWN: x.down, LEFT: x.left, RIGHT: x.right });
  ctx.changeDoc('PROJ', nr, [{ tab: 'PROJ', key: db.mandt + nr, ind: 'I' }]); return { pspnr: nr, pspid: p.pspid, wbs: ids };
}
/* CJ20N, CJ02: { pspid or projk, do: 'release' | 'teco' | 'close' | 'reopen' | 'lock' | 'unlock', estat, dates: { start, end }, set: { FIELD: value } }. A status goes down to everything below, networks too. */
export function change(ctx, p) {
  const { db } = ctx, pd = p.projk ? null : project(ctx, p.pspid), one = p.projk && element(ctx, p.projk), list = one ? [one.PSPNR, ...below(db, one.PSPNR)] : db.select('PRPS', { PSPHI: pd.PSPNR }, { order: 'PSPNR' }).map(x => x.PSPNR), name = one?.POSID || p.pspid, head = pd || db.one('PROJ', { PSPNR: one.PSPHI });
  const objects = [...(pd ? [pd.OBJNR] : []), ...list.map(x => 'PR' + x)], nets = networksOf(db, list), on = (o, s) => isStatus(db, o, s), first = objects[0], forbidden = text => ctx.error('BS', '007', `"${text}" is not allowed (WBS ${name})`);
  if (on(first, 'I0046') && p.do !== 'reopen') forbidden(p.do || 'Change'); const log = (t, w, s) => ctx.updateLogged('PROJ', head.PSPNR, t, w, { ...s });
  if (p.do === 'release') { if (!on(first, 'I0001')) forbidden('Release'); for (const o of objects) if (on(o, 'I0001')) state(ctx, o, ['I0002'], ['I0001']); for (const n of nets) network(ctx, { aufnr: n.AUFNR, do: 'release' }); }
  if (p.do === 'teco') { if (!on(first, 'I0002')) forbidden('Technically complete'); for (const o of objects) state(ctx, o, ['I0045'], ['I0002', 'I0001']); for (const n of nets) if (!on(n.OBJNR, 'I0045')) network(ctx, { aufnr: n.AUFNR, do: 'teco' }); for (const x of list) if (db.one('PRTE', { POSNR: x }).IENDE === BLANK) db.update('PRTE', { POSNR: x }, { IENDE: ctx.date }); }
  if (p.do === 'close') {
    if (!on(first, 'I0045')) forbidden('Close'); const left = projectBalance(db, list); if (left) ctx.error('KO', '505', `Balance of WBS element ${name} is not zero`); const open = openCommitment(db, list); if (open) ctx.error('KO', '447', `There is still a purchase order commitment for WBS element ${name}`);
    for (const o of objects) state(ctx, o, ['I0046'], ['I0045']); for (const n of nets) network(ctx, { aufnr: n.AUFNR, do: 'close' });
  }
  if (p.do === 'reopen') { const from = on(first, 'I0046') ? 'I0046' : 'I0045', to = from === 'I0046' ? 'I0045' : 'I0002'; for (const o of objects) state(ctx, o, [to], [from]); for (const n of nets) { state(ctx, n.OBJNR, [to], [from]); db.update('AUFK', { AUFNR: n.AUFNR }, from === 'I0046' ? { IDAT3: '', PHAS3: '', PHAS2: 'X' } : { IDAT2: '', PHAS2: '', PHAS1: 'X' }); } }
  if (p.do === 'lock' || p.do === 'unlock') for (const o of objects) state(ctx, o, ...(p.do === 'lock' ? [['I0043']] : [[], ['I0043']]));
  if (p.estat) { const st = db.one('JSTO', { OBJNR: first }).STSMA; if (!db.count('TJ30', { STSMA: st, ESTAT: p.estat })) ctx.error('BS', '010', `User status ${p.estat} does not exist in status profile ${st}`); for (const o of objects) state(ctx, o, [p.estat], db.select('JEST', { OBJNR: o, INACT: '', STAT: { op: 'LIKE', v: 'E%' } }).map(x => x.STAT).filter(x => x !== p.estat)); }
  const stamp = { AENAM: ctx.user, AEDAT: ctx.date };
  if (p.dates) { if (pd) log('PROJ', { PSPNR: pd.PSPNR }, { PLFAZ: p.dates.start || pd.PLFAZ, PLSEZ: p.dates.end || pd.PLSEZ }); for (const x of one ? [one.PSPNR] : list) { const t = db.one('PRTE', { POSNR: x }), end = p.dates.end || t.PENDE, start = p.dates.start || t.PSTRT; if (!one && x !== list[0] && !p.dates.all) continue; db.update('PRTE', { POSNR: x }, { EENDE: end, ESTRT: start, EDAUR: Math.max(1, daysBetween(start, end) + 1), ...(!p.dates.forecast && { PENDE: end, PSTRT: start, PDAUR: Math.max(1, daysBetween(start, end) + 1) }) }); } }
  if (p.set) for (const x of one ? [one.PSPNR] : []) log('PRPS', { PSPNR: x }, p.set); if (p.set && pd) log('PROJ', { PSPNR: pd.PSPNR }, p.set);
  if (pd) db.update('PROJ', { PSPNR: pd.PSPNR }, stamp); else db.update('PRPS', { PSPNR: one.PSPNR }, stamp); return { elements: list.length, networks: nets.length };
}

// ---------- Networks
/* CN21: { projk, text, start, ops: [{ text, days, hours, steus, lstar, arbid, cost, sakto, projk, after: [index], lifnr }], milestones: [{ op, text, usage, pct, bill }] } -> { aufnr, aufpl, ops: [aplzl], milestones: [number] } */
export function CN21(ctx, p) {
  need(ctx, p, 'projk', 'text', 'start', 'ops'); const { db } = ctx, w = element(ctx, p.projk), f = db.one('TCN41', { PLNAW: 'N', PROFIDNETZ: NETWORK }), t = db.one('T003O', { AUART: f.AUART }), by = { ERNAM: ctx.user, ERDAT: ctx.date }; if (isStatus(db, w.OBJNR, 'I0045')) ctx.error('CJ', '679', `You are not allowed to assign a network to WBS element ${w.POSID}`);
  const aufnr = ctx.number('AUFTRAG', t.NUMKR, { len: 12 }), objnr = orderObject(aufnr), aufpl = ctx.number('AUFPL', '01'), when = []; p.ops.forEach((o, i) => { const from = (o.after || (i ? [i - 1] : [])).map(j => addDays(when[j].end, 1)).sort().at(-1) || p.start; when.push({ start: from, end: addDays(from, Math.max(1, o.days) - 1) }); });
  const end = when.map(x => x.end).sort().at(-1);
  db.insert('AUFK', { AUFNR: aufnr, AUART: f.AUART, AUTYP: '20', ...by, ERFZEIT: ctx.time, KTEXT: p.text.slice(0, 40).trim(), BUKRS: w.PBUKR, WERKS: f.WERKS, KOKRS, WAERS: 'INR', STDAT: ctx.date, ASTNR: '00', PHAS0: 'X', OBJNR: objnr, PRCTR: w.PRCTR, PSPEL: w.PSPNR, SCOPE: t.SCOPE });
  db.insert('AFKO', { AUFNR: aufnr, GSTRP: p.start, GLTRP: end, GSTRS: p.start, GLTRS: end, AUFPL: aufpl, PROFID: NETWORK, PRONR: w.PSPHI, PLNAW: 'N', NETZKONT: '2', DISPO: f.DISPO, AUFLD: ctx.date, GAMNG: 1, GMEIN: 'EA', TERKZ: '1' }); state(ctx, objnr, ['I0001']);
  p.ops.forEach((o, i) => {
    const k = { AUFPL: aufpl, APLZL: pad(i + 1, 8) }, steus = o.steus || f.STEUS_WORK, key = db.one('T430', { PLNAW: 'N', STEUS: steus }) || ctx.error('CN', '052', 'Control key does not exist'), own = steus === f.STEUS_WORK, x = when[i], e = o.projk ? element(ctx, o.projk) : w; if (!e.BELKZ) ctx.error('CJ', '051', `WBS element ${e.POSID} is not an account assignment element`);
    db.insert('AFVC', { ...k, PLNFL: '000000', PLNTY: '0', VORNR: pad((i + 1) * 10, 4), STEUS: steus, WERKS: f.WERKS, LTXA1: o.text.slice(0, 40), ARBID: own ? o.arbid : '', LARNT: own ? o.lstar || ACTIVITY : '', INDET: own ? '1' : '', ANZMA: own ? o.persons || 1 : 0, RUECK: ctx.number('RUECK', '01'), OBJNR: 'NV' + aufpl + k.APLZL, PROJN: e.PSPNR, PRCTR: e.PRCTR, BUKRS: e.PBUKR, KALID: 'IN', ...(!own && { SAKTO: o.sakto || (key.LIEF ? f.KSTAR_FRMD : f.KSTAR_COST), PREIS: o.cost || 0, PRKST: o.cost || 0, PEINH: 1, WAERS: 'INR', EKGRP: f.EKGRP, EKORG: f.EKORG, MATKL: o.matkl || f.MATKL, LIFNR: o.lifnr }) });
    db.insert('AFVV', { ...k, MEINH: 'EA', MGVRG: 1, UMREN: 1, UMREZ: 1, DAUNO: o.days, DAUNE: 'TAG', ARBEI: o.hours || 0, ARBEH: 'STD', FSAVD: x.start, FSEDD: x.end, SSAVD: x.start, SSEDD: x.end, NTANF: x.start, NTEND: x.end }); state(ctx, 'NV' + aufpl + k.APLZL, ['I0001']);
    for (const j of o.after || (i ? [i - 1] : [])) db.insert('AFAB', { AUFPL_VOR: aufpl, APLZL_VOR: pad(j + 1, 8), AUFPL_NCH: aufpl, APLZL_NCH: k.APLZL, AOBAR: 'NF', DAUER: 0, ZEINH: 'TAG', AUCRE: 'X' });
  });
  const milestones = (p.milestones || []).map(m => milestone(ctx, { ...m, aufpl, aplzl: pad(m.op + 1, 8), pspnr: w.PSPNR, date: m.date || when[m.op].end }));
  if (isStatus(db, w.OBJNR, 'I0002')) network(ctx, { aufnr, do: 'release' }); return { aufnr, aufpl, end, ops: p.ops.map((_, i) => pad(i + 1, 8)), milestones };
}
export function milestone(ctx, m) {
  const nr = ctx.number('MLST', '01', { len: 12 }); ctx.db.insert('MLST', { MLST_MANDT: ctx.db.mandt, MLST_ZAEHL: nr, ZAEHL: '00000001', DATUV: ctx.date, MLSTN: m.usage || '00010', USERH: ctx.user, DATEH: ctx.date, AUTYP: '20', AUFPL: m.aufpl, APLZL: m.aplzl, PSPNR: m.pspnr, TEDAT: m.date, TPDAT: m.date, EDATU: m.date, PDATU: m.date, PRCNT: 0, KZ_TREND: 'X', KZ_FAKTP: m.bill ? 'X' : '', KZ_LSTWR: m.pct ? 'X' : '', FPROZ: m.pct || 0 });
  ctx.db.insert('MLTX', { MLTX_MANDT: ctx.db.mandt, MLTX_ZAEHL: nr, LANGU: 'E', AEND_ZAEHL: '00000001', KTEXT: m.text.slice(0, 40) }); return nr;
}
// Release, complete, close or shift one network. Also CN22 { aufnr, do, shift: days, from: index of the first activity that moves }.
export function network(ctx, p) {
  const { db } = ctx, a = db.one('AUFK', { AUFNR: p.aufnr }); if (a?.AUTYP !== '20') ctx.error('CN', '009', `Network ${p.aufnr} does not exist`); const list = activitiesOf(db, p.aufnr), stamp = { AENAM: ctx.user, AEDAT: ctx.date }, all = (on, off) => { for (const o of [a, ...list]) state(ctx, o.OBJNR, on, off); };
  if (isStatus(db, a.OBJNR, 'I0046')) ctx.error('BS', '007', `"Change" is not allowed (NET ${p.aufnr})`);
  if (p.do === 'release') { all(['I0002'], ['I0001']); db.update('AUFK', { AUFNR: p.aufnr }, { ...stamp, IDAT1: ctx.date, PHAS0: '', PHAS1: 'X', ASTNR: '20' }); db.update('AFKO', { AUFNR: p.aufnr }, { FTRMI: ctx.date }); }
  if (p.do === 'teco') { all(['I0045'], ['I0002', 'I0001']); db.update('AUFK', { AUFNR: p.aufnr }, { ...stamp, IDAT2: ctx.date, PHAS0: '', PHAS1: '', PHAS2: 'X', ASTNR: '45' }); db.update('AFKO', { AUFNR: p.aufnr }, { GLTRI: ctx.date, GETRI: ctx.date }); }
  if (p.do === 'close') { all(['I0046'], ['I0045']); db.update('AUFK', { AUFNR: p.aufnr }, { ...stamp, IDAT3: ctx.date, PHAS2: '', PHAS3: 'X', ASTNR: '90' }); }
  if (p.shift) { const { AUFPL } = db.one('AFKO', { AUFNR: p.aufnr }), late = d => d === BLANK ? d : addDays(d, p.shift); for (const o of list.slice(p.from || 0)) { const k = { AUFPL, APLZL: o.APLZL }, v = db.one('AFVV', k); if (v.IEDD !== BLANK && isStatus(db, o.OBJNR, 'I0009')) continue; db.update('AFVV', k, { ...(v.ISDD === BLANK && { FSAVD: late(v.FSAVD), SSAVD: late(v.SSAVD) }), FSEDD: late(v.FSEDD), SSEDD: late(v.SSEDD) }); for (const m of db.select('MLST', { ...k, LST_ACTDT: BLANK })) db.update('MLST', { MLST_ZAEHL: m.MLST_ZAEHL, ZAEHL: m.ZAEHL }, { TPDAT: late(m.TPDAT), USERV: ctx.user, DATEV: ctx.date }); }
    const end = list.map(o => db.one('AFVV', { AUFPL, APLZL: o.APLZL }).FSEDD).sort().at(-1); db.update('AFKO', { AUFNR: p.aufnr }, { GLTRS: end }); db.update('AUFK', { AUFNR: p.aufnr }, stamp); }
  return { aufnr: p.aufnr };
}
// CN22 { mlst, date, hold }, and the end of an activity: the milestone was reached. A billing milestone frees its line in the billing plan of the order and gives it the date.
export function reach(ctx, p) {
  const { db } = ctx, m = db.select('MLST', { MLST_ZAEHL: p.mlst })[0] || ctx.error('CN', '450', `Milestone ${p.mlst} does not exist`), day = p.date || ctx.date; if (m.LST_ACTDT !== BLANK) ctx.error('00', '398', `Milestone ${p.mlst} was already reached on ${m.LST_ACTDT}`);
  db.update('MLST', { MLST_ZAEHL: p.mlst, ZAEHL: m.ZAEHL }, { LST_ACTDT: day, LST_ACTTM: ctx.time, LST_FERTG: 100, USERV: ctx.user, DATEV: ctx.date }); const out = { mlst: p.mlst, billing: 0 };
  if (m.KZ_FAKTP && !p.hold) for (const t of db.select('FPLT', { MLSTN: p.mlst, FKSAF: 'A' })) { db.update('FPLT', { FPLNR: t.FPLNR, FPLTR: t.FPLTR }, { FKDAT: ctx.date, FAKSP: '' }); out.billing++; } return out;
}
/* CN25: { aufnr, vornr, hours, pernr, budat, final, text, kostl, hold: don't free the billing line }. Hours are charged at the plan price of the activity type of the engineer's cost centre. */
export function CN25(ctx, p) {
  need(ctx, p, 'aufnr', 'vornr'); const { db } = ctx, a = db.one('AUFK', { AUFNR: p.aufnr }), k = a?.AUTYP === '20' ? db.one('AFKO', { AUFNR: p.aufnr }) : ctx.error('CN', '009', `Network ${p.aufnr} does not exist`), v = db.select('AFVC', { AUFPL: k.AUFPL, VORNR: p.vornr })[0] || ctx.error('RU', '207', `Activity ${p.vornr} not found in network ${p.aufnr}`), key = { AUFPL: v.AUFPL, APLZL: v.APLZL };
  if (isStatus(db, v.OBJNR, 'I0046')) ctx.error('BS', '007', `"Change" is not allowed (NET ${p.aufnr})`); if (!isStatus(db, v.OBJNR, 'I0002') && !isStatus(db, v.OBJNR, 'I0045')) ctx.error('CN', '684', `Activity ${p.vornr} was not released -> see log`); if (isStatus(db, v.OBJNR, 'I0009') && !p.hours) ctx.error('RU', '014', `Operation ${p.vornr} of sequence 0 is already finally confirmed`);
  const budat = p.budat || ctx.date, rmzhl = pad(+v.RMZHL + 1, 8), t = db.one('AFVV', key), hours = r3(p.hours || 0), out = { rueck: v.RUECK, rmzhl }; let co = null, price = 0; const cc = p.kostl;
  if (hours) {
    if (!v.LARNT) ctx.error('LR', '140', 'Enter an activity type'); const { gjahr, monat } = ctx.fiscal(a.BUKRS, budat), own = activityObject(cc, v.LARNT); price = db.one('COST', { LEDNR: '00', OBJNR: own, GJAHR: gjahr, WRTTP: '01', VERSN: '000', TARKZ: '001', PERBL: '016' })?.['TKG' + pad(monat, 3)] || ctx.error('KI', '708', `No activity price found for ${cc}/${v.LARNT}.`);
    co = coPost(ctx, { bukrs: a.BUKRS, budat, vrgng: 'RKL', text: p.text || v.LTXA1, awtyp: 'AFRU', awkey: v.RUECK + rmzhl, lines: [{ from: own, to: v.OBJNR, kstar: PS.hours, value: r2(hours * price), qty: hours, unit: 'STD' }] }); out.value = r2(hours * price);
  }
  db.insert('AFRU', { RUECK: v.RUECK, RMZHL: rmzhl, ERSDA: ctx.date, ERNAM: ctx.user, ERZET: ctx.time, BUDAT: budat, ARBID: v.ARBID, WERKS: v.WERKS, LTXA1: (p.text || '').slice(0, 40), ISMNW: hours, ISMNE: 'STD', ISMNU: 'STD', LEARR: v.LARNT, MEINH: 'EA', GMEIN: 'EA', PERNR: p.pernr, ISDD: p.start || budat, IEDD: budat, AUERU: p.final ? 'X' : '', AUFPL: v.AUFPL, APLZL: v.APLZL, AUFNR: p.aufnr, VORNR: v.VORNR, SKOKRS: hours ? KOKRS : '', SKOSTL: hours ? cc : '', BELNR_IST: co?.belnr, SATZA: p.final ? 'T40' : 'T20', MANUR: '1' });
  db.update('AFVC', key, { RMZHL: rmzhl }); db.update('AFVV', key, { ISMNW: r3(t.ISMNW + hours), IEDD: budat, ...(t.ISDD === BLANK && { ISDD: p.start || budat }), ...(p.final && { LMNGA: 1 }) }); if (k.GSTRI === BLANK) db.update('AFKO', { AUFNR: p.aufnr }, { GSTRI: p.start || budat });
  for (let w = v.PROJN; w; w = parentOf(db, w)) if (db.one('PRTE', { POSNR: w }).ISTRT === BLANK) db.update('PRTE', { POSNR: w }, { ISTRT: p.start || budat });
  state(ctx, v.OBJNR, p.final ? ['I0009'] : ['I0010'], p.final ? ['I0010'] : []); if (p.final) out.milestones = db.select('MLST', { ...key, LST_ACTDT: BLANK }).map(m => reach(ctx, { mlst: m.MLST_ZAEHL, date: budat, hold: p.hold })); if (hours) refresh(ctx, [v.OBJNR]); return out;
}
const CJ = (ctx, p) => p.wbs ? create(ctx, p) : change(ctx, p), CN22 = (ctx, p) => p.mlst ? reach(ctx, p) : network(ctx, p);
export const handlers = { CJ20N: CJ, CJ01: create, CJ02: change, CN21, CN22, CN25 };
