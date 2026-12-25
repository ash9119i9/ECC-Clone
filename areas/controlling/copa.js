// Costing-based profitability analysis (CO-PA). Each sale, variance, direct cost and assessed overhead becomes a line item in CE1xxxx, summed up in CE3xxxx by profitability segment (CE4xxxx).
// Billing and finance come in through `hooks` in modules/fi-post.js, settlement and assessment through `hooks` in areas/co.js. Without an operating concern in TKA01 and TKA00 nothing happens here.
import { r2, r3, sum, pad } from '../../core/util.js';
import { tables, convert } from '../../core/dictionary.js';
import { hooks, periodOpen } from '../../modules/fi-post.js';
import { hooks as moves } from '../co.js';
import { ALL, VALUES, KIND } from './copa-data.js';
const q = n => `"${n}"`, initial = '0000000000', PL = { PALEDGER: '01' }, CREDIT = ['O', '6', 'N'];

// Settings kept with the table buffer, so a rollback empties them as well.
const once = (db, k, f) => { let m = db.buffer.get('COPA'); if (!m) db.buffer.set('COPA', m = new Map()); if (!m.has(k)) m.set(k, f()); return m.get(k); };
// The operating concern of a controlling area in a year, if costing-based profitability analysis is active (KEKE).
export const concern = (db, kokrs, gjahr) => kokrs && once(db, `on${kokrs}${gjahr}`, () => { const e = db.one('TKA01', { KOKRS: kokrs })?.ERKRS; return e && db.count('TKA00', { KOKRS: kokrs, GJAHR: gjahr, ERGBR: ['2', '4'] }) ? e : ''; });
const started = ctx => ctx.sys?.master?.controlling?.copaFrom || ''; // what was posted before this day is archived, only its totals are here

// ---------- Characteristic derivation (KEDR): the steps are in TKEDRS and TKEDRSF, the values of a rule in a generated table
const steps = db => once(db, 'steps', () => db.select('TKEDRS', { APPLCLASS: 'KE', IS_INACTIVE: '' }, { order: 'STEP_NO' }).map(s => {
  const f = db.select('TKEDRSF', { APPLCLASS: 'KE', SUBCLASS: s.SUBCLASS, STEP_NO: s.STEP_NO }, { order: 'FIELDCLASS, SEQ_NO' }), of = c => f.filter(x => x.FIELDCLASS === c);
  return { rule: s.METHOD === 'DRULE', table: s.PARAM_1, keys: of('K').map(x => x.FIELDNAME), from: of('S').map(x => x.FIELDNAME), read: of('V').map(x => x.FIELDNAME), to: of('T').map(x => [x.FIELDNAME, +x.SUBLENGTH, x.OVERWRITE]) };
}));
export function derive(db, given, date) {
  const x = { ...given };
  for (const s of steps(db)) {
    if (!s.from.some(f => x[f]) || s.to.every(([f, , over]) => x[f] && !over)) continue; let found;
    if (s.rule) { const row = db.select(s.table, { DELETE_FLG: '', VALID_FROM: { op: '<=', v: date } }, { order: 'VALID_FROM DESC' }).find(r => s.from.every((f, i) => (x[f] || '') >= r[`SOUR${i + 1}_FROM`] && (x[f] || '') <= r[`SOUR${i + 1}_TO`])); found = row && [row.TARGET1]; }
    else if (s.from.every(f => x[f])) { const row = db.select(s.table, Object.fromEntries(s.keys.map((k, i) => [k, x[s.from[i]]])), { fields: [...new Set(s.read)], limit: 1 })[0]; found = row && s.read.map(f => row[f]); }
    if (found) s.to.forEach(([f, len, over], i) => { if (over || !x[f]) x[f] = len ? found[i].slice(0, len) : found[i]; });
  }
  return x;
}
// ---------- Profitability segments
// Characteristics that make no segment of their own (KEQ3), such as the order number, stay blank in CE4xxxx.
const left = (db, erkrs) => once(db, 'left' + erkrs, () => new Set(db.select('TKEOE', { ERKRS: erkrs, OEKZ: '' }).map(r => r.MERKM)));
const clean = (table, x) => Object.fromEntries(ALL.map(f => [f, convert(table, tables[table].byName[f], x[f])]));
function find(ctx, table, x) { const w = ALL.map(f => x[f]); return ctx.db.prep(`SELECT "PAOBJNR" p,"PASUBNR" s FROM ${q(table)} WHERE "MANDT"=? AND "AKTBO"='X' AND ${ALL.map(f => q(f) + '=?').join(' AND ')}`).get(ctx.db.mandt, ...w); }
const NEXT = (ctx, erkrs) => ctx.number('COPA_OBJ', '01', { sub: erkrs });
// { p, s, x }: the number of the segment that these characteristics belong to. It is made when it is new.
export function segment(ctx, given, { erkrs = '1000', date = ctx.date } = {}) {
  const { db } = ctx, table = 'CE4' + erkrs, x = clean(table, derive(db, { KOKRS: '1000', ...given }, date)), out = left(db, erkrs), kept = clean(table, Object.fromEntries(ALL.filter(f => !out.has(f)).map(f => [f, x[f]]))); let r = find(ctx, table, kept);
  if (!r) { r = { p: NEXT(ctx, erkrs), s: '0001' }; db.insert(table, { AKTBO: 'X', PAOBJNR: r.p, PASUBNR: r.s, BISDAT: '99991231', KNT_FRM_KZ: '0', MEINH: 'EA', ...kept }); } return { ...r, x };
}
/* The number that documents carry (BSEG-PAOBJNR, VBAP-PAOBJNR, COBRB-PAOBJNR): an account assignment in CE4xxxx_ACCT with all characteristics, which points to the segment.
   assignment(ctx, { KNDNR, ARTNR, VKORG, ... }) -> { acct, p, s, x }. As a cost object it is 'EO' + operating concern + number. */
