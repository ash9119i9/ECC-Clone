// The BAPIs that integration tools read with. Each one reads the tables and answers in SAP's structures (interfaces.js); bapi-maps.js says which table field goes where.
// Keys are internal: vendor 0000100001, not 100001. Amounts in DEC fields are external (2 decimals of the database, moved for JPY or KWD), amounts in CURR fields stay as stored.
// The texts and numbers of the messages are SAP's. Which message a BAPI chooses is from memory where README.md says so.
import { tables } from '../core/dictionary.js';
import { MAPS } from './bapi-maps.js';
import { struct, FUNCTIONS, raise, inRange, value } from './interfaces.js';
import { unpack } from './clusters.js';
import { grants } from './auth.js';

export const TEXT = {
  '01 124': 'User & does not exist', '01 512': 'You are not authorized to display users in group &', '06 019': 'Document & does not exist', '06 051': 'Purchase requisition & does not exist (please check your input)',
  '06 158': 'No documents found for this selection', '06 199': 'Missing authorization: & & & &', '06 238': 'Not all items selected due to missing authorization', 'AA 072': 'No authorization for company code &', 'AA 133': 'Asset &1 does not exist in company code &2',
  'BAPI1022 009': 'No data requested', 'BAPI1022 010': 'No records were selected', 'CO 042': 'You have no authorization in plant & for order type &', 'CO 062': 'Order & not found', 'F2 081': 'G/L account & does not exist in company code &',
  'F2 153': 'Customer & has not been created', 'F2 154': 'Customer &1 has not been created for company code &2', 'F2 163': 'Vendor & has not been created', 'F2 164': 'Vendor &1 has not been created for company code &2', 'F2 219': 'Company code & is not defined',
  'F2 307': 'No authorization for displaying accounts in company code &', 'F2 322': 'No authorization for displaying customer &', 'F2 327': 'No authorization for displaying vendor &', 'IE 063': 'Equipment & does not exist', 'IW 161': 'Order & does not exist',
  'IW 162': 'No authorization in plant &1 for order type &2', 'KO 104': 'Order & does not exist', 'KO 142': 'You are not authorized for order type &', 'KS 112': 'Cost centers not selected due to incomplete authorization', 'KS 114': 'Cost center & & does not exist at & .',
  'KS 121': 'No authorization for any of the cost centers selected', 'M3 305': 'The material & does not exist or is not activated', 'M3 316': 'No materials selected', 'M3 351': 'Material & not maintained in plant &', 'M3 354': 'Valuation & & not maintained for material &',
  'M3 408': 'Valuation area & for material & not maintained', 'M3 849': 'No authorization for material &', 'M3 854': 'No authorization to display data for plant &', 'M7 062': 'Document & does not exist in calendar year &', 'M7 083': 'No entry found/selected for search criteria',
  'M7 120': 'You have no authorization for this transaction in plant &', 'M7 124': 'Selection is incomplete due to missing authorization', 'M8 184': 'Invoice document & & does not exist', 'M8 333': 'No suitable invoice documents selected', 'M8 381': 'List incomplete, as you have no authorization',
  'V1 514': 'No authorization for displaying sales documents in &1 &2 &3', 'V4 213': 'No data found', 'VF 041': 'Billing document & does not exist',
};
// The four return structures hold the same message under different names: BAPIRETURN has CODE, the first two letters of the class and the number.
export function message(type, key, ...v) {
  const [ID, NUMBER] = key.split(' '); let i = 0;
  return { TYPE: type, ID, NUMBER, CODE: ID.slice(0, 2) + NUMBER, MESSAGE: TEXT[key].replace(/&(\d?)/g, (_, n) => v[n ? n - 1 : i++] ?? '').replace(/ +/g, ' ').trim(), ...Object.fromEntries(v.map((x, n) => [`MESSAGE_V${n + 1}`, x])) };
}
const err = (...a) => message('E', ...a), warn = (...a) => message('W', ...a);

const MOST = 200000; // rows in one answer. A real work process has no memory for more either.
const q = n => `"${n}"`, sum = (l, f) => Math.round(l.reduce((s, r) => s + f(r), 0) * 1000) / 1000;
const group = (l, k) => { const m = new Map(); for (const r of l) { const x = k(r); m.has(x) ? m.get(x).push(r) : m.set(x, [r]); } return m; };
const memo = f => { const m = new Map(); return (...k) => { const id = k.join('|'); if (!m.has(id)) m.set(id, f(...k)); return m.get(id); }; };

// How each field of a structure is filled, worked out once.
const isoOf = f => f.type === 'CUKY' ? 'currency' : f.type === 'UNIT' ? 'unit' : f.type === 'LANG' ? 'language' : /^LAND1|COUNTRY/.test(f.domain) || /COUNTRY|CTRY/.test(f.name) ? 'country' : null;
const plan = memo((name, from) => {
  const s = struct(name), [ts, text] = MAPS[from], first = ts.split(' ')[0], out = [];
  for (const p of text.trim().split(/\s+/)) {
    let [a, b = a] = p.split('='), at; const f = s.byName[a]; if (!f) continue; if (b[0] === '~') { out.push({ a, iso: b.slice(1), kind: isoOf(s.byName[b.slice(1)]) }); continue; }
    const wbs = b[0] === '^'; [b, at] = b.replace('^', '').split('@'); const [t, c] = b.includes('-') ? b.split('-') : [first, b], src = tables[t].byName[c]; out.push({ a, t, c, wbs, at, amount: src.type === 'CURR' && f.type === 'DEC' });
  }
  for (const f of s.fields) { const base = s.byName[/^(.+?)_?ISO$/.exec(f.name)?.[1] ?? '']; if (base && isoOf(base) && !out.some(x => x.a === f.name)) out.push({ a: f.name, iso: base.name, kind: isoOf(base) }); }
  return { first, list: out };
});

