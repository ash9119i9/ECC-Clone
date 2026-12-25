// Everything around the business data: custom programs and their index, transports, add-ons, the dictionary tables,
// jobs, destinations, partner profiles, output settings. postHistory() adds the job runs and messages of the two years.
import { readFileSync } from 'node:fs';
import { tables, initial, custom } from '../core/dictionary.js';
import { addDays, pad, weekday, fiscal } from '../core/util.js';
import { build, sources as catalogueSources, functionGroups } from './abap/catalogue.js';
import { statements, references } from './abap/parse.js';
import { packages, packageOf as newPackage, tablePackage, mainOf, readers, registerCode, followUsage, sourceTruth, team } from './custom.js';
import { transports, packagesOfSap } from './transports.js';
import { roleChanges, rights } from './rights.js';
export { sources } from './abap/catalogue.js';
// Fixed values of the domains our tables use, from sapdatasheet.org: { DOMAIN: [[from, to, text], ...] }
const domains = JSON.parse(readFileSync(new URL('./domains.json', import.meta.url)));

const by = (a, f) => Map.groupBy(a, f), WMS = 'WMSPRD', OWN = 'PRDCLNT800', BATCH = 'BATCHUSER';
const later = (t, s) => { const n = Math.min(86399, Math.max(0, +t.slice(0, 2) * 3600 + +t.slice(2, 4) * 60 + +t.slice(4) + s)); return pad(Math.floor(n / 3600), 2) + pad(Math.floor(n / 60) % 60, 2) + pad(n % 60, 2); };
export const networkOf = c => `${c.name.toLowerCase().replace(/[^a-z0-9]/g, '')}.local`;
const insideBatch = (sys, fn) => sys.inLuw ? fn() : sys.batch(fn);
// Another part may have written the row already. Then that one stays.
const putter = db => (t, row) => { const k = Object.fromEntries(tables[t].keys.filter(f => f !== db.client(tables[t])).map(f => [f, row[f] ?? initial(tables[t].byName[f])])); if (!db.one(t, k)) db.insert(t, row); };

const ADDONS = [['INVOFLOW', 'KSTL', 'Kestrel InvoFlow: invoice scanning and workflow', '620'], ['PAYLINQ', 'PLNQ', 'PayLinq: bank connection', '310'], ['GSTWORKS', 'GSTW', 'GSTWorks: tax filing', '420'], ['LABELPRO', 'LBLP', 'LabelPro: barcode labels', '250'], ['VENDHUB', 'VHUB', 'VendHub: vendor portal', '510']];
const STEPS = { OPEN_REC: ['ZMM_OPEN_RECEIPTS', 'daily', '063000', { s_werks: '1010' }], MIS_SPEND: ['ZMM_SPEND_PLANT', 'monthly', '020500', null], STOCK_TO_WMS: ['ZMM_STOCK_FILE', 'daily', '220000', { s_werks: '1010' }], WMS_RETRY: ['ZMM_WMS_RETRY', 'daily', '121500', { p_days: 2 }], USER_AUDIT: ['ZRP_USER_LASTLOGON', 'monthly', '033000', { p_days: 90 }], JOB_MONITOR: ['ZRP_JOB_MONITOR', 'daily', '070000', {}] };

export function landscape(sys, c) {
  const { db } = sys, cat = build(sys.seed), r = sys.rng.fork('landscape'), put = putter(db), truth = t => sys.truth?.push({ sub: 'code', ...t }), id = n => cat.byId[n], objects = cat.objects, dev = i => cat.people[i % 5];
  sys.sources = catalogueSources(sys.seed);
  insideBatch(sys, () => {
    // --- Software
    const std = 'SAP_BASIS 750 0026 S,SAP_ABA 750 0026 S,SAP_GWFND 750 0026 S,SAP_UI 754 0011 S,PI_BASIS 750 0026 S,ST-PI 740 0022 S,SAP_BW 750 0026 S,SAP_AP 750 0008 R,WEBCUIF 748 0020 R,SAP_BS_FND 748 0020 R,SAP_APPL 618 0021 R,SAP_HR 608 0105 R,EA-APPL 618 0021 R,EA-FINSERV 618 0021 R,EA-HR 608 0105 R,SAP_FIN 618 0021 R'.split(',').map(x => x.split(' '));
    for (const [COMPONENT, RELEASE, EXTRELEASE, COMP_TYPE] of std) put('CVERS', { COMPONENT, RELEASE, EXTRELEASE, COMP_TYPE });
    const addons = r.shuffle(ADDONS).slice(0, r.int(1, 2)), pk = d => ({ ZMM: 'ZMM', ZFI: 'ZFI', ZRP: 'ZRP', ZT: '$TMP' })[d];
    const devclass = (n, text, user, on, x = {}) => put('TDEVC', { DEVCLASS: n, CTEXT: text, AS4USER: user, CREATED_BY: user, CREATED_ON: on, CHANGED_BY: user, CHANGED_ON: on, DLVUNIT: 'HOME', PDEVCLASS: 'ZDEV', KORRFLAG: 'X', ...x });
    devclass('$TMP', 'Temporary objects', 'SAP', '20140101', { DLVUNIT: 'LOCAL', PDEVCLASS: '', KORRFLAG: '' });
    const packageOf = o => o.more ? newPackage(o) : /^ZTEST/.test(o.name) ? '$TMP' : o.id === 'ZXM08U16' || /^(Z|Y)(FI|F)/.test(o.id) || o.id.startsWith('Z_FI') ? 'ZFI' : o.id.startsWith('ZRP') || o.id.startsWith('Z_RP') ? 'ZRP' : pk('ZMM');
    const tadir = (OBJECT, OBJ_NAME, AUTHOR, DEVCLASS, CREATED_ON) => put('TADIR', { PGMID: 'R3TR', OBJECT, OBJ_NAME, AUTHOR, DEVCLASS, CREATED_ON, SRCSYSTEM: DEVCLASS[0] === '/' ? 'EXT' : 'DEV', MASTERLANG: 'E', COMPONENT: 'HOME' });
    const trdir = (NAME, SUBC, o, x = {}) => put('TRDIR', { NAME, SUBC, CNAM: o.by, CDAT: o.on, UNAM: o.chgBy || o.by, UDAT: o.chg, VERN: '000001', RSTAT: 'K', RLOAD: 'E', FIXPT: 'X', UCCHECK: 'X', SDATE: o.chg, IDATE: o.chg, STIME: '120000', ITIME: '120000', ...x });
    packages(devclass, tadir, dev);
        for (const [comp, ns, text, rel] of addons) {
      const p = `/${ns}/`, on = addDays('20160101', r.int(0, 1500)); put('CVERS', { COMPONENT: comp, RELEASE: rel, EXTRELEASE: pad(r.int(1, 9), 4), COMP_TYPE: 'A' });
      devclass(p + 'MAIN', text, ns, on, { DLVUNIT: comp, NAMESPACE: p, PDEVCLASS: '' });
      ['MAIN', 'MONITOR', 'CUSTOMIZE', 'UPDATE', 'REPORT01', 'REPORT02', 'CLEANUP'].slice(0, r.int(4, 7)).forEach(x => { tadir('PROG', p + x, ns, p + 'MAIN', on); trdir(p + x, '1', { by: ns, on, chg: on }); put('TRDIRT', { NAME: p + x, SPRSL: 'E', TEXT: `${text.split(':')[0]} ${x.toLowerCase()}` }); });
      put('TSTC', { TCODE: p + 'START', PGMNA: p + 'MAIN', DYPNO: '1000' }); put('TSTCT', { SPRSL: 'E', TCODE: p + 'START', TTEXT: text.split(':')[0].slice(0, 36) });
      truth({ sub: 'software', kind: 'ADDON_BLOCKER', key: comp, objects: [comp, p], fact: `${comp} ${rel} (${text}) is a third-party add-on with its own namespace ${p}. The conversion stops until the vendor gives a version or an uninstall plan`, expected: 'ask vendor', confidence: 'high', note: 'CVERS, TDEVC. SUM checks every installed component' });
    }

    // --- Programs, function modules, their index and transactions
    const groups = by(objects.filter(o => o.t === 'F'), o => functionGroups(o.name)), isTable = n => n in tables, where = new Map(), T100 = new Set(['00001']);
    for (const [g, list] of groups) {
      const o = { ...list[0], on: list.map(x => x.on).sort()[0], chg: list.map(x => x.chg).sort().at(-1) }, p = packageOf(list[0]); tadir('FUGR', g, o.by, p, o.on);
      trdir('SAPL' + g, 'F', o); trdir(`L${g}TOP`, 'I', o); trdir(`L${g}UXX`, 'I', o); put('TRDIRT', { NAME: 'SAPL' + g, SPRSL: 'E', TEXT: list[0].title }); for (const i of ['TOP', 'UXX']) put('D010INC', { MASTER: 'SAPL' + g, INCLUDE: `L${g}${i}` });
      list.forEach((f, i) => { const inc = `L${g}U${pad(i + 1, 2)}`; where.set(f.id, { inc, main: 'SAPL' + g }); trdir(inc, 'I', f); put('D010INC', { MASTER: 'SAPL' + g, INCLUDE: inc }); put('TFDIR', { FUNCNAME: f.name, PNAME: 'SAPL' + g, INCLUDE: pad(i + 1, 2), FMODE: f.remote ? 'R' : '' }); put('TFTIT', { SPRAS: 'E', FUNCNAME: f.name, STEXT: f.title }); put('ENLFDIR', { FUNCNAME: f.name, AREA: g, ACTIVE: 'X' }); });
    }
    // SAP's own part of the user exit, and the project that switches it on.
    const ex = id('ZXM08U16'); put('TFDIR', { FUNCNAME: 'EXIT_SAPLMRMP_010', PNAME: 'SAPLXM08', INCLUDE: '16' }); put('TFTIT', { SPRAS: 'E', FUNCNAME: 'EXIT_SAPLMRMP_010', STEXT: 'Customer exit: logistics invoice verification, check of header data' }); put('ENLFDIR', { FUNCNAME: 'EXIT_SAPLMRMP_010', AREA: 'XM08', ACTIVE: 'X' });
    put('MODACT', { NAME: 'ZLIV', TYP: '', MEMBER: 'LMR1M001', DEVCLASS: 'ZFI' }); put('MODACT', { NAME: 'ZLIV', TYP: '', MEMBER: '', DEVCLASS: 'ZFI' }); tadir('CMOD', 'ZLIV', ex.by, 'ZFI', ex.on); put('MODATTR', { NAME: 'ZLIV', CNAM: ex.by, CDAT: ex.on, UNAM: ex.by, UDAT: ex.on, STATUS: 'A', ANAM: ex.by, ADAT: ex.on }); put('MODTEXT', { SPRSL: 'E', NAME: 'ZLIV', MODTEXT: 'Invoice verification' }); tadir('SXCI', 'ZME_PROCESS_PO', id('ZCL_IM_ME_PROCESS_PO').by, 'ZMM', id('ZCL_IM_ME_PROCESS_PO').on);
    put('D010INC', { MASTER: 'SAPLXM08', INCLUDE: 'ZXM08U16' });
    const refs = new Map();
    for (const o of objects) {
      const cp = o.name.padEnd(30, '=') + 'CP', cm = o.name.padEnd(30, '=') + 'CM001', w = where.get(o.id) ?? (o.t === 'C' ? { inc: cm, main: cp } : { inc: o.name, main: o.id === 'ZXM08U16' ? 'SAPLXM08' : mainOf(o) ?? o.name }), p = packageOf(o);
      const parts = o.t === 'C' ? classParts(o) : [];
      if (o.t === 'C') { tadir('CLAS', o.name, o.by, p, o.on); trdir(cp, 'K', o); for (const y of parts) { trdir(y.inc, 'I', o); put('D010INC', { MASTER: cp, INCLUDE: y.inc }); if (y.method) put('TMDIR', { CLASSNAME: o.name, METHODINDX: y.nr, METHODNAME: y.method }); } put('TRDIRT', { NAME: cp, SPRSL: 'E', TEXT: o.title }); }
      if (o.t === 'P' || o.t === 'I') { tadir('PROG', o.name, o.by, p, o.on); trdir(o.name, o.subc || (o.t === 'I' ? 'I' : '1'), o); put('TRDIRT', { NAME: o.name, SPRSL: 'E', TEXT: o.title }); }
      if (o.tcode) { put('TSTC', { TCODE: o.tcode, PGMNA: o.name, DYPNO: o.subc === 'M' ? '0100' : '1000' }); put('TSTCT', { SPRSL: 'E', TCODE: o.tcode, TTEXT: o.title.slice(0, 36) }); tadir('TRAN', o.tcode, o.by, p, o.on); }
      refs.set(o.id, references(o.text, isTable));
      for (const { inc, text } of parts.length ? parts : [{ inc: w.inc, text: o.text }]) {
      const x = parts.length ? references(text, isTable) : refs.get(o.id), cross = (TYPE, NAME) => put('CROSS', { TYPE, NAME, PROG: w.main, INCLUDE: inc, STATE: '' }), gt = (OTYPE, NAME) => put('WBCROSSGT', { OTYPE, NAME, INCLUDE: inc, DIRECT: 'X' });
      for (const t of x.tables) { gt('TY', t); put('D010TAB', { MASTER: w.main, TABNAME: t }); } for (const y of x.classes) if (y !== o.name) gt('TY', y);
      for (const f of x.functions) cross('F', f); for (const y of x.programs) cross('R', y); for (const y of x.tcodes) cross('T', y); for (const y of x.performs) cross('U', y.split('|')[1].slice(0, 30)); for (const y of x.auth) cross('A', y); for (const y of x.params) cross('P', y); for (const y of x.messages) { cross('N', y); T100.add(y); }
      for (const i of x.includes) put('D010INC', { MASTER: w.main, INCLUDE: i });
      }
    }
    // The includes that hold the source of function groups and classes, as SE38 shows them.
    for (const [g, list] of groups) {
      const n = i => `L${g}${i}`, units = list.map(f => where.get(f.id).inc); list.forEach((f, i) => sys.sources.set(units[i], f.text)); sys.sources.set(n('TOP'), `FUNCTION-POOL ${g.toLowerCase()}.\n`); sys.sources.set(n('UXX'), units.map(u => `INCLUDE ${u}.\n`).join('')); sys.sources.set('SAPL' + g, `  INCLUDE ${n('TOP')}.\n  INCLUDE ${n('UXX')}.\n`); }
    for (const o of objects) if (o.t === 'C') { const parts = classParts(o); sys.sources.set(o.name.padEnd(30, '=') + 'CP', `CLASS-POOL.\n${parts.map(y => `  INCLUDE ${y.inc}.\n`).join('')}`); for (const y of parts) sys.sources.set(y.inc, y.text); }
    for (const l of readFileSync(new URL('./messages.txt', import.meta.url), 'utf8').split('\n')) { const m = l.match(/^(\w+) (\d{3}) (.*)$/); if (m) put('T100', { SPRSL: 'E', ARBGB: m[1], MSGNR: m[2], TEXT: m[3] }); }
    // The duplicate invoice check is set to an error, online and in batch input.
    for (const [ARBGB, MSGNR] of [['F5', '117'], ['M8', '462']]) put('T100C', { ARBGB, MSGNR, UNAME: '', MSGTS: 'E', MSGTB: 'E' });

    registerCode(c.end, cat, put, tadir, r.fork('custom')); readers(sys, c); sys.codeRefs = refs;
    // --- Own tables: made shortly before the first program that uses them. Transports.
    sys.customTableDates = {}; for (const [n, t] of Object.entries(custom.tables)) { const first = objects.filter(o => refs.get(o.id).tables.has(n)).map(o => o.on).sort()[0], d = first ? addDays(first, -r.int(1, 20)) : addDays('20140310', r.int(0, 1200)); sys.customTableDates[n] = d < '20140303' ? '20140303' : d; }
    packagesOfSap(sys, c, put, r.fork('sp'));
    const events = [['20170628', 'GST: tax procedure and conditions'], ['20170703', 'GST: tax accounts'], ['20190605', 'Warehouse system: partner profiles'], ['20210405', 'Tolerance limits invoice'], ['20220112', 'Payment terms'], ['20230718', 'New plant data'], ['20240902', 'Release strategy']].map(([d, t]) => [d, r.pick(team(cat, c.end).filter(x => !x.to || x.to >= d)).id, t, [['R3TR', 'TABU', d < '2018' ? 'KONP' : d < '2020' ? 'EDP21' : d < '2022' ? 'T169G' : d < '2023' ? 'T052' : 'T16FS']], null, { TRFUNCTION: 'W', KORRDEV: 'CUST' }]);
    transports(sys, c, cat, r.fork('transports'), { events, put, tadir, refs });
    roleChanges(sys, c, r.fork('roles'));

    dictionaryTables(sys, cat, put, tadir);
    settings(sys, c, cat, r, put, truth);
    plan(sys, c, cat, truth);
  });
  return sys;
}

