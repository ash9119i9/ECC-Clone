// Two years of profitability analysis: plans, the month end after the cost centres, direct costs of campaigns, corrections, and what went wrong.
import { addDays, r2, pad, fiscal, sum, weekday } from '../../core/util.js';
import { Ctx } from '../../core/system.js';
import { acc } from '../kit.js';
import { ERKRS, LEVEL, KE, RULES } from './copa-data.js';
import { addTotals, assignment, concern, segment, tools } from './copa.js';
import { level } from './copa-tx.js';
const MONTHS = Array.from({ length: 12 }, (_, i) => pad(i + 1, 2)), q = n => `"${n}"`;

// Shares of channel and customer group in the sales of a company, by account. The months before the start have no line items any more, so their totals are spread with these.
const MIX = { 1000: [['10', '01', 48], ['20', '02', 32], ['20', '03', 11], ['40', '04', 9]], 2000: [['30', '05', 100]] }, RANGE = { '0000800000': [['0000100001', 38], ['0000100002', 62]], '0000800100': [['0000200001', 100]], '0000800200': [['0000100001', 30], ['0000100002', 58], ['0000200001', 12]], '0000804000': [['00003', 100]], '0000800300': [['0000100001', 35], ['0000100002', 65]] };
// Before 1 December 2024: totals by segment, made from the general ledger, and the plans of these years.
export function past(sys, c) {
  const { db } = sys, eve = addDays(c.start, -1), r = sys.rng.fork('controlling/copa/past'), who = sys.users?.batch || 'BATCHUSER', ctx = new Ctx(sys, 'KE30', who, eve, '221500'), kind = new Map(db.select('CSKB', { KOKRS: '1000', KATYP: ['11', '12'] }, { fields: ['KSTAR', 'KATYP'] }).map(k => [k.KSTAR, k.KATYP]));
  for (const { bukrs } of c.companies) {
    const mix = MIX[bukrs]; if (!mix) continue; const tilt = mix.map(m => m[2] * (0.9 + r.next() * 0.2));
    for (const g of db.query('SELECT "RYEAR" y,"RACCT" a,' + MONTHS.map(m => `SUM("HSL${m}") m${+m}`).join(',') + ' FROM "GLT0" WHERE "BUKRS"=? AND "RYEAR">=\'2023\' AND ("RACCT" BETWEEN \'0000800000\' AND \'0000889999\' OR "RACCT" LIKE \'000089301%\' OR "RACCT" LIKE \'000089302%\') GROUP BY 1,2 ORDER BY 1,2', bukrs)) {
      const cost = g.a.startsWith('000089'), k = kind.get(g.a); if (!cost && !k) continue; const field = cost ? 'VRPRS' : k === '12' ? 'RABAT' : g.a === '0000808000' ? 'VVFRR' : 'ERLOS', sign = cost || k === '12' ? 1 : -1, group = g.a === '0000800300';
      const to = (group ? [['20', '06', 1]] : g.a === '0000804000' ? [['40', '04', 1]] : mix.map((m, i) => [m[0], m[1], tilt[i]])).flatMap(([v, d, w]) => (cost ? g.a.endsWith('25') ? [['0000200001', 1]] : [['0000100001', 36], ['0000100002', 64]] : RANGE[g.a] || [['0000100001', 36], ['0000100002', 52], ['0000200001', 12]]).map(([p, x]) => [{ VKORG: bukrs, VTWEG: v, KDGRP: d, WWPRD: p }, w * x])), all = sum(to, x => x[1]);
      const cells = to.map(([x]) => [segment(ctx, { BUKRS: bukrs, ...x }, { erkrs: ERKRS, date: eve }), {}]);
      for (const m of MONTHS) { if (g.y + pad(m, 3) > '2024008' || g.y > '2024') continue; const v = r2(sign * g['m' + +m]); let rest = v; if (v) to.forEach(([, w], i) => { const x = i === to.length - 1 ? rest : r2(v * w / all); rest = r2(rest - x); const b = tools.quarter(g.y, m); (cells[i][1][b] ??= {})[tools.slot(m)] = { [field]: x, ...(cost && { VVMAT: r2(x * 0.71), VVFER: r2(x * 0.2), VVGMK: r2(x - r2(x * 0.71) - r2(x * 0.2)) }), ...(field === 'ERLOS' && { ABSMG: Math.round(x / (p => p === '0000100001' ? 21000 : p === '0000100002' ? 88000 : 2600)(to[i][0].WWPRD)) }) }; }); }
      for (const [s, blocks] of cells) for (const [perbl, x] of Object.entries(blocks)) addTotals(ctx, ERKRS, { p: s.p, s: s.s, vrgar: 'F', perbl }, x);
    }
  }
}
// A plan for a year from the actual values of the year before, by the level in LEVEL.
const PLAN = ['ABSMG', 'ERLOS', 'RABAT', 'VRPRS', 'VVMAT', 'VVFER', 'VVGMK'];
function plan(db, r, year, companies, growth) {
  const rows = [], season = [0.92, 0.95, 0.98, 1.04, 1.0, 1.02, 1.03, 1.0, 0.98, 0.99, 1.01, 1.08]; for (const b of companies) {
    const by = new Map(); for (const f of PLAN) for (const x of level(db, ERKRS, { fields: LEVEL, value: f, bukrs: b, gjahr: String(year - 1), from: 1, to: 12 })) { const k = LEVEL.map(l => x[l]).join('|'); if (!by.has(k)) by.set(k, { x: Object.fromEntries(LEVEL.map(l => [l, x[l]])), v: {} }); by.get(k).v[f] = x.v; }
    for (const { x, v } of by.values()) { if (!x.KDGRP || !(v.ERLOS > 0)) continue; const up = growth * (0.97 + r.next() * 0.08), out = {}; for (const f of PLAN) if (v[f]) { const m = v[f] * up / sum(season); out[f] = season.map(s => f === 'ABSMG' ? Math.max(1, Math.round(m * s)) : Math.round(m * s / 1000) * 1000); } out.VRPRS = (out.VVMAT || season.map(() => 0)).map((_, i) => ['VVMAT', 'VVFER', 'VVGMK'].reduce((s, f) => s + (out[f]?.[i] || 0), 0)); rows.push({ x: { BUKRS: b, ...x }, v: out }); }
  }
  return rows;
}

