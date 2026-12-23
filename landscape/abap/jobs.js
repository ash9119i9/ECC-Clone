// Programs that fill the company's own tables, start other programs by name, and the usual rest: tests, helpers, classes, generated code.
// [AREA NAME, title, author, created, changed, use, body(x), runs in run.js]. use as in specs.js. x.n(id) is the name of another object.
export const JOBS = [
  ['MM SNAPSHOT', 'Month-end stock into own table', 1, '20150629', '20190403', 'job monthly 0330', x => `TABLES: mard.
PARAMETERS: p_spmon LIKE zmm_stock_snap-spmon.
SELECT-OPTIONS: s_werks FOR mard-werks.
DATA: i_mard LIKE mard OCCURS 0 WITH HEADER LINE, i_snap LIKE zmm_stock_snap OCCURS 0 WITH HEADER LINE, w_cnt TYPE i.
START-OF-SELECTION.
  IF p_spmon IS INITIAL.
    p_spmon = sy-datum(6).
  ENDIF.
* ${x.by} zero stock nahi ghyaycha
  SELECT * FROM mard INTO TABLE i_mard WHERE werks IN s_werks AND labst <> 0.
  LOOP AT i_mard.
    CLEAR i_snap.
    i_snap-spmon = p_spmon.
    i_snap-matnr = i_mard-matnr.
    i_snap-werks = i_mard-werks.
    i_snap-lgort = i_mard-lgort.
    i_snap-labst = i_mard-labst.
    SELECT SINGLE salk3 FROM mbew INTO i_snap-salk3 WHERE matnr = i_mard-matnr AND bwkey = i_mard-werks AND bwtar = space.
    SELECT SINGLE meins FROM mara INTO i_snap-meins WHERE matnr = i_mard-matnr.
    i_snap-erdat = sy-datum.
    MODIFY zmm_stock_snap FROM i_snap.
    w_cnt = w_cnt + 1.
  ENDLOOP.
  WRITE: / 'Lines', w_cnt.
`, 1],
  ['MM RATING_CALC', 'Calculate vendor rating', 3, '20150921', '20180611', '1:4 MM', x => `TABLES: ekko.
PARAMETERS: p_year LIKE ekbe-gjahr OBLIGATORY, p_ekorg LIKE ekko-ekorg DEFAULT '1000'.
DATA: ls_rate LIKE zmm_vendor_rate, lt_vend LIKE ekko OCCURS 0 WITH HEADER LINE, l_late TYPE i, l_all TYPE i, l_pts TYPE i, l_from LIKE sy-datum, l_to LIKE sy-datum.
START-OF-SELECTION.
  CONCATENATE p_year '0401' INTO l_from.
  l_to = l_from + 364.
  SELECT DISTINCT lifnr FROM ekko INTO CORRESPONDING FIELDS OF TABLE lt_vend WHERE ekorg = p_ekorg AND bedat BETWEEN l_from AND l_to.
  LOOP AT lt_vend.
    SELECT COUNT( * ) FROM ekko INTO l_all WHERE lifnr = lt_vend-lifnr AND bedat BETWEEN l_from AND l_to.
    SELECT COUNT( * ) FROM ekko AS k INNER JOIN eket AS t ON t~ebeln = k~ebeln INTO l_late WHERE k~lifnr = lt_vend-lifnr AND k~bedat BETWEEN l_from AND l_to AND t~wemng < t~menge.
    l_pts = 100.
    IF l_all > 0.
      l_pts = 100 - l_late * 100 / l_all.
    ENDIF.
    IF l_pts < 0.
      l_pts = 0.
    ENDIF.
    ls_rate-lifnr = lt_vend-lifnr.
    ls_rate-gjahr = p_year.
    ls_rate-ekorg = p_ekorg.
    ls_rate-points = l_pts.
    ls_rate-ernam = sy-uname.
    MODIFY zmm_vendor_rate FROM ls_rate.
    WRITE: / lt_vend-lifnr, l_all, l_late, l_pts.
  ENDLOOP.
`, 0],
  ['MM EWAY_CLOSE', 'Close e-way bills of received lorries', 3, '20180509', '20180511', 'job daily 2115', x => `DATA: lt_ewb LIKE zmm_ewaybill OCCURS 0 WITH HEADER LINE, l_mblnr LIKE mkpf-mblnr, l_mjahr LIKE mkpf-mjahr, l_n TYPE i.
START-OF-SELECTION.
  SELECT * FROM zmm_ewaybill INTO TABLE lt_ewb WHERE status = 'A'.
  LOOP AT lt_ewb.
    SELECT SINGLE mblnr mjahr FROM mkpf INTO (l_mblnr, l_mjahr) WHERE xblnr = lt_ewb-xblnr.
    CHECK sy-subrc = 0.
    UPDATE zmm_ewaybill SET status = 'C' mblnr = l_mblnr mjahr = l_mjahr WHERE ewbno = lt_ewb-ewbno.
    l_n = l_n + 1.
  ENDLOOP.
  WRITE: / 'Closed', l_n.
`, 1],
  ['MM OLD_NUMBER_FIND', 'New number for an old number', 4, '20140402', '20150310', '16 MM', x => `PARAMETERS: p_mat LIKE zmm_mat_old-oldno, p_vend LIKE zmm_vendor_old-oldno.
DATA: l_matnr LIKE mara-matnr, l_lifnr LIKE lfa1-lifnr, l_maktx LIKE makt-maktx, l_name LIKE lfa1-name1.
START-OF-SELECTION.
  IF NOT p_mat IS INITIAL.
    SELECT SINGLE matnr FROM zmm_mat_old INTO l_matnr WHERE oldno = p_mat.
    SELECT SINGLE maktx FROM makt INTO l_maktx WHERE matnr = l_matnr AND spras = 'E'.
    WRITE: / p_mat, l_matnr, l_maktx.
  ENDIF.
  IF NOT p_vend IS INITIAL.
    SELECT SINGLE lifnr FROM zmm_vendor_old INTO l_lifnr WHERE oldno = p_vend.
    SELECT SINGLE name1 FROM lfa1 INTO l_name WHERE lifnr = l_lifnr.
    WRITE: / p_vend, l_lifnr, l_name.
  ENDIF.
`, 1],
  ['MM REMARK_LIST', 'Reasons for high prices', 0, '20150115', '20150115', '2 CO', x => `TABLES: zmm_po_remark.
SELECT-OPTIONS: s_ebeln FOR zmm_po_remark-ebeln, s_aedat FOR zmm_po_remark-aedat.
START-OF-SELECTION.
  SELECT * FROM zmm_po_remark WHERE ebeln IN s_ebeln AND aedat IN s_aedat.
    WRITE: / zmm_po_remark-ebeln, zmm_po_remark-ebelp, zmm_po_remark-sgtxt, zmm_po_remark-ernam.
  ENDSELECT.
`, 1],
  ['MM WMS_LOG_LIST', 'Messages of the warehouse system', 4, '20190712', '20190712', '6 MM', x => `TABLES: zmm_wms_log.
SELECT-OPTIONS: s_erdat FOR zmm_wms_log-erdat, s_stat FOR zmm_wms_log-status.
DATA: lv_ok TYPE i, lv_err TYPE i.
START-OF-SELECTION.
  SELECT * FROM zmm_wms_log WHERE erdat IN s_erdat AND status IN s_stat.
    IF zmm_wms_log-status = '51'.
      lv_err = lv_err + 1.
      WRITE: / zmm_wms_log-docnum, zmm_wms_log-erdat, zmm_wms_log-mblnr.
    ELSE.
      lv_ok = lv_ok + 1.
    ENDIF.
  ENDSELECT.
  WRITE: / 'OK', lv_ok, 'errors', lv_err.
`, 1],
  ['MM INDENT_CONVERT', 'Requisitions from indents', 2, '20140523', '20150820', '-', x => `* ${x.by} indent pasun requisition
DATA: i_itm LIKE zmm_indent_itm OCCURS 0 WITH HEADER LINE, i_pr LIKE bapiebanc OCCURS 0 WITH HEADER LINE, i_ret LIKE bapireturn OCCURS 0 WITH HEADER LINE, l_banfn LIKE eban-banfn.
START-OF-SELECTION.
  SELECT * FROM zmm_indent_itm INTO TABLE i_itm WHERE banfn = space.
  LOOP AT i_itm.
    REFRESH i_pr.
    i_pr-doc_type = 'NB'.
    i_pr-material = i_itm-matnr.
    i_pr-quantity = i_itm-menge.
    i_pr-deliv_date = i_itm-reqdt.
    APPEND i_pr.
    CALL FUNCTION 'BAPI_REQUISITION_CREATE'
      IMPORTING
        number            = l_banfn
      TABLES
        requisition_items = i_pr
        return            = i_ret.
    IF NOT l_banfn IS INITIAL.
      UPDATE zmm_indent_itm SET banfn = l_banfn WHERE indno = i_itm-indno AND itemno = i_itm-itemno.
    ENDIF.
  ENDLOOP.
`, 0],
  ['MM OLD_GRN_SHOW', 'GRN of the old system', 4, '20140401', '20140401', '-', x => `PARAMETERS p_grn LIKE zmm_grn_hdr_2014-grnno.
DATA ls LIKE zmm_grn_hdr_2014.
START-OF-SELECTION.
SELECT SINGLE * FROM zmm_grn_hdr_2014 INTO ls WHERE grnno = p_grn.
WRITE: / ls-grnno, ls-grndt, ls-vname, ls-challan, ls-amt.
`, 1],
  ['FI PAYFILE_LOG', 'Payment files sent', 3, '20170220', '20170530', '7 FI', x => `TABLES: zfi_pay_log.
SELECT-OPTIONS s_laufd FOR zfi_pay_log-laufd.
START-OF-SELECTION.
  SELECT * FROM zfi_pay_log WHERE laufd IN s_laufd ORDER BY laufd laufi.
    WRITE: / zfi_pay_log-laufd, zfi_pay_log-laufi, zfi_pay_log-bukrs, zfi_pay_log-hbkid, zfi_pay_log-filename, zfi_pay_log-ernam.
  ENDSELECT.
`, 1],
  ['FI BANK_MATCH', 'Match bank lines with payments', 3, '20180416', '20200811', '10 FI', x => `TABLES zfi_bank_stmt.
SELECT-OPTIONS s_dt FOR zfi_bank_stmt-stmtdt.
DATA: lt_st LIKE zfi_bank_stmt OCCURS 0 WITH HEADER LINE, l_vblnr LIKE reguh-vblnr, l_n TYPE i.
START-OF-SELECTION.
  SELECT * FROM zfi_bank_stmt INTO TABLE lt_st WHERE stmtdt IN s_dt AND status = 'N' AND drcr = 'D'.
  LOOP AT lt_st.
    CLEAR l_vblnr.
    SELECT SINGLE vblnr FROM reguh INTO l_vblnr WHERE hbkid = lt_st-hbkid AND vblnr = lt_st-utr(10) AND xvorl = space.
    CHECK l_vblnr <> space.
    UPDATE zfi_bank_stmt SET status = 'M' belnr = l_vblnr WHERE hbkid = lt_st-hbkid AND stmtdt = lt_st-stmtdt AND lineno = lt_st-lineno.
    l_n = l_n + 1.
  ENDLOOP.
  WRITE: / 'Matched', l_n.
`, 1],
  ['FI 2A_MATCH', 'Match GSTR-2A with vendor bills', 3, '20181009', '20230622', '3 FI', x => `PARAMETERS: p_period LIKE zfi_gst_2a-period, p_tol TYPE p LENGTH 5 DECIMALS 2 DEFAULT '${x.v('tol')}'.
DATA: lt_2a LIKE zfi_gst_2a OCCURS 0 WITH HEADER LINE, l_belnr LIKE bkpf-belnr, l_gjahr LIKE bkpf-gjahr, l_y TYPE i, l_no TYPE i.
START-OF-SELECTION.
  SELECT * FROM zfi_gst_2a INTO TABLE lt_2a WHERE period = p_period AND match <> 'Y'.
  LOOP AT lt_2a.
    SELECT SINGLE belnr gjahr FROM bkpf INTO (l_belnr, l_gjahr) WHERE xblnr = lt_2a-inum AND bldat = lt_2a-idt.
    IF sy-subrc = 0.
      UPDATE zfi_gst_2a SET match = 'Y' belnr = l_belnr gjahr = l_gjahr WHERE gstin = lt_2a-gstin AND inum = lt_2a-inum AND idt = lt_2a-idt.
      l_y = l_y + 1.
    ELSE.
      l_no = l_no + 1.
      WRITE: / 'Not in books', lt_2a-gstin, lt_2a-inum, lt_2a-taxval.
    ENDIF.
  ENDLOOP.
  WRITE: / 'Matched', l_y, 'open', l_no.
`, 1, { tol: ['1.00', '5.00', '10.00'] }],
  ['FI HSN_CHECK', 'Tax code against HSN code', 3, '20170711', '20180730', '2 FI', x => `TABLES: ekko, ekpo.
SELECT-OPTIONS: s_bedat FOR ekko-bedat.
DATA: l_rate LIKE zfi_gst_code-rate, l_mwskz LIKE zfi_gst_code-mwskz.
START-OF-SELECTION.
  SELECT * FROM ekko WHERE bstyp = 'F' AND bedat IN s_bedat.
    SELECT * FROM ekpo WHERE ebeln = ekko-ebeln AND zzhsn <> space AND loekz = space.
      CALL FUNCTION 'Z_FI_GST_RATE'
        EXPORTING
          i_hsn   = ekpo-zzhsn
          i_date  = ekko-bedat
        IMPORTING
          e_rate  = l_rate
          e_mwskz = l_mwskz.
      IF l_mwskz <> space AND l_mwskz <> ekpo-mwskz.
        WRITE: / ekpo-ebeln, ekpo-ebelp, ekpo-zzhsn, ekpo-mwskz, l_mwskz, l_rate.
      ENDIF.
    ENDSELECT.
  ENDSELECT.
`, 1],
  ['FI CLOSE_LOG', 'Month-end checklist', 4, '20180309', '20190207', '3 FI', x => `PARAMETERS: p_bukrs LIKE t001-bukrs DEFAULT '1000', p_date LIKE sy-datum DEFAULT sy-datum.
DATA: lt_step LIKE zfi_close_status OCCURS 0 WITH HEADER LINE, l_gjahr LIKE bkpf-gjahr, l_monat LIKE bkpf-monat, l_mon LIKE zfi_close_status-spmon, l_open TYPE i.
START-OF-SELECTION.
  CALL FUNCTION 'Z_CA_FISCAL_YEAR'
    EXPORTING
      i_date  = p_date
    IMPORTING
      e_gjahr = l_gjahr
      e_monat = l_monat.
  WRITE: / 'Company', p_bukrs, 'year', l_gjahr, 'period', l_monat.
  l_mon = p_date(6).
  SELECT * FROM zfi_close_status INTO TABLE lt_step WHERE bukrs = p_bukrs AND spmon = l_mon.
  LOOP AT lt_step.
    WRITE: / lt_step-step, lt_step-text, lt_step-done, lt_step-usnam.
    IF lt_step-done = space.
      l_open = l_open + 1.
    ENDIF.
  ENDLOOP.
  WRITE: / 'Open steps', l_open.
`, 1],
  ['FI PETTY_CASH', 'Petty cash from sheet', 2, '20150610', '20150610', '-', x => `* ${x.by} cash voucher upload, imprest account
PARAMETERS: p_hkont LIKE bseg-hkont DEFAULT '0000100000'.
DATA: BEGIN OF i_v OCCURS 0, dt(10) TYPE c, kostl(10) TYPE c, amt(15) TYPE c, txt(40) TYPE c, END OF i_v, l_msg(60) TYPE c.
START-OF-SELECTION.
  CALL FUNCTION 'WS_UPLOAD'
    EXPORTING
      filename = 'C:\\CASH\\VOUCHER.TXT'
      filetype = 'DAT'
    TABLES
      data_tab = i_v.
  LOOP AT i_v.
    CALL FUNCTION 'POSTING_INTERFACE_START'
      EXPORTING
        i_function = 'C'.
    CONCATENATE i_v-dt i_v-txt p_hkont INTO l_msg SEPARATED BY space.
    WRITE: / l_msg.
  ENDLOOP.
`, 0],
  ['SD STAGE_UPDATE', 'Fill order progress board', 4, '20190809', '20200316', '?job daily 0610', x => `DATA: lt_ap LIKE vbap OCCURS 0 WITH HEADER LINE, ls_st LIKE zsd_order_stage, l_vbeln LIKE lips-vbeln, l_from LIKE sy-datum.
START-OF-SELECTION.
  l_from = sy-datum - 30.
  SELECT * FROM vbap INTO TABLE lt_ap WHERE erdat >= l_from AND abgru = space.
  LOOP AT lt_ap.
    CLEAR ls_st.
    ls_st-vbeln = lt_ap-vbeln.
    ls_st-posnr = lt_ap-posnr.
    ls_st-stage = '10'.
    ls_st-plandt = lt_ap-erdat + 14.
    SELECT SINGLE vbeln FROM lips INTO l_vbeln WHERE vgbel = lt_ap-vbeln AND vgpos = lt_ap-posnr.
    IF sy-subrc = 0.
      ls_st-stage = '40'.
      ls_st-actdt = sy-datum.
    ENDIF.
    ls_st-usnam = sy-uname.
    MODIFY zsd_order_stage FROM ls_st.
  ENDLOOP.
`, 1],
  ['SD TARGET_COPY', 'Copy targets to the new year', 1, '20160328', '20220405', '1:3 SD', x => `PARAMETERS: p_from LIKE zsd_target-gjahr OBLIGATORY, p_to LIKE zsd_target-gjahr OBLIGATORY, p_pct TYPE p LENGTH 5 DECIMALS 2 DEFAULT '${x.v('pct')}'.
DATA: i_t LIKE zsd_target OCCURS 0 WITH HEADER LINE.
START-OF-SELECTION.
  SELECT * FROM zsd_target INTO TABLE i_t WHERE gjahr = p_from.
  LOOP AT i_t.
    i_t-gjahr = p_to.
    i_t-target = i_t-target * ( 100 + p_pct ) / 100.
    INSERT INTO zsd_target VALUES i_t.
  ENDLOOP.
  WRITE: / 'Copied for', p_to.
`, 0, { pct: ['10.00', '8.00', '15.00'] }],
  ['SD CREDIT_COMPARE', 'Own limits against credit master', 1, '20190806', '20190806', '-', x => `DATA: i_l LIKE zsd_credit_limit OCCURS 0 WITH HEADER LINE, w_klimk LIKE knkk-klimk.
START-OF-SELECTION.
  SELECT * FROM zsd_credit_limit INTO TABLE i_l.
  LOOP AT i_l.
    CLEAR w_klimk.
    SELECT SINGLE klimk FROM knkk INTO w_klimk WHERE kunnr = i_l-kunnr AND kkber = i_l-kkber.
    CHECK w_klimk <> i_l-limit.
    WRITE: / i_l-kunnr, i_l-limit, w_klimk.
  ENDLOOP.
`, 1],
  ['SD EINV_RETRY', 'Send failed invoices again', 3, '20201105', '20210218', 'job daily 2245', x => `DATA: lt_inv LIKE zsd_inv_einv OCCURS 0 WITH HEADER LINE, lo_log TYPE REF TO ${x.n('CA APPL_LOG').toLowerCase()}, lv_n TYPE i.
START-OF-SELECTION.
  CREATE OBJECT lo_log EXPORTING iv_object = 'EINV'.
  SELECT * FROM zsd_inv_einv INTO TABLE lt_inv WHERE status = 'E'.
  LOOP AT lt_inv.
    UPDATE zsd_inv_einv SET status = 'N' WHERE vbeln = lt_inv-vbeln.
    lo_log->add( iv_text = 'Sent again' iv_key = lt_inv-vbeln ).
    lv_n = lv_n + 1.
  ENDLOOP.
  lo_log->save( ).
  SUBMIT ${x.n('SD EINV_EXPORT').toLowerCase()} AND RETURN.
  WRITE: / 'Sent again', lv_n.
`, 0],
  ['HR ATTEND_POST', 'Attendance to time data', 3, '20160530', '20190903', 'job daily 0700', x => `DATA: lt_a LIKE zhr_attend OCCURS 0 WITH HEADER LINE, l_pernr LIKE pa0001-pernr, l_ok TYPE i, l_err TYPE i.
START-OF-SELECTION.
  SELECT * FROM zhr_attend INTO TABLE lt_a WHERE posted = space.
  LOOP AT lt_a.
    SELECT SINGLE pernr FROM pa0001 INTO l_pernr WHERE pernr = lt_a-pernr AND endda >= lt_a-dt AND begda <= lt_a-dt.
    IF sy-subrc = 0.
      lt_a-posted = 'X'.
      l_ok = l_ok + 1.
    ELSE.
      lt_a-posted = 'E'.
      l_err = l_err + 1.
    ENDIF.
    UPDATE zhr_attend FROM lt_a.
  ENDLOOP.
  WRITE: / 'Posted', l_ok, 'errors', l_err.
`, 1],
  ['CO ALLOC_LIST', 'Power cost per department', 2, '20160411', '20220408', '1 CO', x => `TABLES: csks.
PARAMETERS: p_gjahr LIKE bkpf-gjahr OBLIGATORY, p_total TYPE p LENGTH 9 DECIMALS 2.
DATA: l_share LIKE zco_alloc_key-share, l_amt TYPE p LENGTH 9 DECIMALS 2.
START-OF-SELECTION.
  SELECT * FROM csks WHERE kokrs = '1000' AND datbi >= sy-datum.
    CALL FUNCTION 'Z_CO_SHARE_GET'
      EXPORTING
        i_kostl = csks-kostl
        i_key   = 'PW'
        i_gjahr = p_gjahr
      IMPORTING
        e_share = l_share.
    CHECK l_share > 0.
    l_amt = p_total * l_share / 100.
    WRITE: / csks-kostl, l_share, l_amt.
  ENDSELECT.
`, 1],
  ['PP DOWN_MAIL', 'Downtime of yesterday', 2, '20151005', '20190516', '?job daily 0640', x => `PARAMETERS: p_werks LIKE t001w-werks DEFAULT '1010'.
DATA: l_date LIKE sy-datum, l_work LIKE sy-batch, l_min TYPE i, w_down LIKE zpp_downtime.
START-OF-SELECTION.
  l_date = sy-datum - 1.
  CALL FUNCTION 'Z_CA_WORKDAY'
    EXPORTING
      i_werks = p_werks
      i_date  = l_date
    IMPORTING
      e_work  = l_work.
  CHECK l_work = 'X'.
  SELECT * FROM zpp_downtime INTO w_down WHERE werks = p_werks AND dt = l_date.
    WRITE: / w_down-arbpl, w_down-shift, w_down-minutes, w_down-reason.
    l_min = l_min + w_down-minutes.
  ENDSELECT.
  WRITE: / 'Total minutes', l_min.
`, 1],
  ['PM METER_CHECK', 'Machines with high readings', 4, '20190221', '20190328', '?3 PM', x => `PARAMETERS: p_from LIKE sy-datum, p_max TYPE p LENGTH 9 DECIMALS 2 DEFAULT '${x.v('max')}'.
DATA: ls_m LIKE zpm_meter, l_ts LIKE zpm_meter-ts.
START-OF-SELECTION.
  CONCATENATE p_from '000000' INTO l_ts.
  SELECT * FROM zpm_meter INTO ls_m WHERE ts >= l_ts AND value > p_max.
    WRITE: / ls_m-equnr, ls_m-logger, ls_m-ts, ls_m-value.
  ENDSELECT.
`, 1, { max: ['85.00', '80.00', '90.00'] }],
  ['CA MENU', 'Start reports by short name', 1, '20140616', '20160203', '38 CO', x => `* ${x.by} one menu for all, programs are in table ZCA_PARAM
PARAMETERS: p_code LIKE zca_param-param OBLIGATORY DEFAULT 'LIST01'.
DATA: g_value LIKE zca_param-value, g_prog LIKE sy-repid.
START-OF-SELECTION.
  CALL FUNCTION 'Z_CA_GET_PARAM'
    EXPORTING
      i_prog    = 'MENU'
      i_param   = p_code
    IMPORTING
      e_value   = g_value
    EXCEPTIONS
      not_found = 1.
  IF sy-subrc <> 0.
    MESSAGE s012(zca) WITH 'Code' p_code.
    EXIT.
  ENDIF.
  g_prog = g_value.
  SUBMIT (g_prog) VIA SELECTION-SCREEN AND RETURN.
`, 0],
  ['CA DISPATCHER', 'Start interface programs', 4, '20190510', '20210903', 'job daily 2000', x => `DATA: lt_par LIKE zca_param OCCURS 0 WITH HEADER LINE, lv_prog LIKE sy-repid, lv_name LIKE trdir-name.
START-OF-SELECTION.
  SELECT * FROM zca_param INTO TABLE lt_par WHERE progname = 'INTERFACE' AND param = 'PROGRAM'.
  SORT lt_par BY seq.
  LOOP AT lt_par.
    lv_prog = lt_par-value.
    SELECT SINGLE name FROM trdir INTO lv_name WHERE name = lv_prog.
    IF sy-subrc <> 0.
      CALL FUNCTION 'Z_IF_LOG_ERROR'
        EXPORTING
          i_ifid = 'DISPATCH'
          i_text = 'Program is missing'.
      CONTINUE.
    ENDIF.
    SUBMIT (lv_prog) AND RETURN.
  ENDLOOP.
`, 0],
  ['BW TABLE_EXTRACT', 'Own tables to the BI system', 4, '20170614', '20180226', 'job weekly 0200', x => `* tables are named in ZCA_PARAM, so BI can ask for more without a change here
DATA: lt_par LIKE zca_param OCCURS 0 WITH HEADER LINE, lr_data TYPE REF TO data, lv_tab TYPE dd02l-tabname, lv_file(120) TYPE c, lv_line(1000) TYPE c.
FIELD-SYMBOLS: <lt> TYPE STANDARD TABLE, <ls> TYPE any.
START-OF-SELECTION.
  SELECT * FROM zca_param INTO TABLE lt_par WHERE progname = 'BI_EXTRACT' AND param = 'TABLE'.
  LOOP AT lt_par.
    lv_tab = lt_par-value.
    CREATE DATA lr_data TYPE STANDARD TABLE OF (lv_tab).
    ASSIGN lr_data->* TO <lt>.
    SELECT * FROM (lv_tab) INTO TABLE <lt>.
    CONCATENATE '/usr/sap/interface/bi/out/' lv_tab '.CSV' INTO lv_file.
    OPEN DATASET lv_file FOR OUTPUT IN TEXT MODE ENCODING DEFAULT.
    LOOP AT <lt> ASSIGNING <ls>.
      lv_line = <ls>.
      TRANSFER lv_line TO lv_file.
    ENDLOOP.
    CLOSE DATASET lv_file.
  ENDLOOP.
`, 0],
  ['BW DELTA_SET', 'Note the last extraction', 3, '20170615', '20170615', 'job daily 0140', x => `DATA: ls_d LIKE zbw_delta, lt_d LIKE zbw_delta OCCURS 0 WITH HEADER LINE.
START-OF-SELECTION.
  SELECT * FROM zbw_delta INTO TABLE lt_d.
  LOOP AT lt_d INTO ls_d.
    UPDATE zbw_delta SET lastdt = sy-datum lasttm = sy-uzeit WHERE oltpsource = ls_d-oltpsource.
  ENDLOOP.
  WRITE: / 'Done'.
`, 1],
  ['CA STAGE_CLEANUP', 'Delete old interface lines', 4, '20190604', '20190604', 'job weekly 0300', x => `PARAMETERS p_days TYPE i DEFAULT 60.
DATA l_date LIKE sy-datum.
START-OF-SELECTION.
  l_date = sy-datum - p_days.
  DELETE FROM zif_stage_raw WHERE erdat < l_date.
  WRITE: / 'Deleted', sy-dbcnt.
  DELETE FROM zif_errlog WHERE erdat < l_date AND cleared = 'X'.
  COMMIT WORK.
`, 0],
  ['CA MAIL_REPORTS', 'Send daily lists by mail', 4, '20160204', '20180118', 'job daily 0730', x => `TABLES: zrp_mail_list.
DATA: lt_text LIKE solisti1 OCCURS 0 WITH HEADER LINE, lt_rec LIKE somlreci1 OCCURS 0 WITH HEADER LINE, ls_doc LIKE sodocchgi1.
START-OF-SELECTION.
  SELECT * FROM zrp_mail_list WHERE active = 'X'.
    SUBMIT (zrp_mail_list-progname) EXPORTING LIST TO MEMORY AND RETURN.
    lt_rec-receiver = zrp_mail_list-email.
    lt_rec-rec_type = 'U'.
    APPEND lt_rec.
  ENDSELECT.
  ls_doc-obj_descr = 'Daily list'.
  CALL FUNCTION 'SO_NEW_DOCUMENT_SEND_API1'
    EXPORTING
      document_data  = ls_doc
      commit_work    = 'X'
    TABLES
      object_content = lt_text
      receivers      = lt_rec
    EXCEPTIONS
      OTHERS         = 1.
`, 0],
  ['CA TABLE_COPY', 'Copy a table to its backup', 1, '20150827', '20150827', '-', x => `* only for ${x.by}, before mass changes
PARAMETERS: p_from LIKE dd02l-tabname, p_to LIKE dd02l-tabname.
DATA: l_ref TYPE REF TO data.
FIELD-SYMBOLS <t> TYPE STANDARD TABLE.
START-OF-SELECTION.
  IF sy-uname <> '${x.by}'.
    EXIT.
  ENDIF.
  CREATE DATA l_ref TYPE STANDARD TABLE OF (p_from).
  ASSIGN l_ref->* TO <t>.
  SELECT * FROM (p_from) INTO TABLE <t>.
  DELETE FROM (p_to).
  INSERT (p_to) FROM TABLE <t>.
  COMMIT WORK.
`, 0],
  ['CA QUICK_LIST', 'Make a small list for a table', 4, '20161018', '20161018', '2 BC', x => `* writes a program for the table and starts it
PARAMETERS: p_tab LIKE dd02l-tabname OBLIGATORY, p_no(3) TYPE n DEFAULT '001'.
DATA: lt_src(72) TYPE c OCCURS 0 WITH HEADER LINE, l_prog LIKE sy-repid.
START-OF-SELECTION.
  CONCATENATE '${x.gen}' p_no INTO l_prog.
  CONCATENATE 'REPORT' l_prog '.' INTO lt_src SEPARATED BY space.
  APPEND lt_src.
  CONCATENATE 'TABLES' p_tab '.' INTO lt_src SEPARATED BY space.
  APPEND lt_src.
  CONCATENATE 'SELECT * FROM' p_tab '.' INTO lt_src SEPARATED BY space.
  APPEND lt_src.
  CONCATENATE 'WRITE: /' p_tab '.' INTO lt_src SEPARATED BY space.
  APPEND lt_src.
  lt_src = 'ENDSELECT.'.
  APPEND lt_src.
  INSERT REPORT l_prog FROM lt_src.
  GENERATE REPORT l_prog.
  SUBMIT (l_prog) AND RETURN.
`, 0],
  ['CA OPEN_JOBS', 'Jobs with errors, new version', 4, '20180316', '20180316', '-', x => `TABLES tbtco.
SELECT-OPTIONS s_dat FOR tbtco-sdlstrtdt.
START-OF-SELECTION.
  SELECT * FROM tbtco WHERE status = 'A' AND sdlstrtdt IN s_dat.
    WRITE: / tbtco-jobname, tbtco-sdlstrtdt, tbtco-sdluname.
  ENDSELECT.
`, 1],
  ['CA TRANSPORT_LIST', 'Requests not released', 4, '20171129', '20171129', '1 BC', x => `TABLES: e070, e07t.
START-OF-SELECTION.
  SELECT * FROM e070 WHERE trstatus = 'D' AND trfunction = 'K'.
    CLEAR e07t.
    SELECT SINGLE * FROM e07t WHERE trkorr = e070-trkorr AND langu = 'E'.
    WRITE: / e070-trkorr, e070-as4user, e070-as4date, e07t-as4text.
  ENDSELECT.
`, 1],
];
// Small programs nobody cleaned up. Name parts instead of an area: they follow no convention.
export const TESTS = [
  ['ZTEST01', 'test', 4, '20140408', "REPORT ztest01.\nWRITE: / 'Hello'.\n"], ['ZTEST_BAPI_PO', 'test bapi po', 0, '20150304', "REPORT ztest_bapi_po.\nDATA: l_po LIKE ekko-ebeln, i_ret LIKE bapiret2 OCCURS 0.\nPARAMETERS p_ebeln LIKE ekko-ebeln.\nCALL FUNCTION 'BAPI_PO_GETDETAIL'\n  EXPORTING\n    purchaseorder = p_ebeln\n  TABLES\n    return        = i_ret.\nWRITE: / 'done', sy-subrc.\n", 0],
  ['ZTEST_SMARTFORM', 'smartform test', 3, '20170616', "REPORT ztest_smartform.\nDATA fm TYPE rs38l_fnam.\nCALL FUNCTION 'SSF_FUNCTION_MODULE_NAME'\n  EXPORTING\n    formname = 'ZSD_TAX_INVOICE'\n  IMPORTING\n    fm_name  = fm.\nWRITE: / fm.\n", 0],
  ['ZABC', 'abc', 4, '20160811', "REPORT zabc.\nDATA: n TYPE i.\nSELECT COUNT( * ) FROM mara INTO n.\nWRITE: / 'materials', n.\n"], ['ZDEL_ME', 'delete me', 1, '20151006', "REPORT zdel_me.\n* baghu nantar\nTABLES: usr02.\nSELECT * FROM usr02 WHERE uflag <> 0.\n  WRITE: / usr02-bname, usr02-trdat.\nENDSELECT.\n"],
  ['ZTEST_DATE', 'date calculation', 2, '20140719', "REPORT ztest_date.\nDATA: d LIKE sy-datum, n TYPE i.\nd = sy-datum.\nd+6(2) = '01'.\nd = d - 1.\nn = sy-datum - d.\nWRITE: / d, n.\n"], ['ZKW_TEST', 'Test Kalkulation', 5, '20140603', "REPORT ZKW_TEST.\n* Nur Test, kann geloescht werden\nTABLES: MBEW.\nPARAMETERS: P_MATNR LIKE MBEW-MATNR.\nSELECT * FROM MBEW WHERE MATNR = P_MATNR.\n  WRITE: / MBEW-BWKEY, MBEW-VERPR, MBEW-STPRS.\nENDSELECT.\n"],
  ['ZTEST_UPLOAD', 'upload test', 4, '20140325', "REPORT ztest_upload.\nDATA: BEGIN OF t OCCURS 0, line(200) TYPE c, END OF t.\nCALL FUNCTION 'GUI_UPLOAD'\n  EXPORTING\n    filename = 'C:\\TEST.TXT'\n  TABLES\n    data_tab = t.\nLOOP AT t.\n  WRITE: / t-line.\nENDLOOP.\n", 0],
  ['ZTEST_JSON', 'json for einvoice', 3, '20201015', "REPORT ztest_json.\nDATA: l_json TYPE string, l_v LIKE vbrk-vbeln.\nPARAMETERS p_vbeln LIKE vbrk-vbeln.\nSELECT SINGLE vbeln FROM vbrk INTO l_v WHERE vbeln = p_vbeln.\nCONCATENATE '{\"DocNo\":\"' l_v '\"}' INTO l_json.\nWRITE: / l_json.\n"], ['ZTEST_LOCK', 'enqueue test', 4, '20161103', "REPORT ztest_lock.\nCALL FUNCTION 'ENQUEUE_EMEKKOE'\n  EXPORTING\n    ebeln        = '4500000001'\n  EXCEPTIONS\n    foreign_lock = 1.\nWRITE: / sy-subrc.\n", 0],
  ['ZTEST_CLASS', 'class test', 6, '20210519', "REPORT ztest_class.\nCLASS lcl_a DEFINITION.\n  PUBLIC SECTION.\n    METHODS run.\nENDCLASS.\nCLASS lcl_a IMPLEMENTATION.\n  METHOD run.\n    WRITE: / 'ok'.\n  ENDMETHOD.\nENDCLASS.\nDATA o TYPE REF TO lcl_a.\nSTART-OF-SELECTION.\n  CREATE OBJECT o.\n  o->run( ).\n", 0], ['ZTEMP_STOCK', 'temp stock check', 2, '20171230', "REPORT ztemp_stock.\n* 31 dec stock check, nantar delete kara\nTABLES mard.\nSELECT * FROM mard WHERE labst < 0.\n  WRITE: / mard-matnr, mard-werks, mard-labst.\nENDSELECT.\n"],
  ['ZPRICE_TEMP', 'price compare temp', 3, '20180611', "REPORT zprice_temp.\nDATA: ls LIKE ymm_price.\nSELECT * FROM ymm_price INTO ls.\n  WRITE: / ls-matnr, ls-lifnr, ls-price, ls-rem.\nENDSELECT.\n"], ['ZTEST_TAB_FILL', 'fill test table', 4, '20140826', "REPORT ztest_tab_fill.\nDATA ls LIKE ztest_tab.\nDO 10 TIMES.\n  ls-f1 = sy-index.\n  ls-f2 = 'TEST'.\n  MODIFY ztest_tab FROM ls.\nENDDO.\n"],
];
// Global classes: name part, title, author, created, changed, used by, text of the class body
export const CLASSES = [
  ['CA APPL_LOG', 'APPL_LOG', 'Application log', 6, '20210308', '20210903', 'SD EINV_RETRY', ['constructor IMPORTING iv_object TYPE balobj_d', 'add IMPORTING iv_text TYPE clike iv_key TYPE clike', 'save'], { constructor: "    mv_object = iv_object.\n", add: "    DATA ls TYPE zif_errlog.\n    ls-ifid = mv_object.\n    ls-msgtx = iv_text.\n    APPEND ls TO mt_log.\n", save: "    DATA: ls_log TYPE bal_s_log, lv_handle TYPE balloghndl, lt_handle TYPE bal_t_logh, ls TYPE zif_errlog.\n    CHECK mt_log IS NOT INITIAL.\n    ls_log-object = 'ZIF'.\n    ls_log-subobject = mv_object.\n    ls_log-aldate_del = sy-datum + 90.\n    CALL FUNCTION 'BAL_LOG_CREATE'\n      EXPORTING i_s_log = ls_log\n      IMPORTING e_log_handle = lv_handle.\n    LOOP AT mt_log INTO ls.\n      CALL FUNCTION 'BAL_LOG_MSG_ADD_FREE_TEXT'\n        EXPORTING i_log_handle = lv_handle i_msgty = 'W' i_text = ls-msgtx.\n    ENDLOOP.\n    APPEND lv_handle TO lt_handle.\n    CALL FUNCTION 'BAL_DB_SAVE'\n      EXPORTING i_t_log_handle = lt_handle.\n    INSERT zif_errlog FROM TABLE mt_log.\n    CLEAR mt_log.\n" }, 'mv_object TYPE balobj_d, mt_log TYPE STANDARD TABLE OF zif_errlog'],
  ['SD DISCOUNT_CALC', 'DISCOUNT', 'Dealer discount, new version', 6, '20211116', '20211116', null, ['get IMPORTING iv_kunnr TYPE kunnr iv_matkl TYPE matkl RETURNING VALUE(rv_pct) TYPE zsd_disc_matrix-discpct'], { get: "* new version, not finished\n    SELECT SINGLE m~discpct FROM zsd_disc_matrix AS m INNER JOIN zsd_dealer AS d ON d~class = m~class\n      INTO rv_pct WHERE d~kunnr = iv_kunnr AND m~matkl = iv_matkl.\n" }],
  ['IF JSON', 'JSON', 'JSON for the portals', 6, '20210601', '20220517', null, ['add IMPORTING iv_name TYPE string iv_value TYPE string', 'result RETURNING VALUE(rv_json) TYPE string'], { add: "    IF mv_json IS NOT INITIAL.\n      CONCATENATE mv_json ',' INTO mv_json.\n    ENDIF.\n    CONCATENATE mv_json '\"' iv_name '\":\"' iv_value '\"' INTO mv_json.\n", result: "    CONCATENATE '{' mv_json '}' INTO rv_json.\n" }, 'mv_json TYPE string'],
  ['CA ALV', 'ALV_HELPER', 'Helper for ALV lists', 3, '20190522', '20190522', null, ['show CHANGING ct_data TYPE STANDARD TABLE'], { show: "    DATA lo_alv TYPE REF TO cl_salv_table.\n    TRY.\n        cl_salv_table=>factory( IMPORTING r_salv_table = lo_alv CHANGING t_table = ct_data ).\n        lo_alv->display( ).\n      CATCH cx_salv_msg.\n        MESSAGE s001(00) WITH 'No list'.\n    ENDTRY.\n" }],
];
export const classText = (name, methods, bodies, attrs) => { const n = name.toLowerCase(), m = s => s.split(' ')[0]; return `CLASS ${n} DEFINITION PUBLIC CREATE PUBLIC.\n  PUBLIC SECTION.\n${methods.map(x => `    METHODS ${x}.`).join('\n')}\n  PRIVATE SECTION.\n${attrs ? `    DATA: ${attrs}.\n` : ''}ENDCLASS.\n\nCLASS ${n} IMPLEMENTATION.\n${methods.map(x => `  METHOD ${m(x)}.\n${bodies[m(x)]}  ENDMETHOD.\n`).join('')}ENDCLASS.\n`; };
