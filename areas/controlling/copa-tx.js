// Transactions of profitability analysis: manual line items, later transfer of invoices, assessment of cost centres, planning, top-down distribution, realignment.
import { r2, r3, sum, pad } from '../../core/util.js';
import { coPost, costCentreObject } from '../co.js';
import { need, periodEnd } from './assets.js';
import { ALL, VALUES, KIND, DIVIDE, LEVEL } from './copa-data.js';
import { addTotals, assignment, concern, derive, record, segment, segmentObject, tools } from './copa.js';
const K = '1000', { quarter, slot, stamp, HEAD, FIELDS } = tools, q = n => `"${n}"`;
const active = (ctx, gjahr) => concern(ctx.db, K, String(gjahr)) || ctx.error('KE', '479', `Costing-based Profitability Analysis is not active in controlling area ${K} in ${gjahr}`), known = (ctx, v) => { for (const f of Object.keys(v)) if (!KIND[f]) ctx.error('KE', '891', `Value field ${f} is not in the operating concern`); return v; };
const open = (ctx, bukrs, gjahr, monat) => tools.periodOpen(ctx.db, bukrs, '+', gjahr, monat) || ctx.error('KE', '403', `Period ${monat}/${gjahr} is blocked for actual postings`);

/* KE21N { vrgar, budat, text, items: [{ x: { characteristics }, v: { value fields } }] }: line items entered by hand. They reach neither finance nor the cost centres. */
function KE21N(ctx, p) {
  need(ctx, p, 'budat', 'items'); const bukrs = p.items[0].x.BUKRS || '1000', { gjahr, monat } = ctx.fiscal(bukrs, p.budat), erkrs = active(ctx, gjahr); open(ctx, bukrs, gjahr, monat); if (!ctx.db.count('TVGA', { VRGAR: p.vrgar || 'B' })) ctx.error('KE', '395', `Record type ${p.vrgar} does not exist`);
  const belnr = record(ctx, erkrs, { vrgar: p.vrgar || 'B', gjahr, monat, budat: p.budat }, p.items.map(i => ({ g: segment(ctx, i.x, { erkrs, date: p.budat }), v: known(ctx, i.v) }))); return belnr ? { belnr, gjahr, monat } : ctx.error('KE', '100', 'Enter at least one value');
}
/* KE4S { vbeln: [...], budat (posting date, else the date of the invoice) }: takes over invoices that finance has but profitability analysis has not. */
function KE4S(ctx, p) {
  need(ctx, p, 'vbeln'); const { db } = ctx, done = [], skipped = [];
  for (const vbeln of [p.vbeln].flat()) {
    const h = db.select('VBRK', { VBELN: vbeln }, { fields: [...HEAD, 'RFBSK'] })[0] || ctx.error('VF', '033', `Document ${vbeln} does not exist`), erkrs = active(ctx, ctx.fiscal(h.BUKRS, h.FKDAT).gjahr); if (h.RFBSK !== 'C' || db.count('CE1' + erkrs, { RBELN: vbeln, COPA_AWTYP: 'VBRK' })) { skipped.push(vbeln); continue; }
    const f = db.select('BKPF', { AWTYP: 'VBRK', AWKEY: vbeln }, { limit: 1, fields: ['GJAHR', 'MONAT', 'BUDAT'] })[0], belnr = f && tools.transfer(ctx, erkrs, h, { gjahr: f.GJAHR, monat: f.MONAT, budat: f.BUDAT }); if (belnr) done.push({ vbeln, belnr }); else skipped.push(vbeln);
  }
  return { transferred: done.length, documents: done, skipped };
}
// Totals of the current segments at some level, for one record type: rows of { characteristics, value }.
function level(db, erkrs, { fields, value, bukrs, gjahr, from, to, vrgar = 'F', where = '', args = [] }) {
  const blocks = new Map(); for (let m = from; m <= to; m++) { const b = quarter(gjahr, m); blocks.set(b, [...(blocks.get(b) || []), slot(m)]); }
  const rows = new Map(); for (const [b, slots] of blocks) for (const r of db.query(`SELECT ${fields.map(f => `s.${q(f)}`).join(',')},SUM(${slots.map(s => `t.${q(value + s)}`).join('+')}) v FROM ${q('CE3' + erkrs)} t JOIN ${q('CE4' + erkrs)} s ON s."MANDT"=t."MANDT" AND s."AKTBO"='X' AND s."PAOBJNR"=t."PAOBJNR" WHERE t."VRGAR"=? AND t."PLIKZ"='0' AND t."PERBL"=? AND s."BUKRS"=? ${where} GROUP BY ${fields.map((_, i) => i + 1).join(',')}`, vrgar, b, bukrs, ...args)) {
    const k = fields.map(f => r[f]).join('|'), o = rows.get(k); if (o) o.v = r2(o.v + r.v); else rows.set(k, { ...r, v: r2(r.v) });
  }
  return [...rows.entries()].sort(([a], [b]) => a < b ? -1 : 1).map(([, r]) => r);
}
/* KEU5 { cycle, gjahr, period }: what is left on the cost centres goes to profitability analysis. The senders, the value field and the base for the shares are in T811S and T811K. A cumulative cycle looks at the year so far, so a late bill is caught up. */
function KEU5(ctx, p) {
  need(ctx, p, 'cycle', 'gjahr', 'period'); const { db } = ctx, erkrs = active(ctx, p.gjahr), y = db.select('T811C', { TAB: DIVIDE, CYCLE: p.cycle })[0] || ctx.error('GA', '011', `Cycle ${p.cycle} does not exist for this type of allocation`), id = { TAB: DIVIDE, CYCLE: p.cycle, SDATE: y.SDATE }, per = pad(p.period, 3), note = `Cycle ${p.cycle}`;
  if (db.count('COBK', { VRGNG: 'RKIU', GJAHR: p.gjahr, PERAB: per, BLTXT: note, STOKZ: '' })) ctx.error('GA', '710', `Cycle ${p.cycle} was already posted in period ${per}/${p.gjahr}`);
  const set = (s, kind) => db.select('T811K', { ...id, SEQNR: s.SEQNR, SETKIND: kind }, { order: 'POS' }), segments = db.select('T811S', { ...id, ACTIVE: '' }, { order: 'SEQNR' }), first = set(segments[0], '2')[0].VALMIN, bukrs = db.select('CSKS', { KOKRS: K, KOSTL: first })[0].BUKRS, budat = periodEnd(ctx, bukrs, p.gjahr, p.period); open(ctx, bukrs, p.gjahr, pad(+p.period, 2));
  const start = Math.max(1, ctx.sys?.master?.controlling?.copaFrom ? monthOf(ctx, bukrs, p.gjahr, ctx.sys.master.controlling.copaFrom) : 1), months = Array.from({ length: +p.period - (y.KUMUFLAG ? start : +p.period) + 1 }, (_, i) => 'WKG' + pad((y.KUMUFLAG ? start : +p.period) + i, 3)), lines = [], bases = new Map();
  for (const s of segments) {
    const by = set(s, '4')[0].VALMIN; if (!bases.has(by)) { let b = level(db, erkrs, { fields: LEVEL, value: by, bukrs, gjahr: p.gjahr, from: +p.period, to: +p.period }).filter(r => r.v > 0); if (!b.length) b = level(db, erkrs, { fields: LEVEL, value: by, bukrs, gjahr: p.gjahr, from: start, to: +p.period }).filter(r => r.v > 0); bases.set(by, b); }
    const to = bases.get(by), all = sum(to, r => r.v), range = set(s, '1').map(k => [k.VALMIN, k.VALMAX || k.VALMIN]); if (!all) ctx.error('GA', '020', `No receivers with a tracing factor in segment ${s.NAME} of cycle ${p.cycle}`);
    for (const { VALMIN: kostl } of set(s, '2')) {
      const c = db.select('CSKS', { KOKRS: K, KOSTL: kostl, DATBI: { op: '>=', v: budat }, DATAB: { op: '<=', v: budat } }, { fields: ['BKZKS'] })[0]; if (!c || c.BKZKS) continue; let v = 0;
      for (const t of ['COSP', 'COSS']) for (const x of db.query(`SELECT ${months.map(m => `SUM(${q(m)})`).join('+')} v FROM ${q(t)} WHERE "MANDT"=? AND "LEDNR"='00' AND "GJAHR"=? AND "WRTTP"='04' AND ("OBJNR"=? OR "OBJNR" LIKE ?) AND (${range.map(() => '"KSTAR" BETWEEN ? AND ?').join(' OR ')})`, db.mandt, p.gjahr, costCentreObject(kostl), `KL${K}${kostl}%`, ...range.flat())) v += x.v || 0;
      v = r2(v); if (Math.abs(v) < 1) continue; let rest = v; to.forEach((r, i) => { const x = i === to.length - 1 ? rest : r2(v * r.v / all); rest = r2(rest - x); if (!x) return; r.acct ??= assignment(ctx, { BUKRS: bukrs, ...Object.fromEntries(LEVEL.map(f => [f, r[f]])) }, { erkrs, date: budat, vrgng: 'RKIU' }).acct; lines.push({ from: costCentreObject(kostl), to: segmentObject(r.acct, erkrs), kstar: s.ASACC, value: x, field: s.PAFLDF }); });
    }
  }
  if (!lines.length) return { amount: 0 }; return { ...coPost(ctx, { bukrs, budat, vrgng: 'RKIU', text: note, lines }), amount: r2(sum(lines, l => l.value)), lines: lines.length };
}
const monthOf = (ctx, bukrs, gjahr, day) => { const f = ctx.fiscal(bukrs, day); return f.gjahr === String(gjahr) ? +f.monat : f.gjahr > String(gjahr) ? 99 : 1; };

