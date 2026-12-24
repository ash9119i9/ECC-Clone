/* Prices with validity periods. ME11 makes an info record with its first price, MEK1 and MEK2 keep purchase prices, VK11 and VK12 the prices and discounts of sales.
   A new period cuts the old ones: what lies before keeps its record, what lies after the new period goes on in a record of its own. Changes of condition records go to class COND_A under the number of the record. */
import { addDays, r2 } from '../../core/util.js';
import { add, END, need } from './kit.js';

/* x: { kappl, kschl, tab: 304, key: { VKORG: ... }, vakey, datab, datbi, kbetr, konwa, kpein, kmein, meins, umrez, umren }. fresh: a record of that period must not exist yet */
export function putPrice(ctx, x, fresh = true) {
  const { db } = ctx, T = 'A' + String(x.tab).padStart(3, '0'), w = { KAPPL: x.kappl, KSCHL: x.kschl, ...x.key }, datab = x.datab || ctx.date, datbi = x.datbi || END; if (datab > datbi) ctx.error('VK', '241', `Validity periods for condition records exceed the agrmt validity period`);
  const log = (k, set) => { const h = db.one('KONH', { KNUMH: k }); db.update('KONH', { KNUMH: k }, set); ctx.changeDoc('COND_A', k, Object.entries(set).filter(([f, v]) => h[f] !== v).map(([f, v]) => ({ tab: 'KONHAE', key: db.mandt + k, field: f, old: h[f], new: v, ind: 'U' }))); };
  const head = (KNUMH, a, b) => db.insert('KONH', { KNUMH, ERNAM: ctx.user, ERDAT: ctx.date, KVEWE: 'A', KOTABNR: x.tab, KAPPL: x.kappl, KSCHL: x.kschl, VAKEY: x.vakey, DATAB: a, DATBI: b });
  const made = k => ctx.changeDoc('COND_A', k, [{ tab: 'KONPAE', key: db.mandt + k + '01', field: 'KEY', ind: 'I' }]);
  const rows = db.select(T, { ...w, DATBI: { op: '>=', v: datab }, DATAB: { op: '<=', v: datbi } }, { order: 'DATBI' }); if (fresh && rows.some(r => r.DATAB === datab && r.DATBI === datbi)) ctx.error('VK', '065', 'The condition record entered already exists');
  const last = rows.at(-1)?.KNUMH;
  for (const r of rows) {
    const items = db.select('KONP', { KNUMH: r.KNUMH }, { order: 'KOPOS' }); db.delete(T, { ...w, DATBI: r.DATBI });
    if (r.DATAB < datab) { db.insert(T, { ...r, DATBI: addDays(datab, -1) }); log(r.KNUMH, { DATBI: addDays(datab, -1) }); }
    if (r.DATBI > datbi) { let k = r.KNUMH; if (r.DATAB < datab) { k = ctx.number('KONH', '01'); head(k, addDays(datbi, 1), r.DATBI); for (const i of items) db.insert('KONP', { ...i, KNUMH: k }); made(k); } else log(k, { DATAB: addDays(datbi, 1) }); db.insert(T, { ...r, DATAB: addDays(datbi, 1), KNUMH: k }); }
  }
  const KNUMH = ctx.number('KONH', '01'), percent = !x.kmein; db.insert(T, { ...w, DATBI: datbi, DATAB: datab, KNUMH }); head(KNUMH, datab, datbi);
  const row = { KNUMH, KOPOS: 1, KAPPL: x.kappl, KSCHL: x.kschl, STFKZ: 'A', KRECH: percent ? 'A' : 'C', KBETR: x.kbetr, KONWA: percent ? '%' : x.konwa || 'INR', ...(!percent && { KPEIN: x.kpein || 1, KMEIN: x.kmein, KUMZA: x.umrez || 1, KUMNE: x.umren || 1, MEINS: x.meins || x.kmein }) }; db.insert('KONP', row);
  if (last) for (const i of db.select('KONP', { KNUMH: last, KOPOS: { op: '>', v: 1 } })) db.insert('KONP', { ...i, KNUMH }); // freight and customs stay with the price
  made(KNUMH); return KNUMH;
}
// Changes the amount or the end of the record that is valid on a day, without a new period.
function adjust(ctx, x) {
  const { db } = ctx, T = 'A' + String(x.tab).padStart(3, '0'), w = { KAPPL: x.kappl, KSCHL: x.kschl, ...x.key }, r = db.select(T, { ...w, DATBI: { op: '>=', v: x.on }, DATAB: { op: '<=', v: x.on } }, { limit: 1 })[0] || ctx.error('VK', '329', 'No Records Exist For the Selection Entered'), p = db.one('KONP', { KNUMH: r.KNUMH, KOPOS: 1 }), list = [], key = db.mandt + r.KNUMH;
  if (x.kbetr !== undefined && x.kbetr !== p.KBETR) { db.update('KONP', { KNUMH: r.KNUMH, KOPOS: 1 }, { KBETR: x.kbetr }); list.push({ tab: 'KONPAE', key: key + '01', field: 'KBETR', old: p.KBETR.toFixed(2).padStart(13), new: x.kbetr.toFixed(2).padStart(13), ind: 'U', cuky: p.KONWA }); }
  if (x.delete) { db.update('KONP', { KNUMH: r.KNUMH, KOPOS: 1 }, { LOEVM_KO: 'X' }); list.push({ tab: 'KONPAE', key: key + '01', field: 'LOEVM_KO', old: p.LOEVM_KO, new: 'X', ind: 'U' }); }
  if (x.datbi && x.datbi !== r.DATBI) {
    if (x.datbi < r.DATAB) ctx.error('VK', '241', 'Validity periods for condition records exceed the agrmt validity period'); if (x.datbi > r.DATBI && db.count(T, { ...w, DATBI: { op: '>', v: r.DATBI }, DATAB: { op: '<=', v: x.datbi } })) ctx.error('VK', '065', 'The condition record entered already exists');
    db.delete(T, { ...w, DATBI: r.DATBI }); db.insert(T, { ...r, DATBI: x.datbi }); db.update('KONH', { KNUMH: r.KNUMH }, { DATBI: x.datbi }); list.push({ tab: 'KONHAE', key, field: 'DATBI', old: r.DATBI, new: x.datbi, ind: 'U' });
  }
  ctx.changeDoc('COND_A', r.KNUMH, list); return { knumh: r.KNUMH };
}
const amount = (ctx, v) => { if (!(v > 0)) ctx.error('06', '215', 'Please enter net price'); return r2(v); };