export function history(h, notes) {
  const { sys, c, q: queue, last, U, run, off, clock, rng } = h, { db } = sys, own = sys.master.controlling, r = rng.fork('copa'), man = U.by.costacc.at(-1), first = U.by.costacc[0], companies = c.companies.map(x => x.bukrs).filter(b => MIX[b]), at = (d, t, fn) => { if (d >= c.start && d <= last) queue.push(d, t, fn); };
  if (!concern(db, '1000', fiscal(c.start, 'V3').gjahr)) return; own.copaFrom = c.start; past(sys, c);
  const months = []; for (let d = c.start.slice(0, 6) + '01'; d <= last; d = next(d)) months.push(d); function next(d) { return addDays(d.slice(0, 6) + '28', 5).slice(0, 6) + '01'; } const nth = (d, n) => { for (;; d = addDays(d, 1)) if (!off(d) && weekday(d) !== 6 && !--n) return d; };
  // ---- The plan of the running year was made in spring, before the start
  { const ctx = new Ctx(sys, 'KE11', first, '20240321', '153000'), rows = plan(db, r.fork('plan2024'), 2024, companies, 1.09); if (rows.length) sys.handlers.KE11(ctx, { gjahr: '2024', rows }); }
  for (const d of months) {
    const p = r.fork('plan' + d); if (d.slice(4, 6) === '03') at(nth(d, p.int(12, 16)), '163000', e => { const y = +e.date.slice(0, 4), rows = plan(db, p, y, companies, 1.06 + p.int(0, 5) / 100); if (rows.length) run(e, 'KE11', first, { gjahr: String(y), rows }); });
    if (d.slice(4, 6) === '09') at(nth(d, p.int(8, 14)), '161500', e => { const y = +e.date.slice(0, 4), rows = plan(db, p, y, companies, 1.02 + p.int(-3, 6) / 100); if (rows.length) run(e, 'KE11', first, { gjahr: String(y), versi: '001', rows }); });
    // ---- Month end: the eighth working day, when the cost centres have passed on what they can
    const f = fiscal(addDays(d, -1), 'V3'), cycles = [['PADOM', '1000'], ['PAEXP', '2000']].filter(([, b]) => companies.includes(b)); if (d > c.start.slice(0, 6) + '01') at(nth(d, 8), clock(), e => { for (const [cycle] of cycles) run(e, 'KEU5', man, { cycle, gjahr: f.gjahr, period: f.monat }); if (addDays(d, -1) >= '20250401') run(e, 'KE28', man, { profile: 'MKTG', vrgar: 'C', bukrs: '1000', gjahr: f.gjahr, period: +f.monat }); });
  }
  // ---- Campaigns and fairs for one group of customers: the bill goes straight to a segment, without a cost centre
  const v = own.vendors, target = (b, x) => db.query(`SELECT "PAOBJNR" p FROM ${q(KE(4, '_ACCT'))} WHERE "AKTBO"='X' AND "KAUFN"='' AND "KNDNR"='' AND "VKORG"=? AND "KDGRP"=? AND "WWPRD"=? ORDER BY 1 LIMIT 1`, b, x[0], x[1])[0]?.p;
  for (const d of months) { const p = r.fork('direct' + d); if (d < addDays(c.start, 40) || !p.chance(0.75)) continue; for (let n = p.int(1, 2); n; n--) { const b = p.chance(0.7) || !companies.includes('2000') ? '1000' : '2000', w = b === '1000' ? p.pick([v.adv, v.fair]) : v.fair, x = b === '1000' ? [p.pick(['01', '02', '03']), p.pick(['0000100001', '0000100002'])] : ['05', '0000100002'], amount = p.int(24, 190) * 1000, day = nth(d, p.int(9, 17)), nr = pad(p.int(100, 99999), 5), [text, bukrs] = [p.pick(b === '1000' ? ['Dealer meet', 'Kisan mela stall', 'Pump display boards', 'Launch campaign heavy range'] : ['Trade fair Hannover', 'Big 5 Dubai stand']), b];
    at(day, clock(), e => { const paobjnr = target(bukrs, x); if (paobjnr) run(e, 'FB60', U.ap[p.int(0, U.ap.length - 1)], { bukrs, lifnr: w.lifnr, bldat: addDays(e.date, -p.int(2, 11)), budat: e.date, xblnr: 'MK/' + nr, bktxt: text.slice(0, 25), items: [{ hkont: acc(477000), wrbtr: amount, mwskz: w.tax[bukrs], paobjnr, sgtxt: text }] }); }); } }
  // ---- A commission that belonged to another group of customers, moved by hand
  for (const d of months) { const p = r.fork('correct' + d); if (!p.chance(0.2)) continue; at(nth(d, p.int(10, 15)), clock(), e => { const x = { BUKRS: '1000', VKORG: '1000', WWPRD: p.pick(['0000100001', '0000100002']) }, v = p.int(9, 80) * 500; run(e, 'KE21N', man, { vrgar: 'B', budat: e.date, items: [{ x: { ...x, VTWEG: '10', KDGRP: '01' }, v: { PROVV: -v } }, { x: { ...x, VTWEG: '20', KDGRP: '02' }, v: { PROVV: v } }] }); }); }
  // ---- On two days the update of profitability analysis did not run: the environment was being generated again after a transport. A week later somebody took most of the invoices over.
  const span = months.slice(2, -2), down = own.copa.down = new Set(), given = new Set(); own.copa.late = []; sys.copaDown = ctx => down.has(ctx.date) && ctx.tcode !== 'KE4S';
  for (const d of r.fork('down').shuffle(span).slice(0, 2).sort()) {
    const p = r.fork('down/' + d), day = nth(d, p.int(9, 17)); down.add(day);
    at(addDays(day, 7 + (weekday(addDays(day, 7)) > 5 ? 2 : 0)), '172000', e => { const all = missing(db).filter(x => !given.has(x.vbeln)), late = all.filter(x => x.bukrs === '1000' && p.chance(0.9)).map(x => x.vbeln); all.forEach(x => given.add(x.vbeln)); if (late.length === all.length) late.pop(); if (late.length) run(e, 'KE4S', man, { vbeln: late }); own.copa.late.push(...late); });
  }
  // ---- A new sales region: the state gets its own rule, and the segments are changed for the past too
  const turn = ['20250401', '20251001', '20260401'][r.fork('region').int(0, 2)]; at(nth(turn, 3), '144500', e => { run(e, 'KEDE', man, { table: RULES[0].table, from: ['IN', '12'], to: 'C', date: e.date }); run(e, 'KEND', man, { text: 'New sales region Central', requests: [{ text: 'State 12 from West to Central', select: { LAND1: 'IN', REGIO: '12', WWREG: 'W' }, to: { WWREG: 'C' } }] }); });
  // ---- Orders carry their segment from the day they are entered. Those with an invoice have it already.
  at(last, '235000', e => {
    const ctx = new Ctx(sys, 'VA01', U.batch, e.date, '235000'); for (const o of db.query(`SELECT k.*, p."POSNR", p."MATNR", p."MATKL", p."WERKS", p."SPART", p."GSBER", p."PRCTR", p."PS_PSP_PNR" wbs, s."KDGRP" kd, s."BZIRK" bz FROM "VBAP" p JOIN "VBAK" k ON k."MANDT"=p."MANDT" AND k."VBELN"=p."VBELN" LEFT JOIN "VBKD" s ON s."MANDT"=p."MANDT" AND s."VBELN"=p."VBELN" AND s."POSNR"='000000' WHERE p."PAOBJNR"='0000000000' AND k."VBTYP" IN ('C','H','I','K','L') AND k."ERDAT">=? ORDER BY p."VBELN",p."POSNR"`, c.start)) {
      if (+o.wbs || !companies.includes(o.BUKRS_VF || o.VKORG)) continue; const a = assignment(ctx, { KNDNR: o.KUNNR, ARTNR: o.MATNR, KAUFN: o.VBELN, KDPOS: o.POSNR, BUKRS: o.BUKRS_VF || o.VKORG, WERKS: o.WERKS, GSBER: o.GSBER, VKORG: o.VKORG, VTWEG: o.VTWEG, SPART: o.SPART, PRCTR: o.PRCTR, KDGRP: o.kd, BZIRK: o.bz, VKGRP: o.VKGRP, VKBUR: o.VKBUR, MATKL: o.MATKL }, { erkrs: ERKRS, date: o.ERDAT, budat: o.ERDAT, vrgng: 'KAEP' }); db.update('VBAP', { VBELN: o.VBELN, POSNR: o.POSNR }, { PAOBJNR: a.acct });
    }
  });
}
// Invoices that are in finance with a segment, but have no line item in profitability analysis.
export const missing = db => db.query(`SELECT h."VBELN" vbeln, h."BUKRS" bukrs, h."FKDAT" fkdat FROM "VBRK" h WHERE h."RFBSK"='C' AND h."FKDAT">=? AND EXISTS (SELECT 1 FROM "VBRP" p WHERE p."MANDT"=h."MANDT" AND p."VBELN"=h."VBELN" AND p."PAOBJNR"<>'0000000000') AND NOT EXISTS (SELECT 1 FROM ${q(KE(1))} c WHERE c."MANDT"=h."MANDT" AND c."RBELN"=h."VBELN" AND c."COPA_AWTYP"='VBRK') ORDER BY 1`, '20241201');
