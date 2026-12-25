// Time on the shop floor: how long an operation takes, how many machines share it, and when each operation of an order is due.
import { addDays, weekday, pad, sum } from '../../core/util.js';
import { centre, routing } from './structure.js';

export const DAY = 960; // minutes of two shifts, 06:00 to 22:00
const EFF = 0.79; // breaks, waiting and small stops: part of a shift in which work is really booked
// Minutes at the machine or place. Machine and labour time run at the same time.
export const load = (o, lot) => o.VGW01 + Math.max(o.VGW02, o.VGW03) * lot;
// A large lot is spread over some of the machines of a work centre, so that it is through in about one day.
export const splits = (o, minutes) => Math.max(1, Math.min(o.SPLIM || Math.ceil(o.centre.count / 3), Math.ceil(minutes / 800)));
export const elapsed = (o, lot, on) => { const all = load(o, lot), k = on || splits(o, all); return (o.VGW01 + (all - o.VGW01) / k) / EFF; };
export const clock = m => { const x = Math.max(0, Math.min(1439, Math.floor(m))); return pad(Math.floor(x / 60), 2) + pad(x % 60, 2) + '00'; };
// Working days from start to finish: the time of all operations, and half a day of waiting and transport for each of them.
const WAIT = 0.5;
export const workdays = (ops, lot) => Math.ceil(sum(ops, o => elapsed(o, lot)) / DAY + WAIT * ops.length);
export const finishOf = (ops, lot, start) => { let d = start; for (let n = workdays(ops, lot); n > 0;) { d = addDays(d, 1); if (weekday(d)) n--; } return d; };
export const workday = (d, n) => { for (const s = Math.sign(n); n;) { d = addDays(d, s); if (weekday(d)) n -= s; } return d; }; // n working days later (or earlier)
/* Dates of the operations between the basic dates of an order. What is left over is waiting time between them. Sundays are free.
   Returns [{ from, at, to, until }] with dates and times, in the order of the operations. */
export function schedule(ops, lot, start, finish) {
  const days = []; for (let d = start; days.length < 90 && (d <= finish || days.length < 1); d = addDays(d, 1)) if (weekday(d)) days.push(d); const day = i => { while (days.length <= i) { let d = addDays(days.at(-1), 1); if (!weekday(d)) d = addDays(d, 1); days.push(d); } return days[i]; };
  const time = ops.map(o => Math.max(10, elapsed(o, lot))), gap = Math.max(0, days.length * DAY - sum(time)) / (ops.length || 1); let t = 0;
  const spot = (x, end) => { let i = Math.floor(x / DAY), m = x - i * DAY; if (end && m < 1 && i) { i--; m = DAY; } return [day(i), clock(360 + m)]; };
  return time.map(x => { const [from, at] = spot(t); t += x; const [to, until] = spot(t, true); t += gap; return { from, at, to, until }; });
}
/* Capacity requirements of open operations (KBED, KBKO), kept up to date once the planning run has written them. In hours: set-up (KRUE), work (KBEA), planned and still open. */
export const kept = db => db.kbed ??= db.count('KBKO') > 0;
export function require(ctx, a, list) { // a: order (aufpl, objnr) or planned order (plnum), start, finish; list: operations with their open quantity. TYPKZ 1 order, 2 planned order
  const { db } = ctx, bedid = ctx.number('KBED', '01', { len: 12 }); db.insert('KBKO', { BEDID: bedid, TYPKZ: a.plnum ? '2' : '1', AUFPL: a.aufpl, PLNUM: a.plnum, OBJNR: a.objnr, TRMDT: ctx.date, GSTRS: a.start, GLTRS: a.finish, GSUZS: '060000', GLUZS: '220000', TERKZ: '2', PLAUF: a.start });
  list.forEach((o, i) => { const hours = m => Math.round(m / 6) / 10, h = hours(Math.max(o.VGW02, o.VGW03) * o.lot), rest = hours(Math.max(o.VGW02, o.VGW03) * o.open), up = hours(o.VGW01); db.insert('KBED', { BEDID: bedid, BEDZL: i + 1, CANUM: 1, ARBID: o.ARBID, TYPKZ: a.plnum ? '2' : '1', KAPID: o.centre.kapid, KRUESOLL: up, KRUEREST: o.open < o.lot ? 0 : up, KBEASOLL: h, KBEAREST: rest, KEINH: 'STD', FSTAD: o.from, FSTAU: o.at, FENDD: o.to, FENDU: o.until, SSTAD: o.from, SSTAU: o.at, SENDD: o.to, SENDU: o.until, AUFPL: a.aufpl, APLZL: o.APLZL, PLNUM: a.plnum, VORNR: o.VORNR, MGVRG: o.lot, MEINH: 'EA', ISPLI: splits(o, h * 60) }); }); return bedid;
}
export const release = (db, aufpl, aplzl) => { if (!kept(db)) return; db.delete('KBED', { AUFPL: aufpl, ...(aplzl && { APLZL: aplzl }) }); if (!aplzl || !db.count('KBED', { AUFPL: aufpl })) db.delete('KBKO', { AUFPL: aufpl }); };