// The includes of a class: public, protected and private section, then one for each method. Methods count 001 to 009, then 00A, as SAP does.
function classParts(o) {
  const at = o.text.search(/^\s*CLASS\s+\S+\s+IMPLEMENTATION/im), def = o.text.slice(0, at), cut = [...def.matchAll(/^\s*(PUBLIC|PROTECTED|PRIVATE) SECTION\s*\./gim)], name = o.name.padEnd(30, '=');
  const parts = [['CU', 'PUBLIC'], ['CO', 'PROTECTED'], ['CI', 'PRIVATE']].map(([x, w], n) => { const i = cut.findIndex(m => m[1].toUpperCase() === w), text = i < 0 ? `${w} SECTION.\n` : def.slice(cut[i].index, cut[i + 1]?.index).replace(/^\s*ENDCLASS\s*\.\s*$/im, '').replace(/^\n+|\s+$/g, '') + '\n'; return { inc: name + x, text: n ? text : def.slice(0, cut[0]?.index).trim() + '\n' + text }; });
  return [...parts, ...[...o.text.slice(at).matchAll(/^\s*METHOD\s+([^\s.]+)[\s\S]*?^\s*ENDMETHOD\s*\./gim)].map((m, i) => ({ inc: `${name}CM${(i + 1).toString(36).toUpperCase().padStart(3, '0')}`, method: m[1].toUpperCase(), nr: i + 1, text: m[0].replace(/^\n+/, '') + '\n' }))];
}

// ---- DD02L, DD02T, DD03L, DD04L and so on for every table, with the own tables and own fields -----------------
function dictionaryTables(sys, cat, put, tadir) {
  const { db } = sys;
  const itype = t => ({ CHAR: 'C', CLNT: 'C', LANG: 'C', CUKY: 'C', UNIT: 'C', LCHR: 'C', LRAW: 'X', RAW: 'X', NUMC: 'N', ACCP: 'N', DATS: 'D', TIMS: 'T', CURR: 'P', QUAN: 'P', DEC: 'P', FLTP: 'F', INT1: 'b', INT2: 's', INT4: 'X' })[t] ?? 'C', elems = new Map();
  for (const t of Object.values(tables)) for (const f of t.fields) if (f.elem && !elems.has(f.elem)) elems.set(f.elem, f);
  const by = n => tables[n].by && cat.rename(tables[n].by), on = n => sys.customTableDates[n];
  for (const n of Object.keys(custom.tables)) tadir('TABL', n, by(n), tablePackage(n), on(n));
  const width = f => ({ CURR: 1, QUAN: 1, DEC: 1 })[f.type] ? Math.floor(f.len / 2) + 1 : f.type === 'INT4' ? 4 : f.type === 'FLTP' ? 8 : f.type === 'INT2' ? 2 : f.type === 'INT1' ? 1 : Math.min(f.len, 999999);
  const E = { AS4LOCAL: 'A', DDLANGUAGE: 'E' };
  const fieldRow = (TABNAME, f, i) => db.insert('DD03L', { TABNAME, FIELDNAME: f.name, AS4LOCAL: 'A', POSITION: i, KEYFLAG: f.key ? 'X' : '', ROLLNAME: f.elem, CHECKTABLE: (f.check || '').length > 30 ? '' : f.check, INTTYPE: itype(f.type), INTLEN: width(f) * ('CNDT'.includes(itype(f.type)) ? 2 : 1), NOTNULL: f.key ? 'X' : '', DATATYPE: f.type, LENG: f.len, DECIMALS: f.dec, DOMNAME: f.domain, COMPTYPE: f.elem ? 'E' : '', ADMINFIELD: f.append && f.append !== TABNAME ? '1' : '0', DBPOSITION: i });
  // Structures with the own fields: SAP's prepared includes (CI_) and appends.
  for (const [n, x] of Object.entries(custom.structures)) { const user = cat.rename(x.by); put('DD02L', { TABNAME: n, AS4LOCAL: 'A', TABCLASS: x.kind === 'CI' ? 'INTTAB' : 'APPEND', SQLTAB: x.kind === 'CI' ? '' : x.table, AS4USER: user, AS4DATE: x.on, AS4TIME: '120000', MASTERLANG: 'E', EXCLASS: 0 }); put('DD02T', { TABNAME: n, ...E, DDTEXT: x.text }); x.fields.forEach((f, i) => fieldRow(n, f, i + 1)); tadir('TABL', n, user, tablePackage({ EKKO: 'ZMM', EKPO: 'ZMM', MARA: 'ZMM', LFA1: 'ZMM', KNA1: 'ZSD', VBAK: 'ZSD', LIKP: 'ZSD', AUFK: 'ZPM' }[x.table] ?? 'ZFI'), x.on); }
  for (const t of Object.values(tables)) {
    put('DD02L', { TABNAME: t.name, AS4LOCAL: 'A', TABCLASS: /^[A-Z]+$/.test(t.category) ? t.category : 'TRANSP', SQLTAB: { BSEG: 'RFBLG', BSET: 'RFBLG', KONV: 'KOCLU', CDPOS: 'CDCLS', REGUP: 'REGUC', MHND: 'MAHNC', EDID4: 'EDI40' }[t.name] ?? (t.category === 'POOL' ? 'ATAB' : ''), CLIDEP: t.fields[0].type === 'CLNT' ? 'X' : '', CONTFLAG: t.delivery, MAINFLAG: 'X', ACTFLAG: '', AS4USER: by(t.name) ?? 'SAP', AS4DATE: on(t.name) ?? '20140101', AS4TIME: '120000', MASTERLANG: 'E', EXCLASS: t.by ? 0 : 1 });
    put('DD02T', { TABNAME: t.name, ...E, DDTEXT: (t.text || (t.by ? '' : t.name)).slice(0, 60) });
    let pos = 0, last = ''; for (const f of t.fields) {
      if (f.append && f.append !== last) { const x = custom.structures[last = f.append]; db.insert('DD03L', { TABNAME: t.name, FIELDNAME: x.kind === 'CI' ? '.INCLUDE' : '.INCLU--AP', AS4LOCAL: 'A', POSITION: ++pos, PRECFIELD: f.append, ADMINFIELD: '0', COMPTYPE: 'S' }); }
      fieldRow(t.name, f, ++pos);
    }
  }
  // Foreign keys. KEY: part of the table's own key. TEXT: a text table, whose key is the key of the checked table plus the language.
  for (const t of Object.values(tables)) for (const f of t.fields) if (f.check && f.check !== '*' && f.check.length <= 30) {
    const own = t.fields.filter(x => x.key), of = tables[f.check]?.fields.filter(x => x.key) ?? [], text = f.key && of.length && own.length === of.length + 1 && own.some(x => x.type === 'LANG') && !of.some(x => x.type === 'LANG');
    db.insert('DD08L', { TABNAME: t.name, FIELDNAME: f.name, AS4LOCAL: 'A', CHECKTABLE: f.check, FRKART: text ? 'TEXT' : f.key ? 'KEY' : 'REF', CARDLEFT: '1', CARD: 'CN' });
  }
  const doms = new Map(); for (const t of Object.values(tables)) for (const f of t.fields) if (f.domain && !doms.has(f.domain)) doms.set(f.domain, f); const inUse = new Set(doms.keys());
  for (const [n, x] of Object.entries(custom.elements)) if (x.values?.length) x.values.forEach(([v, text], i) => { const k = { DOMNAME: n, AS4LOCAL: 'A', VALPOS: i + 1, DOMVALUE_L: v }; db.insert('DD07L', k); db.insert('DD07T', { ...k, DDLANGUAGE: 'E', DDTEXT: text }); });
  // Data elements and domains: SAP's in one line each, the own ones with author and date.
  const out = f => ({ CURR: f.len + Math.ceil(f.len / 3), QUAN: f.len + Math.ceil(f.len / 3), DEC: f.len + 2, DATS: 10, TIMS: 8 })[f.type] ?? f.len, mine = n => { const x = custom.elements[n]; return x ? { AS4USER: cat.rename(x.by), AS4DATE: '20140318' } : { AS4USER: 'SAP', AS4DATE: '20140101' }; };
  for (const [n, f] of doms) if (n.length <= 30) put('DD01L', { DOMNAME: n, AS4LOCAL: 'A', DATATYPE: f.type, LENG: f.len, OUTPUTLEN: out(f), DECIMALS: f.dec, VALEXI: domains[n] || custom.elements[n]?.values?.length ? 'X' : '', ...mine(n), AS4TIME: '120000', DOMMASTER: custom.elements[n] ? 'E' : 'D' });
  for (const [n, x] of Object.entries(custom.elements)) { put('DD01T', { DOMNAME: n, ...E, DDTEXT: x.text }); tadir('DTEL', n, cat.rename(x.by), 'ZDEV', '20140318'); tadir('DOMA', n, cat.rename(x.by), 'ZDEV', '20140318'); }
  for (const [n, f] of elems) if (n.length <= 30) put('DD04L', { ROLLNAME: n, AS4LOCAL: 'A', DOMNAME: f.domain, DATATYPE: f.type, LENG: f.len, DECIMALS: f.dec, OUTPUTLEN: out(f), ...mine(n), AS4TIME: '120000', DTELMASTER: custom.elements[n] ? 'E' : 'D', ENTITYTAB: '' });
  for (const [DOMNAME, values] of Object.entries(domains)) if (inUse.has(DOMNAME)) values.forEach(([DOMVALUE_L, DOMVALUE_H, text], i) => { const k = { DOMNAME, AS4LOCAL: 'A', VALPOS: i + 1, DOMVALUE_L }; db.insert('DD07L', { ...k, DOMVALUE_H }); db.insert('DD07T', { ...k, DDLANGUAGE: 'E', DDTEXT: text.slice(0, 60) }); });
  for (const [n, f] of elems) if (n.length <= 30) put('DD04T', { ROLLNAME: n, ...E, DDTEXT: (f.text || n).slice(0, 60), REPTEXT: (f.text || n).slice(0, 55), SCRTEXT_S: (f.text || n).slice(0, 10), SCRTEXT_M: (f.text || n).slice(0, 20), SCRTEXT_L: (f.text || n).slice(0, 40) });
}

