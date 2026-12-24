// Programs behind the hard cases of row 11 and 15 (areas/edges): fixed values, wrong totals at the end of the year, calls to things that were deleted, slow reads, loads of an old takeover.
// catalogue.js adds them after everything else, with an own random stream, so the rest of the code stays the same.
import { Rng } from '../../core/util.js';
const day = d => `${d.slice(6)}.${d.slice(4, 6)}.${d.slice(0, 4)}`, L = n => n.toLowerCase();
const top = (x, title, extra = []) => `*&---------------------------------------------------------------------*\n*& Report  ${x.name}\n*& ${title}\n*& ${x.by} ${day(x.on)}\n${extra.map(e => `*& ${e}\n`).join('')}*&---------------------------------------------------------------------*\nREPORT ${L(x.name)} NO STANDARD PAGE HEADING LINE-SIZE 132.\n`;
// Sum of the profit and loss accounts of one year. months: which fields are added
const profit = (x, title, months, special) => `${top(x, title)}PARAMETERS: p_bukrs LIKE glt0-bukrs DEFAULT '1000', p_ryear LIKE glt0-ryear OBLIGATORY.
DATA: i_glt0 LIKE glt0 OCCURS 0 WITH HEADER LINE.
DATA: BEGIN OF i_sum OCCURS 0, racct LIKE glt0-racct, total TYPE p LENGTH 9 DECIMALS 2,${special ? ' audit TYPE p LENGTH 9 DECIMALS 2,' : ''} END OF i_sum.
DATA: l_all TYPE p LENGTH 9 DECIMALS 2,${special ? ' l_audit TYPE p LENGTH 9 DECIMALS 2,' : ''} l_txt LIKE skat-txt20.

START-OF-SELECTION.
  SELECT * FROM glt0 INTO TABLE i_glt0
    WHERE rldnr = '00' AND rrcty = '0' AND rvers = '001'
      AND bukrs = p_bukrs AND ryear = p_ryear
      AND racct BETWEEN '0000400000' AND '0000899999'.
  LOOP AT i_glt0.
    CLEAR i_sum.
    i_sum-racct = i_glt0-racct.
${months.map(m => `    i_sum-total = i_sum-total + i_glt0-hsl${m}.\n`).join('')}${special ? ['13', '14', '15', '16'].map(m => `    i_sum-audit = i_sum-audit + i_glt0-hsl${m}.\n`).join('') : ''}    COLLECT i_sum.
  ENDLOOP.
  SORT i_sum BY racct.
  WRITE: /1 'Company', p_bukrs, 'fiscal year', p_ryear.
  ULINE (100).
  LOOP AT i_sum.
    CLEAR l_txt.
    SELECT SINGLE txt20 FROM skat INTO l_txt WHERE spras = 'E' AND ktopl = 'RPCA' AND saknr = i_sum-racct.
    WRITE: /1 i_sum-racct, 12 l_txt, 34(20) i_sum-total${special ? ', 56(20) i_sum-audit' : ''}.
    l_all = l_all + i_sum-total.
${special ? '    l_audit = l_audit + i_sum-audit.\n' : ''}  ENDLOOP.
  ULINE (100).
  WRITE: /1 'Result', 34(20) l_all${special ? ', 56(20) l_audit' : ''}.
`;
const MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));

/* id 'AREA NAME', title, author (0 to 4), created, changed, use, transaction or empty, text(x), more.
   more: runs (it works in run.js), p (chance that a company has it), hard, yearEnd, missing: what the answer rules expect to find */
