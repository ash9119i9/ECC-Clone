*&---------------------------------------------------------------------*
*& Report  ZMM_STOCK_ADJUST
*& Correction of storage location stock when it differs from the
*& valuated stock (after the outage of 03.08.2014)
*& VDESHMUKH 04.08.2014
*&---------------------------------------------------------------------*
REPORT zmm_stock_adjust.
TABLES: mard, mbew.
PARAMETERS: p_matnr LIKE mard-matnr OBLIGATORY, p_werks LIKE mard-werks OBLIGATORY, p_lgort LIKE mard-lgort DEFAULT '0001', p_upd AS CHECKBOX.
DATA: l_sum LIKE mard-labst, l_diff LIKE mard-labst.
START-OF-SELECTION.
  IF sy-uname <> 'VDESHMUKH' AND sy-uname <> 'SAPADMIN'.
    MESSAGE e001(00) WITH 'Not allowed'.
  ENDIF.
  SELECT SINGLE * FROM mbew WHERE matnr = p_matnr AND bwkey = p_werks AND bwtar = space.
  SELECT SUM( labst ) FROM mard INTO l_sum WHERE matnr = p_matnr AND werks = p_werks.
  l_diff = mbew-lbkum - l_sum.
  WRITE: / p_matnr, p_werks, 'valuated', mbew-lbkum, 'storage', l_sum, 'difference', l_diff.
  CHECK p_upd = 'X' AND l_diff <> 0.
  UPDATE mard SET labst = labst + l_diff WHERE matnr = p_matnr AND werks = p_werks AND lgort = p_lgort.
  IF sy-subrc = 0.
    COMMIT WORK.
    WRITE / 'updated'.
  ELSE.
    ROLLBACK WORK.
  ENDIF.
