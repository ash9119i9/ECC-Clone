// Other ways to read tables, to look for function modules, and to read an IDoc. All of them are remote-enabled on a real system.
import { raise, inRange } from './interfaces.js';
import { tables, initial } from '../core/dictionary.js';

const pad = (n, l) => String(n).padStart(l, '0'), q = n => `"${n}"`;
// These exist but can't be called from outside. What a tool does instead: read CDHDR and CDPOS, BDCP2, or open the IDoc with EDI_DOCUMENT_OPEN_FOR_READ.
export const NOT_REMOTE = ['IDOC_READ_COMPLETELY', 'CHANGEDOCUMENT_READ', 'CHANGEDOCUMENT_READ_HEADERS', 'CHANGEDOCUMENT_READ_POSITIONS', 'CHANGE_POINTERS_READ', 'DDIF_TABL_GET'];

// readTable, fieldInfo, access: from rfc-server.js. access(name) gives the table or raises the exceptions of RFC_READ_TABLE; secret(table, field) says what this user must not see.
export function readers({ db, exists, readTable, fieldInfo, access, secret, hidden, where }) {
  const open = new Set(), one = (t, w) => exists.has(t) ? db.one(t, w) : undefined;
  const like = (col, p) => inRange(col, [{ SIGN: 'I', OPTION: 'CP', LOW: p.toUpperCase() }]);

  // A row as it lies in memory: every field in its place. A packed or binary field is no text there and comes over as bytes that nobody can read, here as #.
  function memory(t, f = fieldInfo({ TABNAME: t.name }).TABLES.DFIES_TAB) {
    const at = f.map((x, i) => ({ f: t.byName[x.FIELDNAME], from: +x.OFFSET >> 1, len: Math.ceil(+x.INTLEN / 2) }));
    return r => { let s = ''; for (const { f: x, from, len } of at) s = s.padEnd(from) + (x.num || /RAW/.test(x.type) || secret(t.name, x.name) ? '#'.repeat(len) : String(r[x.name] || (x.type === 'DATS' ? '00000000' : initial(x))).padEnd(x.len)); return s.trimEnd(); };
  }
  const from = (t, cond) => `FROM ${q(t.name)} WHERE ${[t.fields[0].type === 'CLNT' && t.name !== 'T000' && `${q(t.fields[0].name)}='${db.mandt}'`, hidden[t.name], cond].filter(Boolean).join(' AND ') || '1'}`;
  const select = (t, cond, args, limit) => db.query(`SELECT * ${from(t, cond)}${t.keys.length ? ` ORDER BY ${t.keys.map(q).join(',')}` : ''}${limit ? ` LIMIT ${limit}` : ''}`, ...args);

  // FROM_KEY, TO_KEY and GEN_KEY are keys in one piece, without the client. No fields to choose, no condition, and 512 characters of each row.
  function entries(p) {
    let t; try { t = access(p.TABLE_NAME); } catch (e) { raise(e.key === 'NOT_AUTHORIZED' ? 'INTERNAL_ERROR' : 'TABLE_NOT_FOUND', e.message); }
    const keys = t.keys.map(k => t.byName[k]).filter(f => f.type !== 'CLNT'), text = keys.map(f => f.num ? q(f.name) : `SUBSTR(${q(f.name)}||'${' '.repeat(f.len)}',1,${f.len})`).join('||') || "''", c = [], a = [];
    if (p.GEN_KEY) { c.push(`SUBSTR(${text},1,${p.GEN_KEY.length})=?`); a.push(p.GEN_KEY); } if (p.FROM_KEY) { c.push(`${text}>=?`); a.push(p.FROM_KEY); } if (p.TO_KEY) { c.push(`SUBSTR(${text},1,${p.TO_KEY.length})<=?`); a.push(p.TO_KEY); }
    const rows = select(t, c.join(' AND '), a, p.MAX_ENTRIES), all = p.MAX_ENTRIES ? db.query(`SELECT COUNT(*) n ${from(t, c.join(' AND '))}`, ...a)[0].n : rows.length, line = memory(t); if (!all) raise('TABLE_EMPTY', `Table ${t.name} has no entries for this key`);
    return { E: { NUMBER_OF_ENTRIES: all }, T: { ENTRIES: rows.map(r => ({ WA: line(r).slice(0, 512) })) } };
  }
  // The conditions stand in SEL_TAB as in OPTIONS, the rows have up to 2048 characters. Made for the time of ten-letter table names.
  function viaRfc(p) {
    let t; try { t = access(p.TABNAME); } catch (e) { raise(e.key === 'NOT_AUTHORIZED' ? 'NOT_AUTHORIZED' : 'TABLE_NOT_ACTIV', e.message); } if (!t.fields.length) raise('TABLE_HAS_NO_FIELDS', `${t.name} has no fields`);
    const f = fieldInfo({ TABNAME: t.name }).TABLES.DFIES_TAB, w = where(p.SEL_TAB.map(l => l.ZEILE ?? ''), t), line = memory(t, f);
    return { E: { RC: 0 }, T: { SEL_TAB: p.SEL_TAB, NAMETAB: f.map(x => ({ TABNAME: x.TABNAME, FIELDNAME: x.FIELDNAME, LANGU: x.LANGU, POSITION: x.POSITION, OFFSET: x.OFFSET, KEYFLAG: x.KEYFLAG, FIELDTEXT: x.FIELDTEXT, DATATYPE: x.DATATYPE, INTTYPE: x.INTTYPE, DDLEN: x.LENG, INTLEN: x.INTLEN, DECIMALS: x.DECIMALS, CHECKTABLE: x.CHECKTABLE })), TABENTRY: p.ONLY ? [] : select(t, w.sql && `(${w.sql})`, w.args).map(r => ({ ENTRY: line(r).slice(0, 2048) })) } };
  }
  function structure({ TABNAME }) {
    let f; try { f = fieldInfo({ TABNAME }).TABLES.DFIES_TAB; } catch { raise('TABLE_NOT_ACTIVE', `${TABNAME} is not active in the Dictionary`); } const last = f.at(-1);
    return { E: { TABLENGTH: +last.OFFSET + +last.INTLEN }, T: { FIELDS: f.map(x => ({ TABNAME: x.TABNAME, FIELDNAME: x.FIELDNAME, POSITION: +x.POSITION, OFFSET: +x.OFFSET, INTLENGTH: +x.INTLEN, DECIMALS: +x.DECIMALS, EXID: x.INTTYPE })) } };
  }

  function functions(p) {
    if (!p.FUNCNAME && !p.GROUPNAME) raise('NOTHING_SPECIFIED', 'Give a function name or a group'); const w = [like('f.FUNCNAME', p.FUNCNAME || '*'), like("COALESCE(e.AREA,'')", p.GROUPNAME || '*')];
    const l = db.query(`SELECT f.FUNCNAME, COALESCE(e.AREA,'') GROUPNAME, f.APPL, f.HOST, COALESCE(t.STEXT,'') STEXT FROM TFDIR f LEFT JOIN ENLFDIR e ON e.FUNCNAME=f.FUNCNAME LEFT JOIN TFTIT t ON t.FUNCNAME=f.FUNCNAME AND t.SPRAS=? WHERE f.FMODE='R' AND ${w.map(x => x.sql).join(' AND ')} ORDER BY 1`, p.LANGUAGE || 'E', ...w.flatMap(x => x.args));
    if (!l.length) raise('NO_FUNCTION_FOUND', 'No remote-enabled function module fits'); return { T: { FUNCTIONS: l } };
  }
  function groups(p) {
    if (!p.GROUPNAME) raise('NOTHING_SPECIFIED', 'Give a function group'); const w = like('g.AREA', p.GROUPNAME), l = db.query(`SELECT g.AREA GROUPNAME, COALESCE(t.AREAT,'') STEXT FROM TLIBG g LEFT JOIN TLIBT t ON t.AREA=g.AREA AND t.SPRAS=? WHERE ${w.sql} ORDER BY 1`, p.LANGUAGE || 'E', ...w.args);
    if (!l.length) raise('NO_GROUP_FOUND', 'No function group fits'); return { T: { GROUPS: l } };
  }

  // One IDoc in one session: open, take the segments, close.
  const idoc = p => { const n = p.DOCUMENT_NUMBER; if (!+n) raise('DOCUMENT_NUMBER_INVALID', 'The IDoc number is empty'); return [n, one('EDIDC', { DOCNUM: n })]; };
  return {
    BBP_RFC_READ_TABLE: p => ({ T: readTable(p, true).TABLES }), RFC_GET_TABLE_ENTRIES: entries, TABLE_ENTRIES_GET_VIA_RFC: viaRfc, RFC_GET_STRUCTURE_DEFINITION: structure, RFC_FUNCTION_SEARCH: functions, RFC_GROUP_SEARCH: groups,
    EDI_DOCUMENT_OPEN_FOR_READ(p) { const [n, c] = idoc(p); if (!c) raise('DOCUMENT_NOT_EXIST', `IDoc ${n} does not exist`); open.add(n); return { E: { IDOC_CONTROL: c } }; },
    EDI_SEGMENTS_GET_ALL(p) { const [n] = idoc(p); if (!open.has(n)) raise('DOCUMENT_NUMBER_INVALID', `IDoc ${n} is not open in this session`); const l = db.select('EDID4', { DOCNUM: n }, { order: 'COUNTER, SEGNUM' }); if (!l.length) raise('END_OF_DOCUMENT', `IDoc ${n} has no data records`); return { T: { IDOC_CONTAINERS: l } }; },
    EDI_DOCUMENT_CLOSE_READ(p) { const n = p.DOCUMENT_NUMBER; if (!+n) raise('PARAMETER_ERROR', 'The IDoc number is empty'); if (!open.delete(n)) raise('DOCUMENT_NOT_OPEN', `IDoc ${n} is not open`); return { E: { IDOC_CONTROL: one('EDIDC', { DOCNUM: n }) } }; },
  };
}
