// Settings of profitability analysis: the operating concern, its fields, derivation, mapping of sales, costs and settlement, and the cycles of the assessment.
import { pad, addDays } from '../../core/util.js';
import { tables } from '../../core/dictionary.js';
import { glAccount, range, put, acc } from '../kit.js';
import { ERKRS, ACCESS, SHEET, STRATEGY, DIVIDE, CHARACTERISTICS, FIXED, NOT_KEPT, VALUES, VALUE_TABLES, RULES, LOOKUPS, CONDITIONS, COMPONENTS, RATES, STRUCTURES, TRANSFER, PROFILES, RECORD_TYPES, COPA_CYCLES, ASSESSED, LEVEL, KE } from './copa-data.js';
const K = '1000', E = { SPRAS: 'E' }, ON = '20140322', APP = { APPLCLASS: 'KE', SUBCLASS: '01' }, FOREVER = '99991231';
// Fields that come from tables of SAP carry the name of their value table and where they are read.
const NAMES = { KNDNR: 'KNA1', ARTNR: 'MARA', FKART: 'TVFK', BUKRS: 'T001', KOKRS: 'TKA01', WERKS: 'T001W', GSBER: 'TGSB', VKORG: 'TVKO', VTWEG: 'TVTW', SPART: 'TSPA', PRCTR: 'CEPC', PPRCTR: 'CEPC', KAUFN: 'VBUK', AUFNR: 'AUFK', PSPNR: 'PRPS' };