export function assignment(ctx, given, o = {}) {
  const { db } = ctx, erkrs = o.erkrs || '1000', table = `CE4${erkrs}_ACCT`, g = o.seg || segment(ctx, given, o), r = find(ctx, table, g.x); if (r) return { ...g, acct: r.p };
  const acct = NEXT(ctx, erkrs); db.insert(table, { AKTBO: 'X', PAOBJNR: acct, PASUBNR: '0001', BISDAT: '99991231', MEINH: 'EA', CE4KEY: g.p, ACCT_BUDAT: o.budat || o.date || ctx.date, ACCT_VRGNG: o.vrgng || '', ...g.x }); return { ...g, acct };
}
export const segmentObject = (acct, erkrs = '1000') => 'EO' + erkrs + pad(acct, 10);
function assigned(ctx, erkrs, acct) {
  const a = ctx.db.one(`CE4${erkrs}_ACCT`, { AKTBO: 'X', PAOBJNR: acct }) || ctx.error('KE', '387', `Profitability segment number ${acct} does not exist`), s = ctx.db.select('CE4' + erkrs, { AKTBO: 'X', PAOBJNR: a.CE4KEY }, { fields: ['PASUBNR'] })[0]; return { acct, p: a.CE4KEY, s: s.PASUBNR, x: Object.fromEntries(ALL.map(f => [f, a[f]])) };
}