/* ME11 { lifnr, matnr, ekorg, werks?, esokz?, netpr, peinh, waers?, meins? (order unit), umrez, umren, aplfz, ekgrp, norbm, uebto, webre, mwskz, idnlf (material number of the vendor), datab, datbi } -> { infnr }
   A second plant of the same vendor and material goes to the same info record. */
function ME11(ctx, p) {
  need(ctx, p, 'lifnr', 'matnr'); const { db } = ctx, ekorg = p.ekorg || '1000', esokz = p.esokz || '0', werks = p.werks || '', v = db.one('LFA1', { LIFNR: p.lifnr }) || ctx.error('F2', '163', `Vendor ${p.lifnr} has not been created`), vm = db.one('LFM1', { LIFNR: p.lifnr, EKORG: ekorg }) || ctx.error('06', '321', `Vendor ${p.lifnr} not yet created by purchasing organization ${ekorg}`);
  if (v.LOEVM || vm.LOEVM) ctx.error('ME', '025', `Vendor ${p.lifnr} flagged for deletion for purchasing organization ${ekorg}`); if (v.SPERM || vm.SPERM) ctx.error('ME', '023', `Vendor ${p.lifnr} blocked for purchasing organization ${ekorg}`);
  const m = db.one('MARA', { MATNR: p.matnr }) || ctx.error('M3', '305', `The material ${p.matnr} does not exist or is not activated`), c = werks && (db.one('MARC', { MATNR: p.matnr, WERKS: werks }) || ctx.error('M3', '351', `Material ${p.matnr} not maintained in plant ${werks}`)); if (!m.PSTAT.includes('E')) ctx.error('ME', '046', `Material ${p.matnr} not maintained by Purchasing`);
  const netpr = amount(ctx, p.netpr), old = db.one('EINA', { LIFNR: p.lifnr, MATNR: p.matnr }), meins = p.meins || old?.MEINS || m.MEINS, umrez = p.umrez || old?.UMREZ || 1, umren = p.umren || old?.UMREN || 1, waers = p.waers || vm.WAERS;
  if (old && db.count('EINE', { INFNR: old.INFNR, EKORG: ekorg, ESOKZ: esokz, WERKS: werks })) ctx.error('06', '312', `Purchasing info record ${old.INFNR} ${ekorg} ${werks} ${esokz} already exists`);
  const infnr = old?.INFNR || ctx.number('INFOSATZ', '01'), who = { ERDAT: ctx.date, ERNAM: ctx.user };
  if (!old) add(ctx, 'INFOSATZ', infnr, 'EINA', { INFNR: infnr, MATNR: p.matnr, MATKL: m.MATKL, LIFNR: p.lifnr, ...who, SORTL: v.SORTL, MEINS: meins, UMREZ: umrez, UMREN: umren, LMEIN: m.MEINS, URZLA: v.LAND1, IDNLF: p.idnlf, MAHN1: 5, MAHN2: 10, MAHN3: 15 });
  add(ctx, 'INFOSATZ', infnr, 'EINE', { INFNR: infnr, EKORG: ekorg, ESOKZ: esokz, WERKS: werks, ...who, EKGRP: p.ekgrp || c?.EKGRP || vm.EKGRP, WAERS: waers, NORBM: p.norbm || 1, APLFZ: p.aplfz || c?.PLIFZ || 0, UEBTO: p.uebto || 0, NETPR: netpr, PEINH: p.peinh || 1, BPRME: meins, BPUMZ: 1, BPUMN: 1, EFFPR: netpr, PRDAT: p.datbi || END, WEBRE: p.webre ?? vm.WEBRE, MWSKZ: p.mwskz, MTXNO: 'X' });
  putPrice(ctx, { ...purchase(p.lifnr, p.matnr, ekorg, werks, esokz), kbetr: netpr, konwa: waers, kpein: p.peinh || 1, kmein: meins, umrez, umren, meins: m.MEINS, datab: p.datab, datbi: p.datbi }, false); return { infnr };
}
const purchase = (lifnr, matnr, ekorg, werks, esokz) => ({ kappl: 'M', kschl: 'PB00', tab: werks ? 17 : 18, key: { LIFNR: lifnr, MATNR: matnr, EKORG: ekorg, ...(werks && { WERKS: werks }), ESOKZ: esokz }, vakey: lifnr.padEnd(10) + matnr.padEnd(18) + ekorg + werks + esokz });
/* MEK1 { kschl PB00, lifnr, matnr, ekorg, werks, esokz, datab, datbi, kbetr, kpein }: a price for a period. MEK2 { ..., on, kbetr?, datbi? } changes the one valid on a day. The info record shows the price of today. */
function info(ctx, p) {
  need(ctx, p, 'lifnr', 'matnr'); if ((p.kschl || 'PB00') !== 'PB00') ctx.error('VK', '024', 'Table 017 is not defined for use with condition type ' + p.kschl); const { db } = ctx, ekorg = p.ekorg || '1000', esokz = p.esokz || '0', werks = p.werks || '', a = db.one('EINA', { LIFNR: p.lifnr, MATNR: p.matnr }), w = { INFNR: a?.INFNR || '', EKORG: ekorg, ESOKZ: esokz, WERKS: werks }, e = db.one('EINE', w) || ctx.error('06', '310', `Purchasing info record ${w.INFNR} ${ekorg} ${werks} ${esokz} does not exist`);
  return { a, w, e, x: { ...purchase(p.lifnr, p.matnr, ekorg, werks, esokz), konwa: e.WAERS, kpein: p.kpein || e.PEINH, kmein: e.BPRME, umrez: a.UMREZ, umren: a.UMREN, meins: a.LMEIN, datab: p.datab, datbi: p.datbi } };
}
const today = (ctx, { a, w, x }) => { const { db } = ctx, r = db.select('A' + String(x.tab).padStart(3, '0'), { KAPPL: 'M', KSCHL: 'PB00', ...x.key, DATBI: { op: '>=', v: ctx.date }, DATAB: { op: '<=', v: ctx.date } }, { limit: 1 })[0], p = r && db.one('KONP', { KNUMH: r.KNUMH, KOPOS: 1 }); if (p) ctx.updateLogged('INFOSATZ', a.INFNR, 'EINE', w, { NETPR: p.KBETR, EFFPR: p.KBETR, PEINH: p.KPEIN, PRDAT: r.DATBI }); };
function MEK1(ctx, p) { const i = info(ctx, p), knumh = putPrice(ctx, { ...i.x, kbetr: amount(ctx, p.kbetr) }); today(ctx, i); return { knumh, infnr: i.a.INFNR }; }
function MEK2(ctx, p) { const i = info(ctx, p); if (p.kbetr !== undefined) amount(ctx, p.kbetr); const r = adjust(ctx, { ...i.x, on: p.on || ctx.date, kbetr: p.kbetr, datbi: p.datbi }); today(ctx, i); return { ...r, infnr: i.a.INFNR }; }

