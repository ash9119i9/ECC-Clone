// What has to be done every month or quarter whatever the business does: tax on profit, the tax return marks, petty cash, and company 2000 pays its bills to company 1000.
import { addDays, fiscal, pad, r2, sum, weekday } from '../../core/util.js';
import { ACC } from '../../setup/company.js';
import { balance, MONTHS } from '../../modules/fi-post.js';
import { JOURNAL } from './settings.js';
import { A, DE, TAX } from './setup.js';

// S_ALR_87012357, program RFUMSV00: the return for one month. Every tax line in it is marked with date and time of the run, so that no line is reported twice.
export function taxReturn(ctx, p) {
  const { db } = ctx, f = fiscal(p.month + '01', db.one('T001', { BUKRS: p.bukrs })?.PERIV), last = f.gjahr + pad(f.monat, 2); let lines = 0;
  for (const d of db.query(`SELECT DISTINCT s."BELNR" b,s."GJAHR" y FROM "BSET" s JOIN "BKPF" k ON k."MANDT"=s."MANDT" AND k."BUKRS"=s."BUKRS" AND k."BELNR"=s."BELNR" AND k."GJAHR"=s."GJAHR" WHERE s."MANDT"=? AND s."BUKRS"=? AND s."GJAHR">=? AND s."STMTI"='' AND k."GJAHR"||k."MONAT"<=? AND k."BSTAT"=''`, db.mandt, p.bukrs, String(f.gjahr - 1), last)) lines += db.update('BSET', { BUKRS: p.bukrs, BELNR: d.b, GJAHR: d.y, STMTI: '' }, { STMDT: ctx.date, STMTI: ctx.time });
  return { month: p.month, lines };
}
export const dutyHandlers = { S_ALR_87012357: taxReturn };

// Profit before tax of the fiscal year up to the month of this date, from the totals
export function profit(db, bukrs, date) {
  const t = db.one('T001', { BUKRS: bukrs }), f = fiscal(date, t.PERIV), upTo = +f.monat === 12 ? MONTHS : MONTHS.slice(0, +f.monat);
  return -r2(sum(db.query(`SELECT g.* FROM "GLT0" g JOIN "SKA1" s ON s."MANDT"=g."RCLNT" AND s."KTOPL"=? AND s."SAKNR"=g."RACCT" WHERE g."RCLNT"=? AND g."BUKRS"=? AND g."RYEAR"=? AND s."GVTYP"<>'' AND g."RACCT" NOT IN (?,?)`, t.KTOPL, db.mandt, bukrs, f.gjahr, TAX.expense, TAX.trade), g => sum(upTo, m => g['HSL' + m])));
}