// ---- Settings that connect programs with the rest: TVARVC, output, destinations, partners, jobs, variants ------
function settings(sys, c, cat, r, put, truth) {
  const { db } = sys, id = n => cat.byId[n], P = cat.prefix.FI;
  // The list of closing checks. One entry may name a program that was removed long ago.
  const list = cat.objects.filter(o => o.list).map(o => o.name); if (r.chance(.6)) list.splice(r.int(0, list.length), 0, P + r.pick(['EXCISE_CHECK', 'VAT_CHECK', 'CASH_CHECK']));
  cat.params.forEach(([PROGNAME, PARAM, SEQ, VALUE, TEXT]) => put('ZCA_PARAM', { PROGNAME, PARAM, SEQ, VALUE, TEXT: String(TEXT ?? '').slice(0, 40), AEDAT: '20190612', AENAM: cat.people[1] }));
  list.forEach((LOW, i) => put('TVARVC', { NAME: `${P}PERIOD_CHECKS`, TYPE: 'S', NUMB: i, SIGN: 'I', OPTI: 'EQ', LOW }));
  const banks = [...new Set(db.select('T012', {}, { order: 'BUKRS, HBKID' }).map(b => b.HBKID))]; sys.payFormat = {};
  (banks.length ? banks : ['BANK1']).forEach((b, i) => { const f = i && id('Z_FI_PAYFILE_FIXED')?.fmt ? 'Z_FI_PAYFILE_FIXED' : 'Z_FI_PAYFILE_NEFT'; sys.payFormat[b] = f; put('TVARVC', { NAME: `${P}PAYFILE_${b}`, TYPE: 'P', LOW: f }); });
  put('TVARVC', { NAME: `${P}CLOSING_YEAR`, TYPE: 'P', LOW: '2025' }); put('TVARVC', { NAME: `${cat.prefix.MM}STOCK_PLANTS`, TYPE: 'S', NUMB: 0, SIGN: 'I', OPTI: 'EQ', LOW: '1010' });
  // Purchase order output: our own print program, EDI for some vendors, and SAP's reminder.
  put('TNAPR', { KSCHL: 'NEU', NACHA: '1', KAPPL: 'EF', PGNAM: id('ZMM_PO_PRINT').name, RONAM: 'ENTRY_NEU', FONAM: 'ZMEDRUCK', FORMTYPE: '' }); put('TNAPR', { KSCHL: 'NEU', NACHA: '6', KAPPL: 'EF', PGNAM: 'RSNASTED', RONAM: 'EDI_PROCESSING' }); put('TNAPR', { KSCHL: 'MAHN', NACHA: '1', KAPPL: 'EF', PGNAM: 'SAPFM06P', RONAM: 'ENTRY_MAHN', FONAM: 'MEDRUCK' });
  // The own print programs took over standard output types. The slips of the stores have types of their own.
  for (const o of cat.objects.filter(o => o.kind === 'form' && o.kschl && o.use)) {
    const key = { KSCHL: o.kschl, NACHA: '1', KAPPL: o.kappl }, set = { PGNAM: o.name, RONAM: 'ENTRY', FONAM: o.script === 'F' ? '' : o.form.slice(0, 16), SFORM: o.script === 'F' ? o.form : '', FORMTYPE: o.script === 'F' ? '1' : '' }; if (db.one('TNAPR', key)) db.update('TNAPR', key, set); else put('TNAPR', { ...key, ...set });
    if (o.kappl === 'ME') { const k = { KAPPL: 'ME', KSCHL: o.kschl }; put('T685', { KVEWE: 'B', ...k, KOZGF: '' }); put('T685T', { SPRAS: 'E', KVEWE: 'B', ...k, VTEXT: o.title.slice(0, 20) }); put('T685B', { ...k, VSZTP: '4', NACHA: '1' }); }
  }
  // Documents still carry the names of the old transactions, which start the same programs.
  for (const [TCODE, PGMNA, DYPNO, TTEXT] of [['VL02', 'SAPMV50A', '0101', 'Change Outbound Delivery'], ['MB01', 'SAPMM07M', '0200', 'Post Goods Receipt for PO'], ['ML81', 'RM11RL00', '1000', 'Maintain Service Entry Sheet'], ['CO11', 'SAPLCORU', '0100', 'Enter Time Ticket']]) { put('TSTC', { TCODE, PGMNA, DYPNO }); put('TSTCT', { SPRSL: 'E', TCODE, TTEXT }); }
  // Destinations. The hosts stand in the company's own network.
  const host = n => `${n}.${networkOf(c)}`, opt = (h, x = '') => `H=${h},S=00,M=800,U=RFCUSER,Z=,L=EN,${x}`, dest = (RFCDEST, RFCTYPE, RFCOPTIONS) => put('RFCDES', { RFCDEST, RFCTYPE, RFCOPTIONS });
  dest('NONE', 'I', ''); dest('WMS_PRD', 'T', `H=${host('wmsprd01')},N=WMS_PRD,G=sapgw00,g=sapgw00,`); dest('BANK_H2H', 'T', `H=${host('bankgw01')},N=bankget,G=sapgw00,g=sapgw00,`); dest('SAPOSS', '3', 'H=/H/saprouter/S/3299/H/oss001,S=01,M=001,U=OSS_RFC,Z=,'); dest('SM_SOLCLNT100_BACK', '3', opt(host('solman01')).replace('M=800', 'M=100'));
  const dead = r.shuffle([['WMS_OLD', 'T', `H=${host('wms-old')},N=WMSOLD,G=sapgw00,g=sapgw00,`, 'test server of the old warehouse system'], ['TALLY_DEPOT', '3', opt('10.20.4.17'), 'books of the depot before 2014'], ['EXCISE_NIC', 'G', `H=${host('excise-gw')},I=443,`, 'excise portal, replaced by GST in 2017'], ['BW_PRD', '3', opt(host('bwprd01')), 'reporting system'], ['QAS_COPY', '3', opt(host('qas01')), 'client copy'], ['FAX_SRV', 'T', `H=${host('faxsrv')},N=rxfax,G=sapgw00,`, 'fax server']]).slice(0, r.int(2, 4));
  for (const [n, t, o, what] of dead) { dest(n, t, o); truth({ sub: 'interfaces', kind: 'RFC_DEAD', key: n, objects: [n], fact: `Destination ${n} (${what}) is not used by any partner profile, port, job step, program or recorded call`, expected: 'retire', confidence: 'high', note: 'RFCDES against EDP13, EDP21, TBTCP-XPGRFCDEST, source code and usage. A connection test in the real system would settle it' }); }
  // Partners. The vendors with EDI are chosen in postHistory, when it is known who gets orders.
  const wmsType = sys.wmsMessage = r.pick(['WMMBXY', 'MBGMCR']);
  for (const [m, t] of [['ORDERS', 'ORDERS05'], ['WMMBXY', 'WMMBID02'], ['MBGMCR', 'MBGMCR03'], ['PAYEXT', 'PEXR2002'], ['MATMAS', 'MATMAS05'], ['INVOIC', 'INVOIC02']]) put('EDIMSG', { MESTYP: m, IDOCTYP: t, CIMTYP: '', RELEASED: '700' });
  put('EDPP1', { PARNUM: WMS, PARTYP: 'LS', USRTYP: 'US', USRKEY: 'BATCHUSER', USRLNG: 'E' }); put('EDPP1', { PARNUM: 'BANKH2H', PARTYP: 'LS', USRTYP: 'US', USRKEY: 'BATCHUSER', USRLNG: 'E' });
  put('EDP21', { SNDPRN: WMS, SNDPRT: 'LS', MESTYP: wmsType, EVCODE: wmsType === 'WMMBXY' ? 'WMMB' : 'BAPI', SYNCHK: 'X', USRTYP: 'US', USRKEY: 'BATCHUSER', USRLNG: 'E' });
  put('EDP13', { RCVPRN: 'BANKH2H', RCVPRT: 'LS', MESTYP: 'PAYEXT', OUTMOD: '2', RCVPOR: 'BANK_H2H', IDOCTYP: 'PEXR2002', PCKSIZ: 1, USRTYP: 'US', USRKEY: 'BATCHUSER', USRLNG: 'E' });
  if (r.chance(.6)) put('EDP13', { RCVPRN: WMS, RCVPRT: 'LS', MESTYP: 'MATMAS', OUTMOD: '4', RCVPOR: 'WMS_PRD', IDOCTYP: 'MATMAS05', PCKSIZ: 100, USRTYP: 'US', USRKEY: 'BATCHUSER', USRLNG: 'E' });
  // Jobs
  const pre = o => o.more ? cat.pre(o.area) : cat.prefix[o.id.slice(1, 3)], job = (name, program, freq, time, x = {}) => ({ name, program, freq, time, user: BATCH, variant: '', ...x }), used = cat.objects.filter(o => o.use?.job);
  sys.jobs = [...used.map(o => { const need = [...o.text.matchAll(/^\s*(?:SELECT-OPTIONS|PARAMETERS)?:?\s*([ps]_\w+) (?:FOR|LIKE|TYPE) \S+ OBLIGATORY/gim)].map(x => x[1].toLowerCase()), [, freq, time, params] = STEPS[o.use.job] ?? [0, o.use.freq, o.use.time, Object.fromEntries(need.map(n => [n, 'current period']))], variant = params && Object.keys(params).length ? 'BATCH' : ''; if (variant) variants(sys, put, o, variant, params); return job(`${pre(o)}${o.use.job}`, o.name, freq, time, { variant, params, custom: true }); }),
    job('SAP_REORG_JOBS', 'RSBTCDEL2', 'weekly', '013000', { variant: 'STANDARD' }), job('SAP_REORG_SPOOL', 'RSPO1041', 'weekly', '014500', { variant: 'STANDARD' }), job('ALE_INBOUND', 'RBDAPP01', 'daily', '043000', { variant: 'WMS' })];
}
// Saved selection. In a real system VARI-CLUSTD is packed and a function module reads it, so the values are also on sys.variants.
function variants(sys, put, o, variant, params) {
  (sys.variants ??= {})[`${o.name}|${variant}`] = params;
  put('VARID', { REPORT: o.name, VARIANT: variant, ENAME: BATCH, EDAT: o.chg, ETIME: '120000', MLANGU: 'E' }); put('VARI', { RELID: 'VA', REPORT: o.name, VARIANT: variant, SRTF2: 0, VDATE: o.chg, VTIME: '120000', VERNR: '1' });
}

