*&---------------------------------------------------------------------*
*& Report  ZFI_TDS_CERT
*& TDS deducted per vendor for the certificates (Form 16A working)
*& RAMESHK 11.04.2014
*& 20.04.2016  RAMESHK  section from item text
*&---------------------------------------------------------------------*
REPORT zfi_tds_cert NO STANDARD PAGE HEADING LINE-SIZE 132.
TABLES: bsis, lfa1.
PARAMETERS: p_bukrs LIKE bsis-bukrs DEFAULT '1000' OBLIGATORY, p_gjahr LIKE bsis-gjahr OBLIGATORY.
RANGES: r_hkont FOR bsis-hkont.
DATA: BEGIN OF gt_tds OCCURS 0,
        gjahr LIKE bsis-gjahr, belnr LIKE bsis-belnr, buzei LIKE bsis-buzei, budat LIKE bsis-budat, monat LIKE bsis-monat,
        shkzg LIKE bsis-shkzg, dmbtr LIKE bsis-dmbtr, zuonr LIKE bsis-zuonr, sgtxt LIKE bsis-sgtxt,
      END OF gt_tds.
DATA: BEGIN OF gt_vend OCCURS 0,
        gjahr LIKE bseg-gjahr, belnr LIKE bseg-belnr, buzei LIKE bseg-buzei, lifnr LIKE bseg-lifnr, dmbtr LIKE bseg-dmbtr,
      END OF gt_vend.
DATA: BEGIN OF gt_sum OCCURS 0,
        lifnr LIKE lfa1-lifnr, quart(2) TYPE c, base TYPE p LENGTH 9 DECIMALS 2, tds TYPE p LENGTH 9 DECIMALS 2,
      END OF gt_sum.
DATA: g_tds TYPE p LENGTH 9 DECIMALS 2, g_mon TYPE i.

INITIALIZATION.
  r_hkont-sign = 'I'.
  r_hkont-option = 'EQ'.
  r_hkont-low = '0000175000'.
  APPEND r_hkont.

START-OF-SELECTION.
  SELECT gjahr belnr buzei budat monat shkzg dmbtr zuonr sgtxt FROM bsis INTO TABLE gt_tds
    WHERE bukrs = p_bukrs AND hkont IN r_hkont AND gjahr = p_gjahr.
  SELECT gjahr belnr buzei budat monat shkzg dmbtr zuonr sgtxt FROM bsas APPENDING TABLE gt_tds
    WHERE bukrs = p_bukrs AND hkont IN r_hkont AND gjahr = p_gjahr.
  DELETE gt_tds WHERE shkzg = 'S'.
  IF gt_tds[] IS INITIAL.
    WRITE: / 'No TDS postings in year', p_gjahr.
    STOP.
  ENDIF.
  SELECT gjahr belnr buzei lifnr dmbtr FROM bseg INTO TABLE gt_vend FOR ALL ENTRIES IN gt_tds
    WHERE bukrs = p_bukrs AND belnr = gt_tds-belnr AND gjahr = gt_tds-gjahr AND koart = 'K'.
  SORT gt_vend BY gjahr belnr buzei.
  LOOP AT gt_tds.
    READ TABLE gt_vend WITH KEY gjahr = gt_tds-gjahr belnr = gt_tds-belnr.
    CHECK sy-subrc = 0.
    CLEAR gt_sum.
    gt_sum-lifnr = gt_vend-lifnr.
    g_mon = gt_tds-monat.
    IF g_mon <= 3.
      gt_sum-quart = 'Q1'.
    ELSEIF g_mon <= 6.
      gt_sum-quart = 'Q2'.
    ELSEIF g_mon <= 9.
      gt_sum-quart = 'Q3'.
    ELSE.
      gt_sum-quart = 'Q4'.
    ENDIF.
    gt_sum-base = gt_vend-dmbtr.
    gt_sum-tds = gt_tds-dmbtr.
    COLLECT gt_sum.
  ENDLOOP.
  SORT gt_sum BY lifnr quart.
  WRITE: /1 'TDS certificate working', p_bukrs, 'fiscal year', p_gjahr.
  ULINE (110).
  LOOP AT gt_sum.
    AT NEW lifnr.
      CLEAR: lfa1, g_tds.
      SELECT SINGLE * FROM lfa1 WHERE lifnr = gt_sum-lifnr.
      WRITE: /1 gt_sum-lifnr, lfa1-name1, lfa1-ort01, lfa1-stcd3.
    ENDAT.
    WRITE: /5 gt_sum-quart, 12 gt_sum-base, 40 gt_sum-tds.
    g_tds = g_tds + gt_sum-tds.
    AT END OF lifnr.
      WRITE: /5 'Total', 40 g_tds.
      SKIP.
    ENDAT.
  ENDLOOP.
