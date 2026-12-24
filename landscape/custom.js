// The registration of the larger custom code: packages, user exits, BAdIs, forms, dialogs, table maintenance, search helps,
// messages and workflows. Also who works with it, and the part of the answer key that follows from the source text.
import { tables, custom } from '../core/dictionary.js';
import { addDays, pad } from '../core/util.js';

const PACKAGES = { ZMM: 'Purchasing and stores programs', ZFI: 'Finance programs', ZRP: 'Common and basis', ZSD: 'Sales and despatch', ZPP: 'Production', ZCO: 'Costing and assets', ZPM: 'Maintenance', ZHR: 'Personnel', ZQM: 'Quality', ZBW: 'Extracts for reporting', ZIF: 'Interfaces', ZMIG: 'Data take-over 2014', ZDEV: 'Various' };
const OF = { AA: 'ZCO', WM: 'ZMM', CA: 'ZRP', BC: 'ZRP' };
export const packageOf = o => o.local || /^ZTEST/.test(o.name) ? '$TMP' : o.generated && o.t === 'P' ? '$TMP' : o.once ? 'ZMIG' : o.kind === 'inbound' ? 'ZIF' : OF[o.area] ?? 'Z' + o.area;
export const tablePackage = n => n.startsWith('ZT') || n.startsWith('Y') ? 'ZDEV' : { ZAA: 'ZCO', ZCA: 'ZRP', ZWM: 'ZMM' }[n.slice(0, 3)] ?? n.slice(0, 3);
export function packages(devclass, tadir, dev) { for (const [n, text] of Object.entries(PACKAGES)) { devclass(n, text, dev(n === 'ZMM' ? 0 : 1), n < 'ZMM' || n === 'ZDEV' ? '20140303' : '20140310'); tadir('DEVC', n, dev(1), n, '20140303'); } }
// The function group or program of SAP that an exit include belongs to.
export const mainOf = o => o.main ?? (o.exit && o.t === 'I' ? o.mod ? 'SAPL' + o.name.slice(1, 5) : o.exit : null);

/* Who was in the development team, and until when. Two of the first team are still there. */
export function team(cat, end) {
  if (cat.team) return cat.team;
  const last = new Map(); for (const o of cat.objects) if (!(last.get(o.by) >= o.chg)) last.set(o.by, o.chg);
  return cat.team = cat.authors.map((id, i) => { const l = last.get(id) ?? '20190630', to = addDays(l, 25 + (+l.slice(4) * 7 + i * 31) % 140), stays = i === 0 || i === 3; return { id, from: i === 6 ? '20210215' : '20140301', to: stays || to > addDays(end, -150) ? null : to, contractor: i > 3 }; });
}
export const inTeam = (cat, end, date) => team(cat, end).filter(t => t.from <= date && (!t.to || t.to >= date)).map(t => t.id);

// sys.users.at_SD and so on: the people who start the own programs of an area. An area that is not built has nobody, then the controller does it.
export function readers(sys, c) {
  const { db } = sys, U = sys.users; if (!U) return;
  const active = new Set(Object.values(U.by ?? {}).flat()), with_ = re => [...new Set(db.query("SELECT DISTINCT UNAME u, AGR_NAME a FROM AGR_USERS WHERE FROM_DAT<=? ORDER BY UNAME", c.start).filter(x => re.test(x.a) && active.has(x.u)).map(x => x.u))];
  const set = (a, list, other) => { U['at_' + a] ??= (list.length ? list : [].concat(other ?? U.controller ?? U.batch)).slice(0, 9); };
  set('SD', with_(/^Z_SD_/)); set('PP', with_(/^Z_PP_(?!PLANNER)/), U.planners); set('PM', with_(/^Z_PM_/)); set('HR', with_(/^Z_HR_/)); set('CO', with_(/^Z_CO_/)); set('FI', [...(U.ap ?? []), ...[U.controller, U.accountant].filter(Boolean)]);
  set('MM', [...(U.buyers ?? []), ...Object.values(U.warehouse ?? {}).flat()]); set('BC', U.basisTeam ?? [], U.basis);
}