/* The usage plan. The lead records these runs (plan.by = 'lead'), postHistory records the ones that follow from data or jobs.
   runs: { perMonth, months?, users }. calledBy is the program or transaction that starts it. */
function plan(sys, c, cat) {
  sys.programs = cat.objects.filter(o => o.use).map(o => {
    const u = o.use; const x = { name: o.name, id: o.id, kind: o.t === 'F' ? 'F' : 'R', by: u.n ? 'lead' : 'postHistory' }; if (o.tcode) x.tcode = o.tcode;
    x.runs = { perMonth: u.n ?? null, ...(u.months && { months: u.months }), users: u.who ?? 'batch', ...(u.job && { job: `${o.more ? cat.pre(o.area) : cat.prefix[o.id.slice(1, 3)]}${u.job}` }) }; if (u.via) x.calledBy = u.via; return x;
  });
  // Put the transactions in the roles of the people who use them.
  const role = { buyers: 'Z_MM_BUYER', warehouse: 'Z_MM_WAREHOUSE', ap: 'Z_FI_AP_INVOICE', controller: 'Z_FI_GL_CLOSING', basis: 'Z_BC_BASIS' }, { db } = sys;
  const max = {};
  ownRoles(sys, c, cat);
  for (const o of cat.objects.filter(o => o.tcode && !o.more)) {
    // Whoever pays also makes the file for the bank.
    const who = o.use?.who ?? (o.id.startsWith('ZFI') ? 'ap' : 'buyers'), pays = o.use?.by === 'payment' ? db.query("SELECT DISTINCT AGR_NAME a FROM AGR_1251 WHERE OBJECT='S_TCODE' AND LOW='F110' ORDER BY 1").map(x => x.a).filter(a => !/TEST|OLD|COPY/.test(a)) : [];
    for (const n of pays.length ? pays : [role[who]]) {
    if (!n || !db.one('AGR_DEFINE', { AGR_NAME: n })) continue;
    max[n] ??= db.query('SELECT MAX(COUNTER) k, MIN(CASE WHEN OBJECT=\'S_TCODE\' THEN AUTH END) a FROM AGR_1251 WHERE AGR_NAME=?', n)[0]; const k = ++max[n].k;
    db.insert('AGR_1251', { AGR_NAME: n, COUNTER: k, OBJECT: 'S_TCODE', AUTH: max[n].a, FIELD: 'TCD', LOW: o.tcode, MODIFIED: 'S', NODE: k }); db.insert('AGR_TCODES', { AGR_NAME: n, TYPE: 'TR', TCODE: o.tcode, DIRECT: 'X' });
    if (!o.use) sys.truth?.push({ sub: 'access', kind: 'ROLE_UNUSED_TCODE', key: `${n}/${o.tcode}`, objects: [n, o.tcode], fact: `Role ${n} contains ${o.tcode}, which nobody ran in the two years`, expected: 'remove', note: 'AGR_1251 S_TCODE' });
    }
  }
  sys.agrCache.clear();
}

// One role per area with the own transactions. Transactions nobody uses any more are in some of them too.
function ownRoles(sys, c, cat) {
  const { db } = sys, r = sys.rng.fork('ownroles'), areas = by(cat.objects.filter(o => o.more && o.tcode && !o.local), o => ({ CA: 'BC', BW: 'BC', AA: 'FI', QM: 'MM', WM: 'MM' })[o.area] ?? o.area); let i = 0; if (!sys.users?.batch) return;
  for (const [a, list] of areas) {
    const AGR_NAME = `Z_${a}_OWN_REPORTS`, who = new Set(list.flatMap(o => o.use?.who ? [].concat(sys.users[o.use.who] ?? []) : [])), d = addDays('20140601', r.int(0, 300)), admin = sys.users.basis ?? 'SAP*', profile = `T-R8${pad(570001 + i++ * 7, 6)}`, auth = profile + '00'; let k = 0;
    if (!who.size) [].concat(sys.users['at_' + a] ?? []).forEach(u => who.add(u)); who.delete(sys.users.batch);
    db.insert('AGR_DEFINE', { AGR_NAME, CREATE_USR: admin, CREATE_DAT: d, CREATE_TIM: '113000', CHANGE_USR: admin, CHANGE_DAT: addDays(d, r.int(900, 3600)), CHANGE_TIM: '161500' }); db.insert('AGR_TEXTS', { AGR_NAME, SPRAS: 'E', LINE: 0, TEXT: `Own programs ${a}` });
    for (const o of list.toSorted((a, b) => a.tcode < b.tcode ? -1 : 1)) if (o.use || r.chance(.4)) {
      db.insert('AGR_1251', { AGR_NAME, COUNTER: ++k, OBJECT: 'S_TCODE', AUTH: auth, FIELD: 'TCD', LOW: o.tcode, MODIFIED: 'S', NODE: k }); db.insert('AGR_TCODES', { AGR_NAME, TYPE: 'TR', TCODE: o.tcode, DIRECT: 'X' });
      if (!o.use) sys.truth?.push({ sub: 'access', kind: 'ROLE_UNUSED_TCODE', key: `${AGR_NAME}/${o.tcode}`, objects: [AGR_NAME, o.tcode], fact: `Role ${AGR_NAME} contains ${o.tcode}, which nobody ran in the two years`, expected: 'remove', note: 'AGR_1251 S_TCODE' });
    }
    for (const UNAME of who) { const from = [db.one('USR02', { BNAME: UNAME })?.ERDAT ?? d, d].sort()[1]; db.insert('AGR_USERS', { AGR_NAME, UNAME, FROM_DAT: from, TO_DAT: '99991231', CHANGE_DAT: from, CHANGE_TIM: '120000' }); db.insert('UST04', { BNAME: UNAME, PROFILE: profile }); }
  }
}

// ---- The answer key for the code ------------------------------------------------------------------------------
function codeTruth(sys, c, cat, refs, truth, dead) {
  const live = o => !!o.use && !dead.has(o.id), list = cat.objects, callers = o => list.filter(x => x !== o && (refs.get(x.id).functions.has(o.name) || refs.get(x.id).programs.has(o.name) || refs.get(x.id).includes.has(o.name))), span = `${c.start} to ${c.end}`;
  for (const o of list) {
    const from = callers(o), dynamic = o.dyn ?? (o.list && !o.more ? `Named in TVARVC ${cat.prefix.FI}PERIOD_CHECKS and started by ${cat.byId.ZFI_PERIOD_CHECKS.name} with SUBMIT (lv_prog)` : o.use?.by === 'payment' && o.t === 'F' ? `Named in TVARVC ${cat.prefix.FI}PAYFILE_* and called by ${cat.byId.ZFI_BANK_FILE.name} with CALL FUNCTION lv_func` : o.auto);
    // The exit include has a static owner (D010INC), but usage is counted on the function EXIT_SAPLMRMP_010. It only looks unused.
    if (o.t === 'I' && live(o)) { const x = o.exit ?? 'EXIT_SAPLMRMP_010', main = mainOf(o) ?? 'SAPLXM08'; truth({ kind: 'PROG_UNUSED_DECOY', key: o.name, objects: [o.name, x], fact: o.auto ?? (o.mod ? `User exit ${x} includes it. SAP runs it` : `SAP's program ${main} includes it`), expected: 'keep', confidence: 'high', note: o.sap ? `D010INC ${main}, usage of ${main}` : `D010INC ${main}, MODACT, usage of ${x}` }); }
    else if (live(o) && dynamic && !from.length) truth({ kind: 'PROG_DYNAMIC', key: o.name, objects: [o.name, ...(o.use.via ? [o.use.via] : [])], fact: dynamic, expected: 'keep', confidence: 'high', note: o.auto ? 'Called by SAP standard code. No custom program names it' : 'CROSS and WBCROSSGT show no caller, usage records do' });
    if (o.year) truth({ kind: 'PROG_YEAR_END', key: o.name, objects: [o.name, ...(o.tcode ? [o.tcode] : [])], fact: `Runs only in ${o.use.months.map(m => m === 3 ? 'March' : 'April').join(' and ')}, for the year-end`, expected: 'keep', confidence: 'high', note: 'Usage by month' });
    if (o.subc === 'S' && live(o) && !dynamic) truth({ kind: 'PROG_DYNAMIC', key: o.name, objects: [o.name, 'T80D'], fact: 'Named in table T80D. SAP calls its routines for validations and substitutions of accounting documents', expected: 'keep', confidence: 'high', note: 'No custom program names it' });
    if (!live(o) && !(o.t === 'I' && from.some(live))) { if (from.some(live)) throw new Error(`${o.name} is used by ${from.map(x => x.name)}`); truth({ kind: 'PROG_UNUSED', key: o.name, objects: [o.name, ...(o.tcode ? [o.tcode] : [])], fact: `Never ran from ${span}. ${o.kind === 'form' ? `Only output type ${o.kschl} names it, and no document uses that type` : 'No used program, job, output setting or variable names it'}`, expected: 'retire', confidence: 'high', note: from.length ? `Only ${from.map(x => x.name).join(', ')} names it, which is unused too` : '' }); }
    if (o.breaks.length) truth({ kind: 'PROG_BREAKS_S4', key: o.name, objects: [...new Set(o.breaks.flatMap(b => b.objects))], fact: o.breaks.map(b => b.why).join('. '), expected: live(o) ? 'change' : 'retire', confidence: o.breaks.some(b => b.conf === 'high') ? 'high' : o.breaks[0].conf, reasons: o.breaks.map(b => ({ code: b.code, confidence: b.conf })), note: o.use ? 'In use' : 'Breaks, but nobody uses it' });
    if (o.decoy && !o.breaks.length) truth({ kind: 'PROG_BREAKS_S4_DECOY', key: o.name, objects: o.decoy, fact: `Only reads ${o.decoy.join(', ')}. S/4HANA still answers these reads through compatibility views`, expected: 'no change', confidence: 'high', note: 'A list that marks this as broken has a false alarm' });
  }
  sourceTruth(sys, cat, refs, live, truth);
}

