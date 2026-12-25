// Packing: handling units of a delivery with their labels (SSCC), packaging materials and packing instructions.
import { pad, r3 } from '../../core/util.js';
import { put, range } from '../kit.js';

// Status of a handling unit (VEKP-STATUS): 0010 packed, 0050 goods issue posted, 0060 deleted
export const HU = { packed: '0010', gone: '0050', deleted: '0060' };
// Because every label is unique (TVSHP-EXIDV_UNIQUE) each unit also keeps its system status, with those that no longer hold (HUSTOBJ, HUSSTAT)
const STAT = { [HU.packed]: 'I0511', [HU.gone]: 'I0522', [HU.deleted]: 'I0523' };
const CRATE = 'KIST', CARTON = 'KART', PALLET = 'PALE';
export const LARGE = 20; // kilograms from which a piece gets its own crate

export function settings(sys) {
  const E = { SPRAS: 'E' }; put(sys, 'TVSHP', { EXIDV_UNIQUE: 'X' }); put(sys, 'TJ03', { OBTYP: 'HU' }); put(sys, 'TJ03T', { ...E, OBTYP: 'HU', TXT: 'Handling unit' });
  for (const [ISTAT, TXT04, TXT30] of [['I0511', 'PHEX', 'Physically exists'], ['I0512', 'WHSE', 'In the warehouse'], ['I0522', 'PSTD', 'Goods issue posted'], ['I0523', 'DLTD', 'Deleted']]) { put(sys, 'TJ02', { ISTAT }); put(sys, 'TJ02T', { ...E, ISTAT, TXT04, TXT30 }); }
  for (const [t, text, velt] of [[CRATE, 'Crate or skid', 'C'], [CARTON, 'Carton', 'C'], [PALLET, 'Pallet', 'C'], ['0005', 'Truck', 'A']]) { put(sys, 'TVTY', { TRATY: t, KAPPL: 'V6', VELTP: velt, WERFD: 'B', SSCC18: { [CRATE]: '0', [CARTON]: '0', [PALLET]: '1' }[t] || '', INT_NKR: '01' }); put(sys, 'TVTYT', { ...E, TRATY: t, VTEXT: text }); }
  for (const [g, text, types] of [['MASC', 'Machines', [CRATE, PALLET]], ['PART', 'Spare parts', [CARTON, PALLET]]]) { put(sys, 'TVEGR', { MAGRV: g }); put(sys, 'TVEGRT', { ...E, MAGRV: g, BEZEI: text }); for (const TRATY of types) put(sys, 'TERVH', { MAGRV: g, TRATY }); }
  range(sys, 'HU_VEKP', '01', '0000000001', '0999999999', { level: sys.rng.fork('area/sales/packing').int(20000, 90000) }); range(sys, 'LE_SSCC', '01', '000000001', '999999999', { level: sys.rng.fork('area/sales/sscc').int(100000, 900000) }); range(sys, 'PACKING', '01', '0000000001', '9999999999'); range(sys, 'RV_SAMMG', '01', '0000000001', '0999999999', { level: 41000 });
}
// Packaging materials with their type, the group on each product, and one packing instruction for each machine: the crate that fits and the machine in it
export function materials(sys, goods, who) {
  const { db } = sys, all = db.query(`SELECT a."MATNR" m,t."MAKTX" t,a."NTGEW" kg,a."MATKL" g FROM "MARA" a JOIN "MAKT" t ON t."MANDT"=a."MANDT" AND t."MATNR"=a."MATNR" AND t."SPRAS"='E' WHERE a."MANDT"='800' AND a."MTART"='VERP' AND a."MATKL" IN ('03001','03002') AND a."MATNR" IN (SELECT "MATNR" FROM "MARC" WHERE "WERKS"='1010') ORDER BY 1`), type = x => x.g === '03001' ? CARTON : /pallet/i.test(x.t) ? PALLET : CRATE;
  for (const x of all) db.update('MARA', { MATNR: x.m }, { VHART: type(x) }); const crates = all.filter(x => type(x) === CRATE).sort((a, b) => a.kg - b.kg || (a.m < b.m ? -1 : 1)), carton = all.filter(x => type(x) === CARTON); if (!crates.length || !carton.length) return;
  const size = t => { const [a, b] = t.match(/\d+/g).map(Number); return a > 200 ? [a / 1000, b / 1000] : [a / 100, b / 100]; }, big = goods.filter(g => g.kind === 'own' || g.configurable), kilo = new Map(db.select('MARA', { MATNR: big.map(g => g.matnr) }, { fields: ['MATNR', 'BRGEW', 'NTGEW'] }).map(x => [x.MATNR, x])), order = [...big].sort((a, b) => kilo.get(a.matnr).BRGEW - kilo.get(b.matnr).BRGEW);
  for (const g of goods) if (g.kind !== 'service') db.update('MARA', { MATNR: g.matnr }, { MAGRV: big.includes(g) ? 'MASC' : 'PART' });
  order.forEach((g, i) => {
    const k = kilo.get(g.matnr), c = crates[Math.min(crates.length - 1, Math.floor(i / order.length * crates.length))], n = number(sys, 'PACKING'), nr = pad(n, 22), [l, w] = size(c.t), head = { PACKNR: nr, HDCOUNT: '00000001', POBJID: `CRATE-${g.matnr.replace(/^0+/, '')}`, PACKTYP: 'P', LENGTH: l, WIDTH: w, HEIGHT: r3(w * 0.9), UNITDIM: 'M', TOTLWEI: k.BRGEW, LOADWEI: k.NTGEW, ALLOWEI: r3(k.BRGEW * 1.5), TAREWEI: r3(k.BRGEW - k.NTGEW), UNITWEI: 'KG', UNITWEI_MAX: 'KG', CRDAT: '20190617', CRNAM: who, POBJST: '01' };
    db.insert('PACKKP', head); db.insert('PACKKPS', { SPRAS: 'E', PACKNR: nr, HDCOUNT: '00000001', CONTENT: `${g.text || 'Machine'} in ${c.t}`.slice(0, 40), CONTENT_UP: `${g.text || 'Machine'} in ${c.t}`.slice(0, 40).toUpperCase() });
    [[c.m, 'P'], [g.matnr, 'I']].forEach(([m, t], j) => db.insert('PACKPO', { PACKITEMID: pad(n * 10 + j, 22), ITCOUNT: '00000001', PACKNR: nr, PACKITEM: pad((j + 1) * 10, 6), PAITEMTYPE: t, MATNR: m, TRGQTY: 1, BASEUNIT: 'EA', UNITQTY: 'EA', MINQTY: 1 }));
  });
}
const number = (sys, object) => { const k = { OBJECT: object, SUBOBJECT: '', NRRANGENR: '01', TOYEAR: '0000' }, n = Number(sys.db.one('NRIV', k).NRLEVEL) + 1; sys.db.update('NRIV', k, { NRLEVEL: pad(n, 20) }); return n; };