export function registerCode(end, cat, put, tadir, r) {
  const mods = new Map();
  for (const o of cat.objects) {
    if (o.exit && o.mod) { // SAP's function module that calls the include, and the project that switches it on
      const g = o.name.slice(1, 5), nr = o.name.slice(6); put('TFDIR', { FUNCNAME: o.exit, PNAME: 'SAPL' + g, INCLUDE: nr }); put('TFTIT', { SPRAS: 'E', FUNCNAME: o.exit, STEXT: 'Customer exit' }); put('ENLFDIR', { FUNCNAME: o.exit, AREA: g, ACTIVE: 'X' }); put('MODSAP', { NAME: o.mod, TYP: 'E', MEMBER: o.exit });
      if (!mods.has(o.prj)) mods.set(o.prj, { o, members: new Set() }); mods.get(o.prj).members.add(o.mod);
    }
    if (o.exit) put('D010INC', { MASTER: mainOf(o) ?? o.name, INCLUDE: o.name });
    if (o.subc === 'S') { const [app, text] = o.name === 'ZRGGBR00' ? ['GBLR', 'validations'] : ['GBLS', 'substitutions']; put('T80D', { ARBGB: app, FORMPOOL: o.name }); }
    if (o.impl) {
      const y = { ANAME: o.by, ADATE: o.on, ATIME: '110000', UNAME: o.by, UDATE: o.chg, UTIME: '150000' }; put('SXS_ATTR', { EXIT_NAME: o.badi, DEVCLASS: 'SAP', MST_LANG: 'D', UNAME: 'SAP', UDATE: '20010101' }); put('SXC_EXIT', { IMP_NAME: o.impl, EXIT_NAME: o.badi, FLT_VAL: '' });
      put('SXC_CLASS', { IMP_NAME: o.impl, INTER_NAME: 'IF_EX_' + o.badi, IMP_CLASS: o.name }); put('SXC_ATTR', { IMP_NAME: o.impl, ACTIVE: 'X', MST_LANG: 'E', ...y }); put('SXC_ATTRT', { IMP_NAME: o.impl, SPRSL: 'E', TEXT: o.title }); tadir('SXCI', o.impl, o.by, packageOf(o), o.on);
    }
    if (o.t === 'C' && o.more) {
      put('SEOCLASS', { CLSNAME: o.name, CLSTYPE: '0' }); put('SEOCLASSDF', { CLSNAME: o.name, VERSION: '1', CATEGORY: '00', EXPOSURE: '2', STATE: '1', AUTHOR: o.by, CREATEDON: o.on, CHANGEDBY: o.by, CHANGEDON: o.chg, FIXPT: 'X', UNICODE: 'X' }); put('SEOCLASSTX', { CLSNAME: o.name, LANGU: 'E', DESCRIPT: o.title });
      for (const m of new Set([...o.text.matchAll(/^\s*METHOD\s+(\w+)\s*\./gim)].map(x => x[1].toUpperCase()))) put('SEOCOMPO', { CLSNAME: o.name, CMPNAME: m.slice(0, 30), CMPTYPE: '1', MTDTYPE: '0' });
      if (o.badi) put('SEOMETAREL', { CLSNAME: o.name, REFCLSNAME: 'IF_EX_' + o.badi, VERSION: '1', STATE: '1', AUTHOR: o.by, CREATEDON: o.on, RELTYPE: '1' });
    }
    if (o.kind === 'form') {
      if (o.kschl && !o.use) put('TNAPR', { KSCHL: o.kschl, NACHA: '1', KAPPL: o.kappl, PGNAM: o.name, RONAM: 'ENTRY', ...(o.script === 'F' ? { SFORM: o.form, FORMTYPE: '2' } : { FONAM: o.form.slice(0, 16) }) });
      const p = packageOf(o); if (o.script === 'F') { put('STXFADM', { FORMNAME: o.form, MASTERLANG: 'E', DEVCLASS: p, FIRSTUSER: o.by, FIRSTDATE: o.on, LASTUSER: o.by, LASTDATE: o.chg }); put('STXFADMT', { LANGU: 'E', FORMNAME: o.form, CAPTION: o.title.slice(0, 30) }); tadir('SSFO', o.form, o.by, p, o.on); }
      else { put('STXH', { TDOBJECT: 'FORM', TDNAME: o.form.slice(0, 16), TDID: 'TXT', TDSPRAS: 'E', TDTITLE: o.title, TDFUSER: o.by, TDFDATE: o.on, TDLUSER: o.by, TDLDATE: o.chg, TDTXTLINES: r.int(60, 400) }); tadir('FORM', o.form.slice(0, 16), o.by, p, o.on); }
    }
    if (o.subc === 'M') for (const [n, text, type] of [['0100', o.title, 'N'], ['0200', o.title + ': items', 'N'], ['0900', 'Search', 'M']].slice(0, r.int(2, 3))) { put('D020S', { PROG: o.name, DNUM: n, TYPE: type, FNUM: '0', SPRA: 'E', DGEN: o.chg, TGEN: '120000' }); put('D020T', { PROG: o.name, DYNR: n, LANG: 'E', DTXT: text }); }
    if (o.maintains && o.name.startsWith('TABLEFRAME')) { put('TVDIR', { TABNAME: o.maintains, AREA: o.group, DEVCLASS: packageOf(o), TYPE: '1', LISTE: '0001', GENDATE: o.on, GENTIME: '120000' }); put('TDDAT', { TABNAME: o.maintains, CCLASS: '&NC&' }); }
  }
  for (const [NAME, { o, members }] of mods) {
    const p = packageOf(o), on = [...cat.objects].filter(x => x.prj === NAME).map(x => x.on).sort()[0]; put('MODACT', { NAME, TYP: '', MEMBER: '', DEVCLASS: p }); for (const MEMBER of members) put('MODACT', { NAME, TYP: '', MEMBER, DEVCLASS: p });
    put('MODATTR', { NAME, CNAM: o.by, CDAT: on, UNAM: o.by, UDAT: on, STATUS: 'A', ANAM: o.by, ADAT: on }); put('MODTEXT', { SPRSL: 'E', NAME, MODTEXT: o.title }); tadir('CMOD', NAME, o.by, p, on);
  }
  put('MODSAP', { NAME: 'LMR1M001', TYP: 'E', MEMBER: 'EXIT_SAPLMRMP_010' }); const po = cat.byId.ZCL_IM_ME_PROCESS_PO; put('SXS_ATTR', { EXIT_NAME: 'ME_PROCESS_PO_CUST', DEVCLASS: 'MEREQ', MST_LANG: 'D', UNAME: 'SAP', UDATE: '20010101' }); put('SXC_EXIT', { IMP_NAME: 'ZME_PROCESS_PO', EXIT_NAME: 'ME_PROCESS_PO_CUST', FLT_VAL: '' });
  put('SXC_CLASS', { IMP_NAME: 'ZME_PROCESS_PO', INTER_NAME: 'IF_EX_ME_PROCESS_PO_CUST', IMP_CLASS: po.name }); put('SXC_ATTR', { IMP_NAME: 'ZME_PROCESS_PO', ACTIVE: 'X', MST_LANG: 'E', ANAME: po.by, ADATE: po.on, UNAME: po.by, UDATE: po.chg }); put('SXC_ATTRT', { IMP_NAME: 'ZME_PROCESS_PO', SPRSL: 'E', TEXT: po.title });
  // Implementations somebody began and never switched on.
  for (const [n, badi, text] of r.shuffle([['ZTEST_MB_MIGO', 'MB_MIGO_BADI', 'Extra tab in MIGO, trial'], ['Z_BADI_FDCB', 'BADI_FDCB_SUBBAS01', 'Invoice screen, not finished'], ['ZMRM_CHECK', 'MRM_HEADER_CHECK', 'Header check old'], ['ZVENDOR_ADD', 'VENDOR_ADD_DATA', 'Extra screen in vendor master']]).slice(0, r.int(1, 3))) {
    const by = r.pick(cat.people), d = addDays('20150101', r.int(0, 1500)); put('SXS_ATTR', { EXIT_NAME: badi, DEVCLASS: 'SAP', MST_LANG: 'D', UNAME: 'SAP', UDATE: '20020101' }); put('SXC_EXIT', { IMP_NAME: n, EXIT_NAME: badi, FLT_VAL: '' }); put('SXC_ATTR', { IMP_NAME: n, ACTIVE: '', MST_LANG: 'E', ANAME: by, ADATE: d, UNAME: by, UDATE: d }); put('SXC_ATTRT', { IMP_NAME: n, SPRSL: 'E', TEXT: text }); tadir('SXCI', n, by, 'ZDEV', d); }
  extras(end, cat, put, tadir, r);
}