// ---- After the history: job runs, messages, usage that follows from the data -----------------------------------
/* Call once, when all transactions are posted. Returns { idocs, open } and sets sys.linkIdoc:
   sys.linkIdoc.docnum(mblnr, mjahr) gives the message behind a goods receipt, so the lead can name the messages of duplicates. */
export function postHistory(sys, c) {
  const { db } = sys, cat = build(sys.seed), r = sys.rng.fork('posthistory'), id = n => cat.byId[n];
  return insideBatch(sys, () => { output(sys, c, cat); const out = messages(sys, c, r, cat); jobRuns(sys, c, r, cat); usage(sys, c, r, id); texts(db, r); rights(sys, c); const dead = followUsage(sys, c, cat); codeTruth(sys, c, cat, sys.codeRefs, t => sys.truth?.push({ sub: 'code', ...t }), dead); return out; });
}

// Transactions the background user runs, with the job behind them: name|program|how often. Only what really ran gets a job.
const POSTING = Object.fromEntries(`FF_5|FI_BANK_STATEMENT|RFEBKA00|daily
F.13|FI_GRIR_CLEARING|SAPF124|monthly
FBD5|FI_RECURRING_DOCS|RSBDCSUB|monthly
AFAB|AA_DEPRECIATION|RAPOST2000|monthly
CO88|CO_SETTLE_PROD_ORDERS|RKO7CO88|monthly
CO8B|CO_SHARE_OUT_COPRODUCTS|RKO7CO8B|monthly
KKAO|CO_WIP_CALCULATION|SAPKKA07BG|monthly
KKS1|CO_VARIANCES|RKKKS1N0|monthly
KO8G|CO_SETTLE_ORDERS|RKO7KO8G|
CK24|CO_PRICE_RELEASE|SAPRCK23|
MDBT|PP_MRP_RUN|RMMRP000|weekly
MP38|PP_FORECAST|RMPROG01|monthly
VL10A|SD_DELIVERY_DUE|RVV50R10C|daily
VF04|SD_BILLING_DUE|SDBILLDL|daily
MRBR|MM_INVOICE_RELEASE|RMMR1MRB|daily
ME59N|MM_AUTO_PO|RM06BB30|daily
MMPV|MM_PERIOD_SHIFT|RMMMPERI|monthly
IP30|PM_IP30|RISTRA20|daily
F150|F150|SAPF150S2|
F.05|FI_FX_VALUATION|SAPF100|monthly`.split('\n').map(l => { const [t, ...x] = l.split('|'); return [t, x]; }));
const seconds = t => +t.slice(0, 2) * 3600 + +t.slice(2, 4) * 60 + +t.slice(4), clockOf = m => { const n = Math.max(0, m); return pad(Math.floor(n / 3600) % 24, 2) + pad(Math.floor(n / 60) % 60, 2) + pad(n % 60, 2); };
const KEEP = 28; // SAP_REORG_JOBS deletes finished jobs after so many days, every Sunday
function jobRuns(sys, c, r, cat) {
  const { db } = sys, used = new Set(), cnt = {}, seen = sys.jobRuns = new Map(); let sunday = c.end; while (weekday(sunday)) sunday = addDays(sunday, -1); const kept = addDays(sunday, -KEEP), start = sys.staff?.on(c.start).users ?? sys.users ?? {}, person = (u, tcode, date) => sys.staff?.who(u, tcode, date) ?? u;
  // A job waits for a free process, so it starts some seconds after its time. Each program has its own usual duration.
  const usual = new Map(), length = p => { if (!usual.has(p)) usual.set(p, r.int(3, 160) * (r.chance(.05) ? 60 : 1)); return Math.max(1, Math.round(usual.get(p) * (.8 + r.next() * .5) * (r.chance(.02) ? 4 : 1))); };
  const stop = sys.edges?.restart; // the server went down in this minute: { date, time }
  const run = (j, date, time, status = 'F', secs = j.secs ?? length(j.program), x = {}) => {
    const wait = x.wait ?? (r.chance(.06) ? r.int(20, 170) : r.int(0, 9)); if (stop && status === 'F' && date === stop.date && seconds(time) + wait <= seconds(stop.time) && seconds(time) + wait + secs > seconds(stop.time)) { status = 'A'; secs = seconds(stop.time) - seconds(time) - wait; }
    const t0 = seconds(time), add = n => clockOf(t0 + n), addDate = n => addDays(date, Math.floor((t0 + n) / 86400)), prev = 'SP'.includes(status), P = { PRDDAYS: j.freq === 'daily' ? 1 : 0, PRDWEEKS: j.freq === 'weekly' ? 1 : 0, PRDMONTHS: j.freq === 'monthly' ? 1 : 0 };
    if (!prev && j.program && !j.program.startsWith('/') && !x.quiet) sys.use('R', j.program, j.user, date, 1, j.name);
    if (!prev) { if (!seen.has(j.name)) seen.set(j.name, new Map()); seen.get(j.name).set(date, add(wait)); if (addDate(wait + secs) < kept) return; }
    let n = +time * 100 + r.int(0, 99); while (used.has(j.name + n)) n++; used.add(j.name + n); const JOBCOUNT = pad(n, 8), sdl = x.sdl ?? (j.freq ? addDays(date, -({ weekly: 7, monthly: 30 }[j.freq] ?? 1)) : date), sdlTime = x.sdlTime ?? (j.freq ? time : add(-r.int(5, 900))), owner = j.owner ?? j.user;
    db.insert('TBTCO', { JOBNAME: j.name, JOBCOUNT, STEPCOUNT: 1, SDLSTRTDT: x.event ? '' : date, SDLSTRTTM: x.event ? '' : time, SDLDATE: sdl, SDLTIME: sdlTime, SDLUNAME: owner, LASTCHDATE: sdl, LASTCHTIME: sdlTime, LASTCHNAME: owner, RELDATE: status === 'P' ? '' : sdl, RELTIME: status === 'P' ? '' : sdlTime, RELUNAME: status === 'P' ? '' : owner, STRTDATE: prev ? '' : addDate(wait), STRTTIME: prev ? '' : add(wait), ENDDATE: prev ? '' : addDate(wait + secs), ENDTIME: prev ? '' : add(wait + secs), ...P, PERIODIC: j.freq || x.event ? 'X' : '', STATUS: status, AUTHCKNAM: j.user, AUTHCKMAN: '800', JOBCLASS: x.event ? 'A' : 'C', EVENTID: x.event ?? '', EVENTCOUNT: '', JOBLOG: prev ? '' : `JOBLGX${add(wait)}X${pad(n % 100000, 5)}`, EXECSERVER: prev ? '' : 'sapprd01_PRD_00' });
    db.insert('TBTCP', { JOBNAME: j.name, JOBCOUNT, STEPCOUNT: 1, PROGNAME: j.program, VARIANT: j.variant ?? '', SDLDATE: sdl, SDLTIME: sdlTime, SDLUNAME: owner, AUTHCKNAM: j.user, STATUS: status, LANGUAGE: 'E', ...x.step });
    if (status === 'S') db.insert('TBTCS', { JOBNAME: j.name, JOBCOUNT, SDLSTRTDT: x.event ? '' : date, SDLSTRTTM: x.event ? '' : time, ...P, PERIODIC: 'X', SDLUNAME: owner, AUTHCKNAM: j.user, AUTHCKMAN: '800', JOBCLASS: x.event ? 'A' : 'C' });
  };
  const due = (j, d) => j.freq === 'daily' ? weekday(d) !== 0 : j.freq === 'weekly' ? weekday(d) === 0 : d.slice(6) === (j.day ?? '02');

  // What the background user posted, put together to runs: the same transaction within a quarter of an hour is one job.
  const work = new Map(), portal = sys.jobs.find(j => j.program === cat.byId['SD PORTAL_ORDERS_IN']?.name) ?? sys.jobs.find(j => /PORTAL_ORDERS_IN/.test(j.name)), inbound = sys.jobs.find(j => j.program === 'RBDAPP01'), posted = (j, date, time) => { if (!work.has(j)) work.set(j, new Map()); const days = work.get(j), l = days.get(date) ?? days.set(date, []).get(date), x = l.at(-1); if (x && seconds(time) - seconds(x.b) < 900) x.b = time; else l.push({ a: time, b: time }); }, own = new Map();
  for (const [tcode, date, time, , , bsark] of (sys.staff?.batch ?? []).filter(x => x[1] >= c.start && !['F110', 'F150'].includes(x[0])).sort((a, b) => a[1] + a[2] < b[1] + b[2] ? -1 : 1)) {
    let j = bsark === 'PORT' ? portal : bsark === 'EDI' ? inbound : null; if (!j) { const [name, program, freq] = POSTING[tcode] ?? ['BDC_RUN_NIGHT', 'RSBDCSUB', ''], n = name + (tcode === 'FF_5' && time < '12' ? '_EARLY' : ''); j = own.get(n); if (!j) own.set(n, j = { name: n, program, freq, time: '', user: BATCH, variant: tcode === 'MRBR' ? 'AUTO' : tcode === 'F.13' ? 'GRIR' : '', posts: true }); }
    posted(j, date, time);
  }
  // One call can post for many minutes. The job ends after its last document.
  for (const x of db.query("SELECT TCODE t, CPUDT d, MAX(CPUTM) z FROM BKPF WHERE USNAM=? AND CPUDT>=? GROUP BY TCODE, CPUDT", BATCH, c.start)) { const l = work.get(own.get(POSTING[x.t]?.[0]))?.get(x.d)?.at(-1); if (l && x.z > l.b && seconds(x.z) - seconds(l.b) < 7200) l.b = x.z; }
  const usualTime = a => clockOf(Math.floor(seconds(a) / 300) * 300), fit = (j, date, { a, b }) => { const time = usualTime(a), wait = Math.min(seconds(a) - seconds(time), r.int(0, 6)); run(j, date, time, 'F', seconds(b) - seconds(time) - wait + r.int(2, 45), { wait }); };
  for (const [j, days] of work) if (j.posts) { const times = [...days.values()].map(l => usualTime(l[0].a)); j.time = [...Map.groupBy(times, t => t)].sort((a, b) => b[1].length - a[1].length)[0][0]; j.day = [...days.keys()].at(-1).slice(6); j.from = [...days.keys()][0]; }
  for (const j of [...sys.jobs, ...work.keys()].filter((j, i, l) => l.indexOf(j) === i)) {
    const fail = j.custom ? r.pick([0, .002, .006, .012]) : .001, days = work.get(j), last = j.to ?? c.end; let d = j.from > c.start ? j.from : c.start;
    for (; d <= last; d = addDays(d, 1)) { const l = days?.get(d); if (l) { l.forEach(x => fit(j, d, x)); continue; } if (j.posts && j.freq !== 'daily' || !due(j, d)) continue; const broken = j.failFrom && d >= j.failFrom || j.failOn?.has(d); run(j, d, j.time, broken || !days && r.chance(fail) ? 'A' : 'F', broken ? r.int(1, 4) : undefined, { quiet: broken }); }
    if (!j.to && j.freq) { while (!due(j, d)) d = addDays(d, 1); run(j, d, j.time, 'S', 0, { sdl: addDays(d, -({ weekly: 7, monthly: 30 }[j.freq] ?? 1)) }); }
  }
  // Payment and dunning runs make their own jobs. The bank file goes out with a small transfer job.
  const clerk = start.ap?.[0] ?? 'APCLERK';
  for (const p of db.query("SELECT LAUFD, LAUFI, ZBUKR, HBKID, COUNT(*) n, MIN(VBLNR) v FROM REGUH WHERE XVORL='' AND VBLNR<>'' GROUP BY LAUFD, LAUFI, ZBUKR, HBKID ORDER BY LAUFD, LAUFI, ZBUKR")) {
    const doc = db.query("SELECT CPUDT d, CPUTM t, USNAM u FROM BKPF WHERE MANDT='800' AND BUKRS=? AND BELNR=? AND CPUDT>=? ORDER BY CPUDT LIMIT 1", p.ZBUKR, p.v, p.LAUFD)[0], t = doc?.t > '000100' ? doc.t : '180000', date = doc?.d ?? p.LAUFD, secs = r.int(12, 90), begin = later(t, -r.int(3, 11)), step = doc?.u || BATCH, ap = step === BATCH ? person(clerk, 'F110', p.LAUFD) : step, file = cat.byId.ZFI_BANK_FILE, f = sys.payFormat[p.HBKID] ?? 'Z_FI_PAYFILE_NEFT', name = `F110-${p.LAUFD}-${p.LAUFI}`;
    if (!cnt[name]) { cnt[name] = 1; run({ name, program: 'SAPF110S', user: step, owner: ap }, date, begin, 'F', secs, { wait: r.int(0, 2) }); run({ name: 'BANK_FILE_SEND', program: '', user: BATCH }, date, later(begin, secs + 600 + r.int(0, 2400)), sys.edges?.notSent?.has(`${p.LAUFD}|${p.LAUFI}`) ? 'A' : 'F', r.int(2, 9), { step: { PROGNAME: '', XPGPROG: '/usr/sap/interface/bank/bankput.sh', XPGRFCDEST: 'BANK_H2H', XPGFLAG: 'X' } }); }
    (sys.bankFiles ??= new Map()).set(`${p.LAUFD}|${p.LAUFI}|${p.ZBUKR}`, ap); sys.use('T', file.tcode, ap, p.LAUFD); sys.use('R', file.name, ap, p.LAUFD); sys.use('F', f, ap, p.LAUFD, p.n, file.name);
  }
  for (const [t, date, time, , user] of sys.staff?.batch ?? []) if (t === 'F150') run({ name: `F150-${date}-${pad(+time.slice(0, 4), 4)}`, program: 'SAPF150S2', user }, date, usualTime(time), 'F', seconds(time) - seconds(usualTime(time)) + r.int(20, 200), { wait: 0 });

  // Reports people start in the background, jobs nobody released, and the job of the transport system.
  const REPORTS = [['RM07MLBD', 'MB5B', 'STOCK_ON_DATE'], ['RM07MLBS', 'MB52', 'STOCK_LIST'], ['RM07DOCS', 'MB51', 'MATDOC_LIST'], ['RFITEMAP', 'FBL1N', 'VENDOR_ITEMS'], ['RFITEMGL', 'FBL3N', 'GL_ITEMS'], ['RFITEMAR', 'FBL5N', 'CUSTOMER_ITEMS'], ['RM06EL00', 'ME2L', 'PO_BY_VENDOR']];
  for (let d = c.start; d <= c.end; d = addDays(d, 1)) if (weekday(d)) for (let i = r.weighted([[0, 4], [1, 5], [2, 4], [4, 1]]) + (+d.slice(6) < 5 ? 2 : 0); i > 0; i--) {
    const [program, tcode, name] = r.pick(REPORTS), users = sys.displayTcodes?.[tcode] ?? []; if (!users.length) continue; const u = r.pick(users), who = sys.staff ? person(u, tcode, d) : u; if (sys.staff && (db.one('USR02', { BNAME: who }).ERDAT > d || d > (sys.now ?? c.end))) continue;
    run({ name: r.chance(.5) ? name : r.chance(.5) ? program : `${tcode} ${who.slice(0, 4)}`, program, user: who }, d, `${pad(r.int(8, 19), 2)}${pad(r.int(0, 59), 2)}${pad(r.int(0, 59), 2)}`, 'F', r.int(8, 900));
  }
  // Every variant that a step names exists. Basis made them when the job was planned.
  const put = putter(db), basis = [].concat(start.basisTeam ?? BATCH)[0], since = db.one('USR02', { BNAME: basis })?.ERDAT ?? c.start; for (const k of [...new Set([...sys.jobs, ...work.keys()].filter(j => j.variant && j.program).map(j => `${j.program}|${j.variant}`))].sort()) { const [REPORT, VARIANT] = k.split('|'), EDAT = addDays(since > '20140401' ? since : '20140401', r.int(3, 700)), ETIME = `${pad(r.int(9, 18), 2)}${pad(r.int(0, 59), 2)}${pad(r.int(0, 59), 2)}`, at = EDAT > c.start ? c.start : EDAT; put('VARID', { REPORT, VARIANT, ENAME: basis, EDAT: at, ETIME, MLANGU: 'E' }); put('VARI', { RELID: 'VA', REPORT, VARIANT, SRTF2: 0, VDATE: at, VTIME: ETIME, VERNR: '1' }); }
  const imports = db.query("SELECT DISTINCT AS4DATE d FROM E070 WHERE TRSTATUS='R' AND STRKORR='' AND AS4DATE BETWEEN ? AND ? ORDER BY 1", addDays(kept, -2), addDays(c.end, -1)).map(x => addDays(x.d, 1)); for (const d of new Set(imports)) run({ name: 'RDDIMPDP', program: 'RDDIMPDP', user: 'DDIC' }, d, `${pad(r.int(18, 21), 2)}${pad(r.int(0, 59), 2)}00`, 'F', r.int(4, 40), { event: 'SAP_TRIGGER_RDDIMPDP' });
  run({ name: 'RDDIMPDP', program: 'RDDIMPDP', user: 'DDIC' }, c.end, '000000', 'S', 0, { event: 'SAP_TRIGGER_RDDIMPDP', sdl: '20140303' });
  const team = [].concat(start.basisTeam ?? BATCH); for (const [n, p] of r.shuffle([['TEST', 'RM07MLBS'], ['MB5B_1010_OLD', 'RM07MLBD'], ['RSBTCDEL2_NEW', 'RSBTCDEL2'], ['XXX', 'RSPO1041'], ['FI_TEST_F13', 'SAPF124'], ['COPY_OF_LIS_UPDATE', 'RMCENEUA'], ['REORG_IDOC_TEST', 'RSEXARCA'], ['STATISTIK', 'RSCOLL00']]).slice(0, r.int(3, 7))) { const d = addDays('20160401', r.int(0, 3400)), u = r.pick(team); run({ name: n, program: p, user: u }, d, '120000', 'P', 0, { sdl: d, sdlTime: `${pad(r.int(9, 18), 2)}${pad(r.int(0, 59), 2)}00` }); }
}

