// Replaces personal data by stable pseudonyms before anything is written. The same value of the same kind always gives
// the same pseudonym (HMAC with the caller's key), so two vendors with one bank account still show up as two vendors with one bank account.
import { createHmac } from 'node:crypto';
const t = s => s.trim().split(/\s+/);
const EVERYWHERE = { // these field names mean the same in every table
  bank: t('BANKN BNKN1 BNKN2 BNKN3 ZBNKN UBKNT IBAN IBAN1 IBAN2 IBAN3 ZIBAN UIBAN'),
  tax: t('STCD1 STCD2 STCD3 STCD4 STCD5 STCEG STENR WT_WTSTCD J_1IPANNO'),
  phone: t('TELF1 TELF2 TELFX TELTX TELX1 TELBX TLFNS TLFXS ZTELF ZTLFX ZTELX TEL_NUMBER TEL_EXTENS TELNR_LONG TELNR_CALL FAX_NUMBER FAX_EXTENS FAXNR_LONG FAXNR_CALL EKTEL'),
  mail: t('INTAD SMTP_ADDR SMTP_SRCH'),
  name: t('VERNA ASTNA KOINH EBPP_ACCNAME VERKF ZSABE NAME_FIRST NAME_LAST NAME_LAST2 NAME_TEXT NAME_CO NICKNAME MC_NAMEFIR MC_NAMELAS GBORT'),
  date: t('GBDAT'),
};
const NAMES = t('NAME1 NAME2 NAME3 NAME4 SORTL MCOD1 MCOD2 MCOD3 SORT1 SORT2 MC_NAME1 STRAS');
const BY_TABLE = { ADRP: t('NAME2 NAMEMIDDLE SORT1 SORT2 SORT_PHN MC_NAME2'), KNA1: NAMES, KNA1VV: NAMES, ADRC: [...NAMES, 'SORT_PHN', 'STREET', 'MC_STREET'], T012: ['NAME1'], KNVK: t('NAMEV NAME1 PARAU SORTL TITEL_AP SPNAM'), ADRCT: ['REMARK'], PAYR: t('ZNME1 ZNME2 ZNME3 ZNME4 ZSTRA ZPFOR'), REGUH: t('NAME1 NAME2 NAME3 NAME4 STRAS ZNME1 ZNME2 ZNME3 ZNME4 ZSTRA'), REGUP: ['SSTRAS'], ESLL: ['PERSEXT'],
  PA0001: t('ENAME SNAME'), PA0002: t('NACHN NACH2 VORNA NCHMC VNAMC RUFNM MIDNM INITS'), VBAK: ['BNAME'], T001S: ['SNAME'], PA0006: t('NAME2 STRAS LOCAT ORT02'), PA0105: t('USRID USRID_LONG'), PA0021: t('FANAM FAVOR FASEX'), PA0185: t('ICNUM ICOLD DOCN1'), PA0587: t('EEPFN EEPNN EEPFM EEPNM'), PA0588: t('ESINO TICNO ESINM TICNM'), ZMM_VENDOR_EXT: ['CONTACT'], PTREQ_NOTICE: ['NOTICE_TEXT'], CSKS: ['VERAK'], CEPC: ['VERAK'] };
const PERSONAL = { KNA1: { KNURL: 'mail' }, LFA1: { LFURL: 'mail' }, PA0002: { GBJHR: 'date', GBMON: 'date', GBTAG: 'date', GESCH: 'date', FAMST: 'date', FAMDT: 'date', NATIO: 'date', ANZKD: 'date' }, PA0006: { TELNR: 'phone' }, PA0021: { FGBDT: 'date' }, ZMM_VENDOR_EXT: { MOBILE: 'phone', EMAIL: 'mail' }, ZRP_MAIL_LIST: { EMAIL: 'mail' }, ZFI_GST_2A: { GSTIN: 'tax' } };
const OWN = new Set(['T001']); // the company's own tax number is not personal
const KIND = new Map(Object.entries(EVERYWHERE).flatMap(([k, fs]) => fs.map(f => [f, k])));
// A vendor's name is kept, because duplicates are found by name, unless the vendor is a natural person (LFA1-STKZN).
const isPerson = (table, row) => table === 'LFA1' && row.STKZN === 'X';

// extra: { TABLE: { FIELD: 'name' | 'bank' | 'tax' | 'phone' | 'mail' | 'date' } } for more fields, such as a customer's own.
export function masker({ key, extra = {} }) {
  if (!key || String(key).length < 16) throw new Error('Masking needs a secret key of at least 16 characters');
  const kindOf = (table, field, person) => extra[table]?.[field] ?? PERSONAL[table]?.[field] ?? (OWN.has(table) ? undefined : BY_TABLE[table]?.includes(field) || (person && NAMES.includes(field)) ? 'name' : KIND.get(field));
  const memo = new Map();
  const pseudo = (kind, v, len) => {
    if (v === '' || v === null || /^0+$/.test(v)) return v; if (kind === 'date') return '00000000'.slice(0, len);
    const k = `${kind}|${v}`; let p = memo.get(k);
    if (!p) { p = kind[0].toUpperCase() + createHmac('sha256', key).update(k).digest('hex').slice(0, 14).toUpperCase() /* 15 characters, so it fits the tax number everywhere and stays the same */; if (memo.size < 1e6) memo.set(k, p); }
    return p.slice(0, len);
  };
  return {
    kindOf, value: pseudo, // for what BAPIs and DataSources give, see extract.js
    fields: (table, info) => info.filter(f => kindOf(table, f.name, table === 'LFA1')).map(f => f.name).concat(table === 'CDPOS' ? ['TABKEY', 'VALUE_NEW', 'VALUE_OLD'] : []),
    // infoOf(table) gives the field list of another table, or null. Change documents hold values and keys of other tables.
    async row(table, info, r, infoOf) {
      const person = isPerson(table, r);
      for (const f of info) { const kind = f.name in r && kindOf(table, f.name, person); if (kind) r[f.name] = pseudo(kind, r[f.name], f.len); }
      if (table !== 'CDPOS') return r;
      const kind = kindOf(r.TABNAME, r.FNAME, r.TABNAME === 'LFA1'); // the row doesn't say if the vendor is a person, so names are masked to be safe
      if (kind) for (const f of ['VALUE_NEW', 'VALUE_OLD']) if (r[f]) r[f] = pseudo(kind, r[f].trim(), 254);
      const other = r.TABKEY && await infoOf(r.TABNAME); if (!other) return r;
      let at = 0, k = r.TABKEY; for (const f of other.filter(x => x.key)) { const m = kindOf(r.TABNAME, f.name, false), v = k.slice(at, at + f.len); if (m && v.trim()) k = k.slice(0, at) + pseudo(m, v.trimEnd(), f.len).padEnd(f.len) + k.slice(at + f.len); at += f.len; }
      r.TABKEY = k.trimEnd(); return r;
    },
  };
}