const HELPS = `ZH_DEALER|Dealer by zone|KNA1|KUNNR NAME1 ORT01 ZZZONE
ZH_REJCD|Rejection codes|ZMM_REJ_REASON|REJCD TEXT RESP
ZH_VENDOR_OLD|Vendor by old number|LFA1|LIFNR NAME1 ZZOLDNR
ZH_SCHEME|Dealer schemes|ZSD_SCHEME|SCHEME TEXT DATAB DATBI
ZH_GATENO|Gate entries|ZMM_GATE_ENTRY|GATENO ERDAT VEHICLE LIFNR
ZH_MATNR_OLD|Material by old number|MARA|MATNR BISMT MTART
ZH_BIN|Bins with warehouse code|ZWM_BIN_MAP|LGNUM LGPLA WMSBIN
ZH_EQUI_TAG|Machines by tag number|EQUI|EQUNR INVNR HERST`;
// Views and lock objects. V: database view, C: maintenance view, E: lock object
const VIEWS = [['ZV_PO_ITEMS', 'V', 'Order header and items', 'EKKO EKPO', 'EKKO-MANDT EKKO-EBELN EKPO-EBELP EKKO-LIFNR EKKO-BEDAT EKPO-MATNR EKPO-WERKS EKPO-MENGE EKPO-NETPR'], ['ZV_GRN', 'V', 'Goods receipts with challan', 'MKPF MSEG', 'MKPF-MANDT MKPF-MBLNR MKPF-MJAHR MSEG-ZEILE MKPF-BUDAT MKPF-XBLNR MSEG-MATNR MSEG-WERKS MSEG-MENGE MSEG-EBELN'], ['ZV_DEALER', 'V', 'Dealer with zone', 'KNA1 ZSD_DEALER', 'KNA1-MANDT KNA1-KUNNR KNA1-NAME1 KNA1-ORT01 ZSD_DEALER-CLASS ZSD_DEALER-ZONE'], ['ZV_STOCK', 'V', 'Stock with text', 'MARD MAKT', 'MARD-MANDT MARD-MATNR MARD-WERKS MARD-LGORT MAKT-SPRAS MAKT-MAKTX MARD-LABST'],
  ['ZV_APPR', 'C', 'Approval matrix', 'ZMM_APPR_MATRIX', 'ZMM_APPR_MATRIX-MANDT ZMM_APPR_MATRIX-EKGRP ZMM_APPR_MATRIX-WERTV ZMM_APPR_MATRIX-WERTB ZMM_APPR_MATRIX-APPR1 ZMM_APPR_MATRIX-APPR2'], ['ZV_GSTCODE', 'C', 'GST rate per HSN', 'ZFI_GST_CODE', 'ZFI_GST_CODE-MANDT ZFI_GST_CODE-HSN ZFI_GST_CODE-DATAB ZFI_GST_CODE-RATE ZFI_GST_CODE-MWSKZ'],
  ['EZMM_GATE', 'E', 'Lock gate entry', 'ZMM_GATE_ENTRY', 'ZMM_GATE_ENTRY-MANDT ZMM_GATE_ENTRY-WERKS ZMM_GATE_ENTRY-GATENO'], ['EZSD_LR', 'E', 'Lock lorry receipt', 'ZSD_LR_DETAILS', 'ZSD_LR_DETAILS-MANDT ZSD_LR_DETAILS-VBELN']];