/* Output is printed when it is made: delivery notes with the delivery, by the job or by the clerk, before the goods leave.
   The own slips of the stores come with the goods movement: receipts of the second plant, gate passes for goods that leave without a bill, returns. */
const SLIPS = { ZGRN: "m.BWART='101' AND k.TCODE='MIGO' AND m.WERKS=:w", ZGPS: "m.BWART IN ('541','351')", ZREJ: "m.BWART='122'" };
function output(sys, c, cat) {
  const { db } = sys; db.sql.exec("UPDATE NAST SET DATVR=ERDAT, UHRVR=ERUHR, VSTAT='1' WHERE KAPPL='V2'");
  for (const o of cat.objects) if (o.use && SLIPS[o.kschl]) for (const x of db.query(`SELECT k.MBLNR, k.MJAHR, k.CPUDT, k.CPUTM, k.USNAM FROM MKPF k JOIN MSEG m ON m.MANDT=k.MANDT AND m.MBLNR=k.MBLNR AND m.MJAHR=k.MJAHR WHERE ${SLIPS[o.kschl].replace(':w', `'${c.plants[1].werks}'`)} AND k.CPUDT>=? GROUP BY k.MBLNR, k.MJAHR ORDER BY k.CPUDT, k.CPUTM, k.MBLNR`, c.start))
    db.insert('NAST', { KAPPL: 'ME', OBJKY: `${x.MBLNR}${x.MJAHR}0001`, KSCHL: o.kschl, SPRAS: 'E', ERDAT: x.CPUDT, ERUHR: x.CPUTM, NACHA: '1', ANZAL: 1, VSZTP: '4', USNAM: x.USNAM, LDEST: 'LP01', DIMME: 'X', NAUTO: 'X', OBJTYPE: 'BUS2017', VSTAT: '1', DATVR: x.CPUDT, UHRVR: x.CPUTM });
}

function usage(sys, c, r, id) {
  const { db } = sys, n = (kind, o, q, caller) => { for (const x of db.query(q)) sys.use(kind, o, x.u, x.d + '01', x.n, caller); };
  n('F', 'EXIT_SAPLMRMP_010', "SELECT USNAM u, substr(CPUDT,1,6) d, COUNT(*) n FROM RBKP WHERE CPUDT<>'00000000' AND TCODE LIKE 'MIR%' GROUP BY 1,2", 'MIRO');
  n('R', id('ZCL_IM_ME_PROCESS_PO').name, "SELECT USERNAME u, substr(UDATE,1,6) d, COUNT(*) n FROM CDHDR WHERE OBJECTCLAS='EINKBELEG' AND TCODE='ME22N' GROUP BY 1,2", 'ME22N');
  n('R', id('ZCL_IM_ME_PROCESS_PO').name, "SELECT ERNAM u, substr(AEDAT,1,6) d, COUNT(*) n FROM EKKO WHERE BSTYP='F' AND ERNAM<>'' AND AEDAT<>'00000000' GROUP BY 1,2", 'ME21N');
  n('F', 'Z_MM_GET_LAST_PRICE', "SELECT k.ERNAM u, substr(k.AEDAT,1,6) d, COUNT(*) n FROM EKKO k JOIN EKPO p ON p.EBELN=k.EBELN WHERE k.BSTYP='F' AND p.MATNR<>'' AND k.ERNAM<>'' AND k.AEDAT<>'00000000' GROUP BY 1,2", id('ZCL_IM_ME_PROCESS_PO').name);
  for (const t of db.query('SELECT KAPPL a, KSCHL k, NACHA m, PGNAM p FROM TNAPR ORDER BY 1,2,3')) n('R', t.p, `SELECT USNAM u, substr(DATVR,1,6) d, COUNT(*) n FROM NAST WHERE KAPPL='${t.a}' AND KSCHL='${t.k}' AND NACHA='${t.m}' AND VSTAT='1' AND DATVR>='${c.start}' GROUP BY 1,2`, 'RSNAST00');
  const wms = sys.users?.wms ?? 'WMSUSER'; for (let d = c.start; d <= c.end; d = addDays(d, 1)) if (weekday(d)) sys.use('F', 'Z_MM_WMS_STOCK_READ', wms, d, 3, 'RFC WMS_PRD');
}

