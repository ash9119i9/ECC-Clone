*&---------------------------------------------------------------------*
*& Report ZMM_STOCK_VALUE
*& Stock valuation as on date by plant
*& VDESHMUKH 03.03.2014
*&---------------------------------------------------------------------*
REPORT zmm_stock_value NO STANDARD PAGE HEADING LINE-SIZE 150.
TABLES: mbew, mard, makt, t001w.
DATA: itab LIKE mbew OCCURS 0 WITH HEADER LINE.
DATA: w_labst LIKE mard-labst, w_diff LIKE mard-labst, w_tot TYPE p LENGTH 9 DECIMALS 2, w_grand TYPE p LENGTH 9 DECIMALS 2, w_n TYPE i.
SELECT-OPTIONS: s_werks FOR mard-werks, s_bklas FOR mbew-bklas.
PARAMETERS: p_zero AS CHECKBOX.

START-OF-SELECTION.
  SELECT * FROM mbew INTO TABLE itab WHERE bwkey IN s_werks AND bklas IN s_bklas.
  SORT itab BY bwkey bklas matnr.
  LOOP AT itab.
    IF itab-lbkum = 0 AND p_zero = space.
      CONTINUE.
    ENDIF.
    AT NEW bwkey.
      CLEAR w_tot.
    ENDAT.
    CLEAR makt.
    SELECT SINGLE * FROM makt WHERE matnr = itab-matnr AND spras = 'E'.
    SELECT SUM( labst ) FROM mard INTO w_labst WHERE matnr = itab-matnr AND werks = itab-bwkey.
    w_diff = itab-lbkum - w_labst.
    w_tot = w_tot + itab-salk3.
    w_grand = w_grand + itab-salk3.
    w_n = w_n + 1.
    WRITE: /1 itab-bwkey, 6 itab-bklas, 11 itab-matnr, 30 makt-maktx(30), 61 itab-lbkum, 82 itab-salk3.
    IF w_diff <> 0.
      WRITE: 105 'Diff to storage locations', w_diff.
    ENDIF.
    AT END OF bwkey.
      SELECT SINGLE * FROM t001w WHERE werks = itab-bwkey.
      ULINE (110).
      WRITE: /11 t001w-name1, 82 w_tot.
      SKIP.
    ENDAT.
  ENDLOOP.
  WRITE: /1 'Materials', w_n, 82 w_grand.