const MESSAGES = { ZMM: ['Purchasing', 'Vendor & is blocked, contact accounts|Price & is above last price &|Enter quotation number|Gate entry & not found|Gate entry & is already used|Lorry number is missing|Weighbridge slip & differs by & percent|Quantity & more than challan|Rejection note & created|Approval limit of & exceeded|Rate contract & expired on &|No authorization for plant &|Plan date is a holiday|Kontrakt & abgelaufen|Mal aala nahi (material not arrived) &|Enter recipient name|Posting date is more than & days back|Enter shop floor code|Enter cause of breakdown|Delivery date of item & is too near'],
  ZSD: ['Sales', 'Dealer & is in class X|Discount & above matrix &|Credit limit of & exceeded by &|Road permit missing for state &|Lorry receipt & saved|Scheme & is not active|E-invoice number missing for &|Order & has no plan date|Ship-to & has no GST number|Rate list & not found|Old bills open for &: &'],
  ZFI: ['Finance', 'Account & is only for users with a limit|Limit of user & exceeded|GST number & is not valid|Bill & is older than & days|Bank guarantee & expired|Cheque & is already used|Tax code & missing for HSN &|Vendor & is a small firm, terms above & days|Period & closed by &|Konto & nicht erlaubt|Vendor & has no GST number'],
  ZPP: ['Production', 'Scrap above & percent|Order & not released|Shift & not maintained for &|Downtime reason missing|Machine & is stopped'], ZCA: ['Common', 'File & cannot be opened|No data for the selection|& lines read, & with errors|Number range & is missing|Parameter & & missing in ZCA_PARAM|Job & started|User & has no plant|& & does not exist|End date is before the start date|Long period, please run it in the night|Entry & saved|Entry & could not be saved|No entry for &'], ZHR: ['Personnel', 'Employee & is too young|Bank account & used by &|Card & has no employee'], Z01: ['', '&1 &2 &3 &4|test|Hallo'] };
