*&---------------------------------------------------------------------*
*& Report  ZMM_WMS_RETRY
*& Posts warehouse IDocs again that failed, for example when the
*& material was locked. EXTMANOJ 05.07.2019
*&---------------------------------------------------------------------*
REPORT zmm_wms_retry LINE-SIZE 120.
TABLES: edidc.
PARAMETERS: p_days TYPE i DEFAULT 2, p_mestyp LIKE edidc-mestyp DEFAULT 'WMMBXY'.
RANGES: r_docnum FOR edidc-docnum.
DATA: gt_edidc LIKE edidc OCCURS 0 WITH HEADER LINE, gt_edids LIKE edids OCCURS 0 WITH HEADER LINE, g_from LIKE sy-datum.
START-OF-SELECTION.
  g_from = sy-datum - p_days.
  SELECT * FROM edidc INTO TABLE gt_edidc WHERE status = '51' AND direct = '2' AND mestyp = p_mestyp AND credat >= g_from.
  LOOP AT gt_edidc.
    REFRESH gt_edids.
    SELECT * FROM edids INTO TABLE gt_edids WHERE docnum = gt_edidc-docnum AND status = '51'.
    SORT gt_edids BY logdat DESCENDING logtim DESCENDING.
    READ TABLE gt_edids INDEX 1.
*   only lock errors, the others need a person
    CHECK gt_edids-stamid = 'M3' AND ( gt_edids-stamno = '022' OR gt_edids-stamno = '023' ).
    r_docnum-sign = 'I'.
    r_docnum-option = 'EQ'.
    r_docnum-low = gt_edidc-docnum.
    APPEND r_docnum.
    WRITE: / gt_edidc-docnum, gt_edidc-credat, gt_edids-statxt.
  ENDLOOP.
  IF NOT r_docnum[] IS INITIAL.
    SUBMIT rbdmani2 WITH so_docnu IN r_docnum WITH p_output = space AND RETURN.
  ENDIF.
