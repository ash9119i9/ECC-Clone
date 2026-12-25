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
  ['FI CASH_OVERVIEW', 'Bank balances for the management', 0, '20171120', '20220905', { n: 8, who: 'at_FI' }, 'CASHOV', x => `${top(x, 'Bank balances for the management', [`${day('20220905')} ${x.by} group companies only for the head of finance`])}DATA: BEGIN OF i_bal OCCURS 0, bukrs LIKE glt0-bukrs, racct LIKE glt0-racct, total TYPE p LENGTH 9 DECIMALS 2, END OF i_bal.
DATA: i_glt0 LIKE glt0 OCCURS 0 WITH HEADER LINE, l_year LIKE glt0-ryear, l_txt LIKE skat-txt20.

START-OF-SELECTION.
  SELECT MAX( ryear ) FROM glt0 INTO l_year WHERE bukrs = '1000'.
  SELECT * FROM glt0 INTO TABLE i_glt0 WHERE rldnr = '00' AND rrcty = '0' AND rvers = '001'
      AND ryear = l_year AND racct BETWEEN '0000113000' AND '0000113999'.
  LOOP AT i_glt0.
    IF i_glt0-bukrs <> '1000'.
      CHECK sy-uname = '${x.people[1]}'.
    ENDIF.
    CLEAR i_bal.
    i_bal-bukrs = i_glt0-bukrs.
    i_bal-racct = i_glt0-racct.
    i_bal-total = i_glt0-hslvt + i_glt0-hsl01 + i_glt0-hsl02 + i_glt0-hsl03 + i_glt0-hsl04 + i_glt0-hsl05 + i_glt0-hsl06
      + i_glt0-hsl07 + i_glt0-hsl08 + i_glt0-hsl09 + i_glt0-hsl10 + i_glt0-hsl11 + i_glt0-hsl12.
    COLLECT i_bal.
  ENDLOOP.
  WRITE: /1 'Year', l_year.
  LOOP AT i_bal.
    CLEAR l_txt.
    SELECT SINGLE txt20 FROM skat INTO l_txt WHERE spras = 'E' AND ktopl = 'RPCA' AND saknr = i_bal-racct.
    WRITE: /1 i_bal-bukrs, 6 i_bal-racct, 18 l_txt, 40(20) i_bal-total.
  ENDLOOP.
`, { runs: true, p: .9, hard: 'the name of one user, who alone sees the other companies' }],
  ['PP OUTPUT_YEAR', 'Finished pieces of the year', 2, '20210412', '20240403', { n: 5, who: 'at_PP' }, 'OUTYR', x => `${top(x, 'Finished pieces of the year', [`${day('20240403')} ${x.by} year changed`])}PARAMETERS p_werks LIKE mseg-werks DEFAULT '1010'.
DATA: BEGIN OF i_out OCCURS 0, matnr LIKE mseg-matnr, menge TYPE p LENGTH 9 DECIMALS 3, END OF i_out.
DATA: l_matnr LIKE mseg-matnr, l_menge LIKE mseg-menge, l_txt LIKE makt-maktx, l_all TYPE p LENGTH 9 DECIMALS 3.

START-OF-SELECTION.
  SELECT matnr menge FROM mseg INTO (l_matnr, l_menge) WHERE mjahr = '2024' AND bwart = '101' AND aufnr <> space AND werks = p_werks.
    i_out-matnr = l_matnr.
    i_out-menge = l_menge.
    COLLECT i_out.
  ENDSELECT.
  SORT i_out BY matnr.
  LOOP AT i_out.
    CLEAR l_txt.
    SELECT SINGLE maktx FROM makt INTO l_txt WHERE matnr = i_out-matnr AND spras = 'E'.
    WRITE: /1 i_out-matnr, 21 l_txt, 63(18) i_out-menge.
    l_all = l_all + i_out-menge.
  ENDLOOP.
  WRITE: /1 'Total', 63(18) l_all.
`, { runs: true, p: .9, hard: 'the year 2024, which somebody had to change every January and then forgot' }],
  ['MM PRICE_LOOK', 'Last prices of a material', 3, '20160118', '20230724', { n: 11, who: 'at_MM' }, 'PRLOOK', x => `${top(x, 'Last prices of a material', [`${day('20230724')} ${x.by} prices hidden for the stores`])}PARAMETERS: p_matnr LIKE ekpo-matnr, p_max TYPE i DEFAULT 50.
DATA: BEGIN OF i_pr OCCURS 0, ebeln LIKE ekpo-ebeln, ebelp LIKE ekpo-ebelp, aedat LIKE ekpo-aedat, menge LIKE ekpo-menge, netpr LIKE ekpo-netpr, peinh LIKE ekpo-peinh, END OF i_pr.
DATA l_show(1) TYPE c.

START-OF-SELECTION.
  CASE sy-uname.
    WHEN '${x.people[3]}' OR '${x.people[0]}' OR '${x.people[2]}'.
      l_show = 'X'.
  ENDCASE.
  IF sy-uname = 'BATCHUSER'.
    l_show = 'X'.
  ENDIF.
  SELECT ebeln ebelp aedat menge netpr peinh FROM ekpo INTO TABLE i_pr UP TO p_max ROWS WHERE matnr = p_matnr AND loekz = space.
  SORT i_pr BY aedat DESCENDING.
  WRITE: /1 'Material', p_matnr.
  LOOP AT i_pr.
    IF l_show = 'X'.
      WRITE: /1 i_pr-ebeln, 12 i_pr-ebelp, 19 i_pr-aedat, 31(15) i_pr-menge, 48(14) i_pr-netpr, 64 i_pr-peinh.
    ELSE.
      WRITE: /1 i_pr-ebeln, 12 i_pr-ebelp, 19 i_pr-aedat, 31(15) i_pr-menge, 48 'hidden'.
    ENDIF.
  ENDLOOP.
`, { runs: true, p: .9, hard: 'the names of the users who may see prices' }],
  ['SD OLD_CLAIMS', 'Credit memos still to check', 4, '20230213', '20230213', { n: 4, who: 'at_SD' }, 'OLDCLM', x => `${top(x, 'Credit memos still to check')}PARAMETERS p_vkorg LIKE vbrk-vkorg DEFAULT '1000'.
DATA: BEGIN OF i_cr OCCURS 0, vbeln LIKE vbrk-vbeln, fkdat LIKE vbrk-fkdat, kunrg LIKE vbrk-kunrg, netwr LIKE vbrk-netwr, gjahr LIKE vbrk-gjahr, END OF i_cr.
DATA: l_name LIKE kna1-name1, l_n TYPE i.

START-OF-SELECTION.
  SELECT vbeln fkdat kunrg netwr gjahr FROM vbrk INTO TABLE i_cr WHERE vkorg = p_vkorg AND vbtyp = 'O' AND fksto = space.
* everything before was checked by the auditors
  LOOP AT i_cr WHERE netwr > 0.
    CHECK i_cr-gjahr >= '2022'.
    CLEAR l_name.
    SELECT SINGLE name1 FROM kna1 INTO l_name WHERE kunnr = i_cr-kunrg.
    WRITE: /1 i_cr-vbeln, 13 i_cr-fkdat, 25 i_cr-kunrg, 37(30) l_name, 69(18) i_cr-netwr.
    l_n = l_n + 1.
  ENDLOOP.
  WRITE: /1 'Credit memos', l_n.
`, { runs: true, p: .9, hard: 'the first fiscal year to show, so the list gets longer every year' }],
  // They look alike: the year is only the first proposal of a field, or stands in a comment, or is worked out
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
  ['SD MY_ORDERS', 'My open orders', 1, '20190610', '20230110', { n: 9, who: 'at_SD' }, 'MYORD', x => `${top(x, 'My open orders')}PARAMETERS: p_ernam LIKE vbak-ernam, p_from LIKE vbak-erdat DEFAULT '20250401'.
DATA: BEGIN OF i_ord OCCURS 0, vbeln LIKE vbak-vbeln, erdat LIKE vbak-erdat, kunnr LIKE vbak-kunnr, netwr LIKE vbak-netwr, END OF i_ord.

INITIALIZATION.
  p_ernam = sy-uname.

START-OF-SELECTION.
  SELECT vbeln erdat kunnr netwr FROM vbak INTO TABLE i_ord WHERE ernam = p_ernam AND erdat >= p_from.
  SORT i_ord BY erdat vbeln.
  WRITE: /1 'Orders of', p_ernam.
  LOOP AT i_ord.
    WRITE: /1 i_ord-vbeln, 13 i_ord-erdat, 25 i_ord-kunnr, 37(18) i_ord-netwr.
  ENDLOOP.
`, { runs: true, soft: 'Reads the orders of whoever starts it. No user name stands in the code, and the date is only the proposal on the selection screen' }],
  ['CO CLOSED_YEARS', 'Costs of a cost centre, year by year', 2, '20180212', '20180212', { n: 2, who: 'at_CO' }, 'CSTYRS', x => `${top(x, 'Costs of a cost centre, year by year')}PARAMETERS p_kostl LIKE csks-kostl DEFAULT '0000109100'.
DATA: BEGIN OF i_y OCCURS 0, gjahr LIKE cosp-gjahr, total TYPE p LENGTH 9 DECIMALS 2, END OF i_y.
DATA: i_cosp LIKE cosp OCCURS 0 WITH HEADER LINE, l_objnr LIKE cosp-objnr, l_first LIKE cosp-gjahr.

START-OF-SELECTION.
  l_first = sy-datum(4) - 5.
  CONCATENATE 'KS1000' p_kostl INTO l_objnr.
  SELECT * FROM cosp INTO TABLE i_cosp WHERE lednr = '00' AND objnr = l_objnr AND wrttp = '04' AND gjahr >= l_first.
  LOOP AT i_cosp.
    i_y-gjahr = i_cosp-gjahr.
    i_y-total = i_cosp-wkg001 + i_cosp-wkg002 + i_cosp-wkg003 + i_cosp-wkg004 + i_cosp-wkg005 + i_cosp-wkg006 + i_cosp-wkg007 + i_cosp-wkg008
      + i_cosp-wkg009 + i_cosp-wkg010 + i_cosp-wkg011 + i_cosp-wkg012 + i_cosp-wkg013 + i_cosp-wkg014 + i_cosp-wkg015 + i_cosp-wkg016.
    COLLECT i_y.
  ENDLOOP.
  SORT i_y BY gjahr.
  WRITE: /1 'Cost centre', p_kostl.
  LOOP AT i_y.
    WRITE: /1 i_y-gjahr, 10(20) i_y-total.
  ENDLOOP.
`, { runs: true, soft: 'The first year is worked out from the date of today, five years back' }],
  // The end of the year. yearEnd: what is left out (special periods, or the calendar year is taken), then the accounts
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
  ['FI GROUP_RESULT', 'Result of all companies side by side', 0, '20170511', '20210420', { n: 2, who: 'at_FI' }, 'GRPRES', x => `${top(x, 'Result of all companies side by side', [`${day('20210420')} ${x.by} company 4000 added`])}PARAMETERS: p_bukrs LIKE glt0-bukrs, p_ryear LIKE glt0-ryear OBLIGATORY.
DATA: BEGIN OF i_sum OCCURS 0, bukrs LIKE glt0-bukrs, total TYPE p LENGTH 9 DECIMALS 2, END OF i_sum.
DATA: i_glt0 LIKE glt0 OCCURS 0 WITH HEADER LINE, l_name LIKE t001-butxt.

START-OF-SELECTION.
  SELECT * FROM glt0 INTO TABLE i_glt0
    WHERE rldnr = '00' AND rrcty = '0' AND rvers = '001' AND ryear = p_ryear
      AND racct BETWEEN '0000400000' AND '0000899999'.
  LOOP AT i_glt0.
    IF p_bukrs <> space.
      CHECK i_glt0-bukrs = p_bukrs.
    ENDIF.
    i_sum-bukrs = i_glt0-bukrs.
    i_sum-total = i_glt0-hsl01 + i_glt0-hsl02 + i_glt0-hsl03 + i_glt0-hsl04 + i_glt0-hsl05 + i_glt0-hsl06
      + i_glt0-hsl07 + i_glt0-hsl08 + i_glt0-hsl09 + i_glt0-hsl10 + i_glt0-hsl11 + i_glt0-hsl12.
    COLLECT i_sum.
  ENDLOOP.
  SORT i_sum BY bukrs.
  LOOP AT i_sum.
    CLEAR l_name.
    SELECT SINGLE butxt FROM t001 INTO l_name WHERE bukrs = i_sum-bukrs.
    WRITE: /1 i_sum-bukrs, 6 l_name, 34(20) i_sum-total.
  ENDLOOP.
`, { runs: true, p: .92, yearEnd: ['special', '0000400000', '0000899999'] }],
  ['CO EXPENSE_COMPARE', 'Expenses, year against year before', 3, '20180503', '20180503', { n: 3, who: 'at_CO' }, 'EXPCMP', x => `${top(x, 'Expenses, year against year before')}PARAMETERS: p_bukrs LIKE glt0-bukrs DEFAULT '1000', p_ryear LIKE glt0-ryear OBLIGATORY.
DATA: BEGIN OF i_exp OCCURS 0, racct LIKE glt0-racct, old TYPE p LENGTH 9 DECIMALS 2, new TYPE p LENGTH 9 DECIMALS 2, END OF i_exp.
DATA: i_glt0 LIKE glt0 OCCURS 0 WITH HEADER LINE, l_old LIKE glt0-ryear, l_sum TYPE p LENGTH 9 DECIMALS 2, l_o TYPE p LENGTH 9 DECIMALS 2, l_n TYPE p LENGTH 9 DECIMALS 2.

START-OF-SELECTION.
  l_old = p_ryear - 1.
  SELECT * FROM glt0 INTO TABLE i_glt0
    WHERE rldnr = '00' AND rrcty = '0' AND rvers = '001' AND bukrs = p_bukrs
      AND ryear BETWEEN l_old AND p_ryear AND racct BETWEEN '0000410000' AND '0000479999'.
  LOOP AT i_glt0.
    CLEAR i_exp.
    l_sum = i_glt0-hsl01 + i_glt0-hsl02 + i_glt0-hsl03 + i_glt0-hsl04 + i_glt0-hsl05 + i_glt0-hsl06
      + i_glt0-hsl07 + i_glt0-hsl08 + i_glt0-hsl09 + i_glt0-hsl10 + i_glt0-hsl11 + i_glt0-hsl12.
    i_exp-racct = i_glt0-racct.
    IF i_glt0-ryear = p_ryear.
      i_exp-new = l_sum.
    ELSE.
      i_exp-old = l_sum.
    ENDIF.
    COLLECT i_exp.
  ENDLOOP.
  SORT i_exp BY racct.
  LOOP AT i_exp.
    WRITE: /1 i_exp-racct, 14(20) i_exp-old, 36(20) i_exp-new.
    l_o = l_o + i_exp-old.
    l_n = l_n + i_exp-new.
  ENDLOOP.
  WRITE: /1 'Total', 14(20) l_o, 36(20) l_n.
`, { runs: true, p: .92, yearEnd: ['special', '0000410000', '0000479999'] }],
  ['SD TURNOVER_YEAR', 'Turnover of the year for the dealer meeting', 4, '20160222', '20190305', { n: 2, who: 'at_SD' }, 'TURNYR', x => `${top(x, 'Turnover of the year for the dealer meeting')}PARAMETERS: p_bukrs LIKE bsis-bukrs DEFAULT '1000', p_gjahr LIKE bsis-gjahr OBLIGATORY.
DATA: BEGIN OF i_m OCCURS 0, month(6) TYPE n, amount TYPE p LENGTH 9 DECIMALS 2, END OF i_m.
DATA: BEGIN OF wa_b, budat LIKE bsis-budat, shkzg LIKE bsis-shkzg, dmbtr LIKE bsis-dmbtr, END OF wa_b.
DATA: l_from LIKE sy-datum, l_to LIKE sy-datum, l_all TYPE p LENGTH 9 DECIMALS 2.

START-OF-SELECTION.
  CONCATENATE p_gjahr '0101' INTO l_from.
  CONCATENATE p_gjahr '1231' INTO l_to.
  SELECT budat shkzg dmbtr FROM bsis INTO (wa_b-budat, wa_b-shkzg, wa_b-dmbtr)
    WHERE bukrs = p_bukrs AND hkont BETWEEN '0000800000' AND '0000805999' AND budat BETWEEN l_from AND l_to.
    i_m-month = wa_b-budat(6).
    i_m-amount = wa_b-dmbtr.
    IF wa_b-shkzg = 'H'.
      i_m-amount = 0 - wa_b-dmbtr.
    ENDIF.
    COLLECT i_m.
  ENDSELECT.
  SORT i_m BY month.
  WRITE: /1 'Company', p_bukrs, 'fiscal year', p_gjahr.
  LOOP AT i_m.
    WRITE: /1 i_m-month, 12(20) i_m-amount.
    l_all = l_all + i_m-amount.
  ENDLOOP.
  WRITE: /1 'Turnover', 12(20) l_all.
`, { runs: true, p: .92, yearEnd: ['calendar', '0000800000', '0000805999'] }],
  ['FI SERVICES_YEAR', 'Repairs, rent and services of the year', 1, '20210325', '20220401', { n: 1, who: 'at_FI' }, 'SRVYR', x => `${top(x, 'Repairs, rent and services of the year')}PARAMETERS: p_bukrs LIKE bsis-bukrs DEFAULT '1000', p_gjahr LIKE bsis-gjahr OBLIGATORY.
DATA: BEGIN OF i_srv OCCURS 0, hkont LIKE bsis-hkont, kostl LIKE bsis-kostl, dmbtr TYPE p LENGTH 9 DECIMALS 2, END OF i_srv.
DATA: BEGIN OF wa_b, hkont LIKE bsis-hkont, kostl LIKE bsis-kostl, shkzg LIKE bsis-shkzg, dmbtr LIKE bsis-dmbtr, budat LIKE bsis-budat, END OF wa_b.
DATA l_all TYPE p LENGTH 9 DECIMALS 2.

START-OF-SELECTION.
  SELECT hkont kostl shkzg dmbtr budat FROM bsis INTO (wa_b-hkont, wa_b-kostl, wa_b-shkzg, wa_b-dmbtr, wa_b-budat)
    WHERE bukrs = p_bukrs AND hkont BETWEEN '0000451000' AND '0000478000'.
* the year of the posting date
    CHECK wa_b-budat(4) = p_gjahr.
    MOVE-CORRESPONDING wa_b TO i_srv.
    IF wa_b-shkzg = 'H'.
      i_srv-dmbtr = 0 - wa_b-dmbtr.
    ENDIF.
    COLLECT i_srv.
  ENDSELECT.
  SORT i_srv BY hkont kostl.
  LOOP AT i_srv.
    WRITE: /1 i_srv-hkont, 13 i_srv-kostl, 26(20) i_srv-dmbtr.
    l_all = l_all + i_srv-dmbtr.
  ENDLOOP.
  WRITE: /1 'Total', 26(20) l_all.
`, { runs: true, p: .92, yearEnd: ['calendar', '0000451000', '0000478000'] }],
  ['CO WAGE_BILL', 'Wages and salaries of the year', 2, '20190318', '20230412', { n: 2, who: 'at_CO' }, 'WAGEYR', x => `${top(x, 'Wages and salaries of the year')}PARAMETERS: p_bukrs LIKE bsis-bukrs DEFAULT '1000', p_gjahr LIKE bsis-gjahr OBLIGATORY.
DATA: l_plus TYPE p LENGTH 9 DECIMALS 2, l_minus TYPE p LENGTH 9 DECIMALS 2, l_from LIKE sy-datum, l_to LIKE sy-datum, l_all TYPE p LENGTH 9 DECIMALS 2.

START-OF-SELECTION.
  l_from = p_gjahr.
  l_from+4(4) = '0101'.
  l_to = p_gjahr.
  l_to+4(4) = '1231'.
  SELECT SUM( dmbtr ) FROM bsis INTO l_plus
    WHERE bukrs = p_bukrs AND hkont BETWEEN '0000420000' AND '0000442999' AND shkzg = 'S' AND budat BETWEEN l_from AND l_to.
  SELECT SUM( dmbtr ) FROM bsis INTO l_minus
    WHERE bukrs = p_bukrs AND hkont BETWEEN '0000420000' AND '0000442999' AND shkzg = 'H' AND budat BETWEEN l_from AND l_to.
  l_all = l_plus - l_minus.
  WRITE: /1 'Company', p_bukrs, 'fiscal year', p_gjahr.
  WRITE: /1 'Wages and salaries', 34(20) l_all.
`, { runs: true, p: .92, yearEnd: ['calendar', '0000420000', '0000442999'] }],
  ['MM SMALL_VENDORS', 'Purchases of the calendar year, small vendors', 0, '20200116', '20210114', { n: 1, who: 'at_MM', months: [1] }, 'SMLVEN', x => `${top(x, 'Purchases of the calendar year, small vendors')}PARAMETERS p_year(4) TYPE n DEFAULT '2025'.
DATA: BEGIN OF i_buy OCCURS 0, lifnr LIKE rbkp-lifnr, rmwwr TYPE p LENGTH 9 DECIMALS 2, END OF i_buy.
DATA: BEGIN OF wa_r, bukrs LIKE rbkp-bukrs, lifnr LIKE rbkp-lifnr, rmwwr LIKE rbkp-rmwwr, END OF wa_r.
DATA: l_from LIKE sy-datum, l_to LIKE sy-datum, l_ind LIKE lfb1-mindk.

START-OF-SELECTION.
  CONCATENATE p_year '0101' INTO l_from.
  CONCATENATE p_year '1231' INTO l_to.
  SELECT bukrs lifnr rmwwr FROM rbkp INTO (wa_r-bukrs, wa_r-lifnr, wa_r-rmwwr) WHERE budat BETWEEN l_from AND l_to AND xrech = 'X' AND stblg = space.
    CLEAR l_ind.
    SELECT SINGLE mindk FROM lfb1 INTO l_ind WHERE lifnr = wa_r-lifnr AND bukrs = wa_r-bukrs.
    CHECK l_ind <> space.
    i_buy-lifnr = wa_r-lifnr.
    i_buy-rmwwr = wa_r-rmwwr.
    COLLECT i_buy.
  ENDSELECT.
  WRITE: /1 'Calendar year', p_year.
  LOOP AT i_buy.
    WRITE: /1 i_buy-lifnr, 13(20) i_buy-rmwwr.
  ENDLOOP.
`, { runs: true, yearEnd: 'fine', soft: 'Takes January to December, and that is what the return for small vendors asks for. The heading says calendar year' }],
  ['FI QUARTER_RESULT', 'Result by quarter', 2, '20200709', '20200709', { n: 2, who: 'at_FI' }, 'QRES', x => `${top(x, 'Result by quarter')}PARAMETERS: p_bukrs LIKE glt0-bukrs DEFAULT '1000', p_ryear LIKE glt0-ryear OBLIGATORY.
DATA: i_glt0 LIKE glt0 OCCURS 0 WITH HEADER LINE.
DATA: l_q1 TYPE p LENGTH 9 DECIMALS 2, l_q2 TYPE p LENGTH 9 DECIMALS 2, l_q3 TYPE p LENGTH 9 DECIMALS 2, l_q4 TYPE p LENGTH 9 DECIMALS 2, l_all TYPE p LENGTH 9 DECIMALS 2.

START-OF-SELECTION.
  SELECT * FROM glt0 INTO TABLE i_glt0
    WHERE rldnr = '00' AND rrcty = '0' AND rvers = '001' AND bukrs = p_bukrs AND ryear = p_ryear
      AND racct BETWEEN '0000400000' AND '0000899999'.
  LOOP AT i_glt0.
    l_q1 = l_q1 + i_glt0-hsl01 + i_glt0-hsl02 + i_glt0-hsl03.
    l_q2 = l_q2 + i_glt0-hsl04 + i_glt0-hsl05 + i_glt0-hsl06.
    l_q3 = l_q3 + i_glt0-hsl07 + i_glt0-hsl08 + i_glt0-hsl09.
    l_q4 = l_q4 + i_glt0-hsl10 + i_glt0-hsl11 + i_glt0-hsl12 + i_glt0-hsl13 + i_glt0-hsl14 + i_glt0-hsl15 + i_glt0-hsl16.
  ENDLOOP.
  l_all = l_q1 + l_q2 + l_q3 + l_q4.
  WRITE: /1 'April to June', 34(20) l_q1.
  WRITE: /1 'July to September', 34(20) l_q2.
  WRITE: /1 'October to December', 34(20) l_q3.
  WRITE: /1 'January to March with audit', 34(20) l_q4.
  WRITE: /1 'Year', 34(20) l_all.
`, { runs: true, yearEnd: 'fine', soft: 'Counts the special periods 13 to 16 into the last quarter' }],
  // Calls that end nowhere. off: the field on the selection screen that leads to the call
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
`, { runs: true, missing: 'F', off: 'p_hol' }],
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
`, { runs: true, p: .8, missing: 'R', off: 'p_exc' }],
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
  ['MM REORDER_CHECK', 'Stock against last purchase', 2, '20150824', '20190212', { n: 7, who: 'at_MM' }, 'REORD', x => `${top(x, 'Stock against last purchase')}PARAMETERS: p_werks LIKE mard-werks DEFAULT '1010', p_lgort LIKE mard-lgort DEFAULT '0001', p_price AS CHECKBOX.
DATA: BEGIN OF i_stk OCCURS 0, matnr LIKE mard-matnr, labst LIKE mard-labst, END OF i_stk.
DATA: l_txt LIKE makt-maktx, l_price LIKE ekpo-netpr, l_n TYPE i.

START-OF-SELECTION.
  SELECT matnr labst FROM mard INTO TABLE i_stk WHERE werks = p_werks AND lgort = p_lgort AND labst > 0.
  SORT i_stk BY labst DESCENDING.
  LOOP AT i_stk.
    l_n = l_n + 1.
    CHECK l_n <= 40.
    CLEAR: l_txt, l_price.
    SELECT SINGLE maktx FROM makt INTO l_txt WHERE matnr = i_stk-matnr AND spras = 'E'.
    IF p_price = 'X'.
      CALL FUNCTION '${x.gone('F2')}'
        EXPORTING i_matnr = i_stk-matnr
        IMPORTING e_netpr = l_price.
    ENDIF.
    WRITE: /1 i_stk-matnr, 21 l_txt, 63(16) i_stk-labst, 80(14) l_price.
  ENDLOOP.
`, { runs: true, p: .93, missing: 'F2', off: 'p_price' }],
  ['SD WELCOME_LIST', 'New dealers of the last months', 4, '20170919', '20180606', { n: 3, who: 'at_SD' }, 'NEWDLR', x => `${top(x, 'New dealers of the last months')}PARAMETERS: p_days TYPE i DEFAULT 180, p_class AS CHECKBOX.
DATA: BEGIN OF i_new OCCURS 0, kunnr LIKE kna1-kunnr, name1 LIKE kna1-name1, ort01 LIKE kna1-ort01, erdat LIKE kna1-erdat, END OF i_new.
DATA: l_from LIKE sy-datum, l_class(20) TYPE c.

START-OF-SELECTION.
  l_from = sy-datum - p_days.
  SELECT kunnr name1 ort01 erdat FROM kna1 INTO TABLE i_new WHERE erdat >= l_from.
  SORT i_new BY erdat.
  LOOP AT i_new.
    CLEAR l_class.
    IF p_class = 'X'.
      CALL FUNCTION '${x.gone('F3')}'
        EXPORTING i_kunnr = i_new-kunnr
        IMPORTING e_class = l_class.
    ENDIF.
    WRITE: /1 i_new-kunnr, 13(35) i_new-name1, 50(20) i_new-ort01, 72 i_new-erdat, 84 l_class.
  ENDLOOP.
  WRITE: /1 'Since', l_from.
`, { runs: true, p: .93, missing: 'F3', off: 'p_class' }],
  ['FI TAX_FOLDER', 'Papers for the tax adviser', 0, '20150706', '20170410', { n: 1, who: 'at_FI', months: [4, 7, 10] }, 'TAXFLD', x => `${top(x, 'Papers for the tax adviser')}PARAMETERS: p_bukrs LIKE bkpf-bukrs DEFAULT '1000', p_gjahr LIKE bkpf-gjahr DEFAULT '2025', p_old AS CHECKBOX.
DATA: BEGIN OF i_cnt OCCURS 0, blart LIKE bkpf-blart, n TYPE i, END OF i_cnt.
DATA l_blart LIKE bkpf-blart.

START-OF-SELECTION.
  IF p_old = 'X'.
* service tax credit, until June 2017
    SUBMIT ${L(x.gone('R2'))} WITH p_gjahr = p_gjahr AND RETURN.
  ENDIF.
  SELECT blart FROM bkpf INTO l_blart WHERE bukrs = p_bukrs AND gjahr = p_gjahr.
    i_cnt-blart = l_blart.
    i_cnt-n = 1.
    COLLECT i_cnt.
  ENDSELECT.
  SORT i_cnt BY blart.
  WRITE: /1 'Documents', p_bukrs, p_gjahr.
  LOOP AT i_cnt.
    WRITE: /1 i_cnt-blart, 8 i_cnt-n.
  ENDLOOP.
`, { runs: true, p: .93, missing: 'R2', off: 'p_old' }],
  ['PP CENTRE_OUTPUT', 'Confirmed pieces per work centre', 3, '20180730', '20200115', { n: 14, who: 'at_PP' }, 'SHIFT', x => `${top(x, 'Confirmed pieces per work centre')}PARAMETERS: p_days TYPE i DEFAULT 7, p_scale AS CHECKBOX.
DATA: BEGIN OF i_c OCCURS 0, arbid LIKE afru-arbid, lmnga TYPE p LENGTH 9 DECIMALS 3, xmnga TYPE p LENGTH 9 DECIMALS 3, END OF i_c.
DATA: BEGIN OF wa_a, arbid LIKE afru-arbid, lmnga LIKE afru-lmnga, xmnga LIKE afru-xmnga, END OF wa_a.
DATA: l_from LIKE sy-datum, l_arbpl LIKE crhd-arbpl.

START-OF-SELECTION.
  l_from = sy-datum - p_days.
  SELECT arbid lmnga xmnga FROM afru INTO (wa_a-arbid, wa_a-lmnga, wa_a-xmnga) WHERE budat >= l_from AND stokz = space.
    MOVE-CORRESPONDING wa_a TO i_c.
    COLLECT i_c.
  ENDSELECT.
  IF p_scale = 'X'.
    CALL FUNCTION '${x.gone('F4')}'
      EXPORTING i_from = l_from.
  ENDIF.
  LOOP AT i_c.
    CLEAR l_arbpl.
    SELECT SINGLE arbpl FROM crhd INTO l_arbpl WHERE objty = 'A' AND objid = i_c-arbid.
    WRITE: /1 l_arbpl, 12(16) i_c-lmnga, 30(16) i_c-xmnga.
  ENDLOOP.
  WRITE: /1 'Since', l_from.
`, { runs: true, p: .93, missing: 'F4', off: 'p_scale' }],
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
  ['MM BIN_COMPARE', 'Stock here and in the warehouse system', 2, '20210308', '20210621', { n: 4, who: 'at_MM' }, 'BINCMP', x => `${top(x, 'Stock here and in the warehouse system')}PARAMETERS: p_matnr LIKE mard-matnr OBLIGATORY, p_werks LIKE mard-werks DEFAULT '1010'.
DATA: l_here TYPE p LENGTH 9 DECIMALS 3, l_there TYPE p LENGTH 9 DECIMALS 3, l_msg(80) TYPE c.

START-OF-SELECTION.
  SELECT SUM( labst ) FROM mard INTO l_here WHERE matnr = p_matnr AND werks = p_werks.
  CALL FUNCTION 'Z_WMS_STOCK_OF_MATERIAL' DESTINATION 'WMS_PRD'
    EXPORTING i_matnr = p_matnr
    IMPORTING e_menge = l_there
    EXCEPTIONS system_failure = 1 MESSAGE l_msg
               communication_failure = 2 MESSAGE l_msg
               OTHERS = 3.
  WRITE: /1 p_matnr, 21(16) l_here, 40(16) l_there.
`, { remote: 'Z_WMS_STOCK_OF_MATERIAL' }],
  ['SD PICK_STATUS', 'How far the warehouse is with a delivery', 1, '20200921', '20220317', { n: 9, who: 'at_SD' }, 'PICKST', x => `${top(x, 'How far the warehouse is with a delivery')}PARAMETERS p_vbeln LIKE likp-vbeln OBLIGATORY.
DATA: l_kostk LIKE vbuk-kostk, l_step(20) TYPE c, l_msg(80) TYPE c.

START-OF-SELECTION.
  SELECT SINGLE kostk FROM vbuk INTO l_kostk WHERE vbeln = p_vbeln.
  CALL FUNCTION 'Z_WMS_PICK_STEP' DESTINATION 'WMS_PRD'
    EXPORTING i_vbeln = p_vbeln
    IMPORTING e_step  = l_step
    EXCEPTIONS system_failure = 1 MESSAGE l_msg
               communication_failure = 2 MESSAGE l_msg
               OTHERS = 3.
  WRITE: /1 p_vbeln, 13 l_kostk, 17 l_step.
`, { remote: 'Z_WMS_PICK_STEP' }],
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
  ['FI DOC_LINES', 'Lines of one document with texts', 0, '20160627', '20160627', { n: 10, who: 'at_FI' }, 'DOCLIN', x => `${top(x, 'Lines of one document with texts')}PARAMETERS: p_bukrs LIKE bseg-bukrs DEFAULT '1000', p_belnr LIKE bseg-belnr OBLIGATORY, p_gjahr LIKE bseg-gjahr OBLIGATORY.
DATA: BEGIN OF i_l OCCURS 0, buzei LIKE bseg-buzei, hkont LIKE bseg-hkont, shkzg LIKE bseg-shkzg, dmbtr LIKE bseg-dmbtr, sgtxt LIKE bseg-sgtxt, END OF i_l.

START-OF-SELECTION.
  SELECT buzei hkont shkzg dmbtr sgtxt FROM bseg INTO TABLE i_l WHERE bukrs = p_bukrs AND belnr = p_belnr AND gjahr = p_gjahr.
  LOOP AT i_l.
    WRITE: /1 i_l-buzei, 6 i_l-hkont, 18 i_l-shkzg, 21(18) i_l-dmbtr, 41 i_l-sgtxt.
  ENDLOOP.
`, { runs: true, slowFine: 'BSEG' }],
  ['MM RECEIPT_TAGS', 'Tags for the boxes of a goods receipt', 4, '20191118', '20210209', { n: 15, who: 'at_MM' }, 'RCTAGS', x => `${top(x, 'Tags for the boxes of a goods receipt')}PARAMETERS: p_mblnr LIKE mseg-mblnr OBLIGATORY, p_mjahr LIKE mseg-mjahr OBLIGATORY.
DATA: BEGIN OF i_t OCCURS 0, zeile LIKE mseg-zeile, matnr LIKE mseg-matnr, charg LIKE mseg-charg, erfmg LIKE mseg-erfmg, erfme LIKE mseg-erfme, END OF i_t.
DATA l_txt LIKE makt-maktx.

START-OF-SELECTION.
  SELECT zeile matnr charg erfmg erfme FROM mseg INTO TABLE i_t WHERE mblnr = p_mblnr AND mjahr = p_mjahr AND shkzg = 'S'.
  LOOP AT i_t.
    CLEAR l_txt.
    SELECT SINGLE maktx FROM makt INTO l_txt WHERE matnr = i_t-matnr AND spras = 'E'.
    WRITE: /1 i_t-matnr, 21 l_txt.
    WRITE: /1 i_t-charg, 21(16) i_t-erfmg, 38 i_t-erfme.
    SKIP.
  ENDLOOP.
`, { runs: true, slowFine: 'MSEG' }],
];