function extras(end, cat, put, tadir, r) {
  const day = () => addDays('20140401', r.int(0, 2600)), who = d => r.pick(team(cat, end).filter(t => t.from <= d && (!t.to || t.to >= d)).map(t => t.id));
  for (const l of HELPS.split('\n').filter(() => r.chance(.8))) {
    const [n, text, tab, f] = l.split('|'), d = day(), by = who(d); put('DD30L', { SHLPNAME: n, AS4LOCAL: 'A', ISSIMPLE: 'X', SELMETHOD: tab, SELMTYPE: 'T', DIALOGTYPE: 'D', AS4USER: by, AS4DATE: d, AS4TIME: '101500' }); put('DD30T', { SHLPNAME: n, DDLANGUAGE: 'E', AS4LOCAL: 'A', DDTEXT: text });
    f.split(' ').forEach((x, i) => { const y = tables[tab].byName[x]; put('DD32S', { SHLPNAME: n, FIELDNAME: x, AS4LOCAL: 'A', FLPOSITION: i + 1, ROLLNAME: y.elem, SHLPINPUT: i ? '' : 'X', SHLPOUTPUT: i ? '' : 'X', SHLPSELPOS: i + 1, SHLPLISPOS: i + 1, DATATYPE: y.type, LENG: y.len }); }); tadir('SHLP', n, by, tab.startsWith('Z') ? tablePackage(tab) : 'ZRP', d); }
  for (const [n, kind, text, joins, f] of VIEWS) {
    const d = day(), by = who(d), tabs = joins.split(' '), base = tabs[0]; put('DD25L', { VIEWNAME: n, AS4LOCAL: 'A', AGGTYPE: kind === 'C' ? 'V' : kind, ROOTTAB: base, AS4USER: by, AS4DATE: d, AS4TIME: '151200', VIEWCLASS: { V: 'D', C: 'C', E: '' }[kind], ACTFLAG: '', MASTERLANG: 'E' });
    if (kind !== 'E') put('DD02L', { TABNAME: n, AS4LOCAL: 'A', TABCLASS: 'VIEW', VIEWCLASS: kind === 'V' ? 'D' : 'C', AS4USER: by, AS4DATE: d, MASTERLANG: 'E' }), put('DD02T', { TABNAME: n, DDLANGUAGE: 'E', AS4LOCAL: 'A', DDTEXT: text });
    tabs.forEach((t, i) => put('DD26S', { VIEWNAME: n, AS4LOCAL: 'A', TABNAME: t, TABPOS: i + 1, FORTABNAME: i ? base : t }));
    f.split(' ').forEach((x, i) => { const [t, name] = x.split('-'), y = tables[t].byName[name]; put('DD27S', { VIEWNAME: n, AS4LOCAL: 'A', OBJPOS: i + 1, VIEWFIELD: name, TABNAME: t, FIELDNAME: name, KEYFLAG: tables[t].keys.includes(name) ? 'X' : '', ROLLNAME: y.elem ?? '', ENQMODE: kind === 'E' ? 'E' : '' }); }); tadir(kind === 'E' ? 'ENQU' : 'VIEW', n, by, tablePackage(base.startsWith('Z') ? base : 'ZMM'), d); }
  put('DD31S', { SHLPNAME: 'KRED', SUBSHLP: 'ZH_VENDOR_OLD', AS4LOCAL: 'A', SHPOSITION: 90 });
  for (const [ARBGB, [text, list]] of Object.entries(MESSAGES)) { const d = day(), by = who(d); put('T100A', { ARBGB, MASTERLANG: 'E', RESPUSER: by, LASTUSER: by, LDATE: d, LTIME: '113000', STEXT: text }); tadir('MSAG', ARBGB, by, ARBGB === 'Z01' ? 'ZDEV' : ARBGB === 'ZCA' ? 'ZRP' : ARBGB, d); list.split('|').forEach((t, i) => { const MSGNR = pad(i + 1 + (i > 5 ? 4 : 0), 3); put('T100', { SPRSL: 'E', ARBGB, MSGNR, TEXT: t }); put('T100U', { ARBGB, MSGNR, NAME: by, DATUM: d, SELFDEF: '' }); }); }
  // Workflows. The one for new vendors and the one for whole requisitions were never switched on.
  tadir('PDTS', '90000031', who('20150310'), 'ZMM', '20150310');
  [['WS90000012', 'BUS2012', 'RELEASESTEPCREATED', 1], ['WS90000015', 'BUS2105', 'RELEASESTEPCREATED', 0], ['WS90000021', 'LFA1', 'CREATED', 0], ['WS90000027', 'BUS2081', 'BLOCKEDPRICE', 1]].forEach(([w, o, e, on], i) => {
    const d = addDays('20140515', r.int(0, 900)), by = who(d); for (let v = 0, last = r.int(0, 4); v <= last; v++) put('SWDSHEADER', { WFD_ID: w, VERSION: pad(v, 4), EXETYP: 'S', STATUS: 'A', ACTIV: v === last ? 'X' : '', LANGUAGE: 'E', CREATED_BY: by, CREATED_ON: addDays(d, v * 40), CREATED_AT: '120000', CHANGED_BY: by, CHANGED_ON: addDays(d, v * 40 + 3), CHANGED_AT: '153000', TASK: w });
    put('SWETYPECOU', { OBJTYPE: o, EVENT: e, RECTYPE: w, RECFB: 'SWW_WI_CREATE_VIA_EVENT_IBF', ENABLED: on ? 'X' : '' }); tadir('PDWS', w.slice(2), by, i > 1 ? 'ZDEV' : 'ZMM', d); });
  // Implicit enhancements in SAP programs.
  for (const [n, main, tool] of r.shuffle([['ZENH_MIGO_CHALLAN', 'SAPLMIGO'], ['ZENH_ME21N_TEXT', 'SAPLMEGUI'], ['ZENH_VF_LIST', 'RV60SBAT'], ['ZENH_FBL1N_COL', 'RFITEMAP'], ['ZENH_CO11_SCRAP', 'SAPLCORU_S']]).slice(0, r.int(2, 4))) { const d = addDays('20150601', r.int(0, 2000)), by = who(d); put('ENHHEADER', { ENHNAME: n, VERSION: 'A', TYPE: 'IMPL', ENHTOOLTYPE: 'HOOK_IMPL', STATE: '' }); put('ENHOBJ', { ENHNAME: n, VERSION: 'A', OBJ_TYPE: 'PROG', OBJ_NAME: main, PGMID: 'R3TR', MAIN_TYPE: 'PROG', MAIN_NAME: main }); tadir('ENHO', n, by, 'ZDEV', d); }
}

