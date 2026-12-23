*&---------------------------------------------------------------------*
*& Report  ZFI_INPUT_GST
*& Input GST register, to be matched with GSTR-2B
*& NJOSHI 28.07.2017
*&---------------------------------------------------------------------*
REPORT zfi_input_gst NO STANDARD PAGE HEADING LINE-SIZE 170.
TABLES: bkpf.
PARAMETERS p_bukrs TYPE bkpf-bukrs DEFAULT '1000'.
SELECT-OPTIONS s_budat FOR bkpf-budat OBLIGATORY.
TYPES: BEGIN OF ty_bkpf, bukrs TYPE bkpf-bukrs, belnr TYPE bkpf-belnr, gjahr TYPE bkpf-gjahr, budat TYPE bkpf-budat, xblnr TYPE bkpf-xblnr, stblg TYPE bkpf-stblg, END OF ty_bkpf.
TYPES: BEGIN OF ty_bseg, belnr TYPE bseg-belnr, gjahr TYPE bseg-gjahr, buzei TYPE bseg-buzei, lifnr TYPE bseg-lifnr, END OF ty_bseg.
TYPES: BEGIN OF ty_out, belnr TYPE bkpf-belnr, gjahr TYPE bkpf-gjahr, base TYPE bset-hwbas, cgst TYPE bset-hwste, sgst TYPE bset-hwste, igst TYPE bset-hwste, END OF ty_out.
DATA: lt_bkpf TYPE TABLE OF ty_bkpf, ls_bkpf TYPE ty_bkpf, lt_bseg TYPE TABLE OF ty_bseg, ls_bseg TYPE ty_bseg, lt_bset TYPE TABLE OF bset, ls_bset TYPE bset, ls_out TYPE ty_out, ls_tot TYPE ty_out,
      l_name TYPE lfa1-name1, l_gstin TYPE lfa1-stcd3, l_amt TYPE bset-hwste.
START-OF-SELECTION.
  SELECT bukrs belnr gjahr budat xblnr stblg FROM bkpf INTO TABLE lt_bkpf WHERE bukrs = p_bukrs AND budat IN s_budat AND blart IN ('RE','KR','KG').
  IF sy-subrc <> 0.
    WRITE / 'No invoices'.
    RETURN.
  ENDIF.
  SELECT * FROM bset INTO TABLE lt_bset FOR ALL ENTRIES IN lt_bkpf WHERE bukrs = lt_bkpf-bukrs AND belnr = lt_bkpf-belnr AND gjahr = lt_bkpf-gjahr.
  SELECT belnr gjahr buzei lifnr FROM bseg INTO TABLE lt_bseg FOR ALL ENTRIES IN lt_bkpf WHERE bukrs = lt_bkpf-bukrs AND belnr = lt_bkpf-belnr AND gjahr = lt_bkpf-gjahr AND koart = 'K'.
  SORT lt_bkpf BY budat belnr.
  WRITE: /1 'Document', 12 'Date', 23 'Bill', 40 'GSTIN', 57 'Vendor', 85 'Taxable', 103 'CGST', 121 'SGST', 139 'IGST'.
  ULINE (160).
  LOOP AT lt_bkpf INTO ls_bkpf.
    CLEAR ls_out.
    LOOP AT lt_bset INTO ls_bset WHERE belnr = ls_bkpf-belnr AND gjahr = ls_bkpf-gjahr.
      l_amt = ls_bset-hwste.
      IF ls_bset-shkzg = 'H'.
        l_amt = - l_amt.
      ENDIF.
      CASE ls_bset-ktosl.
        WHEN 'JIC'.
          ls_out-cgst = ls_out-cgst + l_amt.
          ls_out-base = ls_out-base + ls_bset-hwbas.
        WHEN 'JIS'.
          ls_out-sgst = ls_out-sgst + l_amt.
        WHEN 'JII'.
          ls_out-igst = ls_out-igst + l_amt.
          ls_out-base = ls_out-base + ls_bset-hwbas.
      ENDCASE.
    ENDLOOP.
    CHECK sy-subrc = 0.
    READ TABLE lt_bseg INTO ls_bseg WITH KEY belnr = ls_bkpf-belnr gjahr = ls_bkpf-gjahr.
    CLEAR: l_name, l_gstin.
    SELECT SINGLE name1 stcd3 FROM lfa1 INTO (l_name, l_gstin) WHERE lifnr = ls_bseg-lifnr.
    WRITE: /1 ls_bkpf-belnr, 12 ls_bkpf-budat, 23 ls_bkpf-xblnr, 40 l_gstin(16), 57 l_name(22), 80(17) ls_out-base, 98(17) ls_out-cgst, 116(17) ls_out-sgst, 134(17) ls_out-igst.
    ls_tot-base = ls_tot-base + ls_out-base.
    ls_tot-cgst = ls_tot-cgst + ls_out-cgst.
    ls_tot-sgst = ls_tot-sgst + ls_out-sgst.
    ls_tot-igst = ls_tot-igst + ls_out-igst.
  ENDLOOP.
  ULINE (160).
  WRITE: /1 'Total', 80(17) ls_tot-base, 98(17) ls_tot-cgst, 116(17) ls_tot-sgst, 134(17) ls_tot-igst.
