// Stands in for the RFC interface of an ECC 6.0 system, as a read-only user sees it. README.md says what is standard and what is not.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { Db } from '../core/db.js';
import { tables } from '../core/dictionary.js';
import { ALLOWED_TABLES, HIDDEN_ROWS, isSecret } from './auth.js';
import { INTTYPE, formatPacked, formatFloat } from './format.js';
import { parseWhere, WhereError } from './where.js';
import { unpack } from './clusters.js';
import { RfcError, raise, FUNCTIONS, struct, isStructure, importing as normalise, exporting } from './interfaces.js';
import { bapis } from './bapi.js';
import { readers, NOT_REMOTE } from './readers.js';
import { odp as replication } from './odp.js';
import { grants } from './auth.js';

export { RfcError };
const pad = (n, l) => String(n).padStart(l, '0'), q = n => `"${n}"`;
const LINE = 512;

// The interface of a function module and its source. The new one gives lines of any length too.
const functionRead = more => ({ I: [['FUNCTIONNAME', 'RS38L-NAME']], E: [['GLOBAL_FLAG', 'RS38L-GLOBAL'], ['REMOTE_CALL', 'RS38L-REMOTE'], ['UPDATE_TASK', 'RS38L-UTASK'], ['SHORT_TEXT', 'TFTIT-STEXT'], ['FUNCTION_POOL', 'RS38L-AREA'], ...more],
  T: [['IMPORT_PARAMETER', 'RSIMP'], ['CHANGING_PARAMETER', 'RSCHA'], ['EXPORT_PARAMETER', 'RSEXP'], ['TABLES_PARAMETER', 'RSTBL'], ['EXCEPTION_LIST', 'RSEXC'], ['DOCUMENTATION', 'RSFDO'], ['SOURCE', 'RSSOURCE']] });
// I importing, E exporting, T tables. [name, type, default]. A default makes the parameter optional.
const F = {
  RFC_PING: { text: 'RFC ping', area: 'SRFC', p: { I: [], E: [], T: [] } },
  RFC_SYSTEM_INFO: { area: 'SRFC', p: { I: [], E: [['RFCSI_EXPORT', 'RFCSI']], T: [] } },
  RFC_GET_FUNCTION_INTERFACE: { area: 'RFC1', p: { I: [['FUNCNAME', 'TFDIR-FUNCNAME'], ['LANGUAGE', 'SYST-LANGU', 'SY-LANGU']], E: [['REMOTE_CALL', 'RS38L-REMOTE'], ['UPDATE_TASK', 'RS38L-UTASK']], T: [['PARAMS', 'RFC_FUNINT']] } },
  RFC_READ_TABLE: { area: 'SDTX', p: { I: [['QUERY_TABLE', 'DD02L-TABNAME'], ['DELIMITER', 'SONV-FLAG', 'SPACE'], ['NO_DATA', 'SONV-FLAG', 'SPACE'], ['ROWSKIPS', 'SOID-ACCNT', '0'], ['ROWCOUNT', 'SOID-ACCNT', '0']], E: [], T: [['OPTIONS', 'RFC_DB_OPT'], ['FIELDS', 'RFC_DB_FLD'], ['DATA', 'TAB512']] } },
  DDIF_FIELDINFO_GET: { area: 'SDIFRUNTIME', p: { I: [['TABNAME', 'DDOBJNAME'], ['FIELDNAME', 'DFIES-FIELDNAME', 'SPACE'], ['LANGU', 'SYST-LANGU', 'SY-LANGU'], ['LFIELDNAME', 'DFIES-LFIELDNAME', 'SPACE'], ['ALL_TYPES', 'DDBOOL_D', 'SPACE'], ['GROUP_NAMES', 'DDBOOL_D', 'SPACE']], E: [['DDOBJTYPE', 'DD02V-TABCLASS']], T: [['DFIES_TAB', 'DFIES']] } },
  EM_GET_NUMBER_OF_ENTRIES: { area: 'S1EM', p: { I: [], E: [], T: [['IT_TABLES', 'EXP_TABLROWS']] } },
  RPY_PROGRAM_READ: { area: 'SIFP', p: { I: [['LANGUAGE', 'SYST-LANGU', 'SY-LANGU'], ['PROGRAM_NAME', 'RPY_PROG-PROGNAME'], ['WITH_INCLUDELIST', 'RGLIF-WITH_INCL', "'X'"], ['ONLY_SOURCE', 'RGLIF-ONLY_SOURC', 'SPACE'], ['ONLY_TEXTS', 'RGLIF-ONLY_TEXTS', 'SPACE'], ['READ_LATEST_VERSION', 'PROGDIR-STATE', 'SPACE'], ['WITH_LOWERCASE', 'RGLIF-LOWERCASE', 'SPACE']], E: [['PROG_INF', 'RPY_PROG']], T: [['INCLUDE_TAB', 'RPY_REPO'], ['SOURCE', 'ABAPSOURCE'], ['SOURCE_EXTENDED', 'ABAPTXT255'], ['TEXTELEMENTS', 'TEXTPOOL']] } },
  RPY_FUNCTIONMODULE_READ: { area: 'SIFP', p: functionRead([]) },
  RPY_FUNCTIONMODULE_READ_NEW: { area: 'SIFP', p: functionRead([['NEW_SOURCE', 'RSFB_SOURCE']]) },
  RFC_READ_TEXT: { area: 'CADR', p: { I: [], E: [], T: [['MESSAGES', 'BAPIRET2'], ['OBJECTLINKS', 'BDI_OBJLINK'], ['TEXT_LINES', 'IBIPTEXTLN']] } },
  BAPI_COMPANYCODE_GETLIST: { area: '0002', p: { I: [], E: [['RETURN', 'BAPIRETURN']], T: [['COMPANYCODE_LIST', 'BAPI0002_1']] } },
  BAPI_PO_GETDETAIL: { area: 'MEWP', p: { I: [['PURCHASEORDER', 'BAPIEKKO-PO_NUMBER'], ['ITEMS', 'BAPIMMPARA-SELECTION', "'X'"], ['ACCOUNT_ASSIGNMENT', 'BAPIMMPARA-SELECTION', 'SPACE'], ['SCHEDULES', 'BAPIMMPARA-SELECTION', 'SPACE'], ['HISTORY', 'BAPIMMPARA-SELECTION', 'SPACE']], E: [['PO_HEADER', 'BAPIEKKOL']], T: [['PO_ITEMS', 'BAPIEKPO'], ['PO_ITEM_ACCOUNT_ASSIGNMENT', 'BAPIEKKN'], ['PO_ITEM_SCHEDULES', 'BAPIEKET'], ['PO_ITEM_HISTORY', 'BAPIEKBE'], ['RETURN', 'BAPIRETURN']] } },
  ENQUEUE_READ: { area: 'SENT', p: { I: [['GCLIENT', 'SEQG3-GCLIENT', 'SY-MANDT'], ['GNAME', 'SEQG3-GNAME', 'SPACE'], ['GARG', 'SEQG3-GARG', 'SPACE'], ['GUNAME', 'SEQG3-GUNAME', 'SY-UNAME']], E: [['NUMBER', 'SY-TABIX'], ['SUBRC', 'SY-SUBRC']], T: [['ENQ', 'SEQG3']] } },
  RS_VARIANT_CONTENTS: { area: 'SABO', p: { I: [['REPORT', 'RSVAR-REPORT'], ['VARIANT', 'RSVAR-VARIANT']], E: [], T: [['VALUTAB', 'RSPARAMS']] } },
  SWNC_COLLECTOR_GET_DIRECTORY: { area: 'SCSM_COLLECTOR', p: { I: [], E: [], T: [['DIRECTORY_KEYS', 'SWNCMONIKEY']] } },
  SWNC_COLLECTOR_GET_AGGREGATES: { area: 'SCSM_COLLECTOR', p: { I: [['COMPONENT', 'SWNCHOSTNAME'], ['ASSIGNDSYS', 'SWNCSYSID', 'SY-SYSID'], ['PERIODTYPE', 'SWNCPERITYPE'], ['PERIODSTRT', 'SWNCDATUM'], ['SUMMARY_ONLY', 'SWNC_CFLAG', 'SPACE'], ['FACTOR', 'SWNCDIVFACTOR', '1000']], E: [], T: [['USERTCODE', 'SWNCAGGUSERTCODE'], ['RFCSRVR', 'SWNCAGGRFCSRVR']] } },
};