// ---------- Line items and totals
const quarter = (gjahr, monat) => gjahr + pad(Math.floor((+monat - 1) / 4) + 1, 3), slot = monat => pad((+monat - 1) % 4 + 1, 3), FIELDS = VALUES.map(v => v.name);
// Adds values to the totals of a segment. cells: { period in the block 001 to 004: { field: value } }
export function addTotals(ctx, erkrs, key, cells) {
  const { db } = ctx, k = { MANDT: db.mandt, PAOBJNR: key.p, ...PL, VRGAR: key.vrgar, PLIKZ: key.plan ? '1' : '0', VERSI: key.versi || '', PERBL: key.perbl, PASUBNR: key.s, PAPAOBJNR: initial, PAPASUBNR: '0000', HRKFT: '' }, row = { ...k, UPDAT: ctx.date, USNAM: ctx.user, GJAHR: key.perbl.slice(0, 4), REC_WAERS: 'INR', TIMESTMP: stamp(ctx) };
  const slots = Object.keys(cells), names = [...Object.keys(row), ...slots.flatMap(s => FIELDS.map(f => f + s))];
  db.prep(`INSERT INTO ${q('CE3' + erkrs)} (${names.map(q)}) VALUES (${names.map(() => '?')}) ON CONFLICT (${Object.keys(k).map(q)}) DO UPDATE SET ${slots.flatMap(s => FIELDS.map(f => `${q(f + s)}=ROUND(${q(f + s)}+excluded.${q(f + s)},${KIND[f] === 'Q' ? 3 : 2})`)).join(',')},"UPDAT"=excluded."UPDAT","USNAM"=excluded."USNAM"`).run(...Object.values(row), ...slots.flatMap(s => FIELDS.map(f => cells[s][f] || 0)));
}
const stamp = ctx => +(ctx.date + ctx.time);
/* One document of profitability analysis. head: { vrgar, bukrs, gjahr, monat, budat, awtyp, aworg, ... CE1 fields in capitals }, items: [{ g: segment, v: { value field: value }, ... CE1 fields in capitals }] */
export function record(ctx, erkrs, head, items) {
  const { db } = ctx, { vrgar, gjahr, monat, budat } = head, caps = o => Object.fromEntries(Object.entries(o).filter(([k]) => /^[A-Z]/.test(k))), nr = db.one('TVGAI', { ERKRS: erkrs, VRGAR: vrgar })?.NUMKI || ctx.error('KE', '304', `No number range has been defined for record type ${vrgar}`), table = 'CE1' + erkrs, per = gjahr + pad(monat, 3); items = items.filter(i => Object.values(i.v).some(Boolean)); if (!items.length) return null;
  const BELNR = ctx.number('COPA_IST', nr, { sub: erkrs }), system = once(db, 'logsys', () => db.one('T000', { MANDT: db.mandt })?.LOGSYS || '');
  items.forEach((i, n) => {
    const v = Object.fromEntries(Object.entries(i.v).filter(([, x]) => x).map(([f, x]) => [f, KIND[f] === 'Q' ? r3(x) : r2(x)])), { AUFNR, ...x } = i.g.x;
    db.insert(table, { ...PL, VRGAR: vrgar, VERSI: '', PERIO: per, PAOBJNR: i.g.p, PASUBNR: i.g.s, BELNR, POSNR: pad(n + 1, 6), HZDAT: ctx.date, USNAM: ctx.user, GJAHR: gjahr, PERDE: pad(monat, 3), BUDAT: budat, FRWAE: 'INR', KURSF: 1, KURSBK: 1, KURSKZ: 1, REC_WAERS: 'INR', PLIKZ: '0', TIMESTMP: stamp(ctx), COPA_AWTYP: head.awtyp, COPA_AWORG: head.aworg, COPA_AWSYS: head.awtyp ? system : '', ...x, RKAUFNR: AUFNR, ABSMG_ME: v.ABSMG ? 'EA' : '', ...caps(head), ...caps(i), ...v });
    addTotals(ctx, erkrs, { p: i.g.p, s: i.g.s, vrgar, perbl: quarter(gjahr, monat) }, { [slot(monat)]: v });
  });
  return BELNR;
}
// The first line of a transfer structure that takes this cost element (and category of variance).
const field = (db, erkrs, ersch, kstar, abkat = '') => once(db, ['map', ersch, kstar, abkat].join('|'), () => { const g = db.select('TKB9G', { ERSCH: ersch }, { order: 'ERZUO' }).find(g => kstar >= g.VALMIN && kstar <= (g.VALMAX || g.VALMIN) && +g.ABKAT === +abkat); return g && db.select('TKB9F', { ERSCH: ersch, ERZUO: g.ERZUO, ERKRS: erkrs })[0]?.WRTFLD; });

