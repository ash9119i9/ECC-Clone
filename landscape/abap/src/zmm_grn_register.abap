*&---------------------------------------------------------------------*
*& Report  ZMM_GRN_REGISTER
*& Goods receipt register (audit format, do not change columns)
*& VDESHMUKH 12.05.2014
*&---------------------------------------------------------------------*
REPORT zmm_grn_register NO STANDARD PAGE HEADING LINE-SIZE 180.
TABLES: mkpf, mseg, lfa1.
DATA: BEGIN OF i_mkpf OCCURS 0,
        mblnr LIKE mkpf-mblnr, mjahr LIKE mkpf-mjahr, budat LIKE mkpf-budat, xblnr LIKE mkpf-xblnr, usnam LIKE mkpf-usnam,
      END OF i_mkpf.
DATA: i_mseg LIKE mseg OCCURS 0 WITH HEADER LINE.
DATA: l_qty LIKE mseg-menge, l_val LIKE mseg-dmbtr, t_val TYPE p LENGTH 9 DECIMALS 2.
SELECT-OPTIONS: s_budat FOR mkpf-budat OBLIGATORY, s_werks FOR mseg-werks, s_usnam FOR mkpf-usnam.
START-OF-SELECTION.
  SELECT mblnr mjahr budat xblnr usnam FROM mkpf INTO TABLE i_mkpf WHERE budat IN s_budat AND usnam IN s_usnam.
  IF sy-subrc <> 0.
    MESSAGE s002(zca).
    EXIT.
  ENDIF.
  SELECT * FROM mseg INTO TABLE i_mseg FOR ALL ENTRIES IN i_mkpf
    WHERE mblnr = i_mkpf-mblnr AND mjahr = i_mkpf-mjahr AND werks IN s_werks AND bwart IN ('101','102','122').
  SORT i_mkpf BY budat mblnr.
  SORT i_mseg BY mblnr mjahr zeile.
  WRITE: /1 'GRN', 12 'Item', 17 'Date', 28 'Delivery note', 45 'PO', 56 'Vendor', 87 'Material', 106 'Mvt', 110 'Quantity', 135 'Value INR'.
  ULINE (170).
  LOOP AT i_mkpf.
    LOOP AT i_mseg WHERE mblnr = i_mkpf-mblnr AND mjahr = i_mkpf-mjahr.
      l_qty = i_mseg-menge.
      l_val = i_mseg-dmbtr.
      IF i_mseg-shkzg = 'H'.
        l_qty = - l_qty.
        l_val = - l_val.
      ENDIF.
      CLEAR lfa1.
      SELECT SINGLE * FROM lfa1 WHERE lifnr = i_mseg-lifnr.
      WRITE: /1 i_mkpf-mblnr, 12 i_mseg-zeile, 17 i_mkpf-budat, 28 i_mkpf-xblnr, 45 i_mseg-ebeln, 56 lfa1-name1(30), 87 i_mseg-matnr, 106 i_mseg-bwart, 110 l_qty, 130 l_val.
      t_val = t_val + l_val.
    ENDLOOP.
  ENDLOOP.
  ULINE (170).
  WRITE: /1 'Total', 128 t_val.