const parameters = name => F[name]?.p ?? Object.fromEntries(['I', 'E', 'T'].map(c => [c, FUNCTIONS[name].p.filter(x => x[0] === c).map(([, n, type, def, optional]) => [n, type, def || (optional ? '' : undefined)])]));
// R: the messages of a BAPI, for a RETURN that is a table or one structure.
const withReturn = (name, { E = {}, T = {}, R }) => !R ? { E, T } : FUNCTIONS[name].p.some(x => x[0] === 'T' && x[1] === 'RETURN') ? { E, T: { ...T, RETURN: R } } : { E: { ...E, RETURN: R[0] }, T };
// BAPI field = table field
const map = (s, r) => Object.fromEntries(s.trim().split(/\s+/).map(p => p.split('=')).map(([a, b]) => [a, r[b]]));
const PO_HEAD = `PO_NUMBER=EBELN CO_CODE=BUKRS DOC_CAT=BSTYP DOC_TYPE=BSART CNTRL_IND=BSAKZ DELETE_IND=LOEKZ STATUS=STATU CREATED_ON=AEDAT CREATED_BY=ERNAM ITEM_INTVL=PINCR LAST_ITEM=LPONR VENDOR=LIFNR LANGUAGE=SPRAS PMNTTRMS=ZTERM
  DSCNT1_TO=ZBD1T DSCNT2_TO=ZBD2T DSCNT3_TO=ZBD3T CASH_DISC1=ZBD1P CASH_DISC2=ZBD2P PURCH_ORG=EKORG PUR_GROUP=EKGRP CURRENCY=WAERS EXCH_RATE=WKURS DOC_DATE=BEDAT VPER_START=KDATB VPER_END=KDATE AGREEMENT=KONNR SUPPL_PLNT=RESWK
  INCOTERMS1=INCO1 INCOTERMS2=INCO2 TARGET_VAL=KTWRT DOC_COND=KNUMV PROCEDURE=KALSM REL_GROUP=FRGGR REL_STRAT=FRGSX REL_IND=FRGKE REL_STATUS=FRGZU SUBJ_TO_R=FRGRL`;
const PO_ITEM = `PO_NUMBER=EBELN PO_ITEM=EBELP DELETE_IND=LOEKZ CHANGED_ON=AEDAT SHORT_TEXT=TXZ01 MATERIAL=MATNR CO_CODE=BUKRS PLANT=WERKS STORE_LOC=LGORT TRACKINGNO=BEDNR MAT_GRP=MATKL INFO_REC=INFNR VEND_MAT=IDNLF TARGET_QTY=KTMNG QUANTITY=MENGE UNIT=MEINS
  ORDERPR_UN=BPRME CONV_NUM1=BPUMZ CONV_DEN1=BPUMN NET_PRICE=NETPR PRICE_UNIT=PEINH NET_VALUE=NETWR GROS_VALUE=BRTWR TAX_CODE=MWSKZ OVERDELTOL=UEBTO UNLIMITED=UEBTK UNDER_TOL=UNTTO DEL_COMPL=ELIKZ FINAL_INV=EREKZ ITEM_CAT=PSTYP ACCTASSCAT=KNTTP
  GR_IND=WEPOS GR_NON_VAL=WEUNB IR_IND=REPOS GR_BASEDIV=WEBRE AGREEMENT=KONNR AGMT_ITEM=KTPNR BASE_UNIT=LMEIN PREQ_NO=BANFN PREQ_ITEM=BNFPO MAT_TYPE=MTART PCKG_NO=PACKNO`;
