// SAP database views as real SQLite views: they read like tables and hold nothing themselves. Like SAP's, they are inner joins:
// a row without a partner is not in the view. The field list is SAP's (dictionary); here is only where the fields come from.
import { tables, initial } from './dictionary.js';

/* from: base tables in order. A field comes from the first table that has it, unless `own` names another place ('TABLE-FIELD').
   on: how a table joins the ones before it, own field = 'TABLE-FIELD'. The client always joins. where: a fixed condition. */
const ILOA = { ADRNR_ILOA: 'ILOA-ADRNR' };
export const VIEWS = {
  CAUFV: { from: ['AUFK', 'AFKO'], on: { AFKO: { AUFNR: 'AUFK-AUFNR' } } },
  COAS: { from: ['AUFK'] },
  COVP: { from: ['COEP', 'COBK'], on: { COBK: { KOKRS: 'COEP-KOKRS', BELNR: 'COEP-BELNR' } }, own: { K_GJAHR: 'COBK-GJAHR', K_VERSN: 'COBK-VERSN', K_VRGNG: 'COBK-VRGNG', K_TIMESTMP: 'COBK-TIMESTMP' } },
  VIQMEL: { from: ['QMEL', 'QMIH', 'ILOA'], on: { QMIH: { QMNUM: 'QMEL-QMNUM' }, ILOA: { ILOAN: 'QMIH-ILOAN' } }, own: { ...ILOA, KAUFN: 'ILOA-AUFNR', SPART_ILOA: 'ILOA-SPART', VTWEG_ILOA: 'ILOA-VTWEG', VKORG_ILOA: 'ILOA-VKORG' } },
  VIAUFKST: { from: ['AUFK', 'AFIH', 'AFKO', 'ILOA'], on: { AFIH: { AUFNR: 'AUFK-AUFNR' }, AFKO: { AUFNR: 'AUFK-AUFNR' }, ILOA: { ILOAN: 'AFIH-ILOAN' } }, own: { ...ILOA, STORT: 'ILOA-STORT', KOSTL: 'ILOA-KOSTL' } },
  KNA1VV: { from: ['KNA1', 'KNVV'], on: { KNVV: { KUNNR: 'KNA1-KUNNR' } }, own: Object.fromEntries('ERNAM ERDAT BEGRU LOEVM AUFSD LIFSD FAKSD'.split(' ').map(f => [f + '_KNVV', 'KNVV-' + f])) },
  TLIBV: { from: ['TLIBG'] },
  DD03M: { from: ['DD03L', 'DD04L', 'DD01L', 'DD04T'], on: { DD04L: { ROLLNAME: 'DD03L-ROLLNAME', AS4LOCAL: 'DD03L-AS4LOCAL' }, DD01L: { DOMNAME: 'DD04L-DOMNAME', AS4LOCAL: 'DD03L-AS4LOCAL' }, DD04T: { ROLLNAME: 'DD04L-ROLLNAME', AS4LOCAL: 'DD03L-AS4LOCAL' } },
    own: { FLDSTAT: 'DD03L-AS4LOCAL', ROLLSTAT: 'DD04L-AS4LOCAL', DOMSTAT: 'DD01L-AS4LOCAL', TEXTSTAT: 'DD04T-AS4LOCAL' } },
  DF14VD: { from: ['DF14L', 'DF14T'], on: { DF14T: { FCTR_ID: 'DF14L-FCTR_ID', AS4LOCAL: 'DF14L-AS4LOCAL' } } },
  PROGDIR: { from: ['REPOSRC'], own: { NAME: 'REPOSRC-PROGNAME', STATE: 'REPOSRC-R3STATE' } },
  D010SINF: { from: ['REPOSRC'], own: { PROG: 'REPOSRC-PROGNAME' } },
  SNAP_BEG: { from: ['SNAP'] },
  BDCPV: { from: ['BDCP', 'BDCPS'], on: { BDCPS: { CPIDENT: 'BDCP-CPIDENT' } } },
  TMSBUFFER: { from: ['TMSBUFREQ', 'TMSBUFTXT'], on: { TMSBUFTXT: { TRKORR: 'TMSBUFREQ-TRKORR' } } },
};
// Structures and generated objects that hold no data in SAP either.
for (const n of ['F150V', 'IMPT', 'VBKRED', 'FAGLFLEXR', 'ANBZ', 'KOMG', 'EKBEL', ...'AFFHD AFFLD AFFWB AQDBOS ARCH_FILES BTCH0000 CORUF EVOPD MLSTD MPGD MPOP PRPS_R RESBD SEQTA TBTCV TPR01 TSTRFCOFIL VBPOK VEKPVB DB6PMSQ CEST1 AUTHA'.split(' ')]) if (tables[n]) tables[n].category = 'INTTAB';
for (const n in VIEWS) if (tables[n]) tables[n].category = 'VIEW'; else delete VIEWS[n];
export const isView = n => n in VIEWS;

const q = n => `"${n}"`, col = x => { const [t, f] = x.split('-'); if (!tables[t]?.byName[f]) throw new Error(`View field ${x} does not exist`); return `${q(t)}.${q(f)}`; };
// Where one field of a view comes from, or nothing: such a field stays initial.
export const source = (view, f) => { const v = VIEWS[view], t = v.own?.[f] ? null : v.from.find(t => tables[t].byName[f]); return v.own?.[f] ?? (t && `${t}-${f}`); };
export function viewSql(name) {
  const v = VIEWS[name], [first, ...rest] = v.from, client = t => tables[t].fields[0].type === 'CLNT' && tables[t].fields[0].name;
  const joins = rest.map(t => ` JOIN ${q(t)} ON ${[client(t) && `${q(t)}.${q(client(t))}=${q(first)}.${q(client(first))}`, ...Object.entries(v.on[t]).map(([f, x]) => `${col(`${t}-${f}`)}=${col(x)}`)].filter(Boolean).join(' AND ')}`);
  return `CREATE VIEW ${q(name)} AS SELECT ${tables[name].fields.map(f => { const s = source(name, f.name); return `${s ? col(s) : f.num ? 0 : `'${initial(f)}'`} AS ${q(f.name)}`; }).join(', ')} FROM ${q(first)}${joins.join('')};`;
}
// The definition as the dictionary keeps it: base tables and fields of each view.
export function definitions() {
  const out = [], k = { AS4LOCAL: 'A', AS4VERS: '0000' };
  for (const [VIEWNAME, v] of Object.entries(VIEWS)) {
    out.push(['DD25L', { VIEWNAME, ...k, AGGTYPE: 'V', ROOTTAB: v.from[0], AS4USER: 'SAP', AS4DATE: '20140101', AS4TIME: '120000', VIEWCLASS: 'D', VIEWGRANT: 'R', MASTERLANG: 'E', GLOBALFLAG: 'X' }]);
    v.from.forEach((TABNAME, i) => out.push(['DD26S', { VIEWNAME, ...k, TABNAME, TABPOS: i + 1 }]));
    let pos = 0; for (const f of tables[VIEWNAME].fields) { const s = source(VIEWNAME, f.name); if (s) out.push(['DD27S', { VIEWNAME, ...k, OBJPOS: ++pos, VIEWFIELD: f.name, TABNAME: s.split('-')[0], FIELDNAME: s.split('-')[1], KEYFLAG: f.key ? 'X' : '', ROLLNAME: f.elem }]); }
  }
  return out;
}