// All open operations of orders and planned orders of the plant, written anew. In SAP this is always up to date; here the planning run that also writes the MRP lists does it, and from then on every order keeps its own rows.
export function capacity(ctx, werks, more) { // more: another plant, whose rows come on top of those written in the same night
  const { db } = ctx; if (!more) { db.delete('KBED', {}); db.delete('KBKO', {}); } const by = new Map();
  for (const x of db.query(`SELECT k."AUFPL" aufpl,o."OBJNR" objnr,k."GSTRS" start,k."GLTRS" finish,v."APLZL" "APLZL",c."VORNR" "VORNR",c."ARBID" "ARBID",c."SPLIM" "SPLIM",v."VGW01" "VGW01",v."VGW02" "VGW02",v."VGW03" "VGW03",v."MGVRG" lot,v."MGVRG"-v."LMNGA"-v."XMNGA" "open",v."SSAVD" "from",v."SSAVZ" at,v."SSEDD" "to",v."SSEDZ" until FROM "AUFK" o JOIN "AFKO" k ON k."MANDT"=o."MANDT" AND k."AUFNR"=o."AUFNR" JOIN "AFVC" c ON c."MANDT"=k."MANDT" AND c."AUFPL"=k."AUFPL" JOIN "AFVV" v ON v."MANDT"=c."MANDT" AND v."AUFPL"=c."AUFPL" AND v."APLZL"=c."APLZL" WHERE o."MANDT"='800' AND o."AUTYP"='10' AND o."IDAT2"='00000000' AND o."IDAT3"='00000000' AND o."LOEKZ"='' AND o."WERKS"=? AND v."MGVRG">v."LMNGA"+v."XMNGA" AND NOT EXISTS (SELECT 1 FROM "JEST" j WHERE j."MANDT"=c."MANDT" AND j."OBJNR"=c."OBJNR" AND j."STAT"='I0009' AND j."INACT"='') ORDER BY 1,5`, werks)) { if (!by.has(x.aufpl)) by.set(x.aufpl, []); by.get(x.aufpl).push({ ...x, centre: centre(db, x.ARBID) }); }
  for (const l of by.values()) require(ctx, l[0], l);
  for (const p of db.select('PLAF', { PLWRK: werks }, { order: 'PLNUM', fields: ['PLNUM', 'PLNNR', 'PLNAL', 'GSMNG', 'PSTTR', 'PEDTR'] })) { const { ops } = routing(db, p.PLNNR, p.PLNAL); if (ops.length) plannedLoad(ctx, p, ops); }
  db.kbed = true;
}
const plannedLoad = (ctx, p, ops) => { const due = schedule(ops, p.GSMNG, p.PSTTR, p.PEDTR); require(ctx, { plnum: p.PLNUM, start: p.PSTTR, finish: p.PEDTR }, ops.map((o, i) => ({ ...o, ...due[i], lot: p.GSMNG, open: p.GSMNG }))); };
export const dropPlanned = (db, plnum) => { if (!kept(db)) return; const k = db.one('KBKO', { PLNUM: plnum }); if (k) { db.delete('KBED', { BEDID: k.BEDID }); db.delete('KBKO', { BEDID: k.BEDID }); } };
/* Who can do the work: the people employed in a cost centre on every day of the work, by the personnel records as they stand on the day it is reported, and not absent.
   Returns a function (cost centre, from, to, today) => personnel numbers. */