// The things that were deleted. The request that deleted them is in transports.
const GONE = { F: ['Z_FI_NEXT_WORKDAY', 'Next working day of the bank'], F2: ['Z_MM_LAST_PRICE', 'Last price of a material'], F3: ['Z_SD_DEALER_CLASS', 'Class of a dealer by turnover'], F4: ['Z_PP_READ_SCALE', 'Read the counting scale of the shop'], R: ['EXCISE_RG23', 'Excise register RG 23'], R2: ['SERVICE_TAX_CREDIT', 'Service tax credit'], M: ['GET_OLD', 'Discount by class, first version'] };
export function edges(cat) {
  const root = new Rng(cat.seed).fork('code/edges'), taken = new Set(cat.objects.map(o => o.name)), codes = new Set(cat.objects.map(o => o.tcode).filter(Boolean)), pre = cat.pre, out = [], cls = cat.byId['SD DISCOUNT_CALC']?.name;
  const gone = k => k === 'M' ? `${cls}=>GET_OLD` : k[0] === 'R' ? pre(k === 'R' ? 'MM' : 'FI') + GONE[k][0] : GONE[k][0];
  for (const [id, title, a, on, chg, use, code, text, x = {}] of PROGRAMS) {
    const [area, words] = id.split(' '), r = root.fork(id); if (cat.seed !== 'ravi' && !r.chance(x.p ?? 1) || x.missing === 'M' && !cls) continue;
    let name = (pre(area) + words).slice(0, 30); if (taken.has(name)) name = name.slice(0, 28) + '_2'; taken.add(name); let tcode = code && (pre(area) + code).slice(0, 20); if (codes.has(tcode)) tcode += '1'; if (tcode) codes.add(tcode);
    const o = { id: 'EDGE ' + id, area, t: 'P', a, title, name, by: cat.authors[a], on, chg, breaks: [], more: true, kind: 'edge', runs: !!x.runs, ...(tcode && { tcode }), ...(use?.months?.join() === '4' && { year: true }), ...(use && { use: { ...use, ...(cat.seed !== 'ravi' && { n: Math.max(1, Math.round(use.n * (.6 + r.next() * .9))) }) } }), edge: { ...x, ...(x.missing && { missing: gone(x.missing), kind: x.missing[0], was: GONE[x.missing][1] }) } };
    o.text = text({ name, by: o.by, on, people: cat.authors, r, gone }); out.push(o);
  }
  return out;
}