const PO_ACC = 'PO_ITEM=EBELP SERIAL_NO=ZEKKN QUANTITY=MENGE DISTR_PERC=VPROZ G_L_ACCT=SAKTO BUS_AREA=GSBER COST_CTR=KOSTL ASSET_NO=ANLN1 ORDER_NO=AUFNR CO_AREA=KOKRS PROFIT_CTR=PRCTR';
const PO_SCHED = 'PO_ITEM=EBELP SERIAL_NO=ETENR DELIV_DATE=EINDT QUANTITY=MENGE PREQ_NO=BANFN PREQ_ITEM=BNFPO';
const PO_HIST = `PO_ITEM=EBELP SERIAL_NO=ZEKKN PROCESS_ID=VGABE DOC_YEAR=GJAHR MAT_DOC=BELNR MATDOC_ITM=BUZEI HIST_TYPE=BEWTP MOVE_TYPE=BWART PSTNG_DATE=BUDAT QUANTITY=MENGE VAL_LOCCUR=DMBTR VAL_FORCUR=WRBTR CURRENCY=WAERS CL_VAL_LOC=AREWR DB_CR_IND=SHKZG
  REF_DOC_NO=XBLNR REF_DOC_YR=LFGJA REF_DOC=LFBNR REF_DOC_IT=LFPOS ENTRY_DATE=CPUDT ENTRY_TIME=CPUTM MATERIAL=MATNR PLANT=WERKS TAX_CODE=MWSKZ LOC_CURR=HSWAE DOC_DATE=BLDAT`;

function loadSources(s) {
  const out = new Map(), add = (k, v) => out.set(k.toUpperCase(), typeof v === 'string' ? v : Array.isArray(v) ? v.join('\n') : v.source);
  if (!s) return out;
  if (typeof s === 'string') {
    if (statSync(s).isDirectory()) { for (const f of readdirSync(s)) if (/\.(abap|txt)$/i.test(f)) add(f.replace(/(\.prog)?\.\w+$/i, '').replaceAll('#', '/'), readFileSync(`${s}/${f}`, 'utf8')); return out; }
    s = JSON.parse(readFileSync(s, 'utf8'));
  }
  for (const [k, v] of s instanceof Map ? s : Object.entries(s)) add(k, v);
  return out;
}
const memo = f => { const m = new Map(); return k => { if (!m.has(k)) m.set(k, f(k)); return m.get(k); }; };
function loadUsage(u) {
  if (typeof u === 'string') u = existsSync(u) ? JSON.parse(readFileSync(u, 'utf8')) : raise('SYSTEM_FAILURE', 'The usage file is missing');
  return u instanceof Map ? [...u].map(([k, n]) => [...k.split('|'), n]) : u?.rows ?? [];
}