// ---------- F: billing documents
const mapping = (db, erkrs) => once(db, 'conditions' + erkrs, () => new Map(db.select('T258I', { ERKRS: erkrs, KAPPLKE: 'V' }).map(r => [r.KSCHL, r])));
const sales = l => l.VBELN && l.ktosl?.startsWith('ER'), free = l => !l.kostl && !l.aufnr && !+l.projk, elementKind = (db, kokrs, hkont) => once(db, 'kind' + kokrs + hkont, () => db.one('CSKB', { KOKRS: kokrs, KSTAR: hkont })?.KATYP || '');
// What the cost of one piece consists of, from the released cost estimate (KE4R), as shares of 1.
function split(ctx, erkrs, matnr, werks, date) {
  const { db } = ctx; return once(db, ['split', matnr, werks, date.slice(0, 6)].join('|'), () => {
    const key = db.one('TKEVA03', { KALAW: '001' }), m = key && db.select('MBEW', { MATNR: matnr, BWKEY: werks, BWTAR: '' }, { fields: ['KALN1'] })[0], c = m && +m.KALN1 && db.select('KEKO', { KALNR: m.KALN1, FEH_STA: 'FR', KADKY: { op: '<=', v: date } }, { order: 'KADKY DESC', limit: 1, fields: ['BZOBJ', 'KALNR', 'KALKA', 'KADKY'] })[0], k = c && db.select('KEPH', { ...c, KKZST: '' }, { limit: 1 })[0]; if (!k) return { VVMAT: 1 };
    const v = {}; for (const r of db.select('T258K', { ERKRS: erkrs }, { order: 'ELEMT' })) v[r.WERTKOMP] = (v[r.WERTKOMP] || 0) + k['KST' + r.ELEMT]; const all = sum(Object.values(v)); return all ? Object.fromEntries(Object.entries(v).map(([f, x]) => [f, x / all])) : { VVMAT: 1 };
  });
}
// Costs that are calculated with a rate on the net revenue: the costing sheet of the valuation strategy (KE4U), with its condition records.
const rates = (db, erkrs, vkorg, vtweg, date) => once(db, ['rate', vkorg, vtweg, date.slice(0, 6)].join('|'), () => {
  const s = db.one('TKEVA01', { ERKRS: erkrs, VRGAR: 'F' }), v = s && db.select('TKEVA02', { ERKRS: erkrs, BSTRA: s.BSTRA }, { order: 'NUMMER' }).find(x => x.KALSM); if (!v) return [];
  return db.select('T683S', { KVEWE: 'A', KAPPL: 'KE', KALSM: v.KALSM }, { order: 'STUNR' }).flatMap(t => { const a = db.select('A951', { KAPPL: 'KE', KSCHL: t.KSCHL, VKORG: vkorg, VTWEG: vtweg, DATBI: { op: '>=', v: date }, DATAB: { op: '<=', v: date } }, { limit: 1 })[0], f = db.one('T258I', { ERKRS: erkrs, KAPPLKE: 'KE', KSCHL: t.KSCHL })?.WERTKOMP, k = a && db.one('KONP', { KNUMH: a.KNUMH }); return k && f ? [[f, k.KBETR / 1000]] : []; });
});
// The characteristics of the items of a billing document. A project takes its revenue itself and settles it later.
const describe = (h, i) => ({ KNDNR: h.KUNAG, ARTNR: i.MATNR, KAUFN: i.AUBEL, KDPOS: i.AUPOS, BUKRS: h.BUKRS, WERKS: i.WERKS, GSBER: i.GSBER, VKORG: h.VKORG, VTWEG: h.VTWEG, SPART: i.SPART, PRCTR: i.PRCTR, KDGRP: h.KDGRP, BZIRK: h.BZIRK, VKGRP: i.VKGRP, VKBUR: i.VKBUR, MATKL: i.MATKL });
const partner = (db, rcomp) => rcomp && once(db, 'partner' + rcomp, () => { const b = db.select('T001', { RCOMP: rcomp })[0]?.BUKRS; return b && db.count('CEPC', { PRCTR: 'PC' + b }) ? 'PC' + b : ''; });
const BILL = ['POSNR', 'FKLMG', 'MEINS', 'AUBEL', 'AUPOS', 'MATNR', 'MATKL', 'SPART', 'WERKS', 'GSBER', 'VKGRP', 'VKBUR', 'PRCTR', 'PAOBJNR'];
function bill(ctx, erkrs, h, i) { return assignment(ctx, { ...describe(h, i), PPRCTR: partner(ctx.db, h.VBUND) }, { erkrs, date: h.FKDAT, budat: h.FKDAT, vrgng: 'SD00' }); }
// Values of one item: conditions of the invoice, then the split of the cost of sales, then the calculated costs.
function valued(ctx, erkrs, h, i, conds) {
  const { db } = ctx, map = mapping(db, erkrs), sg = CREDIT.includes(h.VBTYP) ? -1 : 1, v = { ABSMG: sg * i.FKLMG };
  for (const c of conds) { const m = map.get(c.KSCHL); if (!m || c.KINAK) continue; const x = r2(c.KWERT * h.KURRF); v[m.WERTKOMP] = r2((v[m.WERTKOMP] || 0) + sg * (m.VORZEICH ? x : Math.abs(x))); }
  if (v.VRPRS) { let rest = v.VRPRS; const parts = Object.entries(split(ctx, erkrs, i.MATNR, i.WERKS, h.FKDAT)); parts.forEach(([f, x], n) => { v[f] = n === parts.length - 1 ? rest : r2(v.VRPRS * x); rest = r2(rest - v[f]); }); }
  const net = (v.ERLOS || 0) - (v.RABAT || 0) - (v.MRABA || 0) - (v.PRABA || 0); for (const [f, x] of rates(db, erkrs, h.VKORG, h.VTWEG, h.FKDAT)) v[f] = r2(net * x); return v;
}
function transfer(ctx, erkrs, h, period, only) {
  const { db } = ctx, head = { vrgar: 'F', ...period, budat: h.FKDAT, FADAT: h.FKDAT, FKART: h.FKART, FRWAE: h.WAERK, KURSF: h.KURRF, awtyp: 'VBRK', RBELN: h.VBELN };
  if (h.SFAKN) { // a cancellation takes back what the invoice had brought
    const old = db.select('CE1' + erkrs, { RBELN: h.SFAKN, COPA_AWTYP: 'VBRK' }, { order: 'BELNR, POSNR' }); return old.length ? record(ctx, erkrs, head, old.map(o => ({ g: { p: o.PAOBJNR, s: o.PASUBNR, x: Object.fromEntries(ALL.map(f => [f, f === 'AUFNR' ? o.RKAUFNR : o[f]])) }, v: Object.fromEntries(FIELDS.map(f => [f, -o[f]])), RPOSN: o.RPOSN, WADAT: o.WADAT, STO_BELNR: o.BELNR, STO_POSNR: o.POSNR }))) : null;
  }
  const conds = Map.groupBy(db.select('KONV', { KNUMV: h.KNUMV }, { fields: ['KPOSN', 'KSCHL', 'KWERT', 'KINAK'], order: 'KPOSN, STUNR, ZAEHK' }), c => c.KPOSN), items = db.select('VBRP', { VBELN: h.VBELN }, { order: 'POSNR', fields: BILL }).filter(i => !only || only(i));
  return record(ctx, erkrs, head, items.map(i => ({ g: bill(ctx, erkrs, h, i), v: valued(ctx, erkrs, h, i, conds.get(i.POSNR) || []), RPOSN: i.POSNR, WADAT: h.FKDAT })));
}