/* The order lines that the BAdI ME_PURCHDOC_POSTED writes to ZMM_PRICE_LOG: how much the price must rise comes from its source. */
export function priceLog(sys, c, cat) {
  const best = new Map(), rise = +/l_last \* (\d+(?:\.\d+)?)/.exec(cat.byId.ME_PURCHDOC_POSTED.text)[1];
  return sys.db.query("SELECT p.EBELN, p.EBELP, p.MATNR, p.WERKS, p.NETPR, p.NETWR, p.BPRME, k.EKGRP, k.ERNAM, k.AEDAT FROM EKPO p JOIN EKKO k ON k.MANDT=p.MANDT AND k.EBELN=p.EBELN WHERE k.BSTYP='F' AND p.MATNR<>'' AND p.LOEKZ='' AND p.PSTYP='0' AND k.WAERS='INR' ORDER BY p.EBELN, p.EBELP").flatMap(x => { const k = x.MATNR + x.WERKS + x.BPRME, lp = best.get(k); if (!lp || lp[0] !== x.EBELN) best.set(k, [x.EBELN, x.NETPR, lp?.[1]]); const last = lp && (lp[0] === x.EBELN ? lp[2] : lp[1]); return last > 0 && x.AEDAT >= c.start && x.NETPR >= last * rise ? [{ ...x, last }] : []; });
}