export function duties(h) {
  const { sys, c, q, last, U, run } = h, { db } = sys, r = sys.rng.fork('duties'), INDIA = c.companies.map(x => x.bukrs), HEAD = U.by.de_head[0], [eve, day1] = [addDays(c.start, -1), c.start], at = (d, t, fn) => { if (d >= day1 && d <= last) q.push(d, t, fn); };
  const clock = () => pad(r.int(9, 17), 2) + pad(r.int(0, 59), 2) + pad(r.int(0, 59), 2), work = d => { while (h.off(d) || weekday(d) === 0) d = addDays(d, 1); return d; }, deWork = d => { while (weekday(d) % 6 === 0) d = addDays(d, 1); return d; }, round = v => Math.round(v / 1000) * 1000, fy = d => +fiscal(d).gjahr;

  // ===== Tax on profit in India: 25.17 %, paid in advance in four parts. The provision comes with the year-end closing, the settlement of the old year in October.
  const paid = Object.fromEntries(INDIA.map(b => [b, { [fy(eve)]: Math.max(0, balance(db, b, TAX.advance, eve)) }])), PART = { '06': 0.15, '09': 0.45, 12: 0.75, '03': 1 };
  const book = (e, b, text, lines, more = {}) => !lines.some(x => r2(x[1])) ? {} : run(e, 'FB50', b === DE ? HEAD : U.accountant, { bukrs: b, budat: e.date, text, items: lines.filter(x => r2(x[1])).map(([hkont, v]) => ({ hkont, shkzg: v > 0 ? 'S' : 'H', wrbtr: r2(Math.abs(v)) })), ...more });
  for (let y = +day1.slice(0, 4); y <= +last.slice(0, 4); y++) for (const b of INDIA) {
    for (const m in PART) at(work(`${y}${m}13`), clock(), e => { const f = fiscal(e.date), months = +f.monat - 1, year = fy(e.date), full = Math.max(0, profit(db, b, addDays(e.date.slice(0, 6) + '01', -1))) / months * 12, due = round(full * 0.2517 * PART[m] - (paid[b][year] || 0)); if (due < 10000) return; if (book(e, b, `Advance tax ${year}-${String(year + 1).slice(2)}`, [[TAX.advance, due], [ACC.bank, -due]]).ok) paid[b][year] = (paid[b][year] || 0) + due; });
    at(work(`${y}0422`), clock(), e => { const end = `${y}0331`, v = round(Math.max(0, profit(db, b, end)) * 0.2517); if (v) book(e, b, `Tax provision ${y - 1}-${String(y).slice(2)}`, [[TAX.expense, v], [TAX.provision, -v]], { budat: end }); });
    at(work(`${y}1008`), clock(), e => { const year = y - 1, adv = r2(paid[b][year] || 0), owed = -balance(db, b, TAX.provision, e.date); if (!adv && owed <= 0) return; book(e, b, `Tax settlement ${year}-${String(y).slice(2)}`, [[TAX.provision, owed], [TAX.advance, -adv], [ACC.bank, r2(adv - owed)]]); delete paid[b][year]; });
  }
  // Germany: corporation and trade tax, four parts by last year's level, the rest in the closing
  for (let y = +day1.slice(0, 4); y <= +last.slice(0, 4); y++) {
    for (const m of ['03', '06', '09', '12']) at(deWork(`${y}${m}10`), clock(), e => { const f = fiscal(e.date, 'K4'), full = Math.max(0, profit(db, DE, addDays(e.date.slice(0, 6) + '01', -1))) / Math.max(1, +f.monat - 1) * 12, part = x => Math.round(full * x / 4 / 100) * 100, a = part(0.1583), t = part(0.1645); if (a + t >= 200) book(e, DE, `Tax prepayment Q${+m / 3}/${y}`, [[TAX.expense, a], [TAX.trade, t], [ACC.bank, -a - t]]); });
    at(deWork(`${y}0122`), clock(), e => { const end = `${y - 1}1231`, p = Math.max(0, profit(db, DE, end)), so = k => balance(db, DE, k, end), a = r2(p * 0.1583 - so(TAX.expense)), t = r2(p * 0.1645 - so(TAX.trade)); if (Math.abs(a + t) > 50) book(e, DE, `Tax provision ${y - 1}`, [[TAX.expense, a], [TAX.trade, t], [TAX.provision, r2(-a - t)]], { budat: end }); });
    at(deWork(`${y}0917`), clock(), e => { const v = balance(db, DE, TAX.provision, e.date); if (v) book(e, DE, `Tax assessment ${y - 1}`, [[TAX.provision, -v], [ACC.bank, v]]); });
  }

  // ===== Dividends. Once a year the shareholders decide on it: taken from retained earnings, 10 % tax withheld and paid over in the next month. India in September. Germany in June, all money it doesn't need, to company 1000.
  const DIVIDEND = { 1000: 17e6 + (sys.group ? 16e6 * sum(sys.group.plants, p => p.weight) : 0), 2000: 1.6e6 }; // the new plants earn more than they need
  for (let y = +day1.slice(0, 4); y <= +last.slice(0, 4); y++) for (const b of [...INDIA, DE]) {
    const own = b === DE, next = own ? deWork : work;
    at(next(own ? `${y}0612` : `${y}0918`), clock(), e => {
      const v = Math.min(own ? 1e9 : DIVIDEND[b], balance(db, b, ACC.bank, e.date) - (own ? 350000 : b === '1000' ? 1e7 : 2e6), -balance(db, b, ACC.retained, e.date)), all = Math.floor(v / 10000) * 10000, tax = r2(all * 0.1); if (all < 50000) return;
      const text = `Dividend ${own ? y - 1 : `${y - 1}-${String(y).slice(2)}`}`, x = book(e, b, text, [[ACC.retained, all], [A.dividend, r2(tax - all)], [A.dividendTax, -tax]]); if (!x.ok) return;
      const pay = (d, buzei, wrbtr, t, then) => at(next(d), clock(), f => { const z = run(f, 'F-04', own ? HEAD : U.accountant, { bukrs: b, budat: f.date, text: t, items: [{ table: 'BSIS', ...x.result, buzei }], lines: [{ hkont: ACC.bank, shkzg: 'H', wrbtr, valut: f.date }] }); if (z.ok) then?.(f); });
      pay(addDays(e.date.slice(0, 6) + '28', 13).slice(0, 6) + '07', '003', tax, 'Tax on ' + text.toLowerCase());
      // Company 1000 gets the money in rupees. The tax withheld in Germany counts as tax paid in advance.
      pay(addDays(e.date, 6), '002', r2(all - tax), text, f => own && at(work(addDays(f.date, 2)), clock(), g => { const z = book(g, '1000', `${text} from ${DE}`, [[ACC.bank, r2(all - tax)], [TAX.advance, tax], [A.groupIncome, -all]], { waers: 'EUR' }); if (z.ok) { const l = db.one('BSEG', { BUKRS: '1000', BELNR: z.result.belnr, GJAHR: z.result.gjahr, HKONT: TAX.advance }); paid[1000][fy(g.date)] = r2((paid[1000][fy(g.date)] || 0) + l.DMBTR); } }));
    });
  }

  // ===== The return for sales tax, at night
  for (let d = day1.slice(0, 6) + '19'; d <= last; d = addDays(d.slice(0, 6) + '28', 5).slice(0, 6) + '19') { const month = addDays(d.slice(0, 6) + '01', -1).slice(0, 6); INDIA.forEach((b, i) => at(d, pad(43000 + i * 700, 6), e => run(e, 'S_ALR_87012357', U.batch, { bukrs: b, month }))); at(d.slice(0, 6) + '09', '044500', e => run(e, 'S_ALR_87012357', U.batch, { bukrs: DE, month })); }

  // ===== Petty cash: a few vouchers a week, and money from the bank at the start of the month
  const WORDS = { '0001': ['Taxi to customer', 'Bus tickets', 'Travel advance settled', 'Parking and toll'], '0002': ['Diesel company car', 'Petrol motorcycle'], '0003': ['Tea and biscuits', 'Stationery', 'Batteries', 'Courier stamps', 'Drinking water cans'], '0004': ['Loading charges', 'Hand cart to railway', 'Auto rickshaw for parts'] };
  for (const b of INDIA) {
    const big = b === '1000', full = big ? 60000 : 25000, ks = sys.master.costCentres.filter(k => (k.bukrs || '1000') === b), go = (e, p) => run(e, 'FBCJ', U.accountant, { bukrs: b, cajo: JOURNAL[b], budat: e.date, ...p }); if (!ks.length) continue;
    for (let d = day1; d <= last; d = addDays(d, 1)) {
      if (d.slice(6) === '02' || d === day1) at(work(d), '101' + pad(r.int(0, 999), 3).replace(/^[6-9]/, '4').replace(/^(.)[6-9]/, '$13'), e => { const need = Math.floor((full - balance(db, b, A.cash, e.date)) / 1000) * 1000; if (need > 2000) go(e, { transaction: '0010', amount: need, text: 'Cash from bank' }); });
      if (!h.off(d) && r.chance(big ? 0.38 : 0.2)) { const t = r.pick(Object.keys(WORDS)), amount = r.int(big ? 6 : 4, big ? 420 : 200) * 10, k = r.pick(ks).kostl, text = r.pick(WORDS[t]), time = pad(r.int(11, 17), 2) + pad(r.int(0, 59), 2) + pad(r.int(0, 59), 2); at(d, time, e => { if (balance(db, b, A.cash, e.date) > amount) go(e, { transaction: t, amount, kostl: k, text }); }); }
    }
  }

  // ===== Company 2000 pays what it owes company 1000, once a month, the oldest bills first, as far as its bank account allows
  const ic = db.query(`SELECT "LIFNR" v FROM "LFA1" WHERE "MANDT"=? AND "VBUND"='C1000' ORDER BY 1`, db.mandt).map(x => x.v);
  if (INDIA.includes('2000')) for (let d = day1.slice(0, 6) + '12'; d <= last; d = addDays(d.slice(0, 6) + '28', 5).slice(0, 6) + '12') for (const lifnr of ic) at(work(d), clock(), e => {
    const all = db.select('BSIK', { BUKRS: '2000', LIFNR: lifnr, UMSKZ: '', ZLSPR: '', BUDAT: { op: '<=', v: addDays(e.date, -24) } }, { order: 'BUDAT, BELNR' }), items = []; let left = balance(db, '2000', ACC.bank, e.date) - 3e6, v = 0;
    for (const i of all) { const x = i.SHKZG === 'H' ? i.WRBTR : -i.WRBTR; if (v + x > left) break; v = r2(v + x); items.push({ belnr: i.BELNR, gjahr: i.GJAHR, buzei: i.BUZEI }); } if (!items.length || v <= 0) return;
    const x = run(e, 'F-53', U.ap[0], { bukrs: '2000', lifnr, budat: e.date, zlsch: 'T', text: 'Group bills ' + e.date.slice(4, 6) + '/' + e.date.slice(0, 4), items });
    // The money for bills from before December arrives in company 1000. Sales looks after its own bills.
    if (x.ok) at(work(addDays(e.date, r.int(2, 4))), clock(), f => {
      const mine = items.flatMap(i => { const k = db.one('BKPF', { BUKRS: '2000', BELNR: i.belnr, GJAHR: i.gjahr }); return k.BLDAT < day1 ? db.select('BSID', { BUKRS: '1000', KUNNR: 'C2000', XBLNR: k.XBLNR }) : []; });
      if (mine.length) run(f, 'F-28', U.by.ar[0], { bukrs: '1000', kunnr: 'C2000', budat: f.date, amount: r2(sum(mine, b => b.WRBTR)), xblnr: 'IC' + f.date.slice(2), items: mine.map(b => ({ belnr: b.BELNR, gjahr: b.GJAHR, buzei: b.BUZEI })) });
    });
  });
}