// Order texts typed by buyers. Only the header is stored here, as in STXH.
function texts(db) { db.sql.exec("INSERT OR IGNORE INTO STXH (MANDT,TDOBJECT,TDNAME,TDID,TDSPRAS,TDFUSER,TDFDATE,TDLUSER,TDLDATE,TDTXTLINES) SELECT '800','EKKO',EBELN,'F01','E',ERNAM,AEDAT,ERNAM,AEDAT,1+CAST(EBELN AS INTEGER)%4 FROM EKKO WHERE BSTYP='F' AND BSART<>'UB' AND CAST(EBELN AS INTEGER)%13=5"); }

/* Messages (IDocs) for every goods receipt the warehouse system posted, for orders to vendors with EDI and for payment files,
   plus receipts that SAP refused. Built with INSERT ... SELECT from one temporary list, so 12,000 receipts take about a second. */
function messages(sys, c, r, cat) {
  const { db } = sys, wms = sys.users?.wms ?? 'WMSUSER', type = sys.wmsMessage, x = s => db.sql.exec(s), q = v => `'${String(v).replace(/'/g, "''")}'`, put = putter(db);
  // Vendors that get orders by EDI: a few of the busiest.
  const busy = db.query("SELECT PARNR p, COUNT(*) n FROM NAST WHERE KAPPL='EF' AND KSCHL='NEU' AND PARNR<>'' GROUP BY PARNR ORDER BY n DESC, PARNR LIMIT 25").map(v => v.p), edi = r.shuffle(busy).slice(0, Math.min(Math.floor(busy.length / 3), r.int(4, 9))).sort();
  for (const v of edi) { put('EDPP1', { PARNUM: v, PARTYP: 'LI', USRTYP: 'US', USRKEY: 'BATCHUSER', USRLNG: 'E' }); put('EDP13', { RCVPRN: v, RCVPRT: 'LI', RCVPFC: 'VN', MESTYP: 'ORDERS', OUTMOD: '2', RCVPOR: 'EDI_FILE', IDOCTYP: 'ORDERS05', PCKSIZ: 1, STD: 'X', STDMES: 'ORDERS', USRTYP: 'US', USRKEY: 'BATCHUSER', USRLNG: 'E' }); }
  if (edi.length) x(`UPDATE NAST SET NACHA='6', LDEST='' WHERE KAPPL='EF' AND KSCHL='NEU' AND PARNR IN (${edi.map(q)})`);
  x("DROP TABLE IF EXISTS temp.msg; CREATE TEMP TABLE msg (docnum TEXT, kind TEXT, d TEXT, t TEXT, a TEXT, b TEXT, c TEXT, e TEXT, hist INTEGER)");
  // Goods receipts of the warehouse system. hist 1: failed at first because of a lock, then posted again.
  x(`INSERT INTO msg SELECT '', 'GR', k.CPUDT, k.CPUTM, k.MBLNR, k.MJAHR, k.XBLNR, k.BKTXT, CASE WHEN CAST(k.MBLNR AS INTEGER) % 37 = 11 THEN 1 ELSE 0 END FROM MKPF k WHERE k.USNAM=${q(wms)} AND EXISTS (SELECT 1 FROM MSEG m WHERE m.MANDT='800' AND m.MBLNR=k.MBLNR AND m.MJAHR=k.MJAHR AND m.BWART='101')`);
  x(`INSERT INTO msg SELECT '', 'PO', n.DATVR, n.UHRVR, n.OBJKY, n.PARNR, n.AENDE, '', CASE WHEN CAST(n.OBJKY AS INTEGER) % 29 = 3 THEN 1 ELSE 0 END FROM NAST n WHERE n.KAPPL='EF' AND n.KSCHL='NEU' AND n.NACHA='6' AND n.VSTAT='1' AND n.DATVR<>'00000000'`);
  x(`INSERT INTO msg SELECT '', 'PAY', LAUFD, strftime('%H%M%S', COALESCE((SELECT substr(CPUTM,1,2)||':'||substr(CPUTM,3,2)||':'||substr(CPUTM,5,2) FROM BKPF b WHERE b.MANDT='800' AND b.BUKRS=ZBUKR AND b.BELNR=VBLNR AND b.CPUDT=LAUFD), '18:00:00'), '+' || (300 + CAST(VBLNR AS INTEGER) % 97) || ' seconds'), LAUFI, ZBUKR, VBLNR, LIFNR, 0 FROM REGUH WHERE XVORL='' AND VBLNR<>'' AND RZAWE<>'C'${[...sys.edges?.notSent ?? []].map(k => ` AND NOT (LAUFD=${q(k.split('|')[0])} AND LAUFI=${q(k.split('|')[1])})`).join('')}`); // notSent: runs whose file was never made
  // Refused receipts, still open, and a few that somebody closed by hand (status 68).
  const orders = db.query("SELECT p.EBELN, p.EBELP, p.MATNR, p.WERKS, p.MENGE, p.MEINS, p.LGORT, k.LIFNR, k.BEDAT, k.BUKRS FROM EKPO p JOIN EKKO k ON k.EBELN=p.EBELN WHERE p.MATNR<>'' AND p.LOEKZ='' AND k.BSTYP='F' AND p.WERKS=(SELECT m.WERKS FROM MSEG m JOIN MKPF h ON h.MANDT=m.MANDT AND h.MBLNR=m.MBLNR AND h.MJAHR=m.MJAHR WHERE h.USNAM=? LIMIT 1) AND k.BEDAT<? ORDER BY p.EBELN, p.EBELP", wms, addDays(c.end, -15));
  const like = db.query("SELECT XBLNR x FROM MKPF WHERE USNAM=? AND XBLNR<>'' ORDER BY MBLNR DESC LIMIT 1", wms)[0]?.x ?? 'DN000001', nOpen = orders.length ? r.int(6, 22) : 0, nClosed = orders.length ? r.int(2, 6) : 0, failed = [], taken = new Set(db.query('SELECT DISTINCT XBLNR x FROM MKPF').map(v => v.x));
  for (let i = 0; i < nOpen + nClosed; i++) {
    const o = r.pick(orders), earliest = addDays(o.BEDAT, 3), old = i < nOpen && r.chance(.7), last = i < nOpen ? addDays(c.end, -r.int(old ? 0 : 60, old ? 45 : 200)) : addDays(c.end, -r.int(30, 500)), d = last > earliest ? last : earliest <= c.end ? earliest : c.end; if (weekday(d) === 0 && addDays(d, -1) >= earliest) o.d = addDays(d, -1); else o.d = d;
    let ref; do ref = like.replace(/\d+$/, m => pad(r.int(1, 10 ** Math.min(m.length, 9) - 1), m.length)); while (taken.has(ref)); taken.add(ref); const mat = o.MATNR.replace(/^0+/, ''), [y, m] = [o.d.slice(0, 4), o.d.slice(4, 6)];
    const [mid, mno, text] = r.weighted([[['M7', '022', `PO Ordered quantity exceeded by ${r.int(5, 400)} ${o.MEINS} : ${mat} ${o.WERKS} ${o.LGORT}`], 4], [['M3', '351', `Material ${mat} not maintained in plant ${o.WERKS}`], 2], [['M7', '053', `Posting only possible in periods ${addDays(`${y}${m}01`, -1).slice(0, 4)}/${addDays(`${y}${m}01`, -1).slice(4, 6)} and ${y}/${m} in company code ${o.BUKRS}`], 2], [['M7', '036', `No goods receipt possible for purchase order ${o.EBELN} ${o.EBELP}`], 1], [['M3', '020', `Material ${mat} is locked by the user ${sys.users?.masterData?.[0] ?? 'MASTER1'}`], 1]]);
    const f = { o, d: o.d, t: `${pad(r.int(8, 18), 2)}${pad(r.int(0, 59), 2)}${pad(r.int(0, 59), 2)}`, ref, mid, mno, text: text.slice(0, 70), closed: i >= nOpen, qty: Math.max(1, Math.round(o.MENGE * r.pick([.25, .5, 1]))), a: 'F' + i }; failed.push(f);
    db.prep('INSERT INTO temp.msg VALUES (?,?,?,?,?,?,?,?,?)').run('', 'BAD', f.d, f.t, f.a, '', ref, '', f.closed ? 1 : 0);
  }
  // Messages that another part writes later get their numbers here, so that numbers rise with the time: [{ kind, key, d, t }]
  for (const m of [sys.moreIdocs, ...sys.messagePlans ?? []].flatMap(f => f?.() ?? [])) db.prep('INSERT INTO temp.msg VALUES (?,?,?,?,?,?,?,?,?)').run('', m.kind, m.d, m.t, m.key, '', '', '', 0);
  const range = db.one('NRIV', { OBJECT: 'EDIDOC', SUBOBJECT: '', NRRANGENR: '01', TOYEAR: '0000' }), first = Math.max(+range?.NRLEVEL || 0, (+range?.FROMNUMBER || 1) - 1);
  // The number range is buffered: numbers are lost whenever a server restarts.
  const total = db.query('SELECT COUNT(*) n FROM temp.msg')[0].n, lost = [[1, 0]]; for (let i = r.int(60, 400), sum = 0; i <= total; i += r.int(60, 400)) lost.push([i, sum += r.int(1, 9)]);
  x(`CREATE TEMP TABLE lost (at INTEGER PRIMARY KEY, n INTEGER); INSERT INTO temp.lost VALUES ${lost.map(l => `(${l})`)}; CREATE TEMP TABLE msgn (i INTEGER PRIMARY KEY, nr INTEGER); INSERT INTO temp.msgn SELECT i, ${first} + rn + (SELECT n FROM temp.lost WHERE at<=rn ORDER BY at DESC LIMIT 1) FROM (SELECT rowid AS i, row_number() OVER (ORDER BY d, t, kind, a, b, c, rowid) AS rn FROM temp.msg);
    UPDATE temp.msg SET docnum=(SELECT printf('%016d', nr) FROM temp.msgn WHERE i=msg.rowid); DROP TABLE temp.msgn; DROP TABLE temp.lost; CREATE INDEX temp.msg_a ON msg(kind, a, b)`);
  if (range) db.update('NRIV', { OBJECT: 'EDIDOC', SUBOBJECT: '', NRRANGENR: '01', TOYEAR: '0000' }, { NRLEVEL: pad(first + total + lost.at(-1)[1], 20) });

  // Control records. SAP is the receiver of warehouse messages and the sender of orders and payments.
  const it = type === 'WMMBXY' ? 'WMMBID02' : 'MBGMCR03';
  x(`INSERT INTO EDIDC (MANDT,DOCNUM,DOCREL,STATUS,DIRECT,RCVPOR,RCVPRT,RCVPRN,SNDPOR,SNDPRT,SNDPRN,CREDAT,CRETIM,MESTYP,IDOCTP,UPDDAT,UPDTIM,REFMES,OUTMOD) SELECT '800',docnum,'750',CASE kind WHEN 'BAD' THEN CASE hist WHEN 1 THEN '68' ELSE '51' END ELSE '53' END,'2','SAPPRD','LS','${OWN}','WMS_PRD','LS','${WMS}',d,t,'${type}','${it}',d,t,'','' FROM temp.msg WHERE kind IN ('GR','BAD')`);
  x(`INSERT INTO EDIDC (MANDT,DOCNUM,DOCREL,STATUS,DIRECT,RCVPOR,RCVPRT,RCVPRN,RCVPFC,SNDPOR,SNDPRT,SNDPRN,CREDAT,CRETIM,MESTYP,IDOCTP,UPDDAT,UPDTIM,OUTMOD) SELECT '800',docnum,'750','03','1',CASE kind WHEN 'PO' THEN 'EDI_FILE' ELSE 'BANK_H2H' END,CASE kind WHEN 'PO' THEN 'LI' ELSE 'LS' END,CASE kind WHEN 'PO' THEN b ELSE 'BANKH2H' END,CASE kind WHEN 'PO' THEN 'VN' ELSE '' END,'SAPPRD','LS','${OWN}',d,t,CASE kind WHEN 'PO' THEN 'ORDERS' ELSE 'PAYEXT' END,CASE kind WHEN 'PO' THEN 'ORDERS05' ELSE 'PEXR2002' END,d,t,'2' FROM temp.msg WHERE kind IN ('PO','PAY')`);
  // Status records. COUNTR gives the order within one second.
  const st = (n, status, text, from, y = {}) => x(`INSERT INTO EDIDS (MANDT,DOCNUM,LOGDAT,LOGTIM,COUNTR,CREDAT,CRETIM,STATUS,UNAME,REPID,STATXT,STATYP,STAMID,STAMNO,STAPA1) SELECT '800',docnum,d,t,'${pad(n, 16)}',d,t,'${status}',${q(y.user ?? wms)},${q(y.prog ?? 'SAPLEDI1')},${q(text)},'${y.typ ?? ''}',${q(y.id ?? '')},'${y.no ?? '000'}',${y.p1 ?? "''"} FROM temp.msg WHERE ${from}`);
  const inn = "kind IN ('GR','BAD')", ale = 'SAPLSED1'; st(1, '50', 'IDoc added', inn); st(2, '64', 'IDoc ready to be transferred to application', inn, { prog: ale }); st(3, '62', 'IDoc passed to application', inn, { prog: ale });
  st(4, '51', 'Material & is locked by the user &', "kind='GR' AND hist=1", { typ: 'E', id: 'M3', no: '020', prog: ale }); st(5, '64', 'IDoc ready to be transferred to application', "kind='GR' AND hist=1", { prog: 'RBDMANI2', user: BATCH }); st(6, '62', 'IDoc passed to application', "kind='GR' AND hist=1", { prog: ale, user: BATCH });
  st(7, '53', 'Document & posted', "kind='GR'", { typ: 'S', id: 'M7', no: '060', p1: 'a', prog: ale });
  const out = "kind IN ('PO','PAY')"; st(1, '01', 'IDoc generated', out, { user: BATCH }); st(2, '30', 'IDoc ready for dispatch (ALE service)', out, { user: BATCH }); st(3, '02', 'Error passing data to port', "kind='PO' AND hist=1", { user: BATCH, typ: 'E' }); st(4, '30', 'IDoc ready for dispatch (ALE service)', "kind='PO' AND hist=1", { user: BATCH }); st(5, '03', 'Data passed to port OK', out, { user: BATCH });
  // Content. Fixed-width segments, field order as in SE11 for the segments, lengths of rarely used fields left out.
  const seg = (nr, name, parent, level, data, from) => x(`INSERT INTO EDID4 (MANDT,DOCNUM,COUNTER,SEGNUM,SEGNAM,PSGNUM,HLEVEL,DTINT2,SDATA) SELECT '800',g.docnum,'000',${nr},'${name}',${parent},'${level}',1000,rtrim(${data}) FROM temp.msg g ${from}`), mseg = "JOIN MSEG m ON m.MANDT='800' AND m.MBLNR=g.a AND m.MJAHR=g.b AND m.BWART='101' WHERE g.kind='GR'", n6 = e => `printf('%06d',${e})`;
  if (type === 'WMMBXY') {
    seg("'000001'", 'E1MBXYH', "'000000'", '01', "printf('%-8s%-8s%-16s%-25s%-16s%-16s%-4s',k.BLDAT,k.BUDAT,g.c,g.e,'','','MB01')", "JOIN MKPF k ON k.MANDT='800' AND k.MBLNR=g.a AND k.MJAHR=g.b WHERE g.kind='GR'");
    seg(n6('1+CAST(m.ZEILE AS INTEGER)'), 'E1MBXYI', "'000001'", '02', "printf('%-18s%-4s%-4s%-10s%-3s%-1s%-1s%-1s%-10s%-10s%15.3f%-3s%-10s%-5s',m.MATNR,m.WERKS,m.LGORT,m.CHARG,'101','','','',m.LIFNR,'',m.MENGE,m.MEINS,m.EBELN,m.EBELP)", mseg);
  } else {
    seg("'000001'", 'E1MBGMCR', "'000000'", '01', "''", "WHERE g.kind='GR'"); seg("'000002'", 'E1BP2017_GM_HEAD_01', "'000001'", '02', "printf('%-8s%-8s%-16s%-16s%-10s%-12s%-25s',k.BUDAT,k.BLDAT,g.c,'','','',g.e)", "JOIN MKPF k ON k.MANDT='800' AND k.MBLNR=g.a AND k.MJAHR=g.b WHERE g.kind='GR'"); seg("'000003'", 'E1BP2017_GM_CODE', "'000001'", '02', "'01'", "WHERE g.kind='GR'");
    seg(n6('3+CAST(m.ZEILE AS INTEGER)'), 'E1BP2017_GM_ITEM_CREATE', "'000001'", '02', "printf('%-18s%-4s%-4s%-10s%-3s%-1s%-1s%-10s%-10s%14.3f%-3s%-10s%-5s',m.MATNR,m.WERKS,m.LGORT,m.CHARG,'101','','',m.LIFNR,'',m.MENGE,m.MEINS,m.EBELN,m.EBELP)", mseg);
  }
  seg("'000001'", 'E1EDK01', "'000000'", '01', "printf('%-3s%-3s%-12s%-17s%-4s%-35s','','',k.WAERS,'',k.ZTERM,k.EBELN)", "JOIN EKKO k ON k.MANDT='800' AND k.EBELN=g.a WHERE g.kind='PO'"); seg("'000002'", 'E1EDKA1', "'000000'", '01', "printf('%-3s%-17s','LF',g.b)", "WHERE g.kind='PO'");
  seg(n6('2+CAST(p.EBELP AS INTEGER)/10'), 'E1EDP01', "'000000'", '01', "printf('%-6s%-3s%-1s%15.3f%-3s%15.2f%-35s',p.EBELP,'','',p.MENGE,p.MEINS,p.NETPR,CASE p.MATNR WHEN '' THEN p.TXZ01 ELSE p.MATNR END)", "JOIN EKPO p ON p.MANDT='800' AND p.EBELN=g.a AND p.LOEKZ='' WHERE g.kind='PO'");
  seg("'000001'", 'E1IDKU1', "'000000'", '01', "printf('%-3s%-35s%-35s%-8s','PAY',g.c,g.a,g.d)", "WHERE g.kind='PAY'"); seg("'000002'", 'E1IDPU1', "'000000'", '01', "printf('%-10s%-35s%18.2f%-5s',g.e,h.ZNME1,abs(h.RWBTR),h.WAERS)", "JOIN REGUH h ON h.MANDT='800' AND h.LAUFD=g.d AND h.LAUFI=g.a AND h.ZBUKR=g.b AND h.VBLNR=g.c AND h.LIFNR=g.e AND h.XVORL='' WHERE g.kind='PAY'");
  const nrOf = new Map(db.query("SELECT a, docnum n FROM temp.msg WHERE kind='BAD'").map(v => [v.a, v.n])), f3 = (v, w) => v.toFixed(3).padStart(w), p = (v, w) => String(v ?? '').padEnd(w), open = [];
  for (const f of failed) {
    const DOCNUM = nrOf.get(f.a), o = f.o, s = (COUNTR, STATUS, x = {}) => db.insert('EDIDS', { DOCNUM, LOGDAT: f.d, LOGTIM: f.t, COUNTR, CREDAT: f.d, CRETIM: f.t, STATUS, UNAME: wms, REPID: 'SAPLSED1', ...x }), e = (SEGNUM, SEGNAM, PSGNUM, HLEVEL, SDATA) => db.insert('EDID4', { DOCNUM, COUNTER: '000', SEGNUM, SEGNAM, PSGNUM, HLEVEL, DTINT2: 1000, SDATA });
    s(4, '51', { STATXT: f.text, STATYP: 'E', STAMID: f.mid, STAMNO: f.mno }); if (f.closed) s(5, '68', { STATXT: 'Error - no further processing', UNAME: sys.users?.warehouse?.['1010']?.[0] ?? wms, LOGDAT: addDays(f.d, r.int(0, 6)) });
    if (type === 'WMMBXY') { e(1, 'E1MBXYH', 0, '01', p(f.d, 8) + p(f.d, 8) + p(f.ref, 16) + p('', 25) + p('', 32) + 'MB01'); e(2, 'E1MBXYI', 1, '02', p(o.MATNR, 18) + p(o.WERKS, 4) + p(o.LGORT || '0001', 4) + p('', 10) + '101' + p('', 3) + p(o.LIFNR, 10) + p('', 10) + f3(f.qty, 15) + p(o.MEINS, 3) + o.EBELN + o.EBELP); }
    else { e(1, 'E1MBGMCR', 0, '01', ''); e(2, 'E1BP2017_GM_HEAD_01', 1, '02', p(f.d, 8) + p(f.d, 8) + p(f.ref, 16)); e(3, 'E1BP2017_GM_CODE', 1, '02', '01'); e(4, 'E1BP2017_GM_ITEM_CREATE', 1, '02', p(o.MATNR, 18) + p(o.WERKS, 4) + p(o.LGORT || '0001', 4) + p('', 10) + '101' + p('', 2) + p(o.LIFNR, 10) + p('', 10) + f3(f.qty, 14) + p(o.MEINS, 3) + o.EBELN + o.EBELP); }
    if (!f.closed) { open.push(DOCNUM); sys.truth?.push({ sub: 'interfaces', kind: 'IDOC_OPEN_ERROR', key: DOCNUM, objects: [DOCNUM, o.EBELN], fact: `${type} message of ${f.d} for order ${o.EBELN}/${o.EBELP}, delivery ${f.ref}, was refused and is still open: ${f.text}`, expected: 'solve before cutover', confidence: 'high', note: 'EDIDC-STATUS 51 with no later status' }); }
  }
  db.sql.exec("UPDATE EDIDC SET MAXSEGNUM=(SELECT MAX(SEGNUM) FROM EDID4 e WHERE e.MANDT='800' AND e.DOCNUM=EDIDC.DOCNUM)");
  const links = db.query("SELECT a m, b j, c x, docnum n FROM temp.msg WHERE kind='GR'"), map = new Map(links.map(l => [l.m + l.j, l.n])); sys.idocNumbers = new Map(db.query("SELECT kind k, a, docnum n FROM temp.msg WHERE kind NOT IN ('GR','PO','PAY','BAD')").map(v => [`${v.k}|${v.a}`, v.n])); x('DROP TABLE temp.msg');
  sys.linkIdoc = { docnum: (mblnr, mjahr) => map.get(String(mblnr) + mjahr), size: map.size };
  return { idocs: total - sys.idocNumbers.size, receipts: map.size, open, vendors: edi };
}