export const crewOf = sys => {
  let day, all = [], known = new Map(); const gone = () => new Map((sys.master.hr?.staff || []).filter(p => p.left).map(p => [p.pernr, p.left])), read = (out = gone()) => sys.db.query(`SELECT DISTINCT a."PERNR" p,a."KOSTL" k,MAX(a."BEGDA",s."BEGDA") f,MIN(a."ENDDA",s."ENDDA") t FROM "PA0001" a JOIN "PA0000" s ON s."MANDT"=a."MANDT" AND s."PERNR"=a."PERNR" AND s."STAT2"='3' AND s."BEGDA"<=a."ENDDA" AND s."ENDDA">=a."BEGDA" WHERE a."MANDT"='800' AND a."KOSTL" IN ('0000101100','0000101200','0000101300') ORDER BY 1,3`).filter(x => { const left = out.get(x.p); if (left && left <= x.t) x.t = addDays(left, -1); return x.t >= x.f; }); // whose papers come late is gone all the same
  return (kostl, from, to, today) => { if (day !== today) { day = today; all = read(); known.clear(); } const key = kostl + from + to; if (!known.has(key)) { const on = d => new Set(all.filter(x => x.k === kostl && x.f <= d && x.t >= d && !sys.master.hr?.isAway?.(x.p, d)).map(x => x.p)), end = on(to); known.set(key, [...on(from)].filter(p => end.has(p))); } return known.get(key); };
};
/* The floor in working minutes since the first day: when is a machine free? Every operation takes some machines of its work centre, so no centre does more than it can. A large lot takes as many machines as bring it to its end first.
   days: the working dates in order. take() gives the first and last minute, date() turns a minute into date and time. */
export function floor(days) {
  const at = new Map(days.map((d, i) => [d, i])), free = new Map(), next = d => { while (!at.has(d)) { if (d > days.at(-1)) return days.length; d = addDays(d, 1); } return at.get(d); }, machines = o => { let f = free.get(o.ARBID); if (!f) free.set(o.ARBID, f = Array(o.centre.count).fill(0)); return f; };
  const minute = (d, t) => at.has(d) ? at.get(d) * DAY + Math.max(0, Math.min(DAY, +t.slice(0, 2) * 60 + +t.slice(2, 4) - 360)) : next(d) * DAY;
  const date = (m, end) => { let i = Math.floor(m / DAY), x = m - i * DAY; if (end && x < 1 && i) { i--; x = DAY; } return [days[i], clock(360 + Math.min(x, DAY - 12))]; };
  const take = (o, lot, pace, ready) => { const f = machines(o).sort((a, b) => a - b), most = splits(o, load(o, lot)); let k = 1, from = 0, to = Infinity; for (let n = 1; n <= most; n++) { const a = Math.max(ready, f[n - 1]), b = a + Math.max(3, elapsed(o, lot, n) * pace); if (b < to) { k = n; from = a; to = b; } } for (let i = 0; i < k; i++) f[i] = to; return { from, to, k }; };
  const block = (o, until) => { const f = machines(o); for (let i = 0; i < Math.ceil(f.length / 2); i++) f[i] = Math.max(f[i], until); }; // half of the machines stand still
  return { minute, date, take, block };
}