// The label: extension digit, our number at GS1, running number and check digit, with two zeros in front (EXIDV has 20 places)
const PREFIX = '8906047';
export function sscc(n) { const d = `3${PREFIX}${pad(n, 9)}`, s = [...d].reduce((a, x, i) => a + +x * (i % 2 ? 1 : 3), 0); return `00${d}${(10 - s % 10) % 10}`; }

// A machine stands in its own crate. Small parts go into cartons of about 20 kg, never more cartons than pieces.
export function boxes(list) {
  const out = [], small = list.filter(l => l.kg < LARGE).map(l => ({ ...l, left: l.q })); for (const l of list) if (l.kg >= LARGE) for (let i = 0; i < Math.ceil(l.q); i++) out.push({ large: true, items: [{ l: l.l, q: Math.min(1, r3(l.q - i)) }] });
  const kg = small.reduce((s, l) => s + l.kg * l.q, 0), pieces = small.reduce((s, l) => s + Math.ceil(l.q), 0), n = small.length ? Math.max(1, Math.min(pieces, Math.ceil(kg / 20))) : 0; let rest = pieces;
  for (let i = 0; i < n; i++) { const items = []; let room = kg / n; for (const l of small) while (l.left > 0 && (i === n - 1 || !items.length || room >= l.kg / 2)) { const others = n - 1 - i, k = i === n - 1 ? l.left : Math.min(l.left, Math.max(1, Math.floor(room / l.kg + 0.5)), Math.max(1, rest - others)); if (i < n - 1 && items.length && rest - k < others) break; l.left = r3(l.left - k); rest -= Math.ceil(k); room -= k * l.kg; const same = items.find(x => x.l === l.l); if (same) same.q = r3(same.q + k); else items.push({ l: l.l, q: k }); if (rest <= others) break; } out.push({ items }); }
  return out;
}
/* Packs a delivery. h: LIKP, items: LIPS rows as picked. The weights come from the items, so all units together weigh what the delivery weighs. */
export function pack(ctx, h, items) {
  const { db } = ctx; if (db.count('VEKP', { VPOBJKEY: h.VBELN, STATUS: HU.packed })) return; const wood = db.query(`SELECT i."MATNR" m, c."MATNR" c, k."PACKNR" nr, k."LENGTH" l, k."WIDTH" w, k."HEIGHT" h FROM "PACKPO" i JOIN "PACKPO" c ON c."MANDT"=i."MANDT" AND c."PACKNR"=i."PACKNR" AND c."PAITEMTYPE"='P' JOIN "PACKKP" k ON k."MANDT"=i."MANDT" AND k."PACKNR"=i."PACKNR" WHERE i."MANDT"='800' AND i."PAITEMTYPE"='I' AND i."MATNR" IN (${items.map(() => '?').join()})`, ...items.map(l => l.MATNR)), carton = cartonOf(db);
  const list = boxes(items.map(l => ({ l, q: l.LFIMG, kg: l.BRGEW / l.LFIMG }))), left = new Map(items.map(l => [l.POSNR, { q: l.LFIMG, net: l.NTGEW, gross: l.BRGEW }]));
  list.forEach((b, i) => {
    const first = b.items[0].l, w = b.large && wood.find(x => x.m === first.MATNR), venum = ctx.number('HU_VEKP', '01'), label = sscc(ctx.number('LE_SSCC', '01', { len: 9 })); let net = 0, gross = 0;
    const rows = b.items.map(({ l, q }, j) => { const t = left.get(l.POSNR), last = r3(t.q - q) <= 0, n = last ? t.net : r3(l.NTGEW / l.LFIMG * q), g = last ? t.gross : r3(l.BRGEW / l.LFIMG * q); t.q = r3(t.q - q); t.net = r3(t.net - n); t.gross = r3(t.gross - g); net += n; gross += g; return { VENUM: venum, VEPOS: pad(j + 1, 6), VELIN: '1', VBELN: h.VBELN, POSNR: l.POSNR, VBTYP: h.VBTYP, VEMNG: q, VEMEH: l.VRKME, ALTME: l.MEINS, MATNR: l.MATNR, WERKS: l.WERKS, LGORT: l.LGORT, CUOBJ: l.CUOBJ, SERAIL: l.SERAIL, ...(l.SOBKZ === 'E' && { SOBKZ: 'E', SONUM: l.VGBEL + l.VGPOS }), PSTYV: l.PSTYV }; });
    const [l, wd, ht] = w ? [w.l, w.w, w.h] : [0.5, 0.4, 0.35];
    db.insert('VEKP', { VENUM: venum, EXIDV: label, EXIDA: 'C', VSTEL: h.VSTEL, BRGEW: r3(gross), NTGEW: r3(net), MAGEW: r3(gross * 1.5), TARAG: r3(gross - net), GEWEI: 'KG', GEWEI_MAX: 'KG', BTVOL: r3(l * wd * ht), VOLEH: 'M3', ANZGL: 1, ERNAM: ctx.user, ERDAT: ctx.date, ERUHR: ctx.time, VHILM: w?.c || (b.large ? '' : carton), VHART: b.large ? CRATE : CARTON, MAGRV: b.large ? 'MASC' : 'PART', LAENG: l, BREIT: wd, HOEHE: ht, MEABM: 'M', INHALT: (b.items.length > 1 ? `${b.items.length} parts` : first.ARKTX || '').slice(0, 40), WERKS: first.WERKS, VKORG: h.VKORG, LGORT: first.LGORT, EXIDV2: `${i + 1}/${list.length}`, VPOBJ: '01', VPOBJKEY: h.VBELN, HANDLE: `HU${pad(venum, 20)}`, PACKVORSCHR: w?.nr, STATUS: HU.packed, SAPRL: '700' });
    for (const x of rows) db.insert('VEPO', x); born(ctx, venum); note(ctx, `HU${pad(venum, 20)}`, '01', h.VBELN);
  });
  db.update('LIKP', { VBELN: h.VBELN }, { ANZPK: list.length });
}
const cartons = new WeakMap(), cartonOf = db => { if (!cartons.has(db)) cartons.set(db, db.select('MARA', { MTART: 'VERP', VHART: CARTON }, { order: 'MATNR', limit: 1 })[0]?.MATNR || ''); return cartons.get(db); };
// The history of a unit (VEVW): every document that packed, moved or loaded it, 1 on the way out, 2 on the way back
function note(ctx, handle, object, key, way) { if (!ctx.db.count('VEVW', { HANDLE: handle, OBJECT: object, OBJKEY: key })) ctx.db.insert('VEVW', { HANDLE: handle, OBJECT: object, OBJKEY: key, TSTAMP: Number(ctx.date + ctx.time), ...(way && { DIRECTION: way }) }); }
function born(ctx, venum) { const OBJNR = `HU${pad(venum, 20)}`; ctx.db.insert('HUSTOBJ', { OBJNR, OBTYP: 'HU' }); ctx.db.insert('HUSSTAT', { OBJNR, STAT: STAT[HU.packed], CHGNR: '001' }); }
function turn(ctx, handle, status) {
  const { db } = ctx, l = db.select('HUSSTAT', { OBJNR: handle }), set = (s, INACT) => { const x = l.find(y => y.STAT === s); if (!x) { if (!INACT) db.insert('HUSSTAT', { OBJNR: handle, STAT: s, CHGNR: '001' }); } else if (x.INACT !== INACT) db.update('HUSSTAT', { OBJNR: handle, STAT: s }, { INACT, CHGNR: pad(+x.CHGNR + 1, 3) }); };
  for (const x of l) if (x.STAT !== STAT[status]) set(x.STAT, 'X'); set(STAT[status], '');
}
// The lorry takes them: the shipment stands in the history of every unit
export function load(ctx, vbeln, tknum) { for (const x of ctx.db.select('VEKP', { VPOBJKEY: vbeln }, { fields: ['HANDLE', 'STATUS'] })) if (x.STATUS !== HU.deleted) note(ctx, x.HANDLE, '04', tknum, '1'); }
/* HU02: { venum, vhilm (another packaging material) }: takes everything out of a unit and packs it into a new one with a new label, because the box broke or was too small. The old one is deleted, its history stays. */
export function HU02(ctx, p) {
  const { db } = ctx, x = db.select('VEKP', { VENUM: p.venum }, { limit: 1 })[0] || ctx.error('HUDIALOG', '138', `Handling unit ${p.venum} has status ${HU.deleted}`); if (x.STATUS !== HU.packed) ctx.error('HUDIALOG', '138', `Handling unit ${p.venum} has status ${x.STATUS}`);
  const venum = ctx.number('HU_VEKP', '01'), HANDLE = `HU${pad(venum, 20)}`, label = sscc(ctx.number('LE_SSCC', '01', { len: 9 })), by = { ERNAM: ctx.user, ERDAT: ctx.date, ERUHR: ctx.time, AENAM: '', AEDAT: '', AEZET: '' };
  db.insert('VEKP', { ...x, VENUM: venum, EXIDV: label, HANDLE, ...by, ...(p.vhilm && { VHILM: p.vhilm }) }); for (const i of db.select('VEPO', { VENUM: p.venum })) db.insert('VEPO', { ...i, VENUM: venum }); db.delete('VEPO', { VENUM: p.venum }); born(ctx, venum); note(ctx, HANDLE, '01', x.VPOBJKEY);
  db.update('VEKP', { VENUM: p.venum }, { STATUS: HU.deleted, AENAM: ctx.user, AEDAT: ctx.date, AEZET: ctx.time }); turn(ctx, x.HANDLE, HU.deleted); return { venum, exidv: label };
}
// The units follow their delivery: they leave with it (doc: the goods issue), come back when that is cancelled, and are unpacked when the delivery is deleted
export function follow(ctx, vbeln, status, doc) {
  const { db } = ctx, l = db.select('VEKP', { VPOBJKEY: vbeln }, { fields: ['VENUM', 'HANDLE', 'STATUS'] }).filter(x => x.STATUS !== HU.deleted); if (!l.length) return;
  db.update('VEKP', { VENUM: l.map(x => x.VENUM) }, { STATUS: status, AENAM: ctx.user, AEDAT: ctx.date, AEZET: ctx.time }); if (status === HU.deleted) db.delete('VEPO', { VENUM: l.map(x => x.VENUM) });
  for (const x of l) { turn(ctx, x.HANDLE, status); if (doc) note(ctx, x.HANDLE, status === HU.gone ? 'WA' : 'MS', doc.mblnr + doc.mjahr, status === HU.gone ? '1' : '2'); }
}
// A collective run leaves a group with everything it made
export function group(ctx, vstel, made) {
  const { db } = ctx; if (!made.length) return; const sammg = ctx.number('RV_SAMMG', '01'), kg = made.reduce((s, x) => s + db.select('LIKP', { VBELN: x.vbeln }, { fields: ['BTGEW'] })[0].BTGEW, 0);
  db.insert('VBSK', { SAMMG: sammg, SMART: 'L', ERNAM: ctx.user, ERDAT: ctx.date, UZEIT: ctx.time, VBNUM: made.length, ERNUM: 0, BRGEW: r3(kg), GEWEI: 'KG', VSTEL: vstel, BATCH: ctx.user === 'BATCHUSER' ? 'X' : '' }); for (const x of made) db.insert('VBSS', { SAMMG: sammg, VBELN: x.vbeln });
}
