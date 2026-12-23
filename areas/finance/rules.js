// The company's own rules for accounting documents: validation (GGB0) and substitution (GGB1). modules/fi-rules.js applies them to every posting.
import { lines, put } from '../kit.js';
const DE = '3000';
// rule and step|kind|company codes|event|active|when|then or must be|severity|message|text
const RULES = lines(`RPVAL01001|V|3000|2|1|<SYST>$TCODE = 'FB50' AND <BKPF>$BLART = 'SA'|<BKPF>$BKTXT <> ' '|E|051|Enter a header text for a manual posting
RPVAL01002|V|3000|2|1|<SYST>$TCODE = 'FB60' AND <BSEG>$KOART = 'K'|<BKPF>$XBLNR <> ' '|E|052|Enter the invoice number of the vendor
RPVAL01003|V|3000|2|1|<BSEG>$HKONT = '0000478500' OR <BSEG>$HKONT = '0000870000'|<BSEG>$VBUND <> ' '|E|053|Recharges in the group need a trading partner
RPVAL02001|V|1000 2000|1|1|( <SYST>$TCODE = 'FB60' OR <SYST>$TCODE = 'FBV0' ) AND <BKPF>$BLART = 'KR'|<BKPF>$XBLNR <> ' '|E|052|
RPVAL03001|V|1000|2|1|<SYST>$TCODE = 'FB50' AND <BSEG>$HKONT BETWEEN '0000400000' AND '0000479999'|<BSEG>$SGTXT <> ' '|W|054|Line text missing for account &1
RPVAL03002|V|1000|2|1|<SYST>$TCODE = 'FB60' AND <BSEG>$MWSKZ <> ' ' AND <BSEG>$KOART = 'S'|<BSEG>$DMBTR <= '10000000'|E|055|More than 1 crore on one line: use a purchase order
RPVAL04001|V|2000|2|0|<BKPF>$BLART = 'SA'|<BSEG>$SGTXT <> ' '|E|054|
RPSUB01001|S|3000|2|1|<BKPF>$BLART = 'KR' AND <BSEG>$KOART = 'K' AND <BKPF>$WAERS = 'EUR' AND <BSEG>$DMBTR > '5000'|ZLSCH=U|||
RPSUB02001|S|1000 2000|2|1|<BKPF>$BLART = 'KR' AND <BSEG>$KOART = 'K' AND <BSEG>$SGTXT = ' '|SGTXT=BKPF-XBLNR|||
RPSUB03001|S|1000|1|0|<BKPF>$BLART = 'SA' AND <BKPF>$BKTXT = ' '|BKTXT=MANUAL|||`);
export function rules(sys, by, day) {
  const { db } = sys, g = by({ GBDTCREATE: day, GBTMCREATE: '101500', AUTHGR: 'FI' }), ins = (t, k, x = {}) => { if (!db.count(t, k)) put(sys, t, { ...k, ...x }); };
  for (const [BOOLCLASS, BCLTAB, fields] of [['008', 'BKPF', 'BUKRS BLART BUDAT BLDAT MONAT WAERS XBLNR BKTXT'], ['009', 'BSEG', 'KOART HKONT SHKZG LIFNR KUNNR KOSTL AUFNR MWSKZ DMBTR WRBTR SGTXT ZUONR ZLSCH ZTERM VBUND UMSKZ'], ['009', 'SYST', 'TCODE UNAME DATUM']]) for (const BCLFIELD of fields.split(' ')) ins('GB01', { BOOLCLASS, CLASSTYPE: 'B', BCLTAB, BCLFIELD });
  for (const [id, kind, cos, event, on, when, then, sev, msg, text] of RULES) {
    const rule = id.slice(0, 7), step = id.slice(7), cl = event === '1' ? '008' : '009', v = kind === 'V', bool = (n, t) => { ins('GB90', { BOOLID: n + id }, { BOOLTYPE: n === '1' ? 'E' : 'F', CLASSID: cl, ...g }); const words = t.match(/.{1,60}(?= |$)/g); words.forEach((x, i) => ins('GB901', { BOOLID: n + id, SEQNR: i + 1 }, { BOOLEXP: x.trim() })); };
    bool('1', when); if (v) bool('2', then); if (text && !db.count('T100', { SPRSL: 'E', ARBGB: 'ZFI', MSGNR: msg })) ins('T100', { SPRSL: 'E', ARBGB: 'ZFI', MSGNR: msg }, { TEXT: text });
    if (v) { ins('GB93', { VALID: rule }, { BOOLCLASS: cl, MSGID: 'ZFI', ...g }); ins('GB931', { VALID: rule, VALSEQNR: step }, { CONDID: '1' + id, CHECKID: '2' + id, VALSEVERE: sev, VALMSG: msg, ...(event === '2' && { MSGTAB1: 'BSEG', MSGFIELD1: 'HKONT' }) }); }
    else { const [f, x] = then.split('='), from = x.split('-'); ins('GB92', { SUBSTID: rule }, { BOOLCLASS: cl, SUBSCLASS: cl, ...g }); ins('GB922', { SUBSTID: rule, SUBSEQNR: step, CONSEQNR: '01' }, { SUBSTAB: event === '1' ? 'BKPF' : 'BSEG', SUBSFIELD: f, ...(from[1] ? { TABSUBST: from[0], FILEDSUB: from[1] } : { SUBSVAL: x }) }); }
    for (const BUKRS of cos.split(' ')) ins(v ? 'T001D' : 'T001Q', { BUKRS, EVENT: +event }, { [v ? 'VALID' : 'SUBST']: rule, ACTIV: +on });
  }
}
