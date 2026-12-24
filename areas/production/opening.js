// The position of plant 1010 on the evening before the two years: a first sales forecast and stock on every level.
import { addDays, r2, r3, pad } from '../../core/util.js';
import { ACC } from '../../setup/company.js';
import { Ctx } from '../../core/system.js';
import { forecast, demandPlan } from './planning.js';
import { explode, routing, centre } from './structure.js';
import { workdays } from './shop.js';
import { begun } from './begun.js';
import { PLANT, KOKRS, RATES, YEARS, ACTIVITIES } from './settings.js';

const must = r => { if (!r.ok) throw new Error('Opening of production: ' + r.message); return r.result; };
export const DAILY = 3.2e6; // value at standard cost that leaves the plant per working day, only a first guess
export function opening(sys, c) {
  const { db } = sys, P = sys.master.production, r = sys.rng.fork('production opening'), eve = addDays(c.start, -1), who = { user: sys.users.batch, date: eve, time: '040000' };
  // Monthly sales per product: small pumps sell more than large ones
  const weight = P.products.map(p => (0.3 + 1.6 * r.next() ** 2) / p.std ** 1.1), unit = DAILY * 25 / P.products.reduce((s, p, i) => s + weight[i] * p.std, 0); P.month = new Map(P.products.map((p, i) => [p.x.matnr, Math.max(2, Math.round(weight[i] * unit))]));
  const setup = () => { let n = 0; for (const p of P.products) {
    const nr = String(++n).padStart(10, '0'), month = P.month.get(p.x.matnr), first = r3(Math.max(1, Math.round(month * r.int(85, 115) / 100))); db.insert('MAPR', { WERKS: PLANT, MATNR: p.x.matnr, PNUM1: nr, PERKZ: 'M' });
    db.insert('PROP', { PNUM1: nr, HSNUM: '01', VERSP: '01', PNUM2: nr, PRMOD: 'G', KZINI: 'X', MODAW: '', SIGGR: 4, PERAN: 2, ANZPR: 4, FIMON: 0, GWERT: first, GWER1: first, PRDAT: eve }); db.update('MARC', { MATNR: p.x.matnr, WERKS: PLANT }, { PERKZ: 'M' });
  } forecast({ db, user: who.user, date: c.start }, { werks: PLANT, date: c.start, since: c.start }); demandPlan(new Ctx(sys, 'MD61', sys.users.planners[0], eve, '153000'), { werks: PLANT, date: c.start }); }; if (sys.inLuw) setup(); else sys.batch(setup);

  // What one month needs of every part, and stock for some days of it
  const need = new Map(); const down = (matnr, n, depth = 0) => { need.set(matnr, (need.get(matnr) || 0) + n); if (depth < 5) for (const x of explode(db, { matnr, werks: PLANT, date: c.start })?.parts || []) if (!x.bulk && x.menge > 0) down(x.matnr, n * x.menge, depth + 1); }; for (const [m, n] of P.month) down(m, n); P.need = need;
  // In-house production time for a usual lot (two weeks of need), and safety time so that the parts of the next level are there some days before they are needed. In workdays.
  const LEAD = [7, 6, 8, 6]; for (const [s, level] of [...P.products.map(s => [s, 0]), ...P.semi.map(s => [s, s.level])]) { const { ops } = routing(db, s.plnnr), k = { MATNR: s.x.matnr, WERKS: PLANT }, max = db.select('MARC', k, { fields: ['BSTMA'] })[0].BSTMA || Infinity, own = workdays(ops, Math.max(1, Math.min(max, (need.get(s.x.matnr) || 0) * 14 / 30))), safe = Math.max(0, LEAD[level] - own); db.update('MARC', k, { DZEIT: own, SHZET: safe, SHFLG: safe ? '2' : '' }); }
  // The activity plan (KP26): hours per month and the hours the machines could work
  const hours = new Map(); for (const s of [...P.products, ...P.semi]) { const n = need.get(s.x.matnr); if (n) for (const o of routing(db, s.plnnr).ops) [o.VGW01 * Math.max(1, n / 25), o.VGW02 * n, o.VGW03 * n].forEach((m, i) => { const k = o.centre.kostl + ACTIVITIES[i]; hours.set(k, (hours.get(k) || 0) + m / 60); }); }
  const room = {}; for (const x of P.centres) if (!x.dead) { const w = centre(db, x.id); room[w.kostl] = (room[w.kostl] || 0) + w.count * 12.5 * 25; }
  for (const k in RATES) for (const l of ACTIVITIES) for (const y of YEARS) { const row = { LEDNR: '00', OBJNR: `KL${KOKRS}${k}${l}`, GJAHR: y, WRTTP: '01', VERSN: '000', VRGNG: 'RKP2', PERBL: '016', MEINH: 'STD' }, n = Math.round((hours.get(k + l) || 0) / 10) * 10; for (let p = 1; p <= 12; p++) { row['LST' + pad(p, 3)] = n; if (l === 'MACH') row['KAP' + pad(p, 3)] = Math.round(room[k]); } db.insert('COSL', row); }
  // Own parts: somewhere between the point where planning orders again and one lot of two weeks above it, so that new orders come evenly from the first week on. What is in work counts, the rest is in the store.
  const POSITION = [[13, 27], [16, 30], [18, 32], [14, 28]], level = new Map([...P.products.map(s => [s.x.matnr, 0]), ...P.semi.map(s => [s.x.matnr, s.level])]); let value = begun(sys, c, sys.rng.fork('production begun'), must); const inWork = new Map(); for (const o of P.begun) inWork.set(o.matnr, (inWork.get(o.matnr) || 0) + o.menge);
  const RAW = [22, 38], came = sys.master.begun?.raw?.(need); // what purchasing received in November is already there
  const at = new Map(sys.master.materials.map(x => [x.matnr, x])), items = []; for (const [matnr, n] of need) {
    const x = at.get(matnr); if (!x || x.from > eve || !n) continue; const whole = x.meins === 'EA' || x.meins === 'ST', own = x.type === 'FERT' || x.type === 'HALB', q = own ? Math.max(n * 4 / 30, n * r.int(...POSITION[level.get(matnr) ?? 1]) / 30 - (inWork.get(matnr) || 0)) : n * r.int(...RAW) / 30 - (came?.get(matnr) || 0); if (q > 0) items.push({ matnr, werks: PLANT, lgort: x.type === 'FERT' ? '0002' : '0001', menge: whole ? Math.ceil(q) : Math.ceil(q * 10) / 10 });
  }
  for (let i = 0; i < items.length; i += 40) { const d = must(sys.run('MIGO', who, { bwart: '561', budat: eve, bldat: eve, bktxt: 'Stock production', items: items.slice(i, i + 40) })); value += db.query(`SELECT SUM("DMBTR") v FROM "MSEG" WHERE "MBLNR"=? AND "MJAHR"=?`, d.mblnr, d.mjahr)[0].v; } value = r2(value);
  must(sys.run('FB50', who, { bukrs: '1000', budat: eve, bldat: eve, opening: true, text: 'Opening balance production', items: [{ hkont: ACC.openingStock, shkzg: 'S', wrbtr: value }, { hkont: ACC.retained, shkzg: 'H', wrbtr: value }] }));
}