// ---------- Hooks: before and after an accounting document
const HEAD = ['VBELN', 'VBTYP', 'FKART', 'FKDAT', 'KNUMV', 'KURRF', 'WAERK', 'KUNAG', 'BUKRS', 'VKORG', 'VTWEG', 'KDGRP', 'BZIRK', 'SFAKN', 'VBUND'];
// Each revenue line without another object gets its segment: from the billing item, else from the customer and material of the document.
hooks.before.push((ctx, { bukrs, kokrs, gjahr }, lines) => {
  const { db } = ctx, erkrs = concern(db, kokrs, gjahr); if (!erkrs) return; const mine = lines.filter(l => l.ska1.GVTYP && free(l) && !+l.paobjnr && ['11', '12'].includes(elementKind(db, kokrs, l.hkont))); if (!mine.length) return;
  const bills = mine.filter(sales), from = started(ctx); if (from && ctx.date < from) return;
  if (bills.length) {
    const h = db.select('VBRK', { VBELN: bills[0].VBELN }, { fields: HEAD })[0], items = new Map(), objects = new Map(); if (h) for (const i of db.select('VBRP', { VBELN: h.VBELN }, { order: 'POSNR', fields: BILL })) if (!items.has(i.AUBEL + i.AUPOS)) items.set(i.AUBEL + i.AUPOS, i);
    for (const l of bills) { const k = (l.VBEL2 || '') + pad(l.POSN2 || 0, 6), i = items.get(k); if (!i) continue; if (!objects.has(k)) { const a = bill(ctx, erkrs, h, i); objects.set(k, a.acct); if (l.VBEL2) db.update('VBAP', { VBELN: l.VBEL2, POSNR: l.POSN2 }, { PAOBJNR: a.acct }); db.update('VBRP', { VBELN: h.VBELN, AUBEL: i.AUBEL, AUPOS: i.AUPOS }, { PAOBJNR: a.acct }); } l.paobjnr = objects.get(k); }
  }
  const rest = mine.filter(l => !+l.paobjnr); if (!rest.length) return; const kunnr = lines.find(l => l.koart === 'D')?.kunnr, area = kunnr && db.select('KNVV', { KUNNR: kunnr }, { fields: ['VKORG', 'VTWEG'], order: 'VKORG, VTWEG', limit: 1 })[0];
  for (const l of rest) l.paobjnr = assignment(ctx, { KNDNR: kunnr, ARTNR: l.matnr, BUKRS: bukrs, WERKS: l.werks, PRCTR: l.prctr, ...area }, { erkrs, vrgng: 'COIN' }).acct;
});
hooks.after.push((ctx, id, d, lines) => {
  const { db } = ctx, erkrs = concern(db, d.kokrs, id.GJAHR); if (!erkrs) return; const mine = lines.map((l, i) => [l, pad(i + 1, 6)]).filter(([l]) => +l.paobjnr); if (!mine.length) return; const period = { gjahr: id.GJAHR, monat: d.monat, budat: d.budat };
  if (d.awtyp === 'VBRK') { if (ctx.sys?.copaDown?.(ctx)) return; const h = db.select('VBRK', { VBELN: d.awkey.slice(0, 10) }, { fields: HEAD })[0], other = new Set(lines.filter(l => sales(l) && !free(l)).map(l => (l.VBEL2 || '') + pad(l.POSN2 || 0, 6))); if (h) transfer(ctx, erkrs, h, period, i => !other.has(i.AUBEL + i.AUPOS)); return; }
  const bks = new Map(); for (const [l, n] of mine) { // B: a value posted directly in finance
    const f = field(db, erkrs, 'FI', l.hkont) || ctx.error('GA', '838', `No value fields assigned to cost element ${l.hkont}`), sg = (l.shkzg === 'S' ? 1 : -1) * (KIND[f] === 'R' ? -1 : 1); bks.set(n, { g: assigned(ctx, erkrs, l.paobjnr), v: { [f]: sg * l.dmbtr }, RPOSN: n, KSTAR: l.hkont });
  }
  const back = d.stblg && db.select('CE1' + erkrs, { RBELN: d.stblg, COPA_AWORG: id.BUKRS + (d.stjah || id.GJAHR) }, { fields: ['BELNR', 'POSNR'], order: 'POSNR' }), rows = [...bks.values()]; if (back?.length === rows.length) rows.forEach((r, i) => Object.assign(r, { STO_BELNR: back[i].BELNR, STO_POSNR: back[i].POSNR }));
  record(ctx, erkrs, { vrgar: 'B', ...period, awtyp: d.awtyp || 'BKPF', aworg: d.awtyp && d.awtyp !== 'BKPF' ? d.awkey.slice(10) : id.BUKRS + id.GJAHR, RBELN: d.awtyp && d.awtyp !== 'BKPF' ? d.awkey.slice(0, 10) : id.BELNR, FRWAE: d.waers, KURSF: d.kursf || 1 }, rows);
});