// ---------- Sales. Percentages are kept times ten, discounts negative.
const SALES = { PR00: p => p.kunnr ? [305, ['VKORG', 'VTWEG', 'KUNNR', 'MATNR']] : [304, ['VKORG', 'VTWEG', 'MATNR']], K004: () => [4, ['VKORG', 'VTWEG', 'MATNR']], K005: () => [5, ['VKORG', 'VTWEG', 'KUNNR', 'MATNR']], K007: () => [7, ['VKORG', 'VTWEG', 'SPART', 'KUNNR']] };
function sales(ctx, p) {
  need(ctx, p, 'kschl', 'vkorg', 'vtweg'); const { db } = ctx, kind = SALES[p.kschl]; if (!kind) ctx.error('VK', '024', `Table ${p.tab || ''} is not defined for use with condition type ${p.kschl}`); if (!db.count('TVTA', { VKORG: p.vkorg, VTWEG: p.vtweg })) ctx.error('VK', '173', `Sales area ${p.vkorg} ${p.vtweg} does not exist`);
  const [tab, fields] = kind(p), key = Object.fromEntries(fields.map(f => [f, f === 'SPART' ? p.spart || '00' : p[f.toLowerCase()] || ctx.error('VK', '109', 'Enter an item in every field')])); let m = null;
  if (key.MATNR) { m = db.one('MARA', { MATNR: key.MATNR }) || ctx.error('VK', '056', `Material ${key.MATNR} does not exist`); if (!db.count('MVKE', { MATNR: key.MATNR, VKORG: p.vkorg, VTWEG: p.vtweg })) ctx.error('VK', '008', `Sales org. ${p.vkorg}, dist. channel ${p.vtweg} not maintained for material ${key.MATNR}`); }
  if (key.KUNNR && !db.count('KNVV', { KUNNR: key.KUNNR, VKORG: p.vkorg, VTWEG: p.vtweg })) ctx.error('VP', '201', `Customer ${key.KUNNR} not maintained for sales area ${p.vkorg} ${p.vtweg} 00`);
  const price = p.kschl === 'PR00'; return { kappl: 'V', kschl: p.kschl, tab, key: { ...key, ...(price && { KFRST: '' }) }, vakey: fields.map(f => key[f]).join(''), datab: p.datab, datbi: p.datbi, ...(price && { konwa: p.konwa || 'INR', kpein: p.kpein || 1, kmein: p.kmein || m.MEINS, meins: m.MEINS }), kbetr: p.kbetr === undefined ? undefined : price ? r2(p.kbetr) : -Math.round(Math.abs(p.kbetr) * 10) };
}
/* VK11 { kschl: PR00 (kunnr: price of one customer), K004, K005, K007 (discounts in per cent), vkorg, vtweg, matnr, kunnr, kbetr, datab, datbi }. VK12 { ..., on, kbetr?, datbi?, delete? } */
function VK11(ctx, p) { const x = sales(ctx, p); if (!x.kbetr || (p.kschl === 'PR00' && x.kbetr < 0)) ctx.error('VK', '423', 'Enter a valid value'); return { knumh: putPrice(ctx, x) }; }
function VK12(ctx, p) { return adjust(ctx, { ...sales(ctx, p), on: p.on || ctx.date, datbi: p.datbi, delete: p.delete }); }
export default { ME11, MEK1, MEK2, VK11, VK12 };