// A document that is changed or gets its goods issue is saved again, and the exit runs again.
const AGAIN = { VBAK: ['CDHDR', 'USERNAME', 'UDATE', "OBJECTCLAS='VERKBELEG' AND TCODE='VA02'", 'VA02'], EKKO: ['CDHDR', 'USERNAME', 'UDATE', "OBJECTCLAS='EINKBELEG' AND TCODE='ME22N'", 'ME22N'], LIKP: ['MKPF', 'USNAM', 'CPUDT', "TCODE2='VL02N'", 'VL02N'], LFA1: ['CDHDR', 'USERNAME', 'UDATE', "OBJECTCLAS='KRED' AND TCODE IN ('FK02','XK02')", 'FK02'], EBAN: ['CDHDR', 'USERNAME', 'UDATE', "OBJECTCLAS='BANF'", 'ME52N'] };
/* Rows of ZCA_PARAM the programs read, and what the exits and BAdI implementations did. Call after the history. */
export function followUsage(sys, c, cat) {
  const { db } = sys, dead = new Set();
  const follow = (kind, name, [t, user, date, where, caller]) => { let n = 0; for (const x of db.query(`SELECT "${user}" u, substr("${date}",1,6) d, COUNT(*) n FROM ${t} WHERE "${date}">='${c.start}' AND "${date}"<='${c.end}'${where ? ` AND ${where}` : ''} GROUP BY 1,2`)) if (x.u) { sys.use(kind, name, x.u, x.d + '01', x.n, caller); n += x.n; } return n; };
  for (const o of cat.objects) if (o.more && o.count) {
    const [t, , , , caller] = o.count, name = o.t === 'I' ? o.exit : o.name, kind = o.t === 'I' && o.mod ? 'F' : 'R'; if (!sys.handlers?.[caller] && !['EKKO', 'MKPF', 'MSEG', 'RBKP'].includes(t)) { dead.add(o.id); continue; }
    if (!follow(kind, name, o.count)) dead.add(o.id); else if (AGAIN[t]) follow(kind, name, AGAIN[t]);
  }
  for (const o of cat.objects) if (o.kind === 'form' && o.kschl && o.use && ![...sys.usage.keys()].some(k => k.split('|')[1] === o.name)) dead.add(o.id);
  // What an exit calls runs once for each document, for each item or only for some lines, as its source says.
  const acct = /'(0000\d+)'/.exec(cat.byId.ZRGGBR00.text)[1], CALLS = { Z_SD_LIMIT_CHECK: [['VBAK', 'ERNAM', 'ERDAT', '', 'MV45AFZZ'], AGAIN.VBAK], Z_SD_DISCOUNT_GET: [['VBAK k JOIN (SELECT MANDT m, VBELN v FROM VBAP) p ON p.m=k.MANDT AND p.v=k.VBELN', 'ERNAM', 'ERDAT', '', 'MV45AFZZ'], ['CDHDR h JOIN (SELECT MANDT m, VBELN v FROM VBAP) p ON p.m=h.MANDANT AND p.v=h.OBJECTID', ...AGAIN.VBAK.slice(1)]],
    Z_FI_LIMIT_CHECK: [[`BKPF k JOIN (SELECT MANDT m, BUKRS b, BELNR n, GJAHR j FROM BSEG WHERE HKONT='${acct}') p ON p.m=k.MANDT AND p.b=k.BUKRS AND p.n=k.BELNR AND p.j=k.GJAHR`, 'USNAM', 'CPUDT', "TCODE IN ('FB50','FB60','FB70')", 'ZRGGBR00']] };
  for (const o of cat.objects) if (o.use?.by === 'caller' && !dead.has(o.id)) {
    const kind = o.t === 'F' ? 'F' : 'R', from = cat.objects.find(x => x.name === o.use.via), name = from.t === 'I' ? from.exit : from.name; if (dead.has(from.id)) continue;
    if (o.name === 'Z_MM_APPROVER_GET') for (const x of priceLog(sys, c, cat)) sys.use(kind, o.name, x.ERNAM, x.AEDAT, 1, o.use.via);
    else if (CALLS[o.name]) CALLS[o.name].forEach(x => follow(kind, o.name, [...x.slice(0, 4), o.use.via]));
    else for (const [k, n] of [...sys.usage]) { const [, a, u, m] = k.split('|'); if (a === name) sys.use(kind, o.name, u, m + '01', n, o.use.via); }
  }
  // What only a dead exit calls is dead too.
  const names = new Set([...dead].map(i => cat.byId[i].name)); for (let more = true; more;) { more = false; for (const o of cat.objects) if (o.more && o.use?.via && !dead.has(o.id) && names.has(o.use.via)) { dead.add(o.id); names.add(o.name); more = true; } }
  if (names.size) { for (const k of [...sys.usage.keys()]) if (names.has(k.split('|')[1])) sys.usage.delete(k); sys.programs = sys.programs?.filter(p => !names.has(p.name)); }
  return dead;
}