export function bapis({ db, exists, rights = {}, user, today, mandt }) {
  const rows = (t, w, o) => exists.has(t) ? db.select(t, w, o) : [], one = (t, w) => exists.has(t) ? db.one(t, w) : undefined;
  const may = grants(rights);
  const lack = (...l) => l.find(([o, f]) => !may(o, f)), denied = ([o, f]) => err('06 199', o, ...Object.values(f));

  const decimals = memo(c => one('TCURX', { CURRKEY: c })?.CURRDEC ?? 2), money = (v, c) => v ? +(v * 10 ** (2 - decimals(c ?? ''))).toFixed(4) : 0;
  const ISO = { currency: memo(c => one('TCURC', { WAERS: c })?.ISOCD ?? ''), unit: memo(c => one('T006', { MSEHI: c })?.ISOCODE ?? ''), language: memo(c => one('T002', { SPRAS: c })?.LAISO ?? ''), country: memo(c => one('T005', { LAND1: c })?.INTCA ?? '') };
  const wbs = memo(p => +p ? one('PRPS', { PSPNR: p })?.POSID ?? '' : ''), home = memo(b => one('T001', { BUKRS: b })?.WAERS ?? ''), material = memo((m, l = 'E') => m ? one('MAKT', { MATNR: m, SPRAS: l })?.MAKTX ?? '' : '');
  // r: { TABLE: row }. cur: the currency of the amounts when the row has none of its own.
  function fill(name, r, { cur, bukrs, map = name, ...more } = {}) {
    const p = plan(name, map), out = {}, base = r[p.first] ?? {}, own = cur ?? base.WAERS ?? base.WAERK;
    for (const x of p.list) {
      if (x.iso) { out[x.a] = out[x.iso] ? ISO[x.kind](out[x.iso]) : ''; continue; }
      const row = r[x.t]; if (!row) continue; const v = row[x.c]; out[x.a] = x.wbs ? wbs(v) : x.amount ? money(v, x.at === 'H' ? home(bukrs ?? row.BUKRS) : x.at ? row[x.at] : own) : v;
    }
    return Object.assign(out, more);
  }
  const unit = x => ISO.unit(x), currency = x => ({ CURRENCY: x, CURRENCY_ISO: x ? ISO.currency(x) : '' });

  // Free selections. conds: [[column, values], ...] with a value, or a selection table that inRange() has turned into SQL.
  function select(from, alias, conds, { fields = '*', order = '' } = {}) {
    const w = [`${alias}.${q(tables[from.split(' ')[0]].fields[0].name)}=?`], args = [mandt];
    for (const c of conds) if (c?.sql) { w.push(c.sql); args.push(...c.args); }
    const l = db.query(`SELECT ${fields === '*' ? `${alias}.*` : fields} FROM ${from} WHERE ${w.join(' AND ')}${order && ` ORDER BY ${order}`} LIMIT ${MOST + 1}`, ...args);
    if (l.length > MOST) raise('SYSTEM_FAILURE', `No more storage space available for extending an internal table. (TSV_TNEW_PAGE_ALLOC_FAILED, ${from.split(' ')[0]})`); return l;
  }
  const eq = (col, v) => v ? { sql: `${col}=?`, args: [v] } : null, like = (col, v) => v ? { sql: `${col} LIKE ?`, args: [v.replaceAll('%', '\\%').replaceAll('*', '%').replaceAll('+', '_')] } : null;
  const span = (col, a, b) => a && b ? { sql: `${col} BETWEEN ? AND ?`, args: [a, b] } : eq(col, a || b);
  const range = (t, f, list = [], alias = 'x', o) => list.length ? inRange(`${alias}.${q(f)}`, list, tables[t].byName[f], o) : null;

  const texts = (object, name) => rows('STXH', { TDOBJECT: object, TDNAME: name }).map(h => ({ h, lines: unpack(rows('STXL', { RELID: 'TX', TDOBJECT: object, TDNAME: name, TDID: h.TDID, TDSPRAS: h.TDSPRAS }, { order: 'SRTF2' }).map(x => x.CLUSTD)) }));
  const textRows = (object, name, k) => texts(object, name).flatMap(t => t.lines.map(([TEXT_FORM, l]) => ({ ...k, TEXT_ID: t.h.TDID, TEXT_FORM, TEXT_LINE: l })));
  const statuses = objnr => objnr ? rows('JEST', { OBJNR: objnr, INACT: '' }, { order: 'STAT' }) : [], sys = memo((s, l = 'E') => one('TJ02T', { ISTAT: s, SPRAS: l }));
  const statusLine = objnr => statuses(objnr).filter(s => s.STAT[0] === 'I').map(s => sys(s.STAT)?.TXT04 ?? '').filter(Boolean).join(' ').slice(0, 40);
  const centre = memo((id, werks = '') => +id ? { c: one('CRHD', { OBJTY: 'A', OBJID: id }), t: one('CRTX', { OBJTY: 'A', OBJID: id, SPRAS: 'E' })?.KTEXT ?? '' } : {});
  // Services: the item points to an outline line, and that one to the package with the lines.
  function services(packno, seen = new Set()) { if (!+packno || seen.has(packno)) return []; seen.add(packno); return rows('ESLL', { PACKNO: packno }, { order: 'EXTROW, INTROW' }).flatMap(l => [l, ...services(l.SUB_PACKNO, seen)]); }

  // Purchasing
  const poRight = h => lack(['M_BEST_BSA', { BSART: h.BSART }], ['M_BEST_EKG', { EKGRP: h.EKGRP }], ['M_BEST_EKO', { EKORG: h.EKORG }]), userDate = d => +d ? `${d.slice(6)}.${d.slice(4, 6)}.${d.slice(0, 4)}` : '';
  function poDetail(p) {
    const k = { EBELN: p.PURCHASEORDER }, h = one('EKKO', k); if (!h) return { R: [err('06 019', p.PURCHASEORDER)] };
    const no = poRight(h); if (no) return { R: [denied(no)] };
    const cur = h.WAERS, all = rows('EKPO', k, { order: 'EBELP' }), items = all.filter(i => may('M_BEST_WRK', { WERKS: i.WERKS })), ok = new Set(items.map(i => i.EBELP)), of = t => rows(t, k, { order: 'EBELP' }).filter(r => ok.has(r.EBELP));
    const signed = (l, f) => sum(l, r => (r.SHKZG === 'H' ? -1 : 1) * r[f]), hist = of('EKBE'), konv = h.KNUMV ? rows('KONV', { KNUMV: h.KNUMV }, { order: 'KPOSN, STUNR, ZAEHK' }) : [];
    // A percentage is stored per mille and shown as a percentage.
    const cond = (name, l) => l.map(c => fill(name, { KONV: c }, { cur, map: 'BAPIMEPOCOND', COND_VALUE: c.KRECH === 'A' ? c.KBETR / 10 : money(c.KBETR, c.WAERS) }));
    const totals = [...group(hist, r => r.EBELP + r.ZEKKN)].map(([, l]) => {
      const g = l.filter(r => r.VGABE === '1'), i = l.filter(r => r.VGABE === '2'), b = l.filter(r => r.VGABE === '6'), loc = (x, f) => money(signed(x, f), l[0].HSWAE), doc = (x, f) => money(signed(x, f), cur), i2 = [...i, ...l.filter(r => r.VGABE === '3')];
      return { PO_ITEM: l[0].EBELP, SERIAL_NO: l[0].ZEKKN, WITHDR_QTY: -signed(b, 'MENGE'), BLOCKED_QY: signed(g, 'WESBS'), BL_QTY: signed(g, 'BPWES'), DELIV_QTY: signed(g, 'MENGE'), PO_PR_QNT: signed(g, 'BPMNG'), VAL_GR_LOC: loc(g, 'DMBTR'), VAL_GR_FOR: doc(g, 'WRBTR'),
        IV_QTY: signed(i, 'MENGE'), IV_QTY_PO: signed(i, 'BPMNG'), VAL_IV_LOC: loc(i2, 'DMBTR'), VAL_IV_FOR: doc(i2, 'WRBTR'), CL_VAL_LOC: loc(i, 'AREWR'), CL_VAL_FOR: doc(i, 'AREWW'), DOP_VL_LOC: loc(l.filter(r => r.VGABE === '4'), 'DMBTR'), IVVAL_LOC: loc(i2, 'REEWR'), IVVAL_FOR: doc(i2, 'REFWR'), ...currency(cur) };
    });
    const list = (on, f) => on ? f() : [], address = i => i.ADRN2 || i.ADRNR || one('T001W', { WERKS: i.WERKS })?.ADRNR;
    return { E: { POHEADER: fill('BAPIMEPOHEADER', { EKKO: h }) }, T: {
      POITEM: items.map(i => fill('BAPIMEPOITEM', { EKPO: i }, { cur })), POSCHEDULE: of('EKET').map(s => fill('BAPIMEPOSCHEDULE', { EKET: s }, { DELIVERY_DATE: userDate(s.EINDT) })),
      POACCOUNT: list(p.ACCOUNT_ASSIGNMENT, () => of('EKKN').map(a => fill('BAPIMEPOACCOUNT', { EKKN: a }, { cur }))), POCONDHEADER: cond('BAPIMEPOCONDHEADER', konv.filter(c => !+c.KPOSN)), POCOND: cond('BAPIMEPOCOND', konv.filter(c => +c.KPOSN && ok.has(c.KPOSN.slice(1)))),
      POADDRDELIVERY: list(p.DELIVERY_ADDRESS, () => items.flatMap(i => { const a = address(i), r = a && rows('ADRC', { ADDRNUMBER: a })[0]; return r ? [fill('BAPIMEPOADDRDELIVERY', { ADRC: r }, { PO_ITEM: i.EBELP })] : []; })),
      POSERVICES: list(p.SERVICES, () => items.flatMap(i => services(i.PACKNO)).map(l => fill('BAPIESLLC', { ESLL: l }, { cur }))), POLIMITS: list(p.SERVICES, () => items.flatMap(i => +i.PACKNO ? rows('ESUH', { PACKNO: i.PACKNO }) : []).map(l => fill('BAPIESUHC', { ESUH: l }))),
      POTEXTHEADER: list(p.HEADER_TEXT, () => textRows('EKKO', h.EBELN, { PO_NUMBER: h.EBELN })), POTEXTITEM: list(p.ITEM_TEXT, () => items.flatMap(i => textRows('EKPO', h.EBELN + i.EBELP, { PO_NUMBER: h.EBELN, PO_ITEM: i.EBELP }))),
      POHISTORY: hist.map(r => fill('BAPIEKBE', { EKBE: r })), POHISTORY_TOTALS: totals, POCONFIRMATION: of('EKES').map(r => fill('BAPIEKES', { EKES: r })) }, R: items.length < all.length ? [warn('06 238')] : [] };
  }
  function poItems(p) {
    const w = [eq('x.EBELN', p.PURCHASEORDER), eq('h.BSART', p.DOC_TYPE), eq('h.BEDAT', p.DOC_DATE), eq('h.EKGRP', p.PUR_GROUP), eq('h.EKORG', p.PURCH_ORG), eq('h.LIFNR', p.VENDOR), eq('h.RESWK', p.SUPPL_PLANT), eq('h.ERNAM', p.CREATED_BY), eq('x.MATNR', p.MATERIAL), eq('x.EMATN', p.PUR_MAT), eq('x.MATKL', p.MAT_GRP),
      eq('x.PSTYP', p.ITEM_CAT), eq('x.KNTTP', p.ACCTASSCAT), eq('x.WERKS', p.PLANT), eq('x.BEDNR', p.TRACKINGNO), like('x.TXZ01', p.SHORT_TEXT), eq('x.AFNAM', p.PREQ_NAME), p.DELETED_ITEMS ? null : { sql: "x.LOEKZ=''", args: [] }, { sql: "h.BSTYP='F'", args: [] }];
    let l = select('EKPO x JOIN EKKO h ON h.MANDT=x.MANDT AND h.EBELN=x.EBELN', 'x', w, { order: 'x.EBELN, x.EBELP' }); const heads = memo(n => one('EKKO', { EBELN: n })), n = l.length;
    l = l.filter(i => !poRight(heads(i.EBELN)) && may('M_BEST_WRK', { WERKS: i.WERKS })); const left = l.length < n;
    if (p.ITEMS_OPEN_FOR_RECEIPT) l = l.filter(i => i.WEPOS === 'X' && i.ELIKZ !== 'X' && sum(rows('EKET', { EBELN: i.EBELN, EBELP: i.EBELP }), s => s.MENGE - s.WEMNG) > 0);
    return { T: { PO_ITEMS: l.map(i => fill('BAPIEKPOC', { EKPO: i }, { cur: heads(i.EBELN).WAERS })), PO_HEADERS: p.WITH_PO_HEADERS ? [...new Set(l.map(i => i.EBELN))].map(e => fill('BAPIEKKOL', { EKKO: heads(e), LFA1: one('LFA1', { LIFNR: heads(e).LIFNR }) })) : [] }, R: left ? [l.length ? warn('06 238') : err('06 238')] : l.length ? [] : [err('06 158')] };
  }
  function requisition(p) {
    const all = rows('EBAN', { BANFN: p.NUMBER }, { order: 'BNFPO' }); if (!all.length) return { R: [err('06 051', p.NUMBER)] };
    const l = all.filter(i => !lack(['M_BANF_BSA', { BSART: i.BSART }], ['M_BANF_EKG', { EKGRP: i.EKGRP }], ['M_BANF_WRK', { WERKS: i.WERKS }])), ok = new Set(l.map(i => i.BNFPO)), srv = p.SERVICES ? l.flatMap(i => services(i.PACKNO).map(s => [i, s])) : [];
    return { T: { REQUISITION_ITEMS: l.map(i => fill('BAPIEBAN', { EBAN: i })), REQUISITION_ACCOUNT_ASSIGNMENT: p.ACCOUNT_ASSIGNMENT ? rows('EBKN', { BANFN: p.NUMBER }, { order: 'BNFPO, ZEBKN' }).filter(a => ok.has(a.BNFPO)).map(a => fill('BAPIEBKN', { EBKN: a })) : [],
      REQUISITION_TEXT: p.ITEM_TEXTS ? l.flatMap(i => textRows('EBAN', i.BANFN + i.BNFPO, { PREQ_NO: i.BANFN, PREQ_ITEM: i.BNFPO })) : [], REQUISITION_SERVICES: srv.map(([i, s]) => fill('BAPIESLL', { ESLL: s }, { cur: i.WAERS })),
      REQUISITION_LIMITS: p.SERVICES ? l.flatMap(i => +i.PACKNO ? rows('ESUH', { PACKNO: i.PACKNO }) : []).map(s => fill('BAPIESUH', { ESUH: s })) : [] }, R: l.length < all.length ? [l.length ? warn('06 238') : err('06 238')] : [] };
  }

  // Material
  const mara = m => one('MARA', { MATNR: m });
  function materialDetail(p) {
    const m = p.MATERIAL, r = mara(m); if (!r) return { E: { RETURN: err('M3 305', m) } }; if (!may('M_MATE_MAR', { BEGRU: r.BEGRU })) return { E: { RETURN: err('M3 849', m) } };
    const E = { MATERIAL_GENERAL_DATA: fill('BAPIMATDOA', { MARA: r, MAKT: one('MAKT', { MATNR: m, SPRAS: 'E' }) }) }, w = p.PLANT, b = p.VALUATIONAREA;
    if (w) { if (!may('M_MATE_WRK', { WERKS: w })) return { E: { ...E, RETURN: err('M3 854', w) } }; const c = one('MARC', { MATNR: m, WERKS: w }); if (!c) return { E: { ...E, RETURN: err('M3 351', m, w) } }; E.MATERIALPLANTDATA = fill('BAPIMATDOC', { MARC: c }); }
    if (b) { const v = one('MBEW', { MATNR: m, BWKEY: b, BWTAR: p.VALUATIONTYPE }); if (!v) return { E: { ...E, RETURN: p.VALUATIONTYPE ? err('M3 354', b, p.VALUATIONTYPE, m) : err('M3 408', b, m) } }; const c = home(one('T001K', { BWKEY: b })?.BUKRS ?? ''); E.MATERIALVALUATIONDATA = fill('BAPIMATDOBEW', { MBEW: v }, { cur: c, ...currency(c) }); }
    return { E };
  }
  function materialList(p) {
    const sub = (t, ...c) => { const l = c.filter(Boolean); return l.length ? { sql: `EXISTS (SELECT 1 FROM ${t} y WHERE y.MANDT=x.MANDT AND y.MATNR=x.MATNR AND ${l.map(x => x.sql).join(' AND ')})`, args: l.flatMap(x => x.args) } : null; }, r = (t, f, l, n) => range(t, f, l, 'y', { low: `${n}_LOW`, high: `${n}_HIGH` });
    const l = select('MARA x', 'x', [range('MARA', 'MATNR', p.MATNRSELECTION, 'x', { low: 'MATNR_LOW', high: 'MATNR_HIGH' }), sub('MAKT', p.MATERIALSHORTDESCSEL.length && { sql: "y.SPRAS='E'", args: [] }, r('MAKT', 'MAKTX', p.MATERIALSHORTDESCSEL, 'DESCR')), sub('MARC', r('MARC', 'WERKS', p.PLANTSELECTION, 'PLANT')),
      sub('MARD', r('MARD', 'LGORT', p.STORAGELOCATIONSELECT, 'STLOC'), r('MARD', 'WERKS', p.STORAGELOCATIONSELECT.length ? p.PLANTSELECTION : [], 'PLANT')), sub('MVKE', r('MVKE', 'VKORG', p.SALESORGANISATIONSELECTION, 'SALESORG'), r('MVKE', 'VTWEG', p.DISTRIBUTIONCHANNELSELECTION, 'DISTR_CHAN')),
      ...p.MANUFACTURERPARTNUMB.map(n => ({ sql: '(x.MFRPN=?)', args: [n.MANU_MAT ?? ''] }))], { fields: 'x.MATNR, x.BEGRU', order: 'x.MATNR' }).filter(m => may('M_MATE_MAR', { BEGRU: m.BEGRU }));
    return { T: { MATNRLIST: (p.MAXROWS ? l.slice(0, p.MAXROWS) : l).map(m => ({ MATERIAL: m.MATNR, MATL_DESC: material(m.MATNR) })) }, R: l.length ? [] : [err('M3 316')] };
  }
  // Simple on purpose: free stock less the open requirements of sales and orders up to the date. A real check follows the checking group and rule (OPJJ, OVZ9), replenishment time and planned receipts.
  function available(p) {
    const m = p.MATERIAL, w = p.PLANT, r = mara(m); if (!r) return { E: { RETURN: err('M3 305', m) } }; if (!may('M_MATE_WRK', { WERKS: w })) return { E: { RETURN: err('M3 854', w) } }; const c = one('MARC', { MATNR: m, WERKS: w }); if (!c) return { E: { RETURN: err('M3 351', m, w) } };
    const u = p.UNIT, conv = u === r.MEINS ? 1 : (x => x && x.UMREN / x.UMREZ)(one('MARM', { MATNR: m, MEINH: u })); if (!conv) return { E: { RETURN: err('M3 305', m) } };
    const loc = p.STGE_LOC, need = d => { const at = { MATNR: m, WERKS: w, ...(loc && { LGORT: loc }) }, till = x => !d || x <= d; return sum(rows('VBBE', at), x => till(x.MBDAT) ? x.OMENG : 0) + sum(rows('RESB', { ...at, XLOEK: '', KZEAR: '', SHKZG: 'H' }), x => till(x.BDTER) ? Math.max(0, x.BDMNG - x.ENMNG) : 0); };
    const stock = sum(rows('MARD', { MATNR: m, WERKS: w, ...(loc && { LGORT: loc }) }), x => x.LABST), free = d => Math.max(0, +((stock - need(d)) * conv).toFixed(3)), check = c.MTVFP && c.MTVFP !== 'KP', plant = check ? free('') : +(stock * conv).toFixed(3);
    const ask = p.WMDVSX.length ? p.WMDVSX.map(x => [x.REQ_DATE || today, x.REQ_QTY ?? 0]) : [[today, 0]]; let used = 0;
    const got = ask.map(([d, n], i) => { const f = check ? Math.max(0, free(d) - used) : n || plant, com = n ? Math.min(n, f) : f; used += n ? com : 0; return { BDCNT: i + 1, REQ_DATE: d, REQ_QTY: n, COM_DATE: d, COM_QTY: com }; });
    return { E: { AV_QTY_PLT: plant, DIALOGFLAG: !check ? 'N' : got.some(x => x.REQ_QTY > x.COM_QTY) ? 'X' : '', ENDLEADTIME: '' }, T: { WMDVEX: got, WMDVSX: p.WMDVSX } };
  }

  // Goods movements
  const item = r => fill('BAPI2017_GM_ITEM_SHOW', { MSEG: r }), segRight = r => may('M_MSEG_BWA', { BWART: r.BWART }) && may('M_MSEG_WWA', { WERKS: r.WERKS });
  function movement(p) {
    const k = { MBLNR: p.MATERIALDOCUMENT, MJAHR: p.MATDOCUMENTYEAR }, h = one('MKPF', k); if (!h) return { R: [err('M7 062', k.MBLNR, k.MJAHR)] };
    const all = rows('MSEG', k, { order: 'ZEILE' }), l = all.filter(segRight); return l.length || !all.length ? { E: { GOODSMVT_HEADER: fill('BAPI2017_GM_HEAD_02', { MKPF: h }) }, T: { GOODSMVT_ITEMS: l.map(item) }, R: l.length < all.length ? [warn('M7 124')] : [] } : { R: [err('M7 120', all[0].WERKS)] };
  }
  function movements(p) {
    const s = (f, l) => range('MSEG', f, l), h = (f, l) => range('MKPF', f, l, 'h');
    const all = select('MSEG x JOIN MKPF h ON h.MANDT=x.MANDT AND h.MBLNR=x.MBLNR AND h.MJAHR=x.MJAHR', 'x', [s('MATNR', p.MATERIAL_RA), s('WERKS', p.PLANT_RA), s('LGORT', p.STGE_LOC_RA), s('CHARG', p.BATCH_RA), s('BWART', p.MOVE_TYPE_RA), s('SOBKZ', p.SPEC_STOCK_RA), s('LIFNR', p.VENDOR_RA), s('EBELN', p.PURCH_DOC_RA),
      h('VGART', p.TR_EV_TYPE_RA), h('BUDAT', p.PSTNG_DATE_RA), h('USNAM', p.USERNAME_RA)], { order: 'x.MJAHR, x.MBLNR, x.ZEILE' }), l = all.filter(segRight), docs = [...group(l, r => r.MBLNR + r.MJAHR).values()].map(g => g[0]);
    return { T: { GOODSMVT_HEADER: docs.map(d => fill('BAPI2017_GM_HEAD_02', { MKPF: one('MKPF', { MBLNR: d.MBLNR, MJAHR: d.MJAHR }) })), GOODSMVT_ITEMS: l.map(item) }, R: l.length < all.length ? [warn('M7 124')] : l.length ? [] : [err('M7 083')] };
  }

  // Invoices from invoice verification. The accounting document is found by its reference: AWKEY = invoice and year.
  function invoice(p) {
    const k = { BELNR: p.INVOICEDOCNUMBER, GJAHR: p.FISCALYEAR }, h = one('RBKP', k); if (!h) return { R: [err('M8 184', k.BELNR, k.GJAHR)] }; if (!may('M_RECH_BUK', { BUKRS: h.BUKRS })) return { R: [denied(['M_RECH_BUK', { BUKRS: h.BUKRS }])] };
    const cur = h.WAERS, items = rows('RSEG', k, { order: 'BUZEI' }), n = new Set(items.map(i => i.BUZEI)), acc = rows('RBCO', k, { order: 'BUZEI, COBL_NR' }), fi = one('BKPF', { AWTYP: 'RMRP', AWKEY: k.BELNR + k.GJAHR }), doc = fi && { BUKRS: fi.BUKRS, BELNR: fi.BELNR, GJAHR: fi.GJAHR };
    const tax = [...group(doc ? rows('BSET', doc) : [], t => t.MWSKZ)].map(([TAX_CODE, l]) => ({ TAX_CODE, TAX_AMOUNT: money(sum(l, t => (t.SHKZG === 'H') === (h.XRECH === 'X') ? -t.FWSTE : t.FWSTE), cur) }));
    return { E: { HEADERDATA: fill('BAPI_INCINV_DETAIL_HEADER', { RBKP: h }) }, T: { ITEMDATA: items.map(i => fill('BAPI_INCINV_DETAIL_ITEM', { RSEG: i }, { cur })), ACCOUNTINGDATA: acc.filter(a => n.has(a.BUZEI)).map(a => fill('BAPI_INCINV_DETAIL_ACCOUNT', { RBCO: a }, { cur })),
      GLACCOUNTDATA: acc.filter(a => !n.has(a.BUZEI)).map(a => fill('BAPI_INCINV_DETAIL_GL_ACCOUNT', { RBCO: a }, { cur })), TAXDATA: tax,
      WITHTAXDATA: (doc ? rows('WITH_ITEM', doc) : []).filter(w => w.WT_WITHCD).map(w => ({ SPLIT_KEY: 1, WI_TAX_TYPE: w.WITHT, WI_TAX_CODE: w.WT_WITHCD, WI_TAX_BASE: money(Math.abs(w.WT_QSSHB), cur), WI_TAX_AMT: money(Math.abs(w.WT_QBSHB), cur) })) } };
  }
  function invoices(p) {
    const r = (f, l) => range('RBKP', f, l), all = p.ERP_DOCUMENTS ? select('RBKP x', 'x', [r('LIFNR', p.VENDOR_RA), r('BUDAT', p.PSTNGDATE_RA), r('BLDAT', p.DOCDATE_RA), r('CPUDT', p.CPUDATE_RA), r('ERNAME', p.PERSON_EXT_RA), r('RBSTAT', p.STATUS_RA), r('XBLNR', p.REFDOC_RA)], { order: 'x.GJAHR, x.BELNR' }) : [], l = all.filter(h => may('M_RECH_BUK', { BUKRS: h.BUKRS }));
    return { T: { HEADERLIST: l.map(h => fill('BAPI_INCINV_GETLIST_HEADER', { RBKP: h })) }, R: l.length < all.length ? [warn('M8 381')] : l.length ? [] : [err('M8 333')] };
  }

  // Vendors and customers
  const ACCOUNT = { K: { t: 'LFA1', c: 'LFB1', b: 'LFBK', key: 'LIFNR', app: 'F_LFA1_APP', buk: 'F_LFA1_BUK', none: 'F2 163', noneIn: 'F2 164', no: 'F2 327' }, D: { t: 'KNA1', c: 'KNB1', b: 'KNBK', key: 'KUNNR', app: 'F_KNA1_APP', buk: 'F_KNA1_BUK', none: 'F2 153', noneIn: 'F2 154', no: 'F2 322' } };
  function account(kind, id, bukrs) {
    const a = ACCOUNT[kind], g = id && one(a.t, { [a.key]: id }); if (!g) return { bad: err(a.none, id) }; if (!may(a.app, { APPKZ: 'F' })) return { bad: err(a.no, id) };
    if (bukrs && !home(bukrs)) return { bad: err('F2 219', bukrs) }; if (bukrs && !may(a.buk, { BUKRS: bukrs })) return { bad: err('F2 307', bukrs) };
    const c = bukrs && one(a.c, { [a.key]: id, BUKRS: bukrs }); return { g, c, bad: bukrs && !c ? err(a.noneIn, id, bukrs) : undefined, banks: rows(a.b, { [a.key]: id }) };
  }
  const vendor = (id, bukrs, S) => { const { g, c, bad, banks } = account('K', id, bukrs); return bad ? { E: { RETURN: bad } } : { E: { [S.g[0]]: fill(S.g[1], { LFA1: g }), ...(c && { [S.c[0]]: fill(S.c[1], { LFB1: c }) }) }, T: { [S.b[0]]: banks.map(b => fill('BAPIVENDOR_06', { LFBK: b })) } }; };
  function customer(p) {
    const { g, c, bad, banks } = account('D', p.CUSTOMERNO, p.COMPANYCODE); if (bad) return { E: { RETURN: bad } };
    return { E: { CUSTOMERADDRESS: fill('BAPICUSTOMER_04', { KNA1: g }), CUSTOMERGENERALDETAIL: fill('BAPICUSTOMER_KNA1', { KNA1: g }), ...(c && { CUSTOMERCOMPANYDETAIL: fill('BAPICUSTOMER_05', { KNB1: c }) }) }, T: { CUSTOMERBANKDETAIL: banks.map(b => fill('BAPICUSTOMER_02', { KNBK: b })),
      CUSTOMERIBANDETAIL: banks.flatMap(b => rows('TIBAN', { BANKS: b.BANKS, BANKL: b.BANKL, BANKN: b.BANKN, BKONT: b.BKONT }).slice(0, 1).map(i => ({ CUSTOMER: b.KUNNR, BANK_CTRY: b.BANKS, BANK_KEY: b.BANKL, BANK_ACCT: b.BANKN, CTRL_KEY: b.BKONT, IBAN: i.IBAN, VALID_FROM: i.VALID_FROM }))) } };
  }
  function customers(p) {
    const l = may('F_KNA1_APP', { APPKZ: 'F' }) ? select('KNA1 x', 'x', [range('KNA1', 'KUNNR', p.IDRANGE), p.CPDONLY ? { sql: "x.XCPDK='X'", args: [] } : null], { order: 'x.KUNNR' }) : [], some = p.MAXROWS ? l.slice(0, p.MAXROWS) : l;
    return { E: { RETURN: l.length ? undefined : err('F2 153', '') }, T: { ADDRESSDATA: some.map(k => fill('BAPICUSTOMER_ADDRESSDATA', { KNA1: k })), SPECIALDATA: some.map(k => fill('BAPICUSTOMER_SPECIALDATA', { KNA1: k })) } };
  }

  // Sales
  const soRight = h => lack(['V_VBAK_AAT', { AUART: h.AUART }], ['V_VBAK_VKO', { VKORG: h.VKORG, VTWEG: h.VTWEG, SPART: h.SPART }]), OVERALL = { A: 'Open', B: 'Being processed', C: 'Completed' };
  function orders(p) {
    const heads = p.CUSTOMER_NUMBER && p.SALES_ORGANIZATION ? select('VBAK x', 'x', [eq('x.KUNNR', p.CUSTOMER_NUMBER), eq('x.VKORG', p.SALES_ORGANIZATION), span('x.AUDAT', p.DOCUMENT_DATE, p.DOCUMENT_DATE_TO), { sql: 'x.TRVOG=?', args: [p.TRANSACTION_GROUP || '0'] }, eq('x.BSTNK', p.PURCHASE_ORDER || p.PURCHASE_ORDER_NUMBER)], { order: 'x.VBELN' }) : [], l = heads.filter(h => !soRight(h));
    if (heads.length && !l.length) return { E: { RETURN: err('V1 514', heads[0].VKORG, heads[0].VTWEG, heads[0].SPART) } };
    const name = one('KNA1', { KUNNR: p.CUSTOMER_NUMBER })?.NAME1 ?? '';
    const out = l.flatMap(h => { const kd = rows('VBKD', { VBELN: h.VBELN }), st = one('VBUK', { VBELN: h.VBELN })?.GBSTK ?? ''; return rows('VBAP', { VBELN: h.VBELN, ...(p.MATERIAL && { MATNR: p.MATERIAL }) }, { order: 'POSNR' }).map(i => fill('BAPIORDERS', { VBAP: i, VBAK: h, VBKD: kd.find(k => k.POSNR === i.POSNR) ?? kd.find(k => !+k.POSNR) }, { NAME: name, DOC_STATUS: OVERALL[st] ?? '', STATUS_DOC: st })); });
    return { E: { RETURN: out.length ? undefined : err('V4 213') }, T: { SALES_ORDERS: out } };
  }
  function orderDetails(p) {
    const v = p.I_BAPI_VIEW, T = Object.fromEntries(FUNCTIONS.BAPISDORDER_GETDETAILEDLIST.p.filter(x => x[0] === 'T').map(x => [x[1], []])); T.SALES_DOCUMENTS = p.SALES_DOCUMENTS;
    for (const { VBELN } of p.SALES_DOCUMENTS) {
      const k = { VBELN }, h = VBELN && one('VBAK', k); if (!h || soRight(h)) continue; const add = (t, name, from, w = k, o = {}) => T[t].push(...rows(from, w, { order: tables[from].keys.slice(1).join(', ') }).map(r => fill(name, { [from]: r }, { cur: h.WAERK, ...o }))), partners = v.ADDRESS || v.PARTNER ? rows('VBPA', k) : [], plans = v.BILLPLAN ? rows('FPLA', { ...k }) : [];
      if (v.HEADER) T.ORDER_HEADERS_OUT.push(fill('BAPISDHD', { VBAK: h })); if (v.ITEM) add('ORDER_ITEMS_OUT', 'BAPISDIT', 'VBAP'); if (v.SDSCHEDULE) add('ORDER_SCHEDULES_OUT', 'BAPISDHEDU', 'VBEP'); if (v.BUSINESS) add('ORDER_BUSINESS_OUT', 'BAPISDBUSI', 'VBKD'); if (v.PARTNER) T.ORDER_PARTNERS_OUT.push(...partners.map(r => fill('BAPISDPART', { VBPA: r })));
      if (v.ADDRESS) for (const a of new Set(partners.map(r => r.ADRNR).filter(Boolean))) { const r = rows('ADRC', { ADDRNUMBER: a })[0]; if (r) T.ORDER_ADDRESS_OUT.push(fill('BAPISDCOAD', { ADRC: r }, { DOC_NUMBER: VBELN })); }
      if (v.STATUS_H) add('ORDER_STATUSHEADERS_OUT', 'BAPISDHDST', 'VBUK'); if (v.STATUS_I) add('ORDER_STATUSITEMS_OUT', 'BAPISDITST', 'VBUP'); if (v.CONTRACT) add('ORDER_CONTRACTS_OUT', 'BAPISDCNTR', 'VEDA');
      if (v.SDCOND && h.KNUMV) T.ORDER_CONDITIONS_OUT.push(...rows('KONV', { KNUMV: h.KNUMV }, { order: 'KPOSN, STUNR, ZAEHK' }).map(c => fill('BAPISDCOND', { KONV: c }, { cur: h.WAERK, SD_DOC: VBELN, SDCURRENCY: h.WAERK, CURREN_ISO: ISO.currency(h.WAERK), COND_VALUE: c.KRECH === 'A' ? c.KBETR / 10 : money(c.KBETR, c.WAERS) })));
      if (v.FLOW) T.ORDER_FLOWS_OUT.push(...[...rows('VBFA', { VBELV: VBELN }), ...rows('VBFA', k)].map(r => fill('BAPISDFLOW', { VBFA: r }, { SD_DOC: VBELN })));
      for (const a of plans) { T.ORDER_BILLINGPLANS_OUT.push(fill('BAPISDBPL', { FPLA: a })); T.ORDER_BILLINGDATES_OUT.push(...rows('FPLT', { FPLNR: a.FPLNR }).map(r => fill('BAPISDBPLD', { FPLT: r }, { cur: h.WAERK, SD_DOC: VBELN }))); }
      if (v.TEXT) for (const [object, name, posnr] of [['VBBK', VBELN, ''], ...rows('VBAP', k, { fields: ['POSNR'] }).map(i => ['VBBP', VBELN + i.POSNR, i.POSNR])]) for (const { h: x, lines } of texts(object, name)) {
        const key = { APPLOBJECT: object, TEXT_NAME: name, TEXT_ID: x.TDID, LANGU: x.TDSPRAS, LANGU_ISO: ISO.language(x.TDSPRAS) };
        T.ORDER_TEXTHEADERS_OUT.push({ ...key, SD_DOC: VBELN, ITM_NUMBER: posnr, TITLE: x.TDTITLE, FORM: x.TDFORM, STYLE: x.TDSTYLE, VERSION: x.TDVERSION, CREATEUSER: x.TDFUSER, CREATEDATE: x.TDFDATE, CREATETIME: x.TDFTIME, CHANGEUSER: x.TDLUSER, CHANGEDATE: x.TDLDATE, CHANGETIME: x.TDLTIME, LINEAMOUNT: lines.length });
        T.ORDER_TEXTLINES_OUT.push(...lines.map(([FORMAT_COL, LINE], i) => ({ ...key, LINE_CNT: i + 1, LINE, FORMAT_COL })));
      }
    }
    return { T };
  }
  function billing(p) {
    const r = p.BILLINGDOCUMENT && one('VBRK', { VBELN: p.BILLINGDOCUMENT }); if (!r) return { E: { RETURN: err('VF 041', p.BILLINGDOCUMENT) } };
    const no = lack(['V_VBRK_FKA', { FKART: r.FKART }], ['V_VBRK_VKO', { VKORG: r.VKORG }]); return { E: no ? { RETURN: denied(no) } : { BILLINGDOCUMENTDETAIL: fill('BAPIVBRKOUT', { VBRK: r }) } };
  }

  // Open items at a key date: open today and posted by then, or cleared later. The amounts have no sign, DB_CR_IND says the side.
  function openItems(kind, p) {
    const [id, open, done, S] = kind === 'K' ? [p.VENDOR, 'BSIK', 'BSAK', 'BAPI3008_2'] : [p.CUSTOMER, 'BSID', 'BSAD', 'BAPI3007_2'], { bad } = account(kind, id, p.COMPANYCODE), a = ACCOUNT[kind]; if (bad) return { E: { RETURN: bad } };
    if (!may('F_BKPF_BUK', { BUKRS: p.COMPANYCODE })) return { E: { RETURN: err('F2 307', p.COMPANYCODE) } }; const k = { BUKRS: p.COMPANYCODE, [a.key]: id, BUDAT: { op: '<=', v: p.KEYDATE || today } };
    const l = [...rows(open, k), ...rows(done, { ...k, AUGDT: { op: '>', v: p.KEYDATE || today } })].filter(r => p.NOTEDITEMS || r.BSTAT !== 'S').sort((x, y) => (x.GJAHR + x.BELNR + x.BUZEI < y.GJAHR + y.BELNR + y.BUZEI ? -1 : 1)), hw = home(p.COMPANYCODE);
    return { T: { LINEITEMS: l.map(r => {
      const doc = one('BKPF', { BUKRS: r.BUKRS, BELNR: r.BELNR, GJAHR: r.GJAHR }), c = one('BSEC', { BUKRS: r.BUKRS, BELNR: r.BELNR, GJAHR: r.GJAHR, BUZEI: r.BUZEI });
      return fill(S, { [open]: r }, { LOC_CURRCY: hw, OBJ_TYPE: doc?.AWTYP, REF_DOC: doc?.AWKEY.slice(0, 10), REF_ORG_UN: doc?.AWKEY.slice(10), ...(c && { NAME: c.NAME1, NAME_2: c.NAME2, NAME_3: c.NAME3, NAME_4: c.NAME4, POSTL_CODE: c.PSTLZ, CITY: c.ORT01, COUNTRY: c.LAND1, STREET: c.STRAS, PO_BOX: c.PFACH, POBX_PCD: c.PSTL2, POBK_CURAC: c.PSKTO, BANK_ACCT: c.BANKN, BANK_KEY: c.BANKL, BANK_CTRY: c.BANKS, TAX_NO_1: c.STCD1, TAX_NO_2: c.STCD2, REGION: c.REGIO, CTRL_KEY: c.BKONT, LANGU: c.SPRAS }) });
    }) } };
  }
  // The classic ledger. 10 is the company code currency, 00 the currency of the posting (one row per currency), 30 the group currency.
  function balances(p) {
    const b = p.COMPANYCODE, no = m => ({ E: { RETURN: m } }); if (!home(b)) return no(err('F2 219', b)); if (!one('SKB1', { BUKRS: b, SAKNR: p.GLACCT })) return no(err('F2 081', p.GLACCT, b)); if (!may('F_SKA1_BUK', { BUKRS: b }) || !may('F_BKPF_BUK', { BUKRS: b })) return no(err('F2 307', b));
    const f = { '00': 'TSL', 10: 'HSL', 30: 'KSL' }[p.CURRENCYTYPE] ?? 'HSL', l = rows('GLT0', { RLDNR: '00', RRCTY: '0', RVERS: '001', BUKRS: b, RYEAR: p.FISCALYEAR, RACCT: p.GLACCT }), cur = r => f === 'TSL' ? r.RTCUR : f === 'HSL' ? home(b) : one('T000', { MANDT: mandt })?.MWAER ?? '';
    let first = 0; const T = [...group(l, cur)].sort().flatMap(([c, g], n) => {
      let run = sum(g, r => r[`${f}VT`]); if (!n) first = money(run, c); return Array.from({ length: 16 }, (_, i) => {
        const col = f + String(i + 1).padStart(2, '0'), d = sum(g, r => r.DRCRK === 'S' ? r[col] : 0), h = sum(g, r => r.DRCRK === 'H' ? -r[col] : 0); run = +(run + d - h).toFixed(3);
        return { COMP_CODE: b, GL_ACCOUNT: p.GLACCT, FISC_YEAR: p.FISCALYEAR, FIS_PERIOD: i + 1, DEBITS_PER: money(d, c), CREDIT_PER: money(h, c), PER_SALES: money(d - h, c), BALANCE: money(run, c), ...currency(c) }; }); });
    return { E: { BALANCE_CARRIED_FORWARD: first }, T: { ACCOUNT_BALANCES: T } };
  }

  // Controlling
  function costCentre(p) {
    const k = { KOKRS: p.CONTROLLINGAREA, KOSTL: p.COSTCENTER }, d = p.KEYDATE || today, r = rows('CSKS', { ...k, DATBI: { op: '>=', v: d } }, { order: 'DATBI' }).find(x => x.DATAB <= d); if (!r) return { R: [err('KS 114', k.KOKRS, k.KOSTL, userDate(d))] };
    if (!may('K_CSKS', { KOKRS: k.KOKRS, KOSTL: k.KOSTL })) return { R: [err('KS 121')] }; return { E: { COSTCENTERDETAIL: fill('BAPI0012_CCOUTPUTLIST', { CSKS: r, CSKT: one('CSKT', { ...k, SPRAS: p.LANGUAGE.LANGU || 'E', DATBI: r.DATBI }) }) } };
  }
  // A group is a set of class 0101: its leaves are ranges of cost centres, its nodes are other groups.
  const members = (kokrs, name, seen = new Set()) => seen.has(name) ? [] : (seen.add(name), [...rows('SETLEAF', { SETCLASS: '0101', SUBCLASS: kokrs, SETNAME: name }).map(l => ({ SIGN: l.VALSIGN || 'I', OPTION: l.VALOPTION, LOW: l.VALFROM, HIGH: l.VALTO })), ...rows('SETNODE', { SETCLASS: '0101', SUBCLASS: kokrs, SETNAME: name }).flatMap(n => members(kokrs, n.SUBSETNAME, seen))]);
  function costCentres(p) {
    const set = p.COSTCENTERGROUP && members(p.CONTROLLINGAREA, p.COSTCENTERGROUP), from = p.DATE_FROM || today, to = p.DATE_TO || from;
    const all = set && !set.length ? [] : select('CSKS x', 'x', [{ sql: 'x.KOKRS=?', args: [p.CONTROLLINGAREA] }, span('x.KOSTL', p.COSTCENTER_FROM, p.COSTCENTER_TO), span('x.BUKRS', p.COMPANYCODE_FROM, p.COMPANYCODE_TO), span('x.VERAK', p.PERSON_IN_CHARGE_FROM, p.PERSON_IN_CHARGE_TO), span('x.GSBER', p.BUSINESS_AREA_FROM, p.BUSINESS_AREA_TO),
      span('x.VERAK_USER', p.PERSON_IN_CHARGE_USER_FROM, p.PERSON_IN_CHARGE_USER_TO), { sql: 'x.DATAB<=? AND x.DATBI>=?', args: [to, from] }, set ? range('CSKS', 'KOSTL', set) : null], { order: 'x.KOSTL, x.DATBI' }), l = all.filter(c => may('K_CSKS', { KOKRS: c.KOKRS, KOSTL: c.KOSTL }));
    return { T: { COSTCENTERLIST: l.map(c => fill('BAPI0012_CCLIST', { CSKS: c, CSKT: one('CSKT', { KOKRS: c.KOKRS, KOSTL: c.KOSTL, SPRAS: 'E', DATBI: c.DATBI }) })) }, R: l.length < all.length ? [l.length ? warn('KS 112') : err('KS 121')] : [] };
  }
  function internalOrder(p) {
    const o = p.ORDERID && one('AUFK', { AUFNR: p.ORDERID }), l = p.LANGUAGE || 'E'; if (!o || o.AUTYP !== '01') return { E: { RETURN: err('KO 104', p.ORDERID) } }; if (!may('K_ORDER', { AUFART: o.AUART })) return { E: { RETURN: err('KO 142', o.AUART) } };
    const st = statuses(o.OBJNR), profile = one('JSTO', { OBJNR: o.OBJNR })?.STSMA ?? '';
    return { E: { MASTER_DATA: fill('BAPI2075_2', { AUFK: o }) }, T: { SYSTEM_STATUS: st.filter(s => s.STAT[0] === 'I').map(s => ({ SYS_STATUS: s.STAT, SY_ST_TEXT: sys(s.STAT, l)?.TXT04, SY_ST_DSCR: sys(s.STAT, l)?.TXT30 })),
      USER_STATUS: st.filter(s => s.STAT[0] === 'E').map(s => { const t = one('TJ30T', { STSMA: profile, ESTAT: s.STAT, SPRAS: l }); return { STAT_PROF: profile, USR_STATUS: s.STAT, US_ST_NUMB: one('TJ30', { STSMA: profile, ESTAT: s.STAT })?.STONR, US_ST_TEXT: t?.TXT04, US_ST_DSCR: t?.TXT30 }; }) } };
  }

  // Orders of production and maintenance
  const operations = aufpl => +aufpl ? rows('AFVC', { AUFPL: aufpl }, { order: 'PLNFL, VORNR, APLZL' }).map(o => ({ AFVC: o, AFVV: one('AFVV', { AUFPL: aufpl, APLZL: o.APLZL }) })) : [];
  function production(p) {
    const n = p.NUMBER, o = n && one('AUFK', { AUFNR: n }), x = p.ORDER_OBJECTS; if (!o || o.AUTYP !== '10') return { E: { RETURN: err('CO 062', n) } }; if (!may('C_AFKO_AWA', { AUFART: o.AUART, WERKS: o.WERKS })) return { E: { RETURN: err('CO 042', o.WERKS, o.AUART) } };
    const h = one('AFKO', { AUFNR: n }), pos = rows('AFPO', { AUFNR: n }, { order: 'POSNR' }), ops = x.OPERATIONS ? operations(h?.AUFPL) : [];
    return { T: { HEADER: x.HEADER ? [fill('BAPI_ORDER_HEADER1', { AUFK: o, AFKO: h, AFPO: pos[0] }, { MATERIAL_TEXT: material(h?.PLNBEZ), SYSTEM_STATUS: statusLine(o.OBJNR), UNIT_ISO: unit(h?.GMEIN ?? '') })] : [], POSITION: x.POSITIONS ? pos.map(i => fill('BAPI_ORDER_ITEM', { AFPO: i }, { MATERIAL_TEXT: material(i.MATNR), BASE_UNIT_ISO: unit(i.MEINS) })) : [],
      SEQUENCE: x.SEQUENCES && +h?.AUFPL ? rows('AFFL', { AUFPL: h.AUFPL }).map(s => fill('BAPI_ORDER_SEQUENCE', { AFFL: s }, { ORDER_NUMBER: n })) : [], OPERATION: ops.map(r => { const c = centre(r.AFVC.ARBID); return fill('BAPI_ORDER_OPERATION1', r, { WORK_CENTER: c.c?.ARBPL, WORK_CENTER_TEXT: c.t, SYSTEM_STATUS: statusLine(r.AFVC.OBJNR) }); }),
      COMPONENT: x.COMPONENTS ? rows('RESB', { RSNUM: h?.RSNUM ?? '' }, { order: 'RSPOS' }).map(r => fill('BAPI_ORDER_COMPONENT', { RESB: r }, { MATERIAL_DESCRIPTION: material(r.MATNR), SYSTEM_STATUS: statusLine(r.OBJNR) })) : [] } };
  }
  function maintenance(p) {
    const n = p.NUMBER, o = n && one('AUFK', { AUFNR: n }); if (!o || o.AUTYP !== '30') return { R: [err('IW 161', n)] }; const i = one('AFIH', { AUFNR: n }), h = one('AFKO', { AUFNR: n }); if (lack(['I_AUART', { AUFART: o.AUART }], ['I_IWERK', { IWERK: i?.IWERK }])) return { R: [err('IW 162', i?.IWERK ?? '', o.AUART)] };
    const ops = operations(h?.AUFPL), head = texts('AUFK', mandt + n).filter(t => t.h.TDID === 'KOPF'), T = { ET_TEXTS: [], ET_TEXT_LINES: [] };
    for (const t of head) { T.ET_TEXTS.push({ ORDERID: n, LANGU: t.h.TDSPRAS, LANGU_ISO: ISO.language(t.h.TDSPRAS), TEXTSTART: T.ET_TEXT_LINES.length + 1, TEXTEND: T.ET_TEXT_LINES.length + t.lines.length }); T.ET_TEXT_LINES.push(...t.lines.map(([TDFORMAT, TDLINE]) => ({ TDFORMAT, TDLINE }))); }
    const cost = (w, settled) => sum([...rows('COSP', { LEDNR: '00', OBJNR: o.OBJNR, WRTTP: w, VERSN: '000' }), ...rows('COSS', { LEDNR: '00', OBJNR: o.OBJNR, WRTTP: w, VERSN: '000' })].filter(r => (r.VRGNG === 'KOAO') === settled), r => { let s = 0; for (let m = 1; m <= 16; m++) s += r[`WOG${String(m).padStart(3, '0')}`]; return s; }), act = cost('04', false), planned = cost('01', false);
    return { E: { ES_HEADER: fill('BAPI_ALM_ORDER_HEADER_E', { AUFK: o, AFIH: i, AFKO: h, ILOA: i?.ILOAN ? one('ILOA', { ILOAN: i.ILOAN }) : undefined, AFPO: one('AFPO', { AUFNR: n }) }, { SYS_STATUS: statusLine(o.OBJNR), LOC_WK_CTR: undefined }) }, T: { ...T,
      ET_OPERATIONS: ops.map(r => fill('BAPI_ALM_ORDER_OPERATION_E', r, { WORK_CNTR: centre(r.AFVC.ARBID).c?.ARBPL, SYSTEM_STATUS_TEXT: statusLine(r.AFVC.OBJNR) })), ET_COMPONENTS: rows('RESB', { AUFNR: n }, { order: 'RSNUM, RSPOS' }).map(r => fill('BAPI_ALM_ORDER_COMPONENT_E', { RESB: r }, { MATL_DESC: material(r.MATNR) })),
      ET_PARTNER: rows('IHPA', { OBJNR: o.OBJNR }).map(r => fill('BAPI_ALM_ORDER_PARTNER', { IHPA: r })), ET_OLIST: +i?.OBKNR ? rows('OBJK', { OBKNR: i.OBKNR }, { order: 'OBZAE' }).map(r => fill('BAPI_ALM_ORDER_OBJECTLIST', { OBJK: r }, { EQUIDESCR: r.EQUNR && one('EQKT', { EQUNR: r.EQUNR, SPRAS: 'E' })?.EQKTX, MATL_DESC: material(r.MATNR) })) : [],
      ET_COSTS_SUM: [{ TOTAL_COSTS_ACT: act, TOTAL_COSTS_PLAN: planned, TOTAL_SETTLEMENT_COSTS: cost('04', true), TOTAL_SUM_ACT: act, TOTAL_SUM_PLAN: planned, ...currency(o.WAERS) }] } };
  }

  // Assets. The values are those at the end of the fiscal year, for each depreciation area.
  const asset = (a, S, o) => fill(S, a, o), assetRight = r => may('A_S_ANLKL', { ANLKL: r.ANLKL, BUKRS: r.BUKRS }), REQUEST = { GENERALDATA: 'BAPI1022_FEGLG001_PID', INVENTORY: 'BAPI1022_FEGLG011_PID', POSTINGINFORMATION: 'BAPI1022_FEGLG002_PID', TIMEDEPENDENTDATA: 'BAPI1022_FEGLG003_PID', ALLOCATIONS: 'BAPI1022_FEGLG004_PID', ORIGIN: 'BAPI1022_FEGLG009_PID' };
  const placed = (r, d) => rows('ANLZ', { BUKRS: r.BUKRS, ANLN1: r.ANLN1, ANLN2: r.ANLN2, BDATU: { op: '>=', v: d } }, { order: 'BDATU' }).find(z => z.ADATU <= d);
  function assetDetail(p) {
    const b = p.COMPANYCODE, r = one('ANLA', { BUKRS: b, ANLN1: p.ASSET, ANLN2: p.SUBNUMBER }); if (!r) return { E: { RETURN: err('AA 133', `${p.ASSET}-${p.SUBNUMBER}`, b) } }; if (!assetRight(r)) return { E: { RETURN: err('AA 072', b) } };
    return { E: { BASIC_DATA: asset({ ANLA: r }, 'BAPI1022_2'), ORGANIZATIONAL_DATA: asset({ ANLZ: placed(r, p.EVALUATION_DATE || today) }, 'BAPI1022_3', { ASSETCLASS: r.ANLKL }), SPECIAL_CLASSIFICATIONS: asset({ ANLA: r }, 'BAPI1022_4') } };
  }
  function assets(p) {
    const b = p.COMPANYCODE, x = p.REQUESTEDTABLESX, d = p.EVALUATIONDATE || today, cur = home(b), no = m => ({ E: { RETURN: m } }); if (!cur) return no(err('F2 219', b)); if (!Object.values(x).some(Boolean)) return no(err('BAPI1022 009'));
    const conds = [...group(p.SELECTIONCRITERIA, s => `${s.PARAMETER} ${s.FIELD}`)].map(([k, l]) => {
      const [par, f] = k.split(' '), m = REQUEST[par] && MAPS[REQUEST[par]], c = m && new RegExp(`(?:^|\\s)${f}(?:=(\\S+))?(?=\\s|$)`).exec(m[1]); if (!c) raise('SYSTEM_FAILURE', `The stand-in can't select by ${par}-${f}`); const t = m[0], col = (c[1] ?? f).split('@')[0], w = range(t, col, l, t === 'ANLA' ? 'x' : 'z');
      return t === 'ANLA' ? w : { sql: `EXISTS (SELECT 1 FROM ANLZ z WHERE z.MANDT=x.MANDT AND z.BUKRS=x.BUKRS AND z.ANLN1=x.ANLN1 AND z.ANLN2=x.ANLN2 AND z.ADATU<=? AND z.BDATU>=? AND ${w.sql})`, args: [d, d, ...w.args] };
    });
    const all = select('ANLA x', 'x', [{ sql: 'x.BUKRS=?', args: [b] }, ...conds], { order: 'x.ANLN1, x.ANLN2' }); let l = all.filter(assetRight); if (p.MAXENTRIES) l = l.slice(0, p.MAXENTRIES); if (!l.length) return no(all.length ? err('AA 072', b) : err('BAPI1022 010'));
    const T = {}, key = r => ({ BUKRS: b, ANLN1: r.ANLN1, ANLN2: r.ANLN2 }), area = p.DEPRECIATIONAREA && +p.DEPRECIATIONAREA ? { AFABE: p.DEPRECIATIONAREA } : {}, chart = one('T093C', { BUKRS: b })?.AFAPL ?? '', areaCur = memo(a => one('T093B', { BUKRS: b, AFABE: a })?.WAERS || cur);
    for (const [par, S] of Object.entries(REQUEST)) if (x[par]) T[par] = l.flatMap(r => { const z = par === 'TIMEDEPENDENTDATA' ? placed(r, d) : r; return z ? [asset({ [MAPS[S][0]]: z }, S, { cur, ...(par === 'ORIGIN' && currency(cur)) })] : []; });
    if (x.DEPRECIATIONAREAS) T.DEPRECIATIONAREAS = l.flatMap(r => rows('ANLB', { ...key(r), ...area }).filter(a => a.ADATU <= d && a.BDATU >= d).map(a => asset({ ANLB: a }, 'BAPI1022_DEP_AREAS_PID', { cur: areaCur(a.AFABE), DESCRIPT: one('T093T', { AFAPL: chart, AFABER: a.AFABE, SPRAS: 'E' })?.AFBKTX, ...currency(areaCur(a.AFABE)) })));
    if (x.DEPRECIATIONAREAVALS) T.DEPRECIATIONAREAVALS = l.flatMap(r => rows('ANLC', { ...key(r), GJAHR: d.slice(0, 4), ...area }, { order: 'AFABE' }).map(v => {
      const c = areaCur(v.AFABE), apc = v.KANSW + v.ANSWL, planned = v.NAFAP + v.SAFAP + v.AAFAP + v.MAFAP + v.AUFNP, dep = v.KNAFA + v.KSAFA + v.KAAFA + v.KMAFA + planned + v.NAFAV + v.SAFAV + v.AAFAV + v.MAFAV + v.NAFAL + v.SAFAL + v.AAFAL + v.MAFAL, inv = v.KINVZ + v.INVZM + v.INVZV + v.INVZL, up = v.KAUFW + v.AUFWP + v.AUFWV + v.AUFWL, back = v.KAUFN + v.AUFNV + v.AUFNL;
      return { ASSET: v.ANLN1, SUBNUMBER: v.ANLN2, AREA: v.AFABE, FISC_YEAR: v.GJAHR, CURRENT_APC: money(apc, c), CURR_INVSUPP: money(inv, c), CURR_REVAL: money(up, c), ACCUM_DEPR: money(dep, c), ACCUM_REVAL_DEPR: money(back, c), DEPR_CURR_YEAR: money(planned, c), INTEREST_CURR_YEAR: money(v.ZINSP, c), CURRENT_NBV: money(apc + dep + inv + up + back, c), ...currency(c) }; }));
    return { T };
  }
  function equipment(p) {
    const n = p.EQUIPMENT, r = n && one('EQUI', { EQUNR: n }); if (!r) return { E: { RETURN: err('IE 063', n) } }; const z = one('EQUZ', { EQUNR: n, DATBI: '99991231' }), no = lack(['I_BEGRP', { BEGRP: r.BEGRU }], ['I_IWERK', { IWERK: z?.IWERK }]); if (no) return { E: { RETURN: denied(no) } };
    const from = { EQUI: r, EQUZ: z, EQKT: one('EQKT', { EQUNR: n, SPRAS: 'E' }), ILOA: z?.ILOAN ? one('ILOA', { ILOAN: z.ILOAN }) : undefined }; return { E: { DATA_GENERAL_EXP: fill('BAPI_ITOB', from), DATA_SPECIFIC_EXP: fill('BAPI_ITOB_EQ_ONLY', from) } };
  }

  // Users. Password hashes are in the structure LOGONDATA and stay empty: this user never gets them.
  const userRight = u => may('S_USER_GRP', { CLASS: u.CLASS }), person = n => { const a = one('USR21', { BNAME: n }); return a && { USR21: a, ADRP: a.PERSNUMBER ? rows('ADRP', { PERSNUMBER: a.PERSNUMBER })[0] : undefined, ADRC: a.ADDRNUMBER ? rows('ADRC', { ADDRNUMBER: a.ADDRNUMBER })[0] : undefined }; };
  const CHOICE = { LOGONDATA: ['BAPILOGOND', 'USR02', 'BNAME'], DEFAULTS: ['BAPIDEFAUL', 'USR01', 'BNAME'], PARAMETER: ['BAPIPARAM', 'USR05', 'BNAME'], ACTIVITYGROUPS: ['BAPIAGR', 'AGR_USERS', 'UNAME'] };
  function userList(p) {
    if (p.SELECTION_EXP.length) raise('SYSTEM_FAILURE', "The stand-in can't select with SELECTION_EXP. Use SELECTION_RANGE");
    const conds = [...group(p.SELECTION_RANGE, s => `${s.PARAMETER ?? ''} ${s.FIELD ?? ''}`)].map(([k, l]) => {
      const [par, f] = k.split(' '); if (par === 'USERNAME') return range('USR02', 'BNAME', l); const [S, t, u] = par === 'PROFILES' ? [, 'UST04', 'BNAME'] : CHOICE[par] ?? raise('SYSTEM_FAILURE', `The stand-in can't select users by ${par}`);
      const col = par === 'PROFILES' ? 'PROFILE' : (c => c ? c[1] ?? f : raise('SYSTEM_FAILURE', `The stand-in can't select users by ${par}-${f}`))(f && new RegExp(`(?:^|\\s)${f}(?:=(\\S+))?(?=\\s|$)`).exec(MAPS[S][1])), w = range(t, col, l, 'y'); return { sql: `EXISTS (SELECT 1 FROM ${t} y WHERE y.MANDT=x.MANDT AND y.${u}=x.BNAME AND ${w.sql})`, args: w.args };
    });
    const l = select('USR02 x', 'x', conds, { fields: 'x.BNAME, x.CLASS', order: 'x.BNAME' }).filter(userRight), some = p.MAX_ROWS ? l.slice(0, p.MAX_ROWS) : l;
    return { E: { ROWS: some.length }, T: { USERLIST: some.map(u => p.WITH_USERNAME ? fill('BAPIUSNAME', person(u.BNAME) ?? {}, { USERNAME: u.BNAME }) : { USERNAME: u.BNAME }) } };
  }
  function userDetail(p) {
    const n = p.USERNAME, u = n && one('USR02', { BNAME: n }), k = { BNAME: n }; if (!u) return { R: [err('01 124', n)] }; if (!userRight(u)) return { R: [err('01 512', u.CLASS)] };
    const a = person(n), ref = one('USREFUS', k), lock = b => u.UFLAG & b ? 'L' : 'U', comm = a?.USR21.ADDRNUMBER ? { ADDRNUMBER: a.USR21.ADDRNUMBER, PERSNUMBER: a.USR21.PERSNUMBER } : null, par = rows('USR05', k).map(r => ({ PARID: r.PARID, PARVA: r.PARVA, PARTXT: one('TPARAT', { SPRACHE: 'E', PARAMID: r.PARID })?.PARTEXT }));
    return { E: { LOGONDATA: fill('BAPILOGOND', { USR02: u }), DEFAULTS: fill('BAPIDEFAUL', { USR01: one('USR01', k) }, { KOSTL: a?.USR21.KOSTL, START_MENU: a?.USR21.START_MENU }), ADDRESS: a && fill('BAPIADDR3', a), COMPANY: { COMPANY: a?.ADRC?.NAME1 }, REF_USER: { REF_USER: ref?.REFUSER }, ALIAS: { USERALIAS: ref?.USERALIAS },
      ISLOCKED: { WRNG_LOGON: lock(128), LOCAL_LOCK: lock(64), GLOB_LOCK: lock(32), NO_USER_PW: u.CODVN === 'X' ? 'L' : 'U' }, ADMINDATA: { ANAME: u.ANAME, ERDAT: u.ERDAT, TRDAT: u.TRDAT } },
    T: { PARAMETER: par, PARAMETER1: par, PROFILES: rows('UST04', k).map(r => { const t = one('USR11', { LANGU: 'E', PROFN: r.PROFILE, AKTPS: 'A' }); return { BAPIPROF: r.PROFILE, BAPIPTEXT: t?.PTEXT, BAPIAKTPS: t?.AKTPS }; }), ACTIVITYGROUPS: rows('AGR_USERS', { UNAME: n }).map(r => fill('BAPIAGR', { AGR_USERS: r }, { AGR_TEXT: rows('AGR_TEXTS', { AGR_NAME: r.AGR_NAME, SPRAS: 'E' }, { order: 'LINE' })[0]?.TEXT })),
      ADDSMTP: comm ? rows('ADR6', comm).map(r => fill('BAPIADSMTP', { ADR6: r }, { STD_NO: r.FLGDEFAULT })) : [], ADDTEL: comm ? rows('ADR2', comm).map(r => fill('BAPIADTEL', { ADR2: r })) : [], ADDFAX: comm ? rows('ADR3', comm).map(r => fill('BAPIADFAX', { ADR3: r })) : [], GROUPS: rows('USGRP_USER', k).map(r => ({ USERGROUP: r.USERGROUP })) } };
  }

  return {
    BAPI_PO_GETDETAIL1: poDetail, BAPI_PO_GETITEMS: poItems, BAPI_REQUISITION_GETDETAIL: requisition, BAPI_MATERIAL_GET_DETAIL: materialDetail, BAPI_MATERIAL_GETLIST: materialList, BAPI_MATERIAL_AVAILABILITY: available, BAPI_GOODSMVT_GETDETAIL: movement, BAPI_GOODSMVT_GETITEMS: movements,
    BAPI_INCOMINGINVOICE_GETDETAIL: invoice, BAPI_INCOMINGINVOICE_GETLIST: invoices, BAPI_VENDOR_GETDETAIL: p => vendor(p.VENDORNO, p.COMPANYCODE, { g: ['GENERALDETAIL', 'BAPIVENDOR_04'], c: ['COMPANYDETAIL', 'BAPIVENDOR_05'], b: ['BANKDETAIL'] }),
    BAPI_CREDITOR_GETDETAIL: p => vendor(p.CREDITORID, p.COMPANYCODE, { g: ['CREDITOR_GENERAL_DETAIL', 'BAPI1008_4'], c: ['CREDITOR_COMPANY_DETAIL', 'BAPI1008_5'], b: ['CREDITOR_BANK_DETAIL'] }), BAPI_CUSTOMER_GETDETAIL2: customer, BAPI_CUSTOMER_GETLIST: customers, BAPI_SALESORDER_GETLIST: orders, BAPISDORDER_GETDETAILEDLIST: orderDetails, BAPI_BILLINGDOC_GETDETAIL: billing,
    BAPI_AP_ACC_GETOPENITEMS: p => openItems('K', p), BAPI_AR_ACC_GETOPENITEMS: p => openItems('D', p), BAPI_GL_ACC_GETPERIODBALANCES: balances, BAPI_COSTCENTER_GETDETAIL1: costCentre, BAPI_COSTCENTER_GETLIST1: costCentres, BAPI_INTERNALORDER_GETDETAIL: internalOrder, BAPI_PRODORD_GET_DETAIL: production,
    BAPI_FIXEDASSET_GETDETAIL: assetDetail, BAPI_FIXEDASSET_GETLIST: assets, BAPI_EQUI_GETDETAIL: equipment, BAPI_ALM_ORDER_GET_DETAIL: maintenance, BAPI_USER_GETLIST: userList, BAPI_USER_GET_DETAIL: userDetail,
  };
}