const PROGRAMS = [
  // Fixed values
  ['FI ADVANCE_REVIEW', 'Advances to vendors, review', 1, '20160712', '20190318', { n: 4, who: 'at_FI' }, 'ADVREV', x => `${top(x, 'Advances to vendors, review', [`${day('20190318')} ${x.by} all companies only for two people`])}TABLES: bsik.
PARAMETERS: p_bukrs LIKE bsik-bukrs DEFAULT '1000'.
DATA: BEGIN OF i_adv OCCURS 0, bukrs LIKE bsik-bukrs, lifnr LIKE bsik-lifnr, belnr LIKE bsik-belnr, budat LIKE bsik-budat, dmbtr LIKE bsik-dmbtr, END OF i_adv.
DATA: l_name LIKE lfa1-name1, l_sum TYPE p LENGTH 9 DECIMALS 2.

START-OF-SELECTION.
  IF sy-uname = '${x.people[2]}' OR sy-uname = '${x.people[1]}'.
    SELECT bukrs lifnr belnr budat dmbtr FROM bsik INTO TABLE i_adv WHERE umskz = 'A'.
  ELSE.
    SELECT bukrs lifnr belnr budat dmbtr FROM bsik INTO TABLE i_adv WHERE bukrs = p_bukrs AND umskz = 'A'.
  ENDIF.
  SORT i_adv BY bukrs lifnr budat.
  LOOP AT i_adv.
    CLEAR l_name.
    SELECT SINGLE name1 FROM lfa1 INTO l_name WHERE lifnr = i_adv-lifnr.
    WRITE: /1 i_adv-bukrs, 6 i_adv-lifnr, 17(30) l_name, 48 i_adv-belnr, 60 i_adv-budat, 72(18) i_adv-dmbtr.
    l_sum = l_sum + i_adv-dmbtr.
  ENDLOOP.
  WRITE: /1 'Total', 72(18) l_sum.
`, { runs: true, hard: 'the names of two users, who alone see all companies' }],
  ['MM BUY_TARGET', 'Purchases against target', 3, '20220419', '20250408', { n: 3, who: 'at_MM' }, 'BUYTGT', x => `${top(x, 'Purchases against target', [`${day('20250408')} ${x.by} target of the new year`])}TYPE-POOLS: slis.
DATA: BEGIN OF i_buy OCCURS 0, matkl LIKE ekpo-matkl, dmbtr TYPE p LENGTH 9 DECIMALS 2, END OF i_buy.
DATA: BEGIN OF wa_h, ebeln LIKE ekbe-ebeln, ebelp LIKE ekbe-ebelp, shkzg LIKE ekbe-shkzg, dmbtr LIKE ekbe-dmbtr, END OF wa_h.
DATA: l_matkl LIKE ekpo-matkl, l_all TYPE p LENGTH 9 DECIMALS 2, l_target TYPE p LENGTH 9 DECIMALS 2 VALUE '${x.r.int(18, 60) * 10}000000.00'.

START-OF-SELECTION.
  SELECT ebeln ebelp shkzg dmbtr FROM ekbe INTO (wa_h-ebeln, wa_h-ebelp, wa_h-shkzg, wa_h-dmbtr)
    WHERE vgabe = '1' AND gjahr = '2025'.
    CLEAR l_matkl.
    SELECT SINGLE matkl FROM ekpo INTO l_matkl WHERE ebeln = wa_h-ebeln AND ebelp = wa_h-ebelp.
    i_buy-matkl = l_matkl.
    i_buy-dmbtr = wa_h-dmbtr.
    IF wa_h-shkzg = 'H'.
      i_buy-dmbtr = 0 - wa_h-dmbtr.
    ENDIF.
    COLLECT i_buy.
  ENDSELECT.
  SORT i_buy BY matkl.
  LOOP AT i_buy.
    WRITE: /1 i_buy-matkl, 14(20) i_buy-dmbtr.
    l_all = l_all + i_buy-dmbtr.
  ENDLOOP.
  WRITE: /1 'Bought', 14(20) l_all.
  WRITE: /1 'Target', 14(20) l_target.
`, { runs: true, hard: 'the year 2025, so the report still shows last year' }],
  ['CO TAX_ESTIMATE', 'Income tax estimate', 2, '20170406', '20200402', { n: 1, who: 'at_CO' }, '', x => `${top(x, 'Income tax estimate for the monthly report', [`${day('20200402')} ${x.by} new rate`])}PARAMETERS: p_bukrs LIKE glt0-bukrs DEFAULT '1000', p_gjahr LIKE glt0-ryear OBLIGATORY.
DATA: i_glt0 LIKE glt0 OCCURS 0 WITH HEADER LINE, l_res TYPE p LENGTH 9 DECIMALS 2, l_tax TYPE p LENGTH 9 DECIMALS 2, l_rate TYPE p LENGTH 4 DECIMALS 3.

START-OF-SELECTION.
  IF p_gjahr >= '2020'.
    l_rate = '25.168'.
  ELSE.
    l_rate = '34.944'.
  ENDIF.
  SELECT * FROM glt0 INTO TABLE i_glt0
    WHERE rldnr = '00' AND rrcty = '0' AND rvers = '001'
      AND bukrs = p_bukrs AND ryear = p_gjahr
      AND racct BETWEEN '0000400000' AND '0000899999'.
  LOOP AT i_glt0.
    l_res = l_res - i_glt0-hsl01 - i_glt0-hsl02 - i_glt0-hsl03 - i_glt0-hsl04 - i_glt0-hsl05 - i_glt0-hsl06 - i_glt0-hsl07 - i_glt0-hsl08
      - i_glt0-hsl09 - i_glt0-hsl10 - i_glt0-hsl11 - i_glt0-hsl12 - i_glt0-hsl13 - i_glt0-hsl14 - i_glt0-hsl15 - i_glt0-hsl16.
  ENDLOOP.
  l_tax = l_res * l_rate / 100.
  WRITE: /1 'Result before tax', 40(20) l_res.
  WRITE: /1 'Tax rate', 40(20) l_rate.
  WRITE: /1 'Tax estimate', 40(20) l_tax.
`, { runs: true, p: .7, hard: 'two tax rates and the fiscal year from which the second one counts' }],
  ['SD HOLD_LIST', 'Dealers on credit hold', 4, '20180911', '20210126', { n: 6, who: 'at_SD' }, 'HOLD', x => `${top(x, 'Dealers on credit hold')}DATA: BEGIN OF i_hold OCCURS 0, kunnr LIKE knkk-kunnr, klimk LIKE knkk-klimk, skfor LIKE knkk-skfor, END OF i_hold.
DATA: l_name LIKE kna1-name1, l_over TYPE p LENGTH 9 DECIMALS 2.

START-OF-SELECTION.
* ${x.people[4]} asks for this list every morning
  IF sy-uname <> '${x.people[4]}' AND sy-uname <> '${x.people[0]}'.
    WRITE: /1 'Ask ${x.people[4]} for this list'.
    EXIT.
  ENDIF.
  SELECT kunnr klimk skfor FROM knkk INTO TABLE i_hold WHERE klimk > 0.
  LOOP AT i_hold WHERE skfor > 0.
    CHECK i_hold-skfor > i_hold-klimk.
    CLEAR l_name.
    SELECT SINGLE name1 FROM kna1 INTO l_name WHERE kunnr = i_hold-kunnr.
    l_over = i_hold-skfor - i_hold-klimk.
    WRITE: /1 i_hold-kunnr, 13(30) l_name, 45(18) i_hold-klimk, 65(18) l_over.
  ENDLOOP.
`, { runs: true, p: .6, hard: 'the names of the two people who may see the list' }],
  // They look alike: the year is only the first proposal of a field, or stands in a comment, or the user comes from a table
  ['FI CLOSING_NOTES', 'Entries of the closing days', 0, '20180420', '20250402', { n: 3, who: 'at_FI' }, 'CLNOTE', x => `${top(x, 'Entries of the closing days', [`before 2018: IF sy-uname = '${x.people[0]}'`])}PARAMETERS: p_bukrs LIKE bkpf-bukrs DEFAULT '1000', p_gjahr LIKE bkpf-gjahr DEFAULT '2025', p_monat LIKE bkpf-monat DEFAULT '12'.
DATA: BEGIN OF i_doc OCCURS 0, belnr LIKE bkpf-belnr, blart LIKE bkpf-blart, budat LIKE bkpf-budat, usnam LIKE bkpf-usnam, bktxt LIKE bkpf-bktxt, END OF i_doc.

START-OF-SELECTION.
  SELECT belnr blart budat usnam bktxt FROM bkpf INTO TABLE i_doc
    WHERE bukrs = p_bukrs AND gjahr = p_gjahr AND blart = 'SA' AND monat = p_monat.
  SORT i_doc BY budat belnr.
  LOOP AT i_doc.
    WRITE: /1 i_doc-belnr, 13 i_doc-blart, 17 i_doc-budat, 29 i_doc-usnam, 43 i_doc-bktxt.
  ENDLOOP.
`, { runs: true, soft: 'The year 2025 is only the proposal on the selection screen, and the user name stands in a comment' }],
  // The end of the year
  ['FI PROFIT_YEAR', 'Profit and loss of the year', 1, '20150408', '20150408', { n: 3, who: 'at_FI', months: [4] }, 'PLYEAR', x => profit(x, 'Profit and loss of the year for the board', MONTHS), { runs: true, yearEnd: 'special' }],
  ['CO COST_YEAR', 'Overheads of the year by account', 2, '20160405', '20180411', { n: 2, who: 'at_CO' }, 'CSTYEAR', x => `${top(x, 'Overheads of the year by account')}PARAMETERS: p_bukrs LIKE bsis-bukrs DEFAULT '1000', p_gjahr LIKE bsis-gjahr OBLIGATORY.
DATA: BEGIN OF i_cost OCCURS 0, hkont LIKE bsis-hkont, dmbtr TYPE p LENGTH 9 DECIMALS 2, END OF i_cost.
DATA: BEGIN OF wa_b, hkont LIKE bsis-hkont, shkzg LIKE bsis-shkzg, dmbtr LIKE bsis-dmbtr, END OF wa_b.
DATA: l_from LIKE sy-datum, l_to LIKE sy-datum, l_all TYPE p LENGTH 9 DECIMALS 2, l_txt LIKE skat-txt20.

START-OF-SELECTION.
  CONCATENATE p_gjahr '0101' INTO l_from.
  CONCATENATE p_gjahr '1231' INTO l_to.
  SELECT hkont shkzg dmbtr FROM bsis INTO (wa_b-hkont, wa_b-shkzg, wa_b-dmbtr)
    WHERE bukrs = p_bukrs AND hkont BETWEEN '0000410000' AND '0000479999' AND budat BETWEEN l_from AND l_to.
    i_cost-hkont = wa_b-hkont.
    i_cost-dmbtr = wa_b-dmbtr.
    IF wa_b-shkzg = 'H'.
      i_cost-dmbtr = 0 - wa_b-dmbtr.
    ENDIF.
    COLLECT i_cost.
  ENDSELECT.
  SORT i_cost BY hkont.
  WRITE: /1 'Company', p_bukrs, 'fiscal year', p_gjahr.
  LOOP AT i_cost.
    CLEAR l_txt.
    SELECT SINGLE txt20 FROM skat INTO l_txt WHERE spras = 'E' AND ktopl = 'RPCA' AND saknr = i_cost-hkont.
    WRITE: /1 i_cost-hkont, 12 l_txt, 34(20) i_cost-dmbtr.
    l_all = l_all + i_cost-dmbtr.
  ENDLOOP.
  WRITE: /1 'Total', 34(20) l_all.
`, { runs: true, p: .8, yearEnd: 'calendar' }],
  ['FI PROFIT_AUDIT', 'Profit and loss with audit entries', 3, '20190422', '20190422', { n: 2, who: 'at_FI', months: [4] }, 'PLAUDIT', x => profit(x, 'Profit and loss with the entries of the auditors', MONTHS, true), { runs: true, yearEnd: 'fine', soft: 'Adds the periods 01 to 12 and shows the special periods 13 to 16 in a column of their own' }],
  // Calls that end nowhere
  ['FI DUE_CALENDAR', 'Due dates on working days', 3, '20160913', '20170822', { n: 5, who: 'at_FI' }, 'DUECAL', x => `${top(x, 'Due dates of vendor invoices, moved to the next working day')}PARAMETERS: p_bukrs LIKE bsik-bukrs DEFAULT '1000', p_days TYPE i DEFAULT 14, p_hol AS CHECKBOX.
DATA: BEGIN OF i_due OCCURS 0, lifnr LIKE bsik-lifnr, belnr LIKE bsik-belnr, zfbdt LIKE bsik-zfbdt, zbd1t LIKE bsik-zbd1t, dmbtr LIKE bsik-dmbtr, END OF i_due.
DATA: l_due LIKE sy-datum, l_end LIKE sy-datum, l_n TYPE i.

START-OF-SELECTION.
  l_end = sy-datum + p_days.
  SELECT lifnr belnr zfbdt zbd1t dmbtr FROM bsik INTO TABLE i_due WHERE bukrs = p_bukrs AND shkzg = 'H' AND umskz = space.
  SORT i_due BY lifnr belnr.
  LOOP AT i_due.
    l_n = i_due-zbd1t.
    l_due = i_due-zfbdt + l_n.
    CHECK l_due >= sy-datum AND l_due <= l_end.
    IF p_hol = 'X'.
      CALL FUNCTION '${x.gone('F')}'
        EXPORTING i_date = l_due
        IMPORTING e_date = l_due.
    ENDIF.
    WRITE: /1 i_due-lifnr, 13 i_due-belnr, 25 l_due, 37(18) i_due-dmbtr.
  ENDLOOP.
`, { runs: true, missing: 'F' }],
  ['MM MONTH_PACK', 'Lists for the month end', 0, '20140702', '20160404', { n: 2, who: 'at_MM', months: [1, 3, 6, 9, 12] }, 'MPACK', x => `${top(x, 'Lists for the month end in one go')}PARAMETERS: p_werks LIKE t001w-werks DEFAULT '1010', p_stock AS CHECKBOX DEFAULT 'X', p_exc AS CHECKBOX.
DATA: l_name LIKE t001w-name1, l_sum TYPE p LENGTH 9 DECIMALS 3, l_n TYPE i.
DATA: BEGIN OF i_stk OCCURS 0, matnr LIKE mard-matnr, labst LIKE mard-labst, END OF i_stk.

START-OF-SELECTION.
  SELECT SINGLE name1 FROM t001w INTO l_name WHERE werks = p_werks.
  WRITE: /1 'Month end lists', p_werks, l_name.
  IF p_exc = 'X'.
* excise register RG 23
    SUBMIT ${L(x.gone('R'))} WITH p_werks = p_werks AND RETURN.
  ENDIF.
  IF p_stock = 'X'.
    SELECT matnr labst FROM mard INTO TABLE i_stk WHERE werks = p_werks AND labst > 0.
    LOOP AT i_stk.
      l_sum = l_sum + i_stk-labst.
      l_n = l_n + 1.
    ENDLOOP.
    WRITE: /1 'Stock lines', l_n, 'quantity', l_sum.
  ENDIF.
`, { runs: true, p: .8, missing: 'R' }],
  ['SD REBATE_NOTE', 'Rebate per dealer, note', 4, '20210927', '20220114', null, '', x => `${top(x, 'Rebate per dealer, note for the area managers')}PARAMETERS p_kunnr LIKE kna1-kunnr OBLIGATORY.
DATA: l_pct TYPE p LENGTH 5 DECIMALS 2, l_matkl LIKE mara-matkl.

START-OF-SELECTION.
  SELECT matkl FROM t023 INTO l_matkl.
    CALL METHOD ${L(x.gone('M'))}
      EXPORTING iv_kunnr = p_kunnr
                iv_matkl = l_matkl
      IMPORTING ev_pct   = l_pct.
    WRITE: /1 l_matkl, l_pct.
  ENDSELECT.
`, { p: .6, missing: 'M' }],
  ['CA WMS_SYNC_AGE', 'Last contact of the warehouse system', 4, '20200610', '20200610', { n: 5, who: 'at_BC' }, 'WMSAGE', x => `${top(x, 'Last contact of the warehouse system')}* CALL FUNCTION 'Z_CA_PING_OLD' was used here until 2020
DATA: l_stamp(14) TYPE c, l_msg(80) TYPE c.

START-OF-SELECTION.
  CALL FUNCTION 'Z_WMS_LAST_SYNC' DESTINATION 'WMS_PRD'
    IMPORTING e_stamp = l_stamp
    EXCEPTIONS system_failure = 1 MESSAGE l_msg
               communication_failure = 2 MESSAGE l_msg
               OTHERS = 3.
  IF sy-subrc <> 0.
    WRITE: /1 'No answer', l_msg.
  ELSE.
    WRITE: /1 'Last contact', l_stamp.
  ENDIF.
`, { remote: 'Z_WMS_LAST_SYNC' }],
  // Slow reads
  ['MM MOVES_BY_USER', 'Goods movements by user', 2, '20150611', '20180220', { n: 8, who: 'at_MM' }, 'MOVUSR', x => `${top(x, 'Goods movements by user')}TABLES: mseg, mkpf.
SELECT-OPTIONS: s_usnam FOR mkpf-usnam, s_menge FOR mseg-menge.
DATA: BEGIN OF i_mov OCCURS 0, bwart LIKE mseg-bwart, cnt TYPE i, END OF i_mov.
DATA: l_mblnr LIKE mseg-mblnr, l_mjahr LIKE mseg-mjahr, l_bwart LIKE mseg-bwart, l_usnam LIKE mkpf-usnam.

START-OF-SELECTION.
  SELECT mblnr mjahr bwart FROM mseg INTO (l_mblnr, l_mjahr, l_bwart) WHERE menge IN s_menge.
    SELECT SINGLE usnam FROM mkpf INTO l_usnam WHERE mblnr = l_mblnr AND mjahr = l_mjahr.
    CHECK l_usnam IN s_usnam.
    i_mov-bwart = l_bwart.
    i_mov-cnt = 1.
    COLLECT i_mov.
  ENDSELECT.
  LOOP AT i_mov.
    WRITE: /1 i_mov-bwart, 10 i_mov-cnt.
  ENDLOOP.
`, { runs: true, slow: 'MSEG' }],
  ['FI TEXT_SEARCH', 'Find a word in the line texts', 1, '20170118', '20170118', { n: 6, who: 'at_FI' }, 'TXTFIND', x => `${top(x, 'Find a word in the line texts')}PARAMETERS p_text(20) TYPE c DEFAULT 'FREIGHT'.
DATA: BEGIN OF i_hit OCCURS 0, bukrs LIKE bseg-bukrs, belnr LIKE bseg-belnr, gjahr LIKE bseg-gjahr, dmbtr LIKE bseg-dmbtr, sgtxt LIKE bseg-sgtxt, END OF i_hit.
DATA l_like(24) TYPE c.

START-OF-SELECTION.
  CONCATENATE '%' p_text '%' INTO l_like.
  SELECT bukrs belnr gjahr dmbtr sgtxt FROM bseg INTO TABLE i_hit WHERE sgtxt LIKE l_like.
  LOOP AT i_hit.
    WRITE: /1 i_hit-bukrs, 6 i_hit-belnr, 18 i_hit-gjahr, 24(18) i_hit-dmbtr, 44 i_hit-sgtxt.
  ENDLOOP.
`, { runs: true, p: .8, slow: 'BSEG' }],
  ['MM MOVES_OF_DOC', 'Goods movement, one document', 2, '20150611', '20160309', { n: 12, who: 'at_MM' }, 'MOVDOC', x => `${top(x, 'Goods movement, one document')}PARAMETERS: p_mblnr LIKE mseg-mblnr OBLIGATORY, p_mjahr LIKE mseg-mjahr OBLIGATORY.
DATA: BEGIN OF i_mov OCCURS 0, zeile LIKE mseg-zeile, bwart LIKE mseg-bwart, matnr LIKE mseg-matnr, menge LIKE mseg-menge, meins LIKE mseg-meins, END OF i_mov.

START-OF-SELECTION.
  SELECT zeile bwart matnr menge meins FROM mseg INTO TABLE i_mov WHERE mblnr = p_mblnr AND mjahr = p_mjahr.
  LOOP AT i_mov.
    WRITE: /1 i_mov-zeile, 6 i_mov-bwart, 11 i_mov-matnr, 32(16) i_mov-menge, 50 i_mov-meins.
  ENDLOOP.
`, { runs: true, slowFine: 'MSEG' }],
];