const RULES = { ZXM08U16: o => `Bills older than ${/c_days TYPE i VALUE (\d+)/.exec(o.text)[1]} days give a warning in MIRO. Bills in foreign currency without a bill of entry number in the header text give one too`, ZCL_IM_ME_PROCESS_PO: o => `An order price more than ${/l_pct > (\d+)/.exec(o.text)[1]} percent above the last price gives a warning` };
// Answers that follow from the source text. refs: object id to what it names. live: is the object used.
export function sourceTruth(sys, cat, refs, live, truth) {
  const own = n => n in custom.tables, readers = new Map(Object.keys(custom.tables).map(t => [t, []])), decoys = [];
  for (const o of cat.objects) {
    const x = refs.get(o.id), sap = [...x.writes].filter(t => tables[t] && !own(t)), mine = [...x.writes].filter(own); for (const t of x.tables) if (own(t)) readers.get(t).push(o);
    if (sap.length) truth({ kind: 'PROG_DIRECT_WRITE', key: o.name, objects: [o.name, ...sap], fact: `Changes ${sap.join(', ')} with its own SQL, past SAP's checks, change documents and locks`, expected: live(o) ? 'replace by a transaction or BAPI' : 'retire', confidence: 'high', note: live(o) ? 'In use' : 'Not used in the two years' });
    else if (mine.length && live(o) && o.t === 'P') decoys.push([o, mine]);
    if (o.copy) { const of = cat.byId[o.copy.of]; if (of) truth({ kind: 'PROG_COPY', key: [o.name, of.name].sort().join('+'), objects: [o.name, of.name], fact: `${o.name} is a copy of ${of.name} with small changes${o.copy.note ? `: ${o.copy.note}` : ''}`, expected: live(o) && live(of) ? 'merge' : 'keep the one in use', confidence: 'high', note: `In use: ${[o, of].filter(live).map(y => y.name).join(', ') || 'neither'}` }); }
    const rule = o.rule ?? RULES[o.id]?.(o); if (rule && (o.t === 'I' || o.t === 'C' || o.subc === 'S')) truth({ kind: 'EXIT_LOGIC', key: o.name, objects: [o.name, o.exit ?? o.badi ?? ''].filter(Boolean), fact: rule, expected: 'business rule kept only in code', confidence: 'high', note: live(o) ? 'Runs in daily work' : 'Switched on, but nothing went through it in the two years' });
    else if (o.empty) truth({ kind: 'EXIT_LOGIC_DECOY', key: o.name, objects: [o.name], fact: 'The code is commented out or does nothing. There is no rule in it', expected: 'no rule', confidence: 'high', note: 'The exit is switched on and runs, so it looks important' });
  }
  for (const [o, t] of decoys.slice(0, 5)) truth({ kind: 'PROG_DIRECT_WRITE_DECOY', key: o.name, objects: [o.name, ...t], fact: `Writes only into own tables (${t.join(', ')})`, expected: 'no change', confidence: 'high', note: 'Direct SQL on own tables is normal' });
  for (const [a, b] of cat.similar) truth({ kind: 'PROG_COPY_DECOY', key: [a, b].sort().join('+'), objects: [a, b], fact: 'The names are alike, the programs do different things', expected: 'keep both', confidence: 'medium', note: 'Compare the tables they read' });
  const used = new Set(Object.keys(custom.tables).filter(t => readers.get(t).some(live)));
  for (const t of Object.keys(custom.tables)) if (!used.has(t)) {
    const by = [...used].filter(u => tables[u].fields.some(f => f.check === t)), base = { objects: [t, ...readers.get(t).map(o => o.name)], confidence: 'high' };
    if (cat.biTables.includes(t)) truth({ kind: 'ZTABLE_UNUSED_DECOY', key: t, ...base, fact: 'No source names it. The table extract reads it, because ZCA_PARAM (BI_EXTRACT, TABLE) names it', expected: 'keep', note: 'Dynamic SELECT' });
    else if (by.length) truth({ kind: 'ZTABLE_UNUSED_DECOY', key: t, ...base, fact: `Check table of ${by.join(', ')}, which is in use`, expected: 'keep', note: 'DD08L' });
    else truth({ kind: 'ZTABLE_UNUSED', key: t, ...base, fact: readers.get(t).length ? `Only programs that never ran name it: ${readers.get(t).map(o => o.name).slice(0, 6).join(', ')}` : 'No program names it', expected: 'retire', note: 'D010TAB and WBCROSSGT against the usage records' });
  }
  sys.usedCustomTables = used;
}