// ---------- Hooks: after a document of controlling. C settlement, D assessment.
const profile = (db, objnr, auart) => { const a = db.select('COBRA', { OBJNR: objnr }, { fields: ['APROF'] })[0]?.APROF || (auart && db.one('T003O', { AUART: auart })?.APROF); return a && db.one('TKB1A', { APROF: a }); };
// Who sends: an order (with its product and sales order), a WBS element or a sales order item.
function sender(db, objnr) {
  if (/^O[RP]/.test(objnr)) { const a = db.select('AUFK', { AUFNR: objnr.slice(2, 14) }, { fields: ['AUFNR', 'AUART', 'AUTYP', 'WERKS', 'PRCTR', 'BUKRS'] })[0], p = a?.AUTYP === '10' && db.select('AFPO', { AUFNR: a.AUFNR, POSNR: objnr.slice(14) || 1 }, { fields: ['MATNR', 'KDAUF', 'KDPOS'], limit: 1 })[0], o = p?.KDAUF && db.select('VBAK', { VBELN: p.KDAUF }, { fields: ['KUNNR', 'VKORG', 'VTWEG'] })[0]; return a && { auart: a.AUART, made: a.AUTYP === '10', x: { AUFNR: a.AUFNR, WERKS: a.WERKS, PRCTR: a.PRCTR, BUKRS: a.BUKRS, ARTNR: p?.MATNR, ...(o && { KAUFN: p.KDAUF, KDPOS: p.KDPOS, KNDNR: o.KUNNR, VKORG: o.VKORG, VTWEG: o.VTWEG }) } }; }
  if (objnr.startsWith('PR')) return { x: { PSPNR: objnr.slice(2, 10) } }; if (objnr.startsWith('NV')) return { x: {} }; if (objnr.startsWith('VB')) return { x: { KAUFN: objnr.slice(2, 12), KDPOS: objnr.slice(12, 18) } }; return { x: {} };
}
/* What an order or project has cost and earned, by value field, less what went to profitability analysis before. If that is not the amount settled now (a rule with percentages, results analysis), the whole amount goes to the field for own costs. */
function parts(ctx, erkrs, from, ersch, value, s) {
  const { db } = ctx, v = {}, add = (f, x) => { v[f] = r2((v[f] || 0) + x); }, sign = f => KIND[f] === 'R' ? -1 : 1, rest = field(db, erkrs, ersch, '0000651000') || ctx.error('KD', '514', `Complete PA transfer structure ${ersch}`), column = Object.entries({ AUFNR: 'RKAUFNR', PSPNR: 'PSPNR', KAUFN: 'KAUFN' }).find(([k]) => s.x[k]);
  for (const t of ['COSP', 'COSS']) for (const r of db.select(t, { LEDNR: '00', OBJNR: from, WRTTP: '04', VERSN: '000' })) { const f = r.VRGNG !== 'KOAO' && field(db, erkrs, ersch, r.KSTAR); if (f) add(f, sign(f) * sum(Array.from({ length: 16 }, (_, i) => r['WKG' + pad(i + 1, 3)]))); }
  if (column) for (const o of db.select('CE1' + erkrs, { VRGAR: 'C', [column[1]]: s.x[column[0]] })) for (const f of FIELDS) if (o[f] && f !== 'ABSMG') add(f, -o[f]);
  const all = r2(sum(Object.entries(v), ([f, x]) => sign(f) * x)); return Object.keys(v).length && Math.abs(all - value) < 0.05 ? Object.fromEntries(Object.entries(v).map(([f, x], i) => [f, i ? x : r2(x + sign(f) * (value - all))])) : { [rest]: sign(rest) * value };
}
moves.after.push((ctx, d) => {
  const { db } = ctx, erkrs = concern(db, d.kokrs, d.gjahr); if (!erkrs) return; const from = started(ctx); if (from && ctx.date < from) return; const period = { gjahr: d.gjahr, monat: d.monat, budat: d.budat, awtyp: d.awtyp, aworg: d.awkey.slice(10) || d.kokrs, RBELN: d.awkey.slice(0, 10) || d.belnr };
  const items = { C: [], D: [] };
  for (const l of d.lines) {
    if (l.to?.startsWith('EO')) {
      const g = assigned(ctx, erkrs, l.to.slice(6)); if (l.from.startsWith('KS')) { const f = l.field || ctx.error('GA', '838', `No value fields assigned to cost element ${l.kstar}`); items.D.push({ g, v: { [f]: l.value }, SKOST: l.from.slice(6, 16), KSTAR: l.kstar }); continue; }
      const s = sender(db, l.from), t = profile(db, l.from, s.auart); if (t && !+t.ABBOB) ctx.error('KD', '304', `Object type PSG is not a valid receiver in settlement profile ${t.APROF}`); const x = { ...g.x, ...Object.fromEntries(Object.entries(s.x).filter(([k, v]) => v && ['AUFNR', 'PSPNR', 'KAUFN', 'KDPOS'].includes(k))) };
      items.C.push({ g: { ...g, x }, v: l.field ? { [l.field]: r2(KIND[l.field] === 'R' ? -l.value : l.value) } : parts(ctx, erkrs, l.from, t?.ERSCH || 'E1', r2(l.value), s), KSTAR: l.kstar }); continue;
    }
    if (d.vrgng !== 'KOAO' || l.to || !/^O[RP]/.test(l.from)) continue; const s = sender(db, l.from), t = s?.made && profile(db, l.from, s.auart); if (!t?.VARIA) continue; // the variances of a production order go along
    const v = {}, f = 'WKG' + pad(d.monat, 3); for (const r of db.select('COSB', { LEDNR: '00', OBJNR: l.from, GJAHR: d.gjahr, WRTTP: '31' }, { order: '+rowid', fields: ['ABKAT', 'KSTAR', f] })) { const w = field(db, erkrs, t.ERSCH, r.KSTAR, r.ABKAT); if (w && r[f]) v[w] = r2((v[w] || 0) + r[f]); } if (Object.keys(v).length) items.C.push({ g: { ...segment(ctx, { ...s.x }, { erkrs, date: d.budat }) }, v, KSTAR: l.kstar });
  }
  for (const [vrgar, list] of Object.entries(items)) if (list.length) record(ctx, erkrs, { vrgar, ...period }, list);
});

export const tools = { once, mapping, assigned, transfer, quarter, slot, stamp, HEAD, FIELDS, periodOpen, PL };