/* KE11 { gjahr, versi, rows: [{ x: { characteristics }, v: { value field: [12 months] } }] }: sales and profit plan. One line item in CE2xxxx for each segment and block of four periods. A new plan is added as a change to the old one. */
function KE11(ctx, p) {
  need(ctx, p, 'gjahr', 'rows'); const { db } = ctx, versi = p.versi || '000', erkrs = active(ctx, p.gjahr); if (!db.count('TKEVS', { VERSI: versi, ERKRS: erkrs, BEPLBA: 'X' })) ctx.error('KP', '202', `Version ${versi} is not allowed for planning`); let n = 0; const vrgar = p.vrgar || 'F', nr = db.one('TVGAP', { ERKRS: erkrs, VRGAR: vrgar })?.NUMKI || ctx.error('KE', '304', `No number range is assigned to record type ${vrgar}`);
  for (const w of p.rows) {
    known(ctx, w.v); const g = segment(ctx, { BUKRS: w.x.VKORG || '1000', ...w.x }, { erkrs, date: ctx.date }), key = { ...tools.PL, VRGAR: vrgar, VERSI: versi, PAOBJNR: g.p, PASUBNR: g.s }, { AUFNR, ...x } = g.x;
    for (let b = 1; b <= 3; b++) {
      const perbl = p.gjahr + pad(b, 3), old = db.select('CE3' + erkrs, { ...tools.PL, VRGAR: vrgar, VERSI: versi, PLIKZ: '1', PAOBJNR: g.p, PASUBNR: g.s, PERBL: perbl })[0], cells = {}; for (let s = 1; s <= 4; s++) { const c = {}; for (const [f, m] of Object.entries(w.v)) { const v = (KIND[f] === 'Q' ? r3 : r2)((m[(b - 1) * 4 + s - 1] || 0) - (old?.[f + pad(s, 3)] || 0)); if (v) c[f] = v; } if (Object.keys(c).length) cells[pad(s, 3)] = c; }
      if (!Object.keys(cells).length) continue; const flat = Object.fromEntries(Object.entries(cells).flatMap(([s, c]) => Object.entries(c).map(([f, v]) => [f + s, v])));
      db.insert('CE2' + erkrs, { ...key, BELNR: ctx.number('COPA_PLAN', nr, { sub: erkrs }), PERBL: perbl, HZDAT: ctx.date, USNAM: ctx.user, GJAHR: p.gjahr, FRWAE: 'INR', REC_WAERS: 'INR', TIMESTMP: stamp(ctx), ...x, RKAUFNR: '', ABSMG_ME: 'EA', ...flat }); addTotals(ctx, erkrs, { p: g.p, s: g.s, vrgar, versi, plan: true, perbl }, cells); n++;
    }
  }
  return { gjahr: p.gjahr, versi, items: n };
}
/* KE28 { profile, vrgar (what is distributed), bukrs, gjahr, period }: moves a value that is known only for wide segments to finer ones, in proportion to a reference. The source gets the opposite sign, so the total stays. */
function KE28(ctx, p) {
  need(ctx, p, 'profile', 'gjahr', 'period', 'bukrs'); const { db } = ctx, erkrs = active(ctx, p.gjahr), t = db.select('TKETD1', { APPLCLASS: 'KE', VTPRFL: p.profile })[0] || ctx.error('CN', '811', `Distribution profile ${p.profile} does not exist`), to = db.select('TKETD11', { APPLCLASS: 'KE', VTPRFL: p.profile }).map(x => x.VFNAM), per = p.gjahr + pad(p.period, 3), vrgar = p.vrgar || 'C', budat = periodEnd(ctx, p.bukrs, p.gjahr, p.period), items = []; open(ctx, p.bukrs, p.gjahr, pad(+p.period, 2));
  if (db.query(`SELECT 1 FROM "TKETD_RUN" r JOIN "TKETD_RUN_DOCNR" d ON d."MANDT"=r."MANDT" AND d."ERKRS"=r."ERKRS" AND d."RUNID"=r."RUNID" WHERE r."ERKRS"=? AND r."PERIO"=? AND r."VARIANT"=? AND r."REV_DATE"='00000000' AND d."VRGAR"=? LIMIT 1`, erkrs, per, p.profile + p.bukrs, vrgar).length) ctx.error('KE', '718', `Period ${per} was already distributed`);
  for (const w of db.select('TKETD21', { APPLCLASS: 'KE', WFZUO: t.WFZUO })) {
    const base = level(db, erkrs, { fields: ['VKORG', 'VTWEG', 'KDGRP', ...to], value: w.RFNAM, bukrs: p.bukrs, gjahr: p.gjahr, from: +p.period, to: +p.period, vrgar: t.REVRGAR }).filter(r => r.v > 0);
    for (const s of db.query(`SELECT "PAOBJNR" p,"PASUBNR" s,SUM(${q(w.WFNAM)}) v,MAX("PSPNR") x FROM ${q('CE1' + erkrs)} WHERE "MANDT"=? AND "VRGAR"=? AND "PERIO"=? AND "BUKRS"=? AND "PALEDGER"='01' GROUP BY 1,2 HAVING ABS(v)>0.005 ORDER BY 1`, db.mandt, vrgar, per, p.bukrs)) {
      const c = db.select('CE4' + erkrs, { AKTBO: 'X', PAOBJNR: s.p })[0]; if (!c || to.every(f => c[f])) continue; const fit = base.filter(b => ['VKORG', 'VTWEG', 'KDGRP', ...to].every(f => !c[f] || c[f] === b[f])), all = sum(fit, b => b.v); if (!all) continue; const x = Object.fromEntries(ALL.map(f => [f, c[f]])); let rest = r2(s.v); items.push({ g: { p: s.p, s: c.PASUBNR, x }, v: { [w.WFNAM]: -rest } });
      fit.forEach((b, i) => { const v = i === fit.length - 1 ? rest : r2(s.v * b.v / all); rest = r2(rest - v); if (v) items.push({ g: segment(ctx, { ...x, ...Object.fromEntries(Object.entries(b).filter(([f]) => f !== 'v')) }, { erkrs, date: budat }), v: { [w.WFNAM]: v }, PAPAOBJNR: s.p, PAPASUBNR: c.PASUBNR }); });
    }
  }
  if (!items.length) return { items: 0 }; const RUNID = +(db.query('SELECT MAX("RUNID") n FROM "TKETD_RUN" WHERE "ERKRS"=?', erkrs)[0].n || 0) + 1, BELNR = record(ctx, erkrs, { vrgar, gjahr: p.gjahr, monat: pad(+p.period, 2), budat }, items);
  db.insert('TKETD_RUN', { ERKRS: erkrs, RUNID, PERIO: per, VARIANT: p.profile + p.bukrs, PATYPE: '1', PERIO_REF_FROM: per, PERIO_REF_TO: per, EXC_DATE: ctx.date, EXC_TIME: ctx.time, EXC_USNAM: ctx.user, ITEM_COUNT: items.length, RUNTIME_SEC: 2 + items.length % 40 }); db.insert('TKETD_RUN_DOCNR', { ERKRS: erkrs, RUNID, PERIO: per, VRGAR: vrgar, BELNR, TIMESTAMP_TD: stamp(ctx) }); return { run: RUNID, belnr: BELNR, items: items.length };
}
/* KEND { text, requests: [{ text, select: { characteristic: value }, to: { characteristic: new value } }] }: realignment. Segments keep their number, the old characteristics stay as an earlier version (AKTBO blank). Reports show the past as if the new values had always been there, the line items keep what was posted. */
function KEND(ctx, p) {
  need(ctx, p, 'requests'); const { db } = ctx, erkrs = active(ctx, ctx.fiscal('1000', ctx.date).gjahr), t = 'CE4' + erkrs, run = +(db.query('SELECT MAX("CHGRUN") n FROM "TKENC1"')[0].n || 0) + 1, order = +(db.query('SELECT MAX("CHGORD") n FROM "TKENC2"')[0].n || 0); let read = 0, changed = 0; const out = new Set(db.select('TKEOE', { ERKRS: erkrs, OEKZ: '' }).map(r => r.MERKM));
  db.insert('TKENC1', { ERKRS: erkrs, CHGRUN: run, KTEXT: p.text, NRCHGORD: p.requests.length, STATUS: '3', CHGDATE: ctx.date, CHGTIME: ctx.time });
  p.requests.forEach((o, i) => {
    const CHGORD = order + i + 1; db.insert('TKENC2', { CHGORD, CHGRUN: run, SUBNR: i + 1, KTEXT: o.text }); for (const f of Object.keys({ ...o.select, ...o.to })) if (!ALL.includes(f) || out.has(f)) ctx.error('KE', '741', `Characteristic ${f} cannot be realigned`);
    for (const [f, v] of Object.entries(o.select)) db.insert('TKENC3', { CHGORD, FNAM: f, SUBNR: 1, SIGN: 'I', OPTI: 'EQ', LOW: v }); for (const f of ALL) if (!out.has(f)) db.insert('TKENC4', { CHGORD, FNAM: f, UNCHGD: f in o.to ? '' : 'X', LOW: o.to[f] ?? '' });
    for (const g of db.select(t, { AKTBO: 'X', ...o.select }, { order: 'PAOBJNR' })) {
      read++; if (Object.entries(o.to).every(([f, v]) => g[f] === v)) continue; const { MANDT, ...row } = g, next = pad(+g.PASUBNR + 1, 4), key = { AKTBO: 'X', PAOBJNR: g.PAOBJNR, PASUBNR: g.PASUBNR }; db.delete(t, key); db.insert(t, { ...row, AKTBO: '', BISDAT: ctx.date }); db.insert(t, { ...row, ...o.to, PASUBNR: next }); changed++;
    }
  });
  db.insert('TKENC5', { ERKRS: erkrs, CHGRUN: run, LFDNR: 1, ACTIVITY: 'EXEC', USNAM: ctx.user, STARTDATE: ctx.date, STARTTIME: ctx.time, ENDDATE: ctx.date, ENDTIME: pad(Math.min(+ctx.time + 340, 235959), 6), STATUS: '3', RECREAD: read, RECHIT: changed, RECDERIV: changed, RECCHANG: changed }); return { run, read, changed };
}
/* KEDE { rule table, from: [values], to, date }: a new line in a derivation rule. An older line for the same values counts until the day before. */
function KEDE(ctx, p) {
  need(ctx, p, 'table', 'from', 'to'); const key = Object.fromEntries(p.from.map((v, i) => [`SOUR${i + 1}_FROM`, v])), VALID_FROM = p.date || ctx.date; if (ctx.db.count(p.table, { ...key, VALID_FROM })) ctx.error('KEDR', '111', 'An entry with this key exists already'); ctx.db.insert(p.table, { ...key, ...Object.fromEntries(p.from.map((v, i) => [`SOUR${i + 1}_TO`, v])), VALID_FROM, TARGET1: p.to, ADDED_BY: ctx.user, ADDED_ON: ctx.date }); return { ...key, VALID_FROM };
}
export { level };
export default { KE21N, KE4S, KEU5, KE11, KE28, KEND, KEDE };