export function settings(sys, c, { by, r, creator }) {
  const { db } = sys, it = (t, ...rows) => put(sys, t, ...rows), later = creator(c, r, '20190612', 'basis'), companies = c.companies.map(x => x.bukrs);
  // ---- The operating concern: Indian rupees, April to March, costing-based only
  const time = { WAERS: 'INR', PERIV: c.periv, PERFLAG: '' };
  it('TKEBB', { ERKRS, BLOCKF: 4, ENSTA: '1', SAPRL: '604', MANDT: db.mandt, SYSTP: 'CUS', PATYPE: '1', CRERL: '604', CREDA: ON, PVERS: 1 }); it('TKEB', { ERKRS, SAPRL: '604', PVERS: 1, ...time, CRERL: '604', CREDA: ON, TIMESTMP: +(ON + '110000') }); it('TKEBL', { ERKRS, PALEDGER: '01', ...time, TIMESTMP: +(ON + '110000') }); it('TKEBT', { ...E, ERKRS, ERKRS_BZ: c.name.slice(0, 24) + ' group' });
  for (const [l, cur, text, short] of [['01', 'B0', 'Operating concern currency', 'Op. concern curr.'], ['02', '10', 'Company code currency', 'Company code curr.']]) { it('TKEL', { PALEDGER: l, CURTP: cur }); it('TKELT', { ...E, PALEDGER: l, LEDBO_BZ: text, LEDBO_BZ_SHORT: short }); }
  db.update('TKA01', { KOKRS: K }, { ERKRS }); db.update('TKA00', { KOKRS: K }, { ERGBR: '2' }); // KEKK, KEKE. Incoming orders (KAEIN) are not transferred.
  // ---- Fields: SAP's (TKES), the ones in use (TKEF, TKEFE), and which characteristics make a segment (TKEOE, KEQ3)
  const field = (name, x) => { const f = tables[KE(1)].byName[name] || tables[KE(4)].byName[name], own = /^(WW|VV)/.test(name), row = { FIENM: name, USGFL: { M: 'D', W: 'B' }[x.use], ROLNM: f.elem, CHTAB: f.check, ORTAB: x.from || '', ORFIE: x.from ? x.field || name : '', CQMRK: { Q: 'Q', V: 'C' }[x.kind] || '', CQFIE: { Q: 'ABSMG_ME', V: 'REC_WAERS' }[x.kind] || '', AGGDI: x.kind ? 'SUM' : '', CHNAM: own ? later : 'SAP', CHDAT: own ? '20140320' : '20090331' }; it('TKEF', row); if (!own) it('TKES', row); it('TKEFE', { ERKRS, FIENM: name }); };
  for (const n of FIXED) field(n, { use: 'M', from: NAMES[n] }); for (const x of CHARACTERISTICS) field(x.name, { use: 'M', from: x.from, field: x.name === 'WWPRD' ? 'PRDHA' : x.name }); for (const v of VALUES) field(v.name, { use: 'W', kind: v.quantity ? 'Q' : 'V' });
  for (const n of [...FIXED, ...CHARACTERISTICS.map(x => x.name)]) it('TKEOE', { ERKRS, MERKM: n, OEKZ: NOT_KEPT.includes(n) ? '' : 'X', OEKZ2: '' });
  for (const [t, v] of Object.entries(VALUE_TABLES)) for (const [k, text] of Object.entries(v.values)) { it(t, { [v.field]: k }); it(v.texts, { ...E, [v.field]: k, BEZEK: text }); }
  // ---- Derivation (KEDR): master data first, then the company's rules
  const strategy = { ...APP, KEDRSTRATID: ERKRS }; it('TKEDR', { ...strategy, APPLNAME: 'CO-PA', DRULEPREFIX: 'K9R', TRX1: 'KEDR', TRX2: 'KEDE', USE_TABLE: 'X', USE_DRULE: 'X', USE_EXIT: 'X', USE_MOVE: 'X', USE_CLEAR: 'X', USE_CHIER: 'X' }); it('TKEDRT', { ...strategy, LANG: 'E', TEXT: 'Derivation in operating concern ' + ERKRS }); it('TKEDRH', { ...strategy, VERSION: 3, MODIFIED_BY: later, MODIFIED_ON: '20190612' });
  const step = (no, method, table, text, x) => { it('TKEDRS', { ...strategy, STEP_NO: no, METHOD: method, PARAM_1: table, STEPID: no, IS_USERDEF: 'X', IS_TIMEDEP: method === 'DRULE' ? 'X' : '', MODIFIED_BY: later, MODIFIED_ON: '20190612', ...x }); it('TKEDRST', { ...strategy, STEP_NO: no, LANG: 'E', TEXT: text }); }, part = (no, kind, i, tab, name, more) => it('TKEDRSF', { ...strategy, STEP_NO: no, FIELDCLASS: kind, SEQ_NO: i + 1, IDENTIFIER: tab === KE(1) ? 'CO-PA' : '', TABNAME: tab, FIELDNAME: name, ...more });
  for (const l of LOOKUPS) { step(l.step, 'TABLE', l.table, l.text); l.keys.forEach(([k, from], i) => { part(l.step, 'K', i, l.table, k); part(l.step, 'S', i, KE(1), from, { ISMANDATORY: 'X' }); }); l.targets.forEach(([to, from], i) => { part(l.step, 'V', i, l.table, from); part(l.step, 'T', i, KE(1), to, to === 'WWPRD' ? { USEOFFSET: 'X', SUBLENGTH: 10 } : {}); }); }
  for (const u of RULES) { step(u.step, 'DRULE', u.table, u.text); u.from.forEach((f, i) => part(u.step, 'S', i, KE(1), f.field)); part(u.step, 'T', 0, KE(1), u.to); }
  for (const u of RULES) for (const x of u.rows) { const from = x.slice(0, -1), old = r.chance(0.8); it(u.table, { ...Object.fromEntries(from.flatMap((v, i) => [[`SOUR${i + 1}_FROM`, v], [`SOUR${i + 1}_TO`, v]])), VALID_FROM: '20140401', TARGET1: x.at(-1), ADDED_BY: old ? by : later, ADDED_ON: old ? '20140325' : '20190612' }); }
  // ---- Billing: conditions and quantities (KE4I, KE4M), cost estimate (KE4R), calculated costs (KE4U)
  const lost = r.pick(['K004', 'K005', 'KF00']); for (const [k, f, sign] of CONDITIONS) if (k !== lost) it('T258I', { ERKRS, KAPPLKE: 'V', KSCHL: k, WERTKOMP: f, VORZEICH: sign }); it('T258M', { SD_MENGE: 'FKLMG', ERKRS, COPA_MENGE: 'ABSMG' });
  const elehk = db.select('TCK03', { KLVAR: 'PPC1' })[0]?.ELEHK || '01'; for (const [n, f] of COMPONENTS) it('T258K', { ERKRS, ELEHK: elehk, ELEMT: n, RKE_FVKZ: '3', WERTKOMP: f });
  it('TKEVAS', { BSTRA: STRATEGY }); it('TKEVA01', { ERKRS, BWFKT: '01', VRGAR: 'F', BSTRA: STRATEGY }); it('TKEVA02', { ERKRS, BSTRA: STRATEGY, NUMMER: '01', MENGE: 'ABSMG', COPA_ERZ: 'X' }, { ERKRS, BSTRA: STRATEGY, NUMMER: '02', KAPPL: 'KE', KALSM: SHEET, MENGE: 'ABSMG' }); it('TKEVA03', { KALAW: '001', KLVAR: 'PPC1', TVERS: '01', KALPK: '2' });
  it('T681A', { KAPPL: 'KE' }); it('T681', { KVEWE: 'A', KOTABNR: ACCESS.slice(1), KAPPL: 'KE', KOTAB: ACCESS, GESTA: '6' }); it('T683', { KVEWE: 'A', KAPPL: 'KE', KALSM: SHEET }); it('T683U', { ...E, KVEWE: 'A', KAPPL: 'KE', KALSM: SHEET, VTEXT: 'Calculated costs' });
  it('T683S', { KVEWE: 'A', KAPPL: 'KE', KALSM: SHEET, STUNR: 10, ZAEHK: 0, KSCHL: '' }); it('T682', { KVEWE: 'A', KAPPL: 'KE', KOZGF: 'ZKE1' }); it('T682I', { KVEWE: 'A', KAPPL: 'KE', KOZGF: 'ZKE1', KOLNR: 10, KOTABNR: ACCESS.slice(1), KZEXL: 'X' });
  const kinds = [...new Map(RATES.map(x => [x[0], x]))]; kinds.forEach(([k, [, text, f]], i) => { it('T685', { KVEWE: 'A', KAPPL: 'KE', KSCHL: k, KOZGF: 'ZKE1' }); it('T685A', { KAPPL: 'KE', KSCHL: k, KRECH: 'A', KOAID: 'B', KKOPF: '', KPOSI: 'X' }); it('T685T', { ...E, KVEWE: 'A', KAPPL: 'KE', KSCHL: k, VTEXT: text.slice(0, 20) }); it('T683S', { KVEWE: 'A', KAPPL: 'KE', KALSM: SHEET, STUNR: 20 + 10 * i, ZAEHK: 0, KSCHL: k, STUNB: 10 }); it('T258I', { ERKRS, KAPPLKE: 'KE', KSCHL: k, WERTKOMP: f }); });
  // Rates were agreed again every April
  for (const [y0, y1, f] of [['20230401', '20240331', 0.94], ['20240401', '20250331', 1], ['20250401', '20260331', 1 + r.int(0, 8) / 100], ['20260401', FOREVER, 1 + r.int(4, 14) / 100]]) for (const [k, , , vkorg, vtweg, pct] of RATES) {
    const n = db.one('NRIV', { OBJECT: 'KONH', NRRANGENR: '01' }); if (!n) continue; const nr = pad(Math.max(+n.NRLEVEL, +n.FROMNUMBER - 1) + 1, 10); db.update('NRIV', { OBJECT: 'KONH', NRRANGENR: '01' }, { NRLEVEL: pad(+nr, 20) }); const kb = Math.round(pct * f * 100) / 10, who = creator(c, r, addDays(y0, -12), 'basis');
    it(ACCESS, { KAPPL: 'KE', KSCHL: k, VKORG: vkorg, VTWEG: vtweg, DATBI: y1, DATAB: y0, KNUMH: nr }); it('KONH', { KNUMH: nr, ERNAM: who, ERDAT: addDays(y0, -12), KVEWE: 'A', KOTABNR: ACCESS.slice(1), KAPPL: 'KE', KSCHL: k, VAKEY: vkorg + vtweg, DATAB: y0, DATBI: y1 }); it('KONP', { KNUMH: nr, KOPOS: '01', KAPPL: 'KE', KSCHL: k, KRECH: 'A', KBETR: kb, KONWA: '%' });
  }
  // ---- Finance, settlement and assessment (KEI1, KEI2, OKO7). A project's structure may be there already.
  for (const [k, text] of Object.entries(STRUCTURES)) { it('TKB9A', { ERSCH: k }); it('TKB9B', { ...E, ERSCH: k, STEXT: text.slice(0, 30) }); } it('TKEVG', { ERKRS, VRGNG: 'COIN', ERSCH: 'FI' });
  for (const t of TRANSFER) { const k = { ERSCH: t.ersch, ERZUO: t.erzuo }; it('TKB9C', k); it('TKB9D', { ...E, ...k, ZTEXT: t.text.slice(0, 30) }); it('TKB9G', { ...k, KOKRS: K, VALMIN: t.min, VALMAX: t.max, ABKAT: t.abkat }); it('TKB9F', { ...k, ERKRS, MWKZ: '1', FVKZ: '3', WRTFLD: t.field }); }
  const TO = { FERT: { ABMAT: '1' }, RPOH: { ABKST: '1', ABAUF: '1', ABANL: '1', ABSAK: '1' }, RPINV: { ABANL: '1', ABKST: '1' }, RPAUC: { ABANL: '2', ABKST: '1' }, 40: { ABKST: '1', ABAUF: '1' }, ZPS_CO: { ABKST: '1' }, ZPS_IM: { ABANL: '1', ABKST: '1' } };
  for (const [p, ersch, varia, eo] of PROFILES) it('TKB1A', { APROF: p, HPROZ: 'X', MAXBR: 99, PROZE: 'X', AQZIF: 'X', BETRA: p === 'RPOH' ? 'X' : '', KOVOR: { FERT: 'MA' }[p] || 'KS', BLART: 'AA', RESAU: 24, ERSCH: ersch, VARIA: varia, ABBOB: eo === '1' ? '1' : '', ...TO[p] });
  // ---- Record types and number ranges (KEN1, KEN2)
  const NR = { A: '01', B: '02', C: '03', D: '04', E: '01', F: '05', G: '01', H: '01' }; for (const [k, text] of Object.entries(RECORD_TYPES)) { it('TVGA', { VRGAR: k }); it('TVGAT', { ...E, VRGAR: k, VRGARX: text.slice(0, 20).trim() }); it('TVGAI', { ERKRS, VRGAR: k, NUMKI: NR[k] }); it('TVGAP', { ERKRS, VRGAR: k, NUMKI: '01' }); }
  for (const n of ['01', '02', '03', '04', '05']) range(sys, 'COPA_IST', n, +n * 1e8, String(+n * 1e8 + 99999999).padStart(10, '0'), { sub: ERKRS, level: n === '01' ? 0 : +n * 1e8 + { '02': r.int(400, 1800), '03': r.int(20000, 60000), '04': r.int(150, 700), '05': r.int(60000, 110000) }[n] });
  range(sys, 'COPA_PLAN', '01', 1, '0099999999', { sub: ERKRS, level: r.int(100, 900) }); range(sys, 'COPA_OBJ', '01', 1, '0999999999', { sub: ERKRS, level: r.int(90000, 220000) });
  for (const v of ['000', '001']) it('TKEVS', { VERSI: v, ERKRS, BEPLBA: 'X', BEBUBA: '', KURST: 'M', PALEDGER: '01' });
  // ---- Assessment (KEU1): the cost element, and a cycle for each company
  glAccount(sys, { saknr: +ASSESSED, text: 'Assessment to profitability analysis', cost: '42', by, on: ON });
  const forgotten = r.pick(['109700', '101700', '103100', '101500', '109400']), seen = {}; for (const s of COPA_CYCLES) {
    if (!companies.includes(s.bukrs)) continue; const id = { TAB: DIVIDE, CYCLE: s.cycle, SDATE: '20241201' }, SEQNR = seen[s.cycle] = (seen[s.cycle] || 0) + 1, key = { ...id, SEQNR }, own = (kind, name, values) => values.forEach(([a, b = ''], n) => it('T811K', { ...key, SETKIND: kind, POS: n + 1, FIELD: name, VALMIN: a, VALMAX: b }));
    it('T811C', { ...id, EDATE: FOREVER, CRDATE: '20241126', PUSER: later, MODDATE: '20241126', MODUSER: later, ALART: 'U', IPKNZ: 'I', NEGTEST: 1, KUMUFLAG: 'X', RKE_SPLIT: '' });
    it('T811S', { ...key, NAME: s.name, SEQPOS: SEQNR, SRULE: '1', RRULE: '1', NEGTEST: 1, SPERCENT: 100, ASACC: ASSESSED, PAFLDF: s.field, PAFLDG: s.field, RRFELD1: s.by }); own('1', 'KSTAR', [['0000200000', '0000699999']]); own('2', 'KOSTL', s.from.filter(x => x !== forgotten).map(x => [acc(x)])); LEVEL.forEach((f, n) => it('T811K', { ...key, SETKIND: '3', POS: n + 1, FIELD: f, VALMIN: '', VALMAX: { VKORG: 'ZZZZ', VTWEG: 'ZZ', KDGRP: 'ZZ', WWPRD: 'ZZZZZZZZZZ' }[f] })); own('4', 'WERTFELD', [[s.by]]);
  }
  // ---- Top-down distribution (KE28)
  const td = { ...APP, TABNAME: KE(1) }; it('TKETD1', { ...td, VTPRFL: 'MKTG', REVRGAR: 'F', TDVERF: '2', WFZUO: 'MKTG' }); it('TKETD1T', { ...td, VTPRFL: 'MKTG', LANGU: 'E', TEXT: 'Campaigns to regions' }); for (const f of ['WWREG', 'WWPRD']) it('TKETD11', { ...td, VTPRFL: 'MKTG', VFNAM: f }); it('TKETD2', { ...td, WFZUO: 'MKTG' }); it('TKETD21', { ...td, WFZUO: 'MKTG', WFNAM: 'VVMKT', RFNAM: 'ERLOS' });
  return { lost };
}

// Called when the customers are there. When the rules were entered, somebody left out a state with customers, and another one that nobody has needed so far. Which ones differs from company to company.
export function gaps(sys, r) {
  const { db } = sys, table = RULES[0].table, count = new Map(db.query(`SELECT "LAND1"||'|'||"REGIO" k, COUNT(*) n FROM "KNA1" WHERE "LAND1"='IN' AND "KTOKD"<>'' GROUP BY 1`).map(x => [x.k, x.n])), all = [...count.values()].reduce((s, n) => s + n, 0), states = RULES[0].rows.filter(x => x[0] === 'IN' && !['12', '13'].includes(x[1])).map(x => `IN|${x[1]}`);
  const used = states.filter(k => count.get(k) >= 3 && count.get(k) < all * 0.12), unused = states.filter(k => !count.get(k)), drop = k => k && db.delete(table, { SOUR1_FROM: 'IN', SOUR2_FROM: k.slice(3) }); const gap = used.length ? r.pick(used) : '', spare = unused.length ? r.pick(unused) : ''; drop(gap); drop(spare); return { gap, spare };
}