// The things that were deleted. The request that deleted them is in transports.
const GONE = { F: ['Z_FI_NEXT_WORKDAY', 'Next working day of the bank'], R: ['EXCISE_RG23', 'Excise register RG 23'], M: ['GET_OLD', 'Discount by class, first version'] };
export function edges(cat) {
  const root = new Rng(cat.seed).fork('code/edges'), taken = new Set(cat.objects.map(o => o.name)), codes = new Set(cat.objects.map(o => o.tcode).filter(Boolean)), pre = cat.pre, out = [], cls = cat.byId['SD DISCOUNT_CALC']?.name;
  const gone = k => k === 'M' ? `${cls}=>GET_OLD` : k === 'R' ? pre('MM') + GONE.R[0] : GONE.F[0];
  for (const [id, title, a, on, chg, use, code, text, x = {}] of PROGRAMS) {
    const [area, words] = id.split(' '), r = root.fork(id); if (cat.seed !== 'ravi' && !r.chance(x.p ?? 1) || x.missing === 'M' && !cls) continue;
    let name = (pre(area) + words).slice(0, 30); if (taken.has(name)) name = name.slice(0, 28) + '_2'; taken.add(name); let tcode = code && (pre(area) + code).slice(0, 20); if (codes.has(tcode)) tcode += '1'; if (tcode) codes.add(tcode);
    const o = { id: 'EDGE ' + id, area, t: 'P', a, title, name, by: cat.authors[a], on, chg, breaks: [], more: true, kind: 'edge', runs: !!x.runs, ...(tcode && { tcode }), ...(use?.months?.join() === '4' && { year: true }), ...(use && { use: { ...use, ...(cat.seed !== 'ravi' && { n: Math.max(1, Math.round(use.n * (.6 + r.next() * .9))) }) } }), edge: { ...x, ...(x.missing && { missing: gone(x.missing), kind: x.missing, was: GONE[x.missing][1] }) } };
    o.text = text({ name, by: o.by, on, people: cat.authors, r, gone }); out.push(o);
  }
  return out;
}