// Options: sources (Map, object, JSON file or folder), usage (Map, { rows } or file), user, mandt, tables (names the user may read),
// today (system date), workloadMonths (how long ST03N keeps months), callMonitorFrom (YYYYMM, when the call monitor was switched on), rowOrder 'reversed',
// rights: what the user's role lacks, by authorization object (auth.js): { M_BEST_EKO: { EKORG: ['1000'] }, S_USER_GRP: false }. functions: names or patterns with a star that S_RFC allows, all of them by default.
// odp: true answers the ODP calls that SAP no longer permits to other programs, odpInit: the day up to which a first delta request reads (odp.js).
// slowReads: a read that must go through more rows than this ends like on a busy real system, with the dump TIME_OUT. Off by default.
export function createRfc(dbPath, { sources, usage, user = 'RFC_READ', mandt = '800', tables: allowed = ALLOWED_TABLES, today, workloadMonths = 3, callMonitorFrom = '', rowOrder, slowReads = 0, rights, functions, odp = false, odpInit = '' } = {}) {
  const db = new Db(dbPath, { readOnly: true, mandt }), may = new Set(allowed);
  db.sql.exec('PRAGMA case_sensitive_like=ON'); if (rowOrder === 'reversed') db.sql.exec('PRAGMA reverse_unordered_selects=ON');
  const exists = new Set(db.sql.prepare("SELECT name FROM sqlite_master WHERE type IN ('table','view')").all().map(r => r.name));
  const code = loadSources(sources), uses = loadUsage(usage), one = (t, w) => exists.has(t) ? db.one(t, w) : undefined;
  const all = (sql, ...a) => db.sql.prepare(sql).all(...a);
  const last = (t, f) => exists.has(t) ? all(`SELECT MAX(${q(f)}) d FROM ${q(t)}`)[0].d ?? '' : '';
  const monthEnd = m => m + new Date(Date.UTC(+m.slice(0, 4), +m.slice(4), 0)).getUTCDate();
  today ??= [last('CDHDR', 'UDATE'), last('BKPF', 'CPUDT')].sort().at(-1) || monthEnd(uses.map(r => r[3]).sort().at(-1) ?? '190001');
  const sysid = (one('T000', { MANDT: mandt })?.LOGSYS || 'ECC').slice(0, 3);
  const clientField = t => t.name !== 'T000' && t.fields[0].type === 'CLNT' ? t.fields[0].name : null; // T000 is the list of clients itself

  const getTable = name => {
    const t = tables[name]; if (!may.has(name)) { if (t) raise('NOT_AUTHORIZED', `User ${user} has no display authorization for table ${name}`); }
    if (!t || !exists.has(name)) {
      if (isStructure(name)) raise('TABLE_WITHOUT_DATA', `${name} is a structure`); const k = !t && name.length <= 30 ? one('DD02L', { TABNAME: name })?.TABCLASS : ''; if (k === 'INTTAB') raise('TABLE_WITHOUT_DATA', `${name} is a structure`); if (k) raise('NOT_AUTHORIZED', `User ${user} has no display authorization for table ${name}`);
      raise('TABLE_NOT_AVAILABLE', `Table ${name} is not active in the Dictionary`);
    }
    return t;
  };

  // Which rows the database has to go through: only the hits when the condition names the first field of the key or of an index (DD17S), otherwise all of them, or as many as were asked for.
  const leading = memo(name => new Set([tables[name].keys.find(k => tables[name].byName[k].type !== 'CLNT'), ...(exists.has('DD17S') ? all("SELECT FIELDNAME f, MIN(POSITION) FROM DD17S WHERE SQLTAB=? AND AS4LOCAL='A' AND FIELDNAME NOT IN ('MANDT','CLIENT','LEDNR') GROUP BY INDEXNAME", name).map(r => r.f) : [])]));
  const rowsOf = memo(name => all(`SELECT COUNT(*) n FROM ${q(name)}`)[0].n);
  function timeLimit(t, where, skip, count) {
    if ([...where.matchAll(/"(\w+)" (?:=|IN|BETWEEN|LIKE|>=?|<=?) ?(?!>)/g)].some(m => leading(t.name).has(m[1])) && !/ OR /.test(where)) return;
    const rows = where || !count ? rowsOf(t.name) : Math.min(rowsOf(t.name), skip + count); if (rows > slowReads) raise('SYSTEM_FAILURE', `Time limit exceeded. (TIME_OUT, SAPLSDTX, ${t.name})`);
  }

  // BBP_RFC_READ_TABLE is a copy of the module that knows no exception for a wrong condition: there it ends in a dump.
  function readTable({ QUERY_TABLE, DELIMITER = '', NO_DATA = '', ROWSKIPS = 0, ROWCOUNT = 0, OPTIONS = [], FIELDS = [] }, copy = false) {
    const t = getTable(String(QUERY_TABLE).trim()), sep = String(DELIMITER).trimEnd(), noData = String(NO_DATA).trim();
    if (sep.length > 1) raise('RFC_CONVERSION_FAILURE', 'DELIMITER has one character');
    const names = FIELDS.length ? FIELDS.map(f => String(f.FIELDNAME).trim()) : t.fields.map(f => f.name);
    const secret = n => isSecret(t.name, n) && raise('NOT_AUTHORIZED', `User ${user} may not read ${t.name}-${n}: password data`);
    let at = 0; const cols = names.map(n => {
      const f = Object.hasOwn(t.byName, n) ? t.byName[n] : raise('FIELD_NOT_VALID', `Field ${n} is not in ${t.name}`); secret(n);
      if (at && sep) at++;
      const c = { f, at }; at += f.len;
      if (at > LINE && !noData) raise('DATA_BUFFER_EXCEEDED', `The fields need more than ${LINE} characters`);
      return c;
    });
    const out = cols.map(({ f, at }) => ({ FIELDNAME: f.name, OFFSET: pad(at, 6), LENGTH: pad(f.len, 6), TYPE: INTTYPE[f.type] ?? 'C', FIELDTEXT: f.text.slice(0, 60) }));
    const skip = Number(ROWSKIPS), count = Number(ROWCOUNT);
    if (![skip, count].every(n => Number.isInteger(n) && n >= 0)) raise('RFC_CONVERSION_FAILURE', 'ROWSKIPS and ROWCOUNT must be whole numbers from 0');
    const lines = OPTIONS.map(o => String(o.TEXT ?? ''));
    if (lines.some(l => l.length > 72)) raise('RFC_CONVERSION_FAILURE', 'A line in OPTIONS has at most 72 characters');
    let w; try { w = parseWhere(lines, t, { refuse: secret }); } catch (e) { if (e instanceof WhereError) raise(copy ? 'SYSTEM_FAILURE' : 'OPTION_NOT_VALID', e.message); throw e; }
    if (noData) return { EXPORTING: {}, TABLES: { FIELDS: out, OPTIONS, DATA: [] } };
    const c = clientField(t), args = [...(c ? [mandt] : []), ...w.args], cond = [c && `${q(c)}=?`, w.sql && `(${w.sql})`, HIDDEN_ROWS[t.name]].filter(Boolean).join(' AND ');
    if (slowReads) timeLimit(t, w.sql, skip, count);
    // No ORDER BY: the module doesn't sort, so callers must not count on an order.
    const st = db.sql.prepare(`SELECT ${cols.map(x => q(x.f.name)).join(',')} FROM ${q(t.name)}${cond ? ` WHERE ${cond}` : ''}${count || skip ? ` LIMIT ${count || -1} OFFSET ${skip}` : ''}`);
    st.setReturnArrays(true);
    // A raw field becomes hex digits, cut to its length in bytes.
    const put = cols.map(({ f }) => f.type === 'RAW' ? v => v.slice(0, f.len).padEnd(f.len) : !f.num ? v => v.length === f.len ? v : v.padEnd(f.len) : f.type === 'FLTP' ? v => formatFloat(v, f.len) : v => formatPacked(v, f.len, f.dec));
    const DATA = [];
    for (const r of st.iterate(...args)) { let s = ''; for (let i = 0; i < r.length; i++) s += (i ? sep : '') + put[i](r[i]); DATA.push({ WA: s.trimEnd() }); }
    return { EXPORTING: {}, TABLES: { FIELDS: out, OPTIONS, DATA } };
  }

  function fieldInfo({ TABNAME, FIELDNAME = '', LFIELDNAME = '' }) {
    const t = struct(String(TABNAME).trim()); if (!t || !exists.has(t.name) && t.name !== 'SEQG3' && !isStructure(t.name)) raise('NOT_FOUND', `${TABNAME} was not found`);
    let off = 0; const want = String(LFIELDNAME || FIELDNAME).trim();
    const rows = t.fields.map((f, i) => {
      const packed = ['CURR', 'QUAN', 'DEC'].includes(f.type), size = packed ? (f.len >> 1) + 1 : { INT1: 1, INT2: 2, INT4: 4, FLTP: 8, LRAW: f.len, RAW: f.len }[f.type] ?? 2 * f.len;
      const align = packed || f.type === 'INT1' || /RAW/.test(f.type) ? 1 : Math.min(size, { INT4: 4, FLTP: 8 }[f.type] ?? 2); off = Math.ceil(off / align) * align;
      const wide = packed ? f.len + (f.dec ? 1 : 0) + Math.max(0, Math.floor((f.len - f.dec - 1) / 3)) : { DATS: 10, TIMS: 8, FLTP: 22, LANG: 2 }[f.type] ?? f.len;
      const r = { TABNAME: t.name, FIELDNAME: f.name, LANGU: 'E', POSITION: pad(i + 1, 4), OFFSET: pad(off, 6), DOMNAME: f.domain, ROLLNAME: f.elem, CHECKTABLE: f.check, LENG: pad(f.len, 6), INTLEN: pad(size, 6), OUTPUTLEN: pad(wide, 6),
        DECIMALS: pad(f.dec, 6), DATATYPE: f.type, INTTYPE: INTTYPE[f.type] ?? 'C', FIELDTEXT: f.text.slice(0, 60), KEYFLAG: f.key ? 'X' : '', LFIELDNAME: f.name };
      off += size; return r;
    }).filter(r => !want || r.FIELDNAME === want);
    if (!rows.length) raise('NOT_FOUND', `${TABNAME}-${want} was not found`);
    return { EXPORTING: { DDOBJTYPE: { TRANSP: 'TRANSP', CLUSTER: 'CLUSTER', POOL: 'POOL' }[t.category] ?? (t.name === 'SEQG3' || isStructure(t.name) ? 'INTTAB' : 'VIEW') }, TABLES: { DFIES_TAB: rows } };
  }

  const countRows = ({ IT_TABLES = [] }) => ({ EXPORTING: {}, TABLES: { IT_TABLES: IT_TABLES.map(({ TABNAME }) => {
    const n = String(TABNAME).trim(), t = tables[n]; if (!t || !exists.has(n) || !may.has(n)) return { TABNAME: n, TABROWS: -1 };
    const c = clientField(t); return { TABNAME: n, TABROWS: all(`SELECT COUNT(*) n FROM ${q(n)} WHERE ${[c && `${q(c)}=?`, HIDDEN_ROWS[n]].filter(Boolean).join(' AND ') || '1'}`, ...(c ? [mandt] : []))[0].n };
  }) } });

  // Only what stands in TRDIR is a program. The source of a function module is in an include of its group: LZXXXU01. Names of modules and classes are not programs.
  // SAP's programs are in TRDIR too, but their source is SAP's code and isn't here.
  const source = name => { if (name.length > 40 || !one('TRDIR', { NAME: name })) return; const s = code.get(name); if (s === undefined) raise('NOT_AUTHORIZED', `${name} is a program of SAP. Its source is SAP's code and is not given out`); return s; };
  function readProgram({ PROGRAM_NAME, WITH_INCLUDELIST = 'X', ONLY_SOURCE = '', ONLY_TEXTS = '', WITH_LOWERCASE = '' }) {
    const name = String(PROGRAM_NAME).trim().toUpperCase(), src = source(name); if (src === undefined) raise('NOT_FOUND', `Program ${name} was not found`);
    const lines = ONLY_TEXTS ? [] : src.replace(/\r?\n$/, '').split(/\r?\n/).map(l => WITH_LOWERCASE ? l : l.toUpperCase());
    if (lines.some(l => l.length > 255)) raise('SYSTEM_FAILURE', `Program ${name} has a line with more than 255 characters`);
    const d = one('TRDIR', { NAME: name }) ?? {}, title = n => one('TRDIRT', { NAME: n, SPRSL: 'E' })?.TEXT ?? '';
    const incl = [...new Set(lines.map(l => /^\s*INCLUDE\s+(?!STRUCTURE\b|TYPE\b)([\w/<>]+)\s*\./i.exec(l)?.[1].toUpperCase()).filter(Boolean))];
    return { EXPORTING: { PROG_INF: ONLY_SOURCE ? {} : { PROGNAME: name, PROG_TYPE: d.SUBC ?? '', APPL: d.APPL ?? '', EDIT_LOCK: d.EDTX ?? '', AUTH_GROUP: d.SECU ?? '', CREAT_USER: d.CNAM ?? '', CREAT_DATE: d.CDAT ?? '00000000', MOD_USER: d.UNAM ?? '', MOD_DATE: d.UDAT ?? '00000000', VERSION: d.VERN ?? '', FIXP_ARITH: d.FIXPT ?? '' } },
      TABLES: { INCLUDE_TAB: WITH_INCLUDELIST && !ONLY_SOURCE ? incl.map(i => ({ INCLNAME: i, TITLE: title(i) })) : [], SOURCE: lines.map(l => ({ LINE: l.slice(0, 72) })), SOURCE_EXTENDED: lines.map(l => ({ LINE: l })),
        TEXTELEMENTS: ONLY_SOURCE || !title(name) ? [] : [{ ID: 'R', KEY: '', ENTRY: title(name), LENGTH: title(name).length }] } };
  }

  // The source stands in the include LxxxUnn of the group. The interface is read from the comment that SE37 writes at the top.
  function readFunction({ FUNCTIONNAME }, fresh) {
    const name = String(FUNCTIONNAME).trim().toUpperCase(), f = name.length <= 30 ? one('TFDIR', { FUNCNAME: name }) : undefined; if (!f) raise('FUNCTION_NOT_FOUND', `Function module ${name} was not found`);
    const area = f.PNAME.replace('SAPL', ''), src = source(f.PNAME.replace('SAPL', 'L') + 'U' + f.INCLUDE); if (src === undefined) raise('NOT_AUTHORIZED', `${name} is a function module of SAP. Its source is SAP's code and is not given out`);
    const T = { IMPORT_PARAMETER: [], CHANGING_PARAMETER: [], EXPORT_PARAMETER: [], TABLES_PARAMETER: [], EXCEPTION_LIST: [], DOCUMENTATION: [], SOURCE: [] }, lines = src.replace(/\r?\n$/, '').split(/\r?\n/); let part;
    for (const l of lines) {
      if (!l.startsWith('*"')) continue; const t = l.slice(2).trim(), head = /^(IMPORTING|EXPORTING|CHANGING|TABLES|EXCEPTIONS)$/.exec(t)?.[1]; if (head) { part = head; continue; } if (!part || !t || t.startsWith('--')) continue;
      if (part === 'EXCEPTIONS') { T.EXCEPTION_LIST.push({ EXCEPTION: t.split(/\s+/)[0] }); continue; }
      const m = /^(?:(REFERENCE|VALUE)\((\S+?)\)|(\S+))\s*(?:(TYPE|LIKE|STRUCTURE)\s+(?:REF TO\s+)?(\S+))?(?:\s+DEFAULT\s+(.+?))?(\s+OPTIONAL)?$/.exec(t); if (!m) continue;
      const PARAMETER = m[2] ?? m[3], ref = m[1] === 'REFERENCE' ? 'X' : '', type = m[5] ?? '', typed = m[4] === 'TYPE' && !type.includes('-') ? { DBFIELD: '', TYP: type } : { DBFIELD: type, TYP: '' }, OPTIONAL = m[7] || m[6] ? 'X' : '';
      if (part === 'TABLES') T.TABLES_PARAMETER.push({ PARAMETER, DBSTRUCT: type, OPTIONAL, TYP: '' }); else if (part === 'EXPORTING') T.EXPORT_PARAMETER.push({ PARAMETER, ...typed, REFERENCE: ref }); else T[part === 'CHANGING' ? 'CHANGING_PARAMETER' : 'IMPORT_PARAMETER'].push({ PARAMETER, ...typed, DEFAULT: m[6] ?? '', OPTIONAL, REFERENCE: ref });
    }
    T.SOURCE = lines.map(l => ({ LINE: l.slice(0, 72) }));
    return { EXPORTING: { GLOBAL_FLAG: '', REMOTE_CALL: f.FMODE, UPDATE_TASK: f.UTASK ?? '', SHORT_TEXT: one('TFTIT', { FUNCNAME: name, SPRAS: 'E' })?.STEXT ?? '', FUNCTION_POOL: area, ...(fresh && { NEW_SOURCE: lines }) }, TABLES: T };
  }
  // The caller sends the keys of the texts in TEXT_LINES and gets their lines back in the same table.
  function readText({ TEXT_LINES = [] }) {
    const out = [], MESSAGES = [];
    for (const w of TEXT_LINES) {
      const k = { TDOBJECT: String(w.TDOBJECT ?? '').trim(), TDNAME: String(w.TDNAME ?? '').trim(), TDID: String(w.TDID ?? '').trim(), TDSPRAS: String(w.TDSPRAS ?? '').trim() || 'E' }, fits = Object.entries(k).every(([f, v]) => v.length <= tables.STXH.byName[f].len), l = fits && exists.has('STXL') ? db.select('STXL', { RELID: 'TX', ...k }, { order: 'SRTF2' }) : [];
      if (!l.length) { MESSAGES.push({ TYPE: 'E', ID: 'TD', NUMBER: '600', MESSAGE: `Text ${k.TDNAME} ID ${k.TDID} language ${k.TDSPRAS} not found`, MESSAGE_V1: k.TDNAME.slice(0, 50), MESSAGE_V2: k.TDID, MESSAGE_V3: k.TDSPRAS }); continue; }
      unpack(l.map(x => x.CLUSTD)).forEach(([TDFORMAT, TDLINE], i) => out.push({ MANDT: mandt, ...k, COUNTER: pad(i + 1, 3), TDFORMAT, TDLINE: TDLINE.slice(0, 132) }));
    }
    return { EXPORTING: {}, TABLES: { TEXT_LINES: out, MESSAGES, OBJECTLINKS: [] } };
  }

  function getPo(p) {
    const n = String(p.PURCHASEORDER).trim(), h = one('EKKO', { EBELN: n }), on = x => String(p[x] ?? '').trim();
    const T = { PO_ITEMS: [], PO_ITEM_ACCOUNT_ASSIGNMENT: [], PO_ITEM_SCHEDULES: [], PO_ITEM_HISTORY: [], RETURN: [] };
    if (!h) { T.RETURN.push({ TYPE: 'E', CODE: '', MESSAGE: `Purchasing document ${n} does not exist` }); return { EXPORTING: { PO_HEADER: {} }, TABLES: T }; }
    const rows = (t, m) => db.select(t, { EBELN: n }).map(r => map(m, r));
    if (p.ITEMS === undefined || on('ITEMS')) T.PO_ITEMS = rows('EKPO', PO_ITEM);
    if (on('ACCOUNT_ASSIGNMENT')) T.PO_ITEM_ACCOUNT_ASSIGNMENT = rows('EKKN', PO_ACC);
    if (on('SCHEDULES')) T.PO_ITEM_SCHEDULES = rows('EKET', PO_SCHED);
    if (on('HISTORY')) T.PO_ITEM_HISTORY = rows('EKBE', PO_HIST);
    return { EXPORTING: { PO_HEADER: { ...map(PO_HEAD, h), VEND_NAME: one('LFA1', { LIFNR: h.LIFNR })?.NAME1 ?? '' } }, TABLES: T };
  }

  // ST03N keeps monthly totals for a short time only. Months that were reorganised away are gone.
  const keep = Array.from({ length: workloadMonths }, (_, i) => { const m = +today.slice(0, 4) * 12 + +today.slice(4, 6) - 1 - i; return `${Math.floor(m / 12)}${pad(m % 12 + 1, 2)}`; });
  const entry = (name, kind) => name.padEnd(72) + kind;
  function workload({ COMPONENT, PERIODTYPE, PERIODSTRT }) {
    const d = String(PERIODSTRT), m = d.slice(0, 6), tot = new Map(), fm = new Map();
    if (COMPONENT === 'TOTAL' && PERIODTYPE === 'M' && d.endsWith('01') && d.length === 8 && keep.includes(m)) for (const [kind, obj, who, month, , n] of uses) if (month === m) {
      const to = kind === 'F' ? fm : tot, k = `${kind}|${obj}|${who}`; to.set(k, (to.get(k) ?? 0) + n);
    }
    if (!tot.size && !fm.size) raise('NO_DATA_FOUND', `No workload data for ${COMPONENT} ${PERIODTYPE} ${PERIODSTRT}`);
    const batch = new Set(exists.has('USR02') ? db.select('USR02', { USTYP: 'B' }).map(u => u.BNAME) : []);
    return { EXPORTING: {}, TABLES: {
      USERTCODE: [...tot].map(([k, n]) => { const [kind, obj, who] = k.split('|'); return { TASKTYPE: batch.has(who) ? '04' : '01', ACCOUNT: who, ENTRY_ID: entry(obj, kind === 'T' ? 'T' : 'R'), COUNT: n }; }),
      RFCSRVR: [...fm].map(([k, n]) => { const [, obj, who] = k.split('|'); return { TASKTYPE: 'FE', ACCOUNT: who, USERID: who, FUNC_NAME: obj, COUNTER: n }; }) } };
  }
  const workloadDirectory = () => ({ EXPORTING: {}, TABLES: { DIRECTORY_KEYS: keep.filter(m => uses.some(r => r[3] === m)).sort().map(m => ({ COMPONENT: 'TOTAL', COMPTYPE: 'TOTAL', ASSIGNDSYS: sysid, PERIODTYPE: 'M', PERIODSTRT: m + '01' })) } });

  // Not RFC. The file basis would hand over from the call monitor (SCMON, collected by SUSG). It has no user names.
  function callMonitor() {
    const tot = new Map(), group = p => /^SAPL/.test(p) ? ['FUGR', p.slice(4)] : /^\/\w+\/SAPL/.test(p) ? ['FUGR', p.replace('SAPL', '')] : ['PROG', p];
    const memo = new Map(), once = (k, f) => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k); };
    const object = (kind, o) => once(kind + o, () => { if (kind === 'R') return ['PROG', o, '', '']; if (kind === 'F') { const p = one('TFDIR', { FUNCNAME: o })?.PNAME; return [...(p ? group(p) : ['FUNC', o]), 'FUNC', o]; }
      const p = one('TSTC', { TCODE: o })?.PGMNA; return [...(p ? group(p) : ['TRAN', o]), '', '']; });
    const has = (t, f, v) => v.length <= tables[t].byName[f].len && one(t, { [f]: v }); // a name longer than the field can't be in the table
    const root = o => once('root' + o, () => !o ? ['', ''] : [has('TSTC', 'TCODE', o) ? 'TRAN' : has('TBTCO', 'JOBNAME', o) ? 'JOB' : has('TFDIR', 'FUNCNAME', o) ? 'FUNC' : has('TRDIR', 'NAME', o) ? 'PROG' : has('SEOCLASS', 'CLSNAME', o) ? 'CLAS' : '', o]);
    for (const [kind, obj, , month, caller, n] of uses) if (month >= callMonitorFrom) {
      const k = [...object(kind, obj), ...(kind === 'T' ? ['TRAN', obj] : root(caller)), month].join('|'); tot.set(k, (tot.get(k) ?? 0) + n);
    }
    return [...tot].map(([k, n]) => { const [OBJECT_TYPE, OBJECT_NAME, PROC_TYPE, PROC_NAME, ROOT_TYPE, ROOT_NAME, PERIOD] = k.split('|'), e = monthEnd(PERIOD);
      return { OBJECT_TYPE, OBJECT_NAME, PROC_TYPE, PROC_NAME, ROOT_TYPE, ROOT_NAME, COUNTER: n, LAST_USED: e > today && PERIOD === today.slice(0, 6) ? today : e, PERIOD }; });
  }

  // SM12. The lock table lives in the memory of the enqueue server: SEQG3 is only a structure, so RFC_READ_TABLE can't read it. Without GUNAME one sees only the own locks, a blank means everybody. GARG may end with a star.
  function locks({ GCLIENT = mandt, GNAME = '', GARG = '', GUNAME = user }) {
    const want = { GCLIENT, GNAME, GUNAME }, rows = (exists.has('SEQG3') ? all(`SELECT * FROM ${q('SEQG3')} ORDER BY GTDATE, GTTIME, GNAME, GARG`) : []).filter(r => Object.entries(want).every(([f, v]) => !String(v).trim() || String(r[f]).trimEnd() === String(v).trim()) && (!String(GARG).trim() || (g => g.endsWith('*') ? String(r.GARG).startsWith(g.slice(0, -1)) : String(r.GARG).trimEnd() === g)(String(GARG).trimEnd())));
    return { EXPORTING: { NUMBER: rows.length, SUBRC: 0 }, TABLES: { ENQ: rows } };
  }
  // The saved selection of a report. VTYPE and VNAME are more than RSPARAMS has: they name a date that is worked out when the report starts.
  function variant({ REPORT = '', VARIANT = '' }) {
    const k = { REPORT: String(REPORT).trim(), VARIANT: String(VARIANT).trim() }; if (k.REPORT.length > 40 || k.VARIANT.length > 14 || !one('VARID', k)) raise('VARIANT_NON_EXISTENT', `Variant ${k.VARIANT} of ${k.REPORT} does not exist`);
    const l = db.select('VARI', { RELID: 'VA', ...k }, { order: 'SRTF2' }).filter(x => x.CLUSTD); return { EXPORTING: {}, TABLES: { VALUTAB: l.length ? unpack(l.map(x => x.CLUSTD)).filter(x => x[1]).map(([, t]) => { const [SELNAME, KIND, SIGN, OPTION, LOW, HIGH, VTYPE, VNAME] = t.split('\t'); return { SELNAME, KIND, SIGN, OPTION, LOW, HIGH, VTYPE, VNAME }; }) : [] } };
  }
  // The functions whose interface comes from interfaces.json: what the caller sends is checked by type, what goes back is complete.
  const granted = grants(rights), more = {
    ...bapis({ db, exists, rights: rights ?? {}, user, today, mandt }), ...replication({ db, exists, one, rights: granted, mandt, today, allowed: odp, init: odpInit }),
    ...readers({ db, exists, readTable, fieldInfo, access: getTable, secret: isSecret, hidden: HIDDEN_ROWS, where: (lines, t) => { try { return parseWhere(lines, t, { refuse: n => isSecret(t.name, n) && raise('NOT_AUTHORIZED', `User ${user} may not read ${t.name}-${n}: password data`) }); } catch (e) { if (e instanceof WhereError) raise('INTERNAL_ERROR', e.message); throw e; } } }),
  };
  const release = () => one('CVERS', { COMPONENT: 'SAP_BASIS' })?.RELEASE ?? '';
  const handlers = {
    RFC_PING: () => ({ EXPORTING: {}, TABLES: {} }),
    RFC_SYSTEM_INFO: () => ({ EXPORTING: { RFCSI_EXPORT: { RFCPROTO: '011', RFCCHARTYP: '4103', RFCINTTYP: 'LIT', RFCFLOTYP: 'IE3', RFCDEST: `${sysid.toLowerCase()}_${sysid}_00`, RFCSYSID: sysid, RFCDATABS: sysid, RFCSAPRL: release().slice(0, 4) } }, TABLES: {} }),
    RFC_GET_FUNCTION_INTERFACE: ({ FUNCNAME }) => {
      const g = Object.hasOwn(FUNCTIONS, FUNCNAME) ? FUNCTIONS[FUNCNAME] : null;
      if (g) return { EXPORTING: { REMOTE_CALL: g.remote ? 'R' : '', UPDATE_TASK: '' }, TABLES: { PARAMS: [...['I', 'E', 'T'].flatMap(c => g.p.filter(x => x[0] === c).map(([, name, type, def, optional, text], i) => ({ PARAMCLASS: c, PARAMETER: name, TABNAME: type.split('-')[0], FIELDNAME: type.split('-')[1] ?? '', POSITION: i + 1, DEFAULT: def, PARAMTEXT: text ?? '', OPTIONAL: optional || c !== 'I' ? 'X' : '' }))), ...g.x.map(([name, text], i) => ({ PARAMCLASS: 'X', PARAMETER: name, TABNAME: '', FIELDNAME: '', POSITION: i + 1, DEFAULT: '', PARAMTEXT: text ?? '', OPTIONAL: '' }))] } };
      const f = Object.hasOwn(F, FUNCNAME) ? F[FUNCNAME] : raise('FU_NOT_FOUND', `Function module ${FUNCNAME} was not found`);
      return { EXPORTING: { REMOTE_CALL: 'R', UPDATE_TASK: '' }, TABLES: { PARAMS: Object.entries(f.p).flatMap(([cls, ps]) => ps.map(([name, type, def], i) => ({ PARAMCLASS: cls, PARAMETER: name, TABNAME: type.split('-')[0], FIELDNAME: type.split('-')[1] ?? '', POSITION: i + 1, DEFAULT: def ?? '', OPTIONAL: def || cls !== 'I' ? 'X' : '' }))) } };
    },
    RFC_READ_TABLE: readTable, DDIF_FIELDINFO_GET: fieldInfo, EM_GET_NUMBER_OF_ENTRIES: countRows, RPY_PROGRAM_READ: readProgram, RPY_FUNCTIONMODULE_READ: p => readFunction(p), RPY_FUNCTIONMODULE_READ_NEW: p => readFunction(p, true), RFC_READ_TEXT: readText, BAPI_PO_GETDETAIL: getPo,
    BAPI_COMPANYCODE_GETLIST: () => ({ EXPORTING: { RETURN: { TYPE: '', CODE: '', MESSAGE: '' } }, TABLES: { COMPANYCODE_LIST: db.select('T001', {}, { fields: ['BUKRS', 'BUTXT'] }).map(r => ({ COMP_CODE: r.BUKRS, COMP_NAME: r.BUTXT })) } }),
    SWNC_COLLECTOR_GET_DIRECTORY: workloadDirectory, SWNC_COLLECTOR_GET_AGGREGATES: workload, ENQUEUE_READ: locks, RS_VARIANT_CONTENTS: variant,
  };
  for (const [n, f] of Object.entries(more)) handlers[n] = p => exporting(n, withReturn(n, f(normalise(n, p)) ?? {}));
  const allowedCall = functions && new RegExp(`^(?:${functions.map(f => f.replaceAll('*', '.*')).join('|')})$`);
  // SAP's own function modules that a real ECC certainly has. We don't have their list, so the name decides.
  const SAPS = /^(BAPI|RFC|TH|RS|RSAQ|RPY|SUSR|PRGN|DD|DDIF|TMS|BP|JOB|SWNC|SAPWL|IDOC|EDI|INBOUND|MASTER|HR|CONVERSION|READ|STRF|SEO|REUSE|ENQUEUE|DEQUEUE|FAGL|SD|ME|MB|G|K|CO|POPUP|SYSTEM|TABLE|SPBT|ABAP4|AUTHORITY|SXPG|EPS|SO|SCMA|OCS|SLIC|SMON|GET|DATE|NUMBER)_/;

  return {
    call(name, importing = {}) {
      if (allowedCall && !allowedCall.test(name)) raise('RFC_NO_AUTHORITY', `No RFC authorization for function module ${name}`); if (NOT_REMOTE.includes(name)) raise('SYSTEM_FAILURE', `${name} cannot be called remotely (CALL_FUNCTION_NOT_REMOTE)`);
      if (!Object.hasOwn(handlers, name)) {
        if (SAPS.test(name) || String(name).length <= 30 && one('TFDIR', { FUNCNAME: String(name) })) raise('RFC_NO_AUTHORITY', `No RFC authorization for function module ${name}`);
        raise('FU_NOT_FOUND', `Function module ${name} was not found`);
      }
      const p = parameters(name), known = Object.entries(p).flatMap(([c, ps]) => c === 'E' ? [] : ps.map(x => x[0]));
      for (const k of Object.keys(importing ?? {})) if (!known.includes(k)) raise('RFC_INVALID_PARAMETER', `${name} has no parameter ${k}`);
      for (const [k, , def] of p.I) if (def === undefined && importing?.[k] === undefined) raise('RFC_INVALID_PARAMETER', `${name} needs ${k}`);
      for (const [k] of p.T) if (importing?.[k] !== undefined && !(Array.isArray(importing[k]) && importing[k].every(r => r && typeof r === 'object'))) raise('RFC_INVALID_PARAMETER', `${k} must be a table of rows`);
      try { return handlers[name](importing ?? {}); }
      catch (e) { if (e instanceof RfcError) throw e; throw Object.assign(new RfcError('SYSTEM_FAILURE', `${name} ended with a runtime error`), { cause: e }); }
    },
    // Files that basis hands over, not RFC.
    file(name) { if (name === 'CALL_MONITOR') return callMonitor(); raise('NOT_FOUND', `There is no file ${name}`); },
    close: () => db.close(),
  };
}
