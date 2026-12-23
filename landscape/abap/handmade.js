// Custom code written one by one: function modules, exits, BAdIs, forms, module pools, jobs that fill own tables, tests, leftovers.
// x: { n(id) name of another object, by, on, day(date), v(name, first, others) a limit that differs per company, r }. rule() becomes part of the answer key.
import { tables } from '../../core/dictionary.js';
const star = (x, id, title) => `*&---------------------------------------------------------------------*\n*& ${id}  ${title}\n*& ${x.by} ${x.day(x.on)}\n*&---------------------------------------------------------------------*\n`;
const fm = (name, sig, body, tail = '') => { const s = { IMPORTING: [], EXPORTING: [], TABLES: [], EXCEPTIONS: [] }, K = { i: 'IMPORTING', e: 'EXPORTING', t: 'TABLES', x: 'EXCEPTIONS' };
  for (const p of sig.split(' ')) { const [k, n, ty] = p.split(':'); s[K[k]].push(k === 'x' ? `*"      ${n}` : k === 't' ? `*"      ${n} STRUCTURE  ${ty}` : `*"     VALUE(${n}) TYPE  ${ty}`); }
  return `FUNCTION ${name.toLowerCase()}.\n*"----------------------------------------------------------------------\n*"*"Local Interface:\n${Object.entries(s).filter(([, l]) => l.length).map(([k, l]) => `*"  ${k}\n${l.join('\n')}`).join('\n')}\n*"----------------------------------------------------------------------\n${body}ENDFUNCTION.\n${tail}`; };

/* Function modules: id, group, title, author, created, changed, use, signature (i import, e export, t table, x exception), body.
   use: [caller id] or { n, who, remote text } */
export const FUNCTIONS = [
  ['Z_CA_GET_PARAM', 'ZCA_UTIL', 'Read parameter of a program', 1, '20140611', '20160203', { via: 'CA MENU' }, 'i:I_PROG:ZCA_PARAM-PROGNAME i:I_PARAM:ZCA_PARAM-PARAM e:E_VALUE:ZCA_PARAM-VALUE x:NOT_FOUND', `  CLEAR e_value.
  SELECT SINGLE value FROM zca_param INTO e_value WHERE progname = i_prog AND param = i_param.
  IF sy-subrc <> 0.
    RAISE not_found.
  ENDIF.
`],
  ['Z_CA_NEXT_NUMBER', 'ZCA_UTIL', 'Next number from own counter', 1, '20140523', '20150119', { via: 'POOL GATE' }, 'i:I_OBJ:ZCA_NUMBERS-OBJ i:I_WERKS:ZCA_NUMBERS-WERKS i:I_GJAHR:ZCA_NUMBERS-GJAHR e:E_NUMBER:ZCA_NUMBERS-LASTNO', `* no lock here, two users at the same time get the same number
  DATA: ls_num LIKE zca_numbers.
  SELECT SINGLE * FROM zca_numbers INTO ls_num WHERE obj = i_obj AND werks = i_werks AND gjahr = i_gjahr.
  IF sy-subrc = 0.
    ls_num-lastno = ls_num-lastno + 1.
    UPDATE zca_numbers SET lastno = ls_num-lastno WHERE obj = i_obj AND werks = i_werks AND gjahr = i_gjahr.
  ELSE.
    ls_num-obj = i_obj.
    ls_num-werks = i_werks.
    ls_num-gjahr = i_gjahr.
    ls_num-lastno = 1.
    INSERT INTO zca_numbers VALUES ls_num.
  ENDIF.
  e_number = ls_num-lastno.
`],
  ['Z_CA_WRITE_LOG', 'ZCA_UTIL', 'Write own change log', 3, '20180702', '20180711', { via: 'POOL PRICE' }, 'i:I_TAB:ZCA_AUDIT_LOG-TABNAME i:I_KEY:ZCA_AUDIT_LOG-KEYVAL i:I_DATA:ZCA_AUDIT_LOG-DATA', `  DATA: ls_log LIKE zca_audit_log.
  SELECT MAX( logno ) FROM zca_audit_log INTO ls_log-logno.
  ls_log-logno = ls_log-logno + 1.
  ls_log-tabname = i_tab.
  ls_log-keyval = i_key.
  ls_log-usnam = sy-uname.
  ls_log-udate = sy-datum.
  ls_log-utime = sy-uzeit.
  ls_log-progname = sy-cprog.
  ls_log-data = i_data.
  INSERT INTO zca_audit_log VALUES ls_log.
`],
  ['Z_CA_FISCAL_YEAR', 'ZCA_UTIL', 'Fiscal year of a date', 5, '20140408', '20140408', { via: 'FI CLOSE_LOG' }, 'i:I_DATE:BKPF-BUDAT e:E_GJAHR:BKPF-GJAHR e:E_MONAT:BKPF-MONAT', `* Geschaeftsjahr April bis Maerz, fest programmiert
  DATA: l_m TYPE i, l_y TYPE i.
  l_m = i_date+4(2).
  l_y = i_date(4).
  IF l_m < 4.
    l_y = l_y - 1.
    l_m = l_m + 9.
  ELSE.
    l_m = l_m - 3.
  ENDIF.
  e_gjahr = l_y.
  e_monat = l_m.
`],
  ['Z_CA_WORKDAY', 'ZCA_UTIL', 'Is the plant working on a day', 2, '20141010', '20141010', { via: 'PP DOWN_MAIL' }, 'i:I_WERKS:T001W-WERKS i:I_DATE:BKPF-BUDAT e:E_WORK:ZCA_USER_PLANT-DISPONLY', `  DATA: l_day TYPE i, l_dt TYPE zca_holiday-dt.
  e_work = 'X'.
  l_day = i_date MOD 7.
  IF l_day = 1.
    CLEAR e_work.
  ENDIF.
  SELECT SINGLE dt FROM zca_holiday INTO l_dt WHERE werks = i_werks AND dt = i_date.
  IF sy-subrc = 0.
    CLEAR e_work.
  ENDIF.
`],
  ['Z_CA_PRINTER', 'ZCA_UTIL', 'Printer of a user for a form', 4, '20160628', '20160628', { via: 'FORM GATEPASS' }, 'i:I_FORM:ZCA_PRINTER_MAP-FORM e:E_LDEST:NAST-LDEST', `  CLEAR e_ldest.
  SELECT SINGLE ldest FROM zca_printer_map INTO e_ldest WHERE bname = sy-uname AND form = i_form.
  IF sy-subrc <> 0.
    e_ldest = 'LP01'.
  ENDIF.
`],
  ['Z_CA_AMOUNT_WORDS', 'ZCA_UTIL', 'Amount in words, lakh and crore', 1, '20140319', '20140507', { via: 'FORM CHEQUE_PRINT' }, 'i:I_AMOUNT:BSEG-WRBTR e:E_WORDS:BSEG-SGTXT', `  DATA: l_spell LIKE spell, l_text(200) TYPE c.
  CALL FUNCTION 'SPELL_AMOUNT'
    EXPORTING
      amount    = i_amount
      currency  = 'INR'
      language  = 'E'
    IMPORTING
      in_words  = l_spell
    EXCEPTIONS
      not_found = 1
      OTHERS    = 2.
  CONCATENATE 'Rupees' l_spell-word 'only' INTO l_text SEPARATED BY space.
  e_words = l_text.
`],
  ['Z_CA_SEND_SMS', 'ZCA_UTIL', 'Send SMS through the gateway', 4, '20160811', '20160930', null, 'i:I_MOBILE:ZMM_VENDOR_EXT-MOBILE i:I_TEXT:ZIF_ERRLOG-MSGTX x:FAILED', `* the account at the gateway is closed since 2018
  DATA: l_url TYPE string, l_code TYPE i.
  CONCATENATE 'http://smsgw.example/send?to=' i_mobile '&msg=' i_text INTO l_url.
  CALL FUNCTION 'HTTP_GET'
    EXPORTING
      absolute_uri = l_url
    IMPORTING
      status_code  = l_code
    EXCEPTIONS
      OTHERS       = 1.
  IF sy-subrc <> 0 OR l_code <> 200.
    RAISE failed.
  ENDIF.
`],
  ['Z_CA_USER_PLANTS', 'ZCA_UTIL', 'Plants a user may see', 0, '20150611', '20150611', { via: 'POOL WEIGH' }, 'i:I_USER:USR02-BNAME t:ET_PLANT:ZCA_USER_PLANT x:NONE', `  SELECT * FROM zca_user_plant INTO TABLE et_plant WHERE bname = i_user.
  IF sy-subrc <> 0.
    RAISE none.
  ENDIF.
`],
  ['Z_SD_DISCOUNT_GET', 'ZSD_TOOLS', 'Dealer discount from own table', 1, '20150529', '20170630', { via: 'EXIT MV45AFZZ' }, 'i:I_KUNNR:KNA1-KUNNR i:I_MATKL:MARA-MATKL i:I_DATE:BKPF-BUDAT e:E_PCT:ZSD_DISC_MATRIX-DISCPCT', `  DATA: l_class TYPE zsd_dealer-class.
  CLEAR e_pct.
  SELECT SINGLE class FROM zsd_dealer INTO l_class WHERE kunnr = i_kunnr.
  CHECK sy-subrc = 0.
  SELECT discpct FROM zsd_disc_matrix INTO e_pct WHERE class = l_class AND matkl = i_matkl AND datab <= i_date ORDER BY datab.
  ENDSELECT.
`],
  ['Z_SD_LIMIT_CHECK', 'ZSD_TOOLS', 'Dealer limit agreed by management', 1, '20150812', '20190806', { via: 'EXIT MV45AFZZ' }, 'i:I_KUNNR:KNA1-KUNNR i:I_VALUE:VBAK-NETWR e:E_OVER:ZCA_USER_PLANT-DISPONLY', `* the limit in FD32 is only for the auditors, this one counts
  DATA: l_limit TYPE zsd_credit_limit-limit, l_open TYPE knkk-skfor.
  CLEAR e_over.
  SELECT SINGLE limit FROM zsd_credit_limit INTO l_limit WHERE kunnr = i_kunnr AND kkber = '1000'.
  CHECK sy-subrc = 0.
  SELECT SINGLE skfor FROM knkk INTO l_open WHERE kunnr = i_kunnr AND kkber = '1000'.
  l_open = l_open + i_value.
  IF l_open > l_limit.
    e_over = 'X'.
  ENDIF.
`],
  ['Z_SD_ROUTE_KM', 'ZSD_TOOLS', 'Distance to a pin code', 2, '20180411', '20180411', null, 'i:I_WERKS:T001W-WERKS i:I_PSTLZ:KNA1-PSTLZ e:E_KM:ZSD_ROUTE_KM-KM', `  SELECT SINGLE km FROM zsd_route_km INTO e_km WHERE werks = i_werks AND pstlz = i_pstlz.
  IF sy-subrc <> 0.
    e_km = 100.
  ENDIF.
`],
  ['Z_SD_PORTAL_ORDERS', 'ZIF_PORTAL', 'Orders of a dealer for the portal', 6, '20210608', '20220914', { n: 420, who: 'DPORTAL', remote: 'the dealer portal' }, 'i:I_KUNNR:KNA1-KUNNR i:I_FROM:BKPF-BUDAT t:ET_VBAK:VBAK', `  SELECT * FROM vbak INTO TABLE et_vbak WHERE kunnr = i_kunnr AND erdat >= i_from.
  SORT et_vbak BY erdat DESCENDING.
`],
  ['Z_SD_PORTAL_DUES', 'ZIF_PORTAL', 'Dues of a dealer for the portal', 6, '20210608', '20210608', { n: 260, who: 'DPORTAL', remote: 'the dealer portal' }, 'i:I_KUNNR:KNA1-KUNNR i:I_BUKRS:T001-BUKRS e:E_SUM:BSID-DMBTR t:ET_BSID:BSID', `  DATA: ls_bsid LIKE bsid.
  CLEAR e_sum.
  SELECT * FROM bsid INTO TABLE et_bsid WHERE bukrs = i_bukrs AND kunnr = i_kunnr.
  LOOP AT et_bsid INTO ls_bsid.
    IF ls_bsid-shkzg = 'S'.
      e_sum = e_sum + ls_bsid-dmbtr.
    ELSE.
      e_sum = e_sum - ls_bsid-dmbtr.
    ENDIF.
  ENDLOOP.
`],
  ['Z_MM_PORTAL_ORDERS', 'ZIF_PORTAL', 'Open orders of a vendor for the portal', 6, '20220228', '20220517', { n: 310, who: 'VPORTAL', remote: 'the vendor portal' }, 'i:I_LIFNR:LFA1-LIFNR t:ET_EKPO:EKPO', `  SELECT p~ebeln p~ebelp p~matnr p~menge p~meins p~netpr
    INTO CORRESPONDING FIELDS OF TABLE et_ekpo
    FROM ekko AS k INNER JOIN ekpo AS p ON p~ebeln = k~ebeln
    WHERE k~lifnr = i_lifnr AND k~bstyp = 'F' AND p~loekz = space AND p~elikz = space.
`],
  ['Z_MM_APPROVER_GET', 'ZMM_TOOLS', 'Approver from own matrix', 0, '20140422', '20160118', { via: 'BADI ME_PURCHDOC_POSTED' }, 'i:I_EKGRP:EKKO-EKGRP i:I_VALUE:EKPO-NETWR e:E_USER:USR02-BNAME', `  CLEAR e_user.
  SELECT appr1 FROM zmm_appr_matrix INTO e_user WHERE ekgrp = i_ekgrp AND wertv <= i_value AND wertb >= i_value.
  ENDSELECT.
`],
  ['Z_MM_AGREED_DAYS', 'ZMM_TOOLS', 'Delivery days agreed with vendor', 0, '20160809', '20160809', null, 'i:I_LIFNR:LFA1-LIFNR i:I_MATNR:MARA-MATNR i:I_WERKS:T001W-WERKS e:E_DAYS:ZMM_LEADTIME-LTDAYS', `  SELECT SINGLE ltdays FROM zmm_leadtime INTO e_days WHERE lifnr = i_lifnr AND matnr = i_matnr AND werks = i_werks.
  IF sy-subrc <> 0.
    SELECT SINGLE plifz FROM marc INTO e_days WHERE matnr = i_matnr AND werks = i_werks.
  ENDIF.
`],
  ['Z_FI_GST_RATE', 'ZFI_GST', 'GST rate of an HSN code', 3, '20170626', '20180730', { via: 'FI HSN_CHECK' }, 'i:I_HSN:ZFI_GST_CODE-HSN i:I_DATE:BKPF-BUDAT e:E_RATE:ZFI_GST_CODE-RATE e:E_MWSKZ:ZFI_GST_CODE-MWSKZ', `  CLEAR: e_rate, e_mwskz.
  SELECT rate mwskz FROM zfi_gst_code INTO (e_rate, e_mwskz) WHERE hsn = i_hsn AND datab <= i_date ORDER BY datab.
  ENDSELECT.
`],
  ['Z_FI_LIMIT_CHECK', 'ZFI_GST', 'Posting limit of a user', 1, '20160519', '20160519', { via: 'EXIT ZRGGBR00' }, 'i:I_USER:USR02-BNAME i:I_BUKRS:T001-BUKRS i:I_AMOUNT:BSEG-DMBTR x:ABOVE_LIMIT', `  DATA: l_limit TYPE zfi_user_limit-limit.
  SELECT SINGLE limit FROM zfi_user_limit INTO l_limit WHERE bname = i_user AND bukrs = i_bukrs.
  IF sy-subrc = 0 AND i_amount > l_limit.
    RAISE above_limit.
  ENDIF.
`],
  ['Z_FI_CESS_CALC', 'ZFI_GST', 'Education cess', 1, '20140416', '20150601', null, 'i:I_MWSKZ:BSEG-MWSKZ i:I_TAX:BSEG-DMBTR e:E_CESS:BSEG-DMBTR', `  DATA: l_pct TYPE yfi_cess-pct.
  SELECT SINGLE pct FROM yfi_cess INTO l_pct WHERE mwskz = i_mwskz.
  e_cess = i_tax * l_pct / 100.
`],
  ['Z_CO_SHARE_GET', 'ZCO_TOOLS', 'Share of a cost centre', 2, '20160408', '20160408', { via: 'CO ALLOC_LIST' }, 'i:I_KOSTL:CSKS-KOSTL i:I_KEY:ZCO_ALLOC_KEY-KEYTYP i:I_GJAHR:BKPF-GJAHR e:E_SHARE:ZCO_ALLOC_KEY-SHARE', `  SELECT SINGLE share FROM zco_alloc_key INTO e_share WHERE kostl = i_kostl AND keytyp = i_key AND gjahr = i_gjahr.
  IF sy-subrc <> 0.
    CLEAR e_share.
  ENDIF.
`],
  ['Z_HR_SWIPE_POST', 'ZHR_TIME', 'Swipe from the gate machine', 3, '20160513', '20160627', { n: 900, who: 'GATEPC', remote: 'the gate machine' }, 'i:I_CARD:ZHR_ATTEND-CARDNO i:I_INOUT:ZHR_ATTEND-INOUT e:E_PERNR:ZHR_ATTEND-PERNR', `  DATA: ls_att LIKE zhr_attend.
  ls_att-cardno = i_card.
  ls_att-dt = sy-datum.
  ls_att-tm = sy-uzeit.
  ls_att-inout = i_inout.
  ls_att-pernr = i_card.
  MODIFY zhr_attend FROM ls_att.
  e_pernr = ls_att-pernr.
`],
  ['Z_IF_LOG_ERROR', 'ZIF_TOOLS', 'Write interface error', 4, '20190508', '20190508', { via: 'CA DISPATCHER' }, 'i:I_IFID:ZIF_ERRLOG-IFID i:I_TEXT:ZIF_ERRLOG-MSGTX', `  DATA: ls_err LIKE zif_errlog.
  ls_err-ifid = i_ifid.
  CONCATENATE sy-datum sy-uzeit INTO ls_err-runid.
  ls_err-msgty = 'E'.
  ls_err-msgtx = i_text.
  ls_err-erdat = sy-datum.
  INSERT INTO zif_errlog VALUES ls_err.
`],
  ['Z_PP_SCRAP_PCT', 'ZPP_TOOLS', 'Scrap percent of a material', 2, '20160219', '20160219', { via: 'EXIT ZXCOFU15' }, 'i:I_MATNR:MARA-MATNR i:I_WERKS:T001W-WERKS e:E_PCT:MARC-AUSSS', `  SELECT SINGLE ausss FROM marc INTO e_pct WHERE matnr = i_matnr AND werks = i_werks.
  IF e_pct = 0.
    e_pct = 2.
  ENDIF.
`],
  ['Z_QM_CERT_CHECK', 'ZQM_TOOLS', 'Test certificate there', 0, '20150128', '20150128', null, 'i:I_MBLNR:MSEG-MBLNR i:I_MJAHR:MSEG-MJAHR x:NO_CERT', `  SELECT COUNT( * ) FROM zqm_testcert WHERE mblnr = i_mblnr AND mjahr = i_mjahr.
  IF sy-subrc <> 0.
    RAISE no_cert.
  ENDIF.
`],
];
export const functionText = ([id, , , , , , , sig, body]) => fm(id, sig, body);

/* Exits. of: SAP's exit function or program, mod: enhancement (SMOD), prj: project (CMOD), count: usage from this table and user/date field,
   rule: what the code decides, for the answer key. empty: active, but without effect */
export const EXITS = [
  { id: 'ZXM06U43', of: 'EXIT_SAPMM06E_012', mod: 'MM06E005', prj: 'ZMMPO', area: 'MM', a: 0, on: '20140324', chg: '20190218', title: 'Purchase order check before save', count: ['EKKO', 'ERNAM', 'AEDAT', "BSTYP='F'", 'ME21N'], rule: x => `Orders of type NB above INR ${x.v('quote')} without a quotation number (EKKO-ZZQREF) are refused, purchasing group ${x.v('grp')} and orders made in the background are exempt`, vals: { quote: ['100000', '50000', '200000', '250000'], grp: ['004', '003', '002'] },
    src: x => `* ${x.by} ${x.day(x.on)}  quotation number is compulsory
DATA: l_sum TYPE ekpo-netwr, ls_po LIKE LINE OF tekpo.
CHECK i_ekko-bstyp = 'F' AND i_ekko-bsart = 'NB'.
* night runs have nobody who could enter it
CHECK sy-batch IS INITIAL.
LOOP AT tekpo INTO ls_po WHERE loekz = space.
  l_sum = l_sum + ls_po-netwr.
ENDLOOP.
* 02.2019 imports group exempt as per mail
IF i_ekko-ekgrp = '${x.v('grp')}'.
  EXIT.
ENDIF.
IF l_sum > ${x.v('quote')} AND i_ekko-zzqref IS INITIAL.
  MESSAGE e003(zmm).
ENDIF.
` },
  { id: 'ZXM06U36', of: 'EXIT_SAPMM06E_006', mod: 'MM06E005', prj: 'ZMMPO', area: 'MM', a: 0, on: '20140324', chg: '20140324', title: 'Purchase order customer screen, output', count: ['EKKO', 'ERNAM', 'AEDAT', "BSTYP='F'", 'ME21N'], src: x => `* ${x.by} ${x.day(x.on)}\nekko_ci = i_ci_ekko.\n` },
  { id: 'ZXM06U37', of: 'EXIT_SAPMM06E_008', mod: 'MM06E005', prj: 'ZMMPO', area: 'MM', a: 0, on: '20140324', chg: '20140324', title: 'Purchase order customer screen, input', count: ['EKKO', 'ERNAM', 'AEDAT', "BSTYP='F'", 'ME21N'], src: x => `* ${x.by} ${x.day(x.on)}\ne_ci_ekko = ekko_ci.\nIF ekko_ci <> i_ci_ekko.\n  e_ci_update = 'X'.\nENDIF.\n` },
  { id: 'ZXMBCU02', of: 'EXIT_SAPMM07M_001', mod: 'MBCF0002', prj: 'ZMMGR', area: 'MM', a: 2, on: '20140516', chg: '20180327', title: 'Goods movement: item text and checks', count: ['MSEG', 'USNAM_MKPF', 'CPUDT_MKPF', '', 'MIGO'], rule: x => `Goods issue 201 from storage location 0003 needs a recipient (MSEG-WEMPF). Backdating by more than ${x.v('days')} days is refused, except for user ${x.boss}`, vals: { days: ['5', '6', '7'] },
    src: x => `* ${x.by} stores checks
DATA: l_days TYPE i.
e_sgtxt = i_mseg-sgtxt.
IF i_mseg-bwart = '201' AND i_mseg-lgort = '0003' AND i_mseg-wempf IS INITIAL.
  MESSAGE e020(zmm).
ENDIF.
* 27.03.2018 backdated entries band
l_days = sy-datum - i_mkpf-budat.
IF l_days > ${x.v('days')} AND sy-uname <> '${x.boss}'.
  MESSAGE e021(zmm) WITH '${x.v('days')}'.
ENDIF.
` },
  { id: 'ZXMBCU01', of: 'EXIT_SAPLMBMB_001', mod: 'MB_CF001', prj: 'ZMMGR', area: 'MM', a: 2, on: '20140516', chg: '20160908', title: 'Material document update', empty: true, count: ['MKPF', 'USNAM', 'CPUDT', '', 'MIGO'], src: x => `* ${x.by} mail to buyer when goods arrive
*DATA: l_mail TYPE ad_smtpadr.
*LOOP AT xmseg WHERE bwart = '101'.
*  PERFORM send_mail IN PROGRAM zmm_mail USING xmseg-ebeln.
*ENDLOOP.
* 08.09.2016 switched off, too many mails
` },
  { id: 'ZXRSAU01', of: 'EXIT_SAPLRSAP_001', mod: 'RSAP0001', prj: 'ZBWEXTR', area: 'BW', a: 4, on: '20170530', chg: '20180226', title: 'Extra fields for the BI system', use: { n: 60, who: 'BIEXTR' }, rule: () => 'Fills own fields of the extracts for the BI system: sales zone from ZSD_DEALER, material group 009 is reported as 001',
    src: x => `* ${x.by} BI extraction, own fields
DATA: l_zone TYPE zsd_dealer-zone.
CASE i_datasource.
  WHEN '2LIS_11_VAITM'.
    LOOP AT c_t_data ASSIGNING <fs_data>.
      ASSIGN COMPONENT 'KUNNR' OF STRUCTURE <fs_data> TO <fs_kunnr>.
      SELECT SINGLE zone FROM zsd_dealer INTO l_zone WHERE kunnr = <fs_kunnr>.
      ASSIGN COMPONENT 'ZZZONE' OF STRUCTURE <fs_data> TO <fs_zone>.
      <fs_zone> = l_zone.
    ENDLOOP.
  WHEN '2LIS_02_ITM'.
    LOOP AT c_t_data ASSIGNING <fs_data>.
      ASSIGN COMPONENT 'MATKL' OF STRUCTURE <fs_data> TO <fs_matkl>.
      IF <fs_matkl> = '009'.
        <fs_matkl> = '001'.
      ENDIF.
    ENDLOOP.
ENDCASE.
` },
  { id: 'ZXRSAU02', of: 'EXIT_SAPLRSAP_002', mod: 'RSAP0001', prj: 'ZBWEXTR', area: 'BW', a: 4, on: '20170530', chg: '20170530', title: 'Extra fields, master data', src: x => `* ${x.by} not used so far\n` },
  { id: 'ZXRSRU01', of: 'EXIT_SAPLRRS0_001', mod: 'RSR00001', prj: 'ZBWVAR', area: 'BW', a: 4, on: '20170711', chg: '20170711', title: 'BI variables', src: x => `* ${x.by} variables, only needed if queries run in this system
DATA: l_s_range TYPE rrrangesid.
CASE i_vnam.
  WHEN 'ZCURPER'.
    l_s_range-low = sy-datum(6).
    l_s_range-sign = 'I'.
    l_s_range-opt = 'EQ'.
    APPEND l_s_range TO e_t_range.
ENDCASE.
` },
  { id: 'ZXWOCU07', of: 'EXIT_SAPLCOIH_009', mod: 'IWO10009', prj: 'ZPMORD', area: 'PM', a: 3, on: '20150828', chg: '20170116', title: 'Maintenance order check before save', count: ['AUFK', 'ERNAM', 'ERDAT', "AUTYP='30'", 'IW31'], rule: x => `Maintenance orders with planned cost above INR ${x.v('cost')} need a shop floor code (AUFK-ZZSHOPFL)`, vals: { cost: ['25000', '10000', '50000'] },
    src: x => `* ${x.by} ${x.day(x.on)}
IF caufvd_imp-user4 > ${x.v('cost')} AND caufvd_imp-zzshopfl IS INITIAL.
  MESSAGE e022(zmm).
ENDIF.
` },
  { id: 'ZXPADU02', of: 'EXIT_SAPFP50M_002', mod: 'PBAS0001', prj: 'ZHRPA', area: 'HR', a: 3, on: '20160418', chg: '20170822', title: 'Employee data checks', count: ['PA0002', 'UNAME', 'AEDTM', '', 'PA30'], rule: x => `Birth dates that make the employee younger than ${x.v('age')} are refused`, vals: { age: ['18', '21'] },
    src: x => `* ${x.by} HR checks
DATA: ls_2 LIKE p0002, l_age TYPE i.
CASE innnn-infty.
  WHEN '0002'.
    ls_2 = innnn.
    l_age = ( sy-datum - ls_2-gbdat ) / 365.
    IF l_age < ${x.v('age')}.
      MESSAGE e001(zhr) WITH innnn-pernr.
    ENDIF.
ENDCASE.
` },
  { id: 'ZXF01U01', of: 'EXIT_RFEBBU10_001', mod: 'FEB00001', prj: 'ZFIBANK', area: 'FI', a: 3, on: '20180423', chg: '20200811', title: 'Bank statement: note to payee', count: ['FEBKO', 'EUSER', 'AZDAT', '', 'FF_5'], rule: () => 'Bank lines with ACCOUNT CHARGES in the note go to posting rule CHRG (bank charges), lines with ACCOUNT CLOSED to RETN (returned payment)',
    src: x => `* ${x.by} ${x.day(x.on)} text of the bank decides the posting rule
LOOP AT t_febre.
  IF t_febre-vwezw CS 'ACCOUNT CHARGES'.
    e_febep-vgint = 'CHRG'.
  ENDIF.
  IF t_febre-vwezw CS 'ACCOUNT CLOSED'.
    e_febep-vgint = 'RETN'.
  ENDIF.
ENDLOOP.
` },
  { id: 'ZXVEDU03', of: 'EXIT_SAPLVEDA_001', mod: 'VSV00001', prj: 'ZSDEDI', area: 'SD', a: 6, on: '20210614', chg: '20230220', title: 'Orders from outside: extra data', count: ['VBAK', 'ERNAM', 'ERDAT', "BSARK='EDI'", 'VA01'], rule: () => 'Order items that come in as messages without a plant get delivery plant 1010',
    src: x => `* ${x.by} ${x.day(x.on)} customers do not know our plants
CASE segment-segnam.
  WHEN 'E1EDP01'.
    IF dxvbap-werks IS INITIAL.
      dxvbap-werks = '1010'.
    ENDIF.
ENDCASE.
` },
  { id: 'ZXCOFU15', of: 'EXIT_SAPLCORF_105', mod: 'CONFPP05', prj: 'ZPPCONF', area: 'PP', a: 2, on: '20160219', chg: '20180810', title: 'Confirmation: check on saving', count: ['AFRU', 'ERNAM', 'ERSDA', '', 'CO11N'], rule: x => `Confirmations with scrap above the scrap percent of the material (2 if none) plus ${x.v('plus')} points raise a warning`, vals: { plus: ['5', '3', '10'] },
    src: x => `* ${x.by} scrap jast asel tar warning
DATA: l_pct TYPE marc-ausss, l_is TYPE p DECIMALS 2.
CALL FUNCTION 'Z_PP_SCRAP_PCT'
  EXPORTING
    i_matnr = is_confirmation-matnr
    i_werks = is_confirmation-werks
  IMPORTING
    e_pct   = l_pct.
IF is_confirmation-lmnga > 0.
  l_is = is_confirmation-xmnga * 100 / is_confirmation-lmnga.
  IF l_is > l_pct + ${x.v('plus')}.
    MESSAGE w001(zpp) WITH l_is.
  ENDIF.
ENDIF.
` },
  { id: 'ZXQQMU20', of: 'EXIT_SAPMIWO0_020', mod: 'QQMA0014', prj: 'ZPMNOT', area: 'PM', a: 3, on: '20150907', chg: '20150907', title: 'Notification check before save', count: ['QMEL', 'ERNAM', 'ERDAT', '', 'IW21'], rule: () => 'Breakdown notifications (M2) without a cause code are refused once the machine is marked as running again',
    src: x => `* ${x.by} ${x.day(x.on)}
IF i_viqmel-qmart = 'M2' AND i_viqmel-ausbs IS NOT INITIAL.
  READ TABLE t_viqmur INDEX 1.
  IF sy-subrc <> 0.
    MESSAGE e023(zmm).
  ENDIF.
ENDIF.
` },
  { id: 'ZXF05U01', of: 'EXIT_SAPMF02K_001', mod: 'SAPMF02K', prj: 'ZFIVEND', area: 'FI', a: 3, on: '20170703', chg: '20180926', title: 'Vendor check before save', count: ['LFA1', 'ERNAM', 'ERDAT', '', 'FK01'], rule: () => 'The GST number of a domestic vendor must have 15 characters, a vendor without one only gives a warning. Account group ZONE is not checked',
    src: x => `* ${x.by} ${x.day(x.on)} GST number
IF i_lfa1-land1 = 'IN' AND i_lfa1-ktokk <> 'ZONE'.
  IF i_lfa1-stcd3 IS INITIAL.
* 09.2018 small firms are not registered, so only a warning
    MESSAGE w015(zfi) WITH i_lfa1-lifnr.
  ELSEIF strlen( i_lfa1-stcd3 ) <> 15.
    MESSAGE e003(zfi) WITH i_lfa1-stcd3.
  ENDIF.
ENDIF.
` },
  { id: 'MV45AFZZ', of: 'SAPMV45A', sap: true, area: 'SD', a: 1, on: '20140408', chg: '20210419', title: 'User exits of sales order processing', count: ['VBAK', 'ERNAM', 'ERDAT', '', 'VA01'], rule: () => 'Orders of dealers in class X are refused. A discount above the own matrix (ZSD_DISC_MATRIX) and an order above the limit in ZSD_CREDIT_LIMIT give a warning',
    src: x => `*****           Implementation of object MV45AFZZ                    *****
FORM userexit_save_document_prepare.
* ${x.by} ${x.day(x.on)} INSERT
  DATA: l_class TYPE zsd_dealer-class, l_pct TYPE zsd_disc_matrix-discpct, l_over TYPE c.
  SELECT SINGLE class FROM zsd_dealer INTO l_class WHERE kunnr = vbak-kunnr.
  IF l_class = 'X'.
    MESSAGE e001(zsd) WITH vbak-kunnr.
  ENDIF.
  LOOP AT xvbap.
    CALL FUNCTION 'Z_SD_DISCOUNT_GET'
      EXPORTING
        i_kunnr = vbak-kunnr
        i_matkl = xvbap-matkl
        i_date  = sy-datum
      IMPORTING
        e_pct   = l_pct.
* 04.2019 warning only, sales wants to decide
    IF ( xvbap-kzwi1 - xvbap-netwr ) * 100 > xvbap-kzwi1 * l_pct.
      MESSAGE w002(zsd) WITH xvbap-posnr l_pct.
    ENDIF.
  ENDLOOP.
* 08.2015 limit of management
  CALL FUNCTION 'Z_SD_LIMIT_CHECK'
    EXPORTING
      i_kunnr = vbak-kunnr
      i_value = vbak-netwr
    IMPORTING
      e_over  = l_over.
  IF l_over = 'X'.
*   vbak-lifsk = 'Z1'.      "RAMESHK 09.2015 block was too much
    MESSAGE w003(zsd) WITH vbak-kunnr vbak-netwr.
  ENDIF.
* ${x.by} END OF INSERT
ENDFORM.
FORM userexit_move_field_to_vbak.
* vbak-zzfield = xxxx-zzfield2.
ENDFORM.
FORM userexit_read_document.
ENDFORM.
` },
  { id: 'MV50AFZ1', of: 'SAPMV50A', sap: true, area: 'SD', a: 2, on: '20140604', chg: '20190902', title: 'User exits of delivery processing', count: ['LIKP', 'ERNAM', 'ERDAT', '', 'VL01N'], rule: () => 'Goods issue of a delivery from plant 1010 is refused without lorry number (LIKP-ZZVEHNO)',
    src: x => `*****           Implementation of object MV50AFZ1                    *****
FORM userexit_save_document_prepare.
* ${x.by} ${x.day(x.on)} INSERT gadi number shivay goods issue nahi
  IF likp-vstel(2) = '10' AND likp-zzvehno IS INITIAL AND likp-wadat_ist IS NOT INITIAL.
    MESSAGE e006(zmm).
  ENDIF.
* ${x.by} END OF INSERT
ENDFORM.
FORM userexit_delete_document.
ENDFORM.
` },
  { id: 'RV60AFZZ', of: 'SAPMV60A', sap: true, area: 'SD', a: 0, on: '20160119', chg: '20160119', title: 'User exits of billing', count: ['VBRK', 'ERNAM', 'ERDAT', '', 'VF01'], rule: () => 'Invoices of company code 2000 take the number range Z7',
    src: x => `FORM userexit_number_range USING us_range_intern.
* ${x.by} ${x.day(x.on)} own numbers for company 2000
  IF vbrk-bukrs = '2000'.
    us_range_intern = 'Z7'.
  ENDIF.
ENDFORM.
` },
  { id: 'ZRGGBR00', of: 'SAPLGBL1', pool: true, area: 'FI', a: 1, on: '20140611', chg: '20160519', title: 'Validation of accounting documents', count: ['BKPF', 'USNAM', 'CPUDT', "TCODE IN ('FB50','FB60','FB70')", 'FB50'], rule: x => `Users with a limit in ZFI_USER_LIMIT can post to account ${x.v('acct')} only up to that limit`, vals: { acct: ['476000', '470000', '473000'] },
    src: x => `PROGRAM zrggbr00.
TYPE-POOLS: gbs01.
TABLES: bkpf, bseg.
FORM get_exit_titles TABLES etab.
ENDFORM.
FORM u100 USING b_result.
* ${x.by} ${x.day(x.chg)} limit per user
  b_result = 'X'.
  IF bseg-hkont = '0000${x.v('acct')}'.
    CALL FUNCTION 'Z_FI_LIMIT_CHECK'
      EXPORTING
        i_user      = sy-uname
        i_bukrs     = bkpf-bukrs
        i_amount    = bseg-dmbtr
      EXCEPTIONS
        above_limit = 1.
    IF sy-subrc <> 0.
      CLEAR b_result.
    ENDIF.
  ENDIF.
ENDFORM.
` },
  { id: 'ZRGGBS00', of: 'SAPLGBL1', pool: true, area: 'FI', a: 1, on: '20140611', chg: '20150316', title: 'Substitution in accounting documents', count: ['BKPF', 'USNAM', 'CPUDT', "TCODE IN ('FB50','FB60','FB70')", 'FB50'], rule: x => `Freight postings (account 474000) without a site code get site ${x.v('site')} (BSEG-ZZSITE), the vehicle number is taken from the assignment`, vals: { site: ['HO', 'MAIN', 'FACT'] },
    src: x => `PROGRAM zrggbs00.
TYPE-POOLS: gbs01.
TABLES: bkpf, bseg.
FORM get_exit_titles TABLES etab.
ENDFORM.
FORM u101 USING site.
* ${x.by} ${x.day(x.chg)}
  IF bseg-hkont = '0000474000' AND bseg-zzsite IS INITIAL.
    site = '${x.v('site')}'.
  ENDIF.
ENDFORM.
FORM u102 USING veh.
  veh = bseg-zuonr(10).
ENDFORM.
` },
];

// BAdI implementations. badi: definition, itf methods with code; the rest of the interface stays empty.
export const BADIS = [
  { id: 'MB_DOCUMENT', badi: 'MB_DOCUMENT_BADI', area: 'MM', a: 2, on: '20151105', chg: '20170810', title: 'Weighbridge slip on goods receipt', others: ['mb_document_update'], count: ['MKPF', 'USNAM', 'CPUDT', '', 'MIGO'], rule: x => `Receipts of more than ${x.v('kg')} KG in plant 1010 are compared with the weighbridge slip. A difference above ${x.v('pct')} percent gives a warning`, vals: { kg: ['1000', '500', '2000'], pct: ['2', '1', '3'] },
    code: x => [['mb_document_before_update', `* ${x.by} weighbridge var check
    DATA: ls_mseg TYPE mseg, l_net TYPE zmm_weighbridge-netwt, l_diff TYPE p DECIMALS 1.
    LOOP AT xmseg INTO ls_mseg WHERE bwart = '101' AND werks = '1010' AND meins = 'KG' AND menge > ${x.v('kg')}.
      SELECT SINGLE netwt FROM zmm_weighbridge INTO l_net WHERE werks = ls_mseg-werks AND ebeln = ls_mseg-ebeln AND erdat = sy-datum.
      CHECK sy-subrc = 0.
      l_diff = abs( l_net - ls_mseg-menge ) * 100 / ls_mseg-menge.
      IF l_diff > ${x.v('pct')}.
        MESSAGE w011(zmm) WITH ls_mseg-ebeln l_diff.
      ENDIF.
    ENDLOOP.
`]] },
  { id: 'INVOICE_UPDATE', badi: 'INVOICE_UPDATE', area: 'FI', a: 3, on: '20180709', chg: '20190910', title: 'Invoice checks for GST', others: ['change_before_update', 'change_in_update'], count: ['RBKP', 'USNAM', 'CPUDT', "TCODE LIKE 'MIR%'", 'MIRO'], rule: x => `Bills of small vendors (ZMM_VENDOR_EXT-MSMETYP filled) with payment terms longer than ${x.v('days')} days are refused`, vals: { days: ['45', '30'] },
    code: x => [['change_at_save', `* ${x.by} ${x.day(x.on)} small vendors must be paid in time
    DATA: l_typ TYPE zmm_vendor_ext-msmetyp.
    SELECT SINGLE msmetyp FROM zmm_vendor_ext INTO l_typ WHERE lifnr = s_rbkp_new-lifnr.
    IF sy-subrc = 0 AND l_typ <> space AND s_rbkp_new-zbd1t > ${x.v('days')}.
      MESSAGE e012(zfi) WITH s_rbkp_new-lifnr '${x.v('days')}'.
    ENDIF.
`]] },
  { id: 'LE_SHP_DELIVERY', badi: 'LE_SHP_DELIVERY_PROC', area: 'SD', a: 1, on: '20160831', chg: '20190408', title: 'Delivery: dealer scheme and stop list', others: ['change_delivery_header', 'change_delivery_item', 'change_fcode_attributes', 'change_field_attributes', 'check_item_deletion', 'delivery_deletion', 'delivery_final_check', 'document_number_publish', 'fill_delivery_header', 'fill_delivery_item', 'initialize_delivery', 'item_deletion', 'publish_delivery_item', 'read_delivery', 'save_and_publish_before_output', 'save_and_publish_document'], count: ['LIKP', 'ERNAM', 'ERDAT', '', 'VL01N'], rule: x => `A delivery to a dealer with bills open longer than ${x.v('days')} days gives a warning, except for dealer class ${x.v('cls')}`, vals: { days: ['90', '60', '120'], cls: ['P', 'G'] },
    code: x => [['save_document_prepare', `* ${x.by} old dues: stop supply
* 11.2016 only a warning, MD decides who gets goods
    DATA: ls_likp TYPE likpvb, l_date TYPE d, l_n TYPE i, l_class TYPE zsd_dealer-class.
    l_date = sy-datum - ${x.v('days')}.
    LOOP AT ct_xlikp INTO ls_likp.
      SELECT SINGLE class FROM zsd_dealer INTO l_class WHERE kunnr = ls_likp-kunag.
      CHECK l_class <> '${x.v('cls')}'.
      SELECT COUNT( * ) FROM bsid INTO l_n WHERE kunnr = ls_likp-kunag AND zfbdt < l_date AND shkzg = 'S'.
      IF l_n > 0.
        MESSAGE w015(zsd) WITH ls_likp-kunag l_n.
      ENDIF.
    ENDLOOP.
`]] },
  { id: 'ME_PROCESS_REQ', badi: 'ME_PROCESS_REQ_CUST', area: 'MM', a: 0, on: '20150312', chg: '20150312', title: 'Requisition checks', others: ['process_header', 'process_account', 'check', 'close', 'open', 'post', 'initialize'], count: ['EBAN', 'ERNAM', 'BADAT', '', 'ME51N'], rule: x => `Requisitions with a delivery date less than ${x.v('days')} working days ahead raise a warning`, vals: { days: ['3', '2', '5'] },
    code: x => [['process_item', `* ${x.by} ${x.day(x.on)} urgent requisitions
    DATA: ls_item TYPE mereq_item, l_days TYPE i.
    ls_item = im_item->get_data( ).
    l_days = ls_item-lfdat - sy-datum.
    IF l_days < ${x.v('days')}.
      MESSAGE w024(zmm) WITH ls_item-bnfpo.
    ENDIF.
`]] },
  { id: 'ME_PURCHDOC_POSTED', badi: 'ME_PURCHDOC_POSTED', area: 'MM', a: 0, on: '20160217', chg: '20190724', title: 'Price approval log', others: [], count: ['EKKO', 'ERNAM', 'AEDAT', "BSTYP='F'", 'ME21N'], rule: x => `Every order line in rupees priced ${x.v('pct')} percent or more above the last price per same unit is written to ZMM_PRICE_LOG with the approver from ZMM_APPR_MATRIX`, vals: { pct: ['10', '5', '15'] },
    code: x => [['posted', `* ${x.by} ${x.day(x.on)} log for audit
    DATA: ls_ekpo TYPE ekpo, ls_log TYPE zmm_price_log, l_last TYPE ekpo-netpr, l_user TYPE usr02-bname.
* 07.2019 only normal items in rupees and the same price unit, job work and imports have other prices
    CHECK im_ekko-waers = 'INR'.
    LOOP AT im_ekpo INTO ls_ekpo WHERE matnr <> space AND loekz = space AND pstyp = '0'.
      SELECT p~netpr FROM ekpo AS p INNER JOIN ekko AS k ON k~ebeln = p~ebeln INTO l_last
        WHERE p~matnr = ls_ekpo-matnr AND p~werks = ls_ekpo-werks AND p~ebeln < ls_ekpo-ebeln AND p~pstyp = '0' AND p~loekz = space AND p~bprme = ls_ekpo-bprme AND k~waers = 'INR'
        ORDER BY p~ebeln.
      ENDSELECT.
      CHECK l_last > 0 AND ls_ekpo-netpr >= l_last * ${1 + x.v('pct') / 100}.
      CALL FUNCTION 'Z_MM_APPROVER_GET'
        EXPORTING
          i_ekgrp = im_ekko-ekgrp
          i_value = ls_ekpo-netwr
        IMPORTING
          e_user  = l_user.
      ls_log-ebeln = ls_ekpo-ebeln.
      ls_log-ebelp = ls_ekpo-ebelp.
      ls_log-netpr = ls_ekpo-netpr.
      ls_log-lastpr = l_last.
      ls_log-seqnr = 1.
      ls_log-pct = ( ls_ekpo-netpr / l_last - 1 ) * 100.
      ls_log-ernam = sy-uname.
      ls_log-erdat = sy-datum.
      ls_log-apprby = l_user.
      MODIFY zmm_price_log FROM ls_log.
    ENDLOOP.
`]] },
  { id: 'WORKORDER_UPDATE', badi: 'WORKORDER_UPDATE', area: 'PP', a: 5, on: '20140812', chg: '20140812', title: 'Production order check', others: ['archive_objects', 'at_deletion_from_database', 'at_release', 'before_update', 'cmts_check', 'in_update', 'initialize', 'number_switch', 'reorg_status_act_check', 'reorg_status_activate', 'reorg_status_revoke'], empty: true, count: ['AUFK', 'ERNAM', 'ERDAT', "AUTYP='10'", 'CO01'], code: x => [['at_save', `* ${x.by} ${x.day(x.on)}\n* Pruefung abgeschaltet, siehe Mail\n*    IF is_header_dialog-gamng > 1000.\n*      MESSAGE e001(00) WITH 'Menge zu gross'.\n*    ENDIF.\n`]] },
  { id: 'HRPAD00INFTY', badi: 'HRPAD00INFTY', area: 'HR', a: 3, on: '20160905', chg: '20160905', title: 'Employee data: bank account check', others: ['before_output', 'in_update'], count: ['PA0009', 'UNAME', 'AEDTM', '', 'PA30'], rule: () => 'A bank account number that another employee already has gives a warning in infotype 0009',
    code: x => [['after_input', `* ${x.by} ${x.day(x.on)} one account, one employee
    DATA: ls_9 TYPE p0009, l_pernr TYPE pa0009-pernr.
    CHECK new_innnn-infty = '0009'.
    ls_9 = new_innnn.
    SELECT SINGLE pernr FROM pa0009 INTO l_pernr WHERE bankn = ls_9-bankn AND pernr <> ls_9-pernr AND endda = '99991231'.
    IF sy-subrc = 0.
      MESSAGE w002(zhr) WITH ls_9-bankn l_pernr.
    ENDIF.
`]] },
  { id: 'AC_DOCUMENT', badi: 'AC_DOCUMENT', area: 'FI', a: 1, on: '20150316', chg: '20150316', title: 'Accounting document: site code', others: ['change_after_check', 'is_active', 'is_acctit_relevant', 'is_comp_relevant'], count: ['BKPF', 'USNAM', 'CPUDT', "BLART='RE'", 'MIRO'], rule: x => `Document type RE gets the bill number of the vendor as assignment when the vendor is in account group ${x.v('grp')}`, vals: { grp: ['ZSRV', 'ZIMP'] },
    code: x => [['change_initial', `* ${x.by} assignment for service vendors
    DATA: ls_item TYPE accit, ls_ex TYPE accit_sub, l_ktokk TYPE lfa1-ktokk.
    READ TABLE im_document-item INTO ls_item INDEX 1.
    CHECK ls_item-blart = 'RE'.
    SELECT SINGLE ktokk FROM lfa1 INTO l_ktokk WHERE lifnr = ls_item-lifnr.
    IF l_ktokk = '${x.v('grp')}'.
      ls_ex-zuonr = im_document-header-xblnr.
      APPEND ls_ex TO ex_document-item.
    ENDIF.
`]] },
];
export function badiText(b, name, x) { const i = `if_ex_${b.badi.toLowerCase()}`, n = name.toLowerCase(); return `CLASS ${n} DEFINITION PUBLIC FINAL CREATE PUBLIC.\n  PUBLIC SECTION.\n    INTERFACES ${i}.\nENDCLASS.\n\nCLASS ${n} IMPLEMENTATION.\n${b.code(x).map(([m, t]) => `  METHOD ${i}~${m}.\n${t}  ENDMETHOD.\n`).join('')}${b.others.map(m => `  METHOD ${i}~${m}.\n  ENDMETHOD.\n`).join('')}ENDCLASS.\n`; }

// Print programs: NAME|title|a|created|changed|output type|application|form|S SAPscript or F Smart Form|header table key|item table|item fields|runs a month, people
export const FORMS = `
SD INVOICE_PRINT|Tax invoice|1|20170629|20201105|RD00|V3|ZSD_TAX_INVOICE|F|vbrk vbeln|vbrp|matnr arktx fkimg vrkme netwr mwsbp|180 SD
SD CHALLAN_PRINT|Delivery challan|2|20140604|20180404|LD00|V2|ZSD_CHALLAN|S|likp vbeln|lips|matnr arktx lfimg vrkme|160 SD
SD ORDER_CONFIRM|Order confirmation|0|20140521|20160905|BA00|V1|ZSD_ORDCONF|S|vbak vbeln|vbap|matnr arktx kwmeng vrkme netwr|40 SD
MM GATEPASS|Gate pass|4|20160629|20190611|ZGPS|ME|ZMM_GATEPASS|S|mkpf mblnr|mseg|matnr menge meins lgort|35 MM
MM REJECTION_NOTE|Rejection note|2|20160816|20160816|ZREJ|ME|ZMM_REJNOTE|S|mkpf mblnr|mseg|matnr menge meins grund|?6 MM
MM GRN_SLIP|Goods receipt slip|2|20140512|20150827|ZGRN|ME|ZMM_GRNSLIP|S|mkpf mblnr|mseg|matnr menge meins ebeln|90 MM
FI CHEQUE_PRINT|Cheque|1|20140319|20150904||FI|ZFI_CHEQUE|S|bkpf belnr|bseg|hkont wrbtr sgtxt|12 FI
PP ORDER_TRAVELLER|Job card|2|20140809|20170615||PP|ZPP_JOBCARD|S|afko aufnr|afvc|vornr ltxa1 arbid|70 PP
HR PAYSLIP|Pay slip|3|20160810|20190408||HR|ZHR_PAYSLIP|F|pa0001 pernr|pa0008|trfgr trfst ansal|1 HR
SD EXCISE_INVOICE|Excise invoice rule 11|2|20140508|20160303|ZEXC|V3|ZSD_EXCISE|S|vbrk vbeln|vbrp|matnr arktx fkimg|-
QM TESTCERT_PRINT|Test certificate|0|20150210|20150210||Q1|ZQM_CERT|F|qals prueflos|qamv|vorglfnr merknr kurztext|?4 MM
`;
export function formText(o, x) {
  const [kind, form, script, head, item, fields] = o.spec, [ht, hk] = head.split(' '), f = fields.split(' '), cheque = o.id === 'FI CHEQUE_PRINT', gate = o.id === 'MM GATEPASS', own = !kind; // own: started with its transaction, not by message control
  const read = `  SELECT SINGLE * FROM ${ht} WHERE ${hk} = ${own ? 'p_nr' : `nast-objky(${tables[ht.toUpperCase()].byName[hk.toUpperCase()].len})`}.\n  IF sy-subrc <> 0.\n    ent_retco = 4.\n    EXIT.\n  ENDIF.\n`;
  const extra = (gate ? `  CALL FUNCTION 'Z_CA_PRINTER'\n    EXPORTING\n      i_form  = '${form.slice(0, 16)}'\n    IMPORTING\n      e_ldest = nast-ldest.\n` : '') + (cheque ? `  CALL FUNCTION 'Z_CA_AMOUNT_WORDS'\n    EXPORTING\n      i_amount = bseg-wrbtr\n    IMPORTING\n      e_words  = g_words.\n` : '');
  return `${star(x, o.name, o.title)}REPORT ${o.name.toLowerCase()}.
TABLES: ${own ? '' : 'nast, tnapr, '}${ht}, ${item}.
DATA: g_words LIKE bseg-sgtxt, ent_retco LIKE sy-subrc.
${own ? `PARAMETERS: p_nr LIKE ${ht}-${hk} OBLIGATORY.
START-OF-SELECTION.
  PERFORM entry USING sy-subrc ' '.
` : ''}${script === 'F' ? `DATA: g_fm TYPE rs38l_fnam, it_item LIKE ${item} OCCURS 0 WITH HEADER LINE, ls_ctrl TYPE ssfctrlop, ls_out TYPE ssfcompop.
FORM entry USING return_code us_screen.
  CLEAR ent_retco.
${read}  SELECT * FROM ${item} INTO TABLE it_item WHERE ${hk} = ${ht}-${hk}.
  CALL FUNCTION 'SSF_FUNCTION_MODULE_NAME'
    EXPORTING
      formname = '${form}'
    IMPORTING
      fm_name  = g_fm.
  ls_out-tddest = ${own ? 'sy-pdest' : 'nast-ldest'}.
  ls_ctrl-device = 'PRINTER'.
  CALL FUNCTION g_fm
    EXPORTING
      control_parameters = ls_ctrl
      output_options     = ls_out
      is_head            = ${ht}
    TABLES
      it_item            = it_item
    EXCEPTIONS
      OTHERS             = 1.
  return_code = sy-subrc.
ENDFORM.
` : `FORM entry USING return_code us_screen.
  CLEAR ent_retco.
${read}${extra}  CALL FUNCTION 'OPEN_FORM'
    EXPORTING
      device = 'PRINTER'
      form   = '${form.slice(0, 16)}'
    EXCEPTIONS
      OTHERS = 1.
  CALL FUNCTION 'WRITE_FORM'
    EXPORTING
      element = 'HEADER'
      window  = 'HEAD'.
  SELECT * FROM ${item} WHERE ${item === 'afvc' ? 'aufpl = afko-aufpl' : item === 'mseg' ? 'mblnr = mkpf-mblnr AND mjahr = mkpf-mjahr' : `${hk} = ${ht}-${hk}`}.
* ${f.join(', ')}
    CALL FUNCTION 'WRITE_FORM'
      EXPORTING
        element = 'ITEM_LINE'
        window  = 'MAIN'.
  ENDSELECT.
  CALL FUNCTION 'CLOSE_FORM'.
  return_code = ent_retco.
ENDFORM.
`}`;
}

// Module pools: NAME|title|a|created|changed|Z table|key prefix for ZCA_NUMBERS|people
export const POOLS = `
MM GATE|Gate entry|2|20140520|20180119|ZMM_GATE_ENTRY|GATE|90 MM
MM WEIGH|Weighbridge correction|2|20151102|20151102|ZMM_WEIGHBRIDGE||4 MM
MM PRICE|Price approval|0|20160217|20180712|ZMM_PRICE_LOG||18 MM
MM REJECT|Rejection note|2|20160812|20180327|ZMM_REJECTION|REJ|?9 MM
PP DOWN|Machine downtime entry|2|20150921|20190516|ZPP_DOWNTIME||?40 PP
FI BGUAR|Bank guarantees|2|20160428|20160504|ZFI_BG_TRACK||?3 FI
SD LORRY|Lorry receipts|2|20150112|20190902|ZSD_LR_DETAILS||60 SD
`;
export function poolText(o, part, x) { // part: TOP, O01, I01, F01 or empty for the main program
  const [tab, num] = o.spec, t = tab.toLowerCase(), d = tables[tab], key = d.keys.filter(k => k !== 'MANDT').map(k => k.toLowerCase()), base = o.base.toLowerCase(), gate = o.id === 'POOL GATE';
  if (!part) return `${star(x, o.name, o.title)}INCLUDE ${base}top.\nINCLUDE ${base}o01.\nINCLUDE ${base}i01.\nINCLUDE ${base}f01.\n`;
  if (part === 'TOP') return `PROGRAM ${o.name.toLowerCase()} MESSAGE-ID zca.\nTABLES: ${t}.\nDATA: ok_code LIKE sy-ucomm, save_ok LIKE sy-ucomm, g_mode TYPE c VALUE 'A', g_changed TYPE c.\nDATA: gt_list LIKE ${t} OCCURS 0 WITH HEADER LINE.\nCONTROLS tc_list TYPE TABLEVIEW USING SCREEN 0200.\n`;
  if (part === 'O01') return `MODULE status_0100 OUTPUT.\n  SET PF-STATUS 'MAIN'.\n  SET TITLEBAR '100'.\n  LOOP AT SCREEN.\n    IF g_mode = 'D' AND screen-group1 = 'INP'.\n      screen-input = 0.\n      MODIFY SCREEN.\n    ENDIF.\n  ENDLOOP.\nENDMODULE.\n${o.id === 'POOL WEIGH' ? `MODULE plants OUTPUT.\n  DATA: lt_plant LIKE zca_user_plant OCCURS 0 WITH HEADER LINE.\n  CALL FUNCTION 'Z_CA_USER_PLANTS'\n    EXPORTING\n      i_user   = sy-uname\n    TABLES\n      et_plant = lt_plant\n    EXCEPTIONS\n      none     = 1.\nENDMODULE.\n` : ''}`;
  if (part === 'I01') return `MODULE user_command_0100 INPUT.\n  save_ok = ok_code.\n  CLEAR ok_code.\n  CASE save_ok.\n    WHEN 'SAVE'.\n      PERFORM save.\n    WHEN 'DISP'.\n      PERFORM read.\n    WHEN 'LIST'.\n      PERFORM last_entries.\n      CALL SCREEN 0200 STARTING AT 5 3 ENDING AT 95 20.\n    WHEN 'BACK' OR 'EXIT' OR 'CANC'.\n      LEAVE PROGRAM.\n  ENDCASE.\nENDMODULE.\n${gate ? `MODULE check_order INPUT.\n* ${x.by} order number tapasa\n  DATA: l_frgke LIKE ekko-frgke.\n  SELECT SINGLE frgke lifnr FROM ekko INTO (l_frgke, zmm_gate_entry-lifnr) WHERE ebeln = zmm_gate_entry-ebeln.\n  IF sy-subrc <> 0.\n    MESSAGE e012 WITH 'Order' zmm_gate_entry-ebeln.\n  ELSEIF l_frgke = 'B'.\n    MESSAGE w002(zpp) WITH zmm_gate_entry-ebeln.\n  ENDIF.\nENDMODULE.\n` : ''}`;
  return `FORM save.\n${num ? `  CALL FUNCTION 'Z_CA_NEXT_NUMBER'\n    EXPORTING\n      i_obj    = '${num}'\n      i_werks  = ${t}-werks\n      i_gjahr  = sy-datum(4)\n    IMPORTING\n      e_number = ${t}-${gate ? 'gateno' : 'rejno'}.\n` : ''}${d.byName.ERNAM ? `  ${t}-ernam = sy-uname.\n` : ''}${d.byName.ERDAT ? `  ${t}-erdat = sy-datum.\n` : ''}  MODIFY ${t}.\n  IF sy-subrc = 0.\n    COMMIT WORK.\n${o.id === 'POOL PRICE' ? `    CALL FUNCTION 'Z_CA_WRITE_LOG'\n      EXPORTING\n        i_tab  = '${tab}'\n        i_key  = ${t}-ebeln\n        i_data = ${t}-reason.\n` : ''}    MESSAGE s015 WITH ${t}-${key[0]}.\n    CLEAR ${t}.\n  ELSE.\n    ROLLBACK WORK.\n    MESSAGE e016 WITH ${t}-${key[0]}.\n  ENDIF.\nENDFORM.\nFORM read.\n  SELECT SINGLE * FROM ${t} WHERE ${key.map(k => `${k} = ${t}-${k}`).join(' AND ')}.\n  IF sy-subrc <> 0.\n    MESSAGE w017 WITH ${t}-${key[0]}.\n  ENDIF.\nENDFORM.\nFORM last_entries.\n* the newest 50 for the popup\n  REFRESH gt_list.\n  SELECT * FROM ${t} INTO TABLE gt_list UP TO 50 ROWS${d.byName.ERDAT ? '\n    ORDER BY erdat DESCENDING' : ''}.\n  DESCRIBE TABLE gt_list LINES tc_list-lines.\nENDFORM.\n`;
}

// Table maintenance (SM30) generated by SAP: table, function group, people. Two function modules each, called by name from TVDIR.
export const MAINTAINED = `
ZCA_PARAM|ZCA_T01|1|20140612|2 BC
ZCA_PRINTER_MAP|ZCA_T02|4|20160628|1 BC
ZCA_HOLIDAY|ZCA_T03|2|20141010|1:1,12 HR
ZMM_APPR_MATRIX|ZMM_T01|0|20140422|1 MM
ZMM_LEADTIME|ZMM_T02|0|20160809|?1 MM
ZMM_REJ_REASON|ZMM_T03|2|20160811|-
ZMM_FREIGHT_RATE|ZMM_T04|0|20151208|?2 MM
ZSD_DISC_MATRIX|ZSD_T01|1|20150529|1 SD
ZSD_TARGET|ZSD_T02|1|20150701|1:4 SD
ZSD_SCHEME|ZSD_T03|1|20151012|?1 SD
ZFI_GST_CODE|ZFI_T01|3|20170626|1 FI
ZFI_USER_LIMIT|ZFI_T02|1|20160519|1:4,10 FI
ZFI_TDS_SECTION|ZFI_T03|1|20140502|-
YFI_CESS|YFI_T01|1|20140416|-
`;
export const maintainText = (which, area, tab, on) => which === 'TABLEFRAME' ? `FUNCTION tableframe_${area.toLowerCase()}.\n*"--------------------------------------------------------------------\n* generated by the table maintenance generator, ${on.slice(6)}.${on.slice(4, 6)}.${on.slice(0, 4)}\n  PERFORM tableframe TABLES x_header x_namtab dba_sellist dpl_sellist excl_cua_funct\n    USING corr_number view_action view_name.\nENDFUNCTION.\n` : `FUNCTION tableproc_${area.toLowerCase()}.\n*"--------------------------------------------------------------------\n* generated by the table maintenance generator, ${on.slice(6)}.${on.slice(4, 6)}.${on.slice(0, 4)}\nDATA: BEGIN OF ${tab.toLowerCase().slice(0, 24)}_total OCCURS 0010.\nINCLUDE STRUCTURE ${tab.toLowerCase()}.\nINCLUDE STRUCTURE vimflagtab.\nDATA: END OF ${tab.toLowerCase().slice(0, 24)}_total.\n  PERFORM tableproc USING fcode view_action view_name corr_number.\nENDFUNCTION.\n`;
