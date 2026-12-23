*&---------------------------------------------------------------------*
*& Report ZMM_STOCK_AGEING
*& Materials without goods issue since n days
*& VDESHMUKH 21.11.2015
*&---------------------------------------------------------------------*
REPORT zmm_stock_ageing NO STANDARD PAGE HEADING LINE-SIZE 132.
TABLES: mbew.
PARAMETERS: p_werks LIKE mbew-bwkey OBLIGATORY, p_days TYPE i DEFAULT 180.
DATA: BEGIN OF gt_stock OCCURS 0,
        matnr LIKE mbew-matnr,
        lbkum LIKE mbew-lbkum,
        salk3 LIKE mbew-salk3,
      END OF gt_stock.
DATA: BEGIN OF gt_mseg OCCURS 0,
        mblnr LIKE mseg-mblnr,
        mjahr LIKE mseg-mjahr,
        zeile LIKE mseg-zeile,
        matnr LIKE mseg-matnr,
        bwart LIKE mseg-bwart,
      END OF gt_mseg.
DATA: BEGIN OF gt_mkpf OCCURS 0,
        mblnr LIKE mkpf-mblnr,
        mjahr LIKE mkpf-mjahr,
        budat LIKE mkpf-budat,
      END OF gt_mkpf.
DATA: g_last LIKE sy-datum, g_days TYPE i, g_sum TYPE p LENGTH 9 DECIMALS 2.

START-OF-SELECTION.
  SELECT matnr lbkum salk3 FROM mbew INTO TABLE gt_stock WHERE bwkey = p_werks AND lbkum > 0.
  CHECK sy-subrc = 0.
  SELECT mblnr mjahr zeile matnr bwart FROM mseg INTO TABLE gt_mseg
    FOR ALL ENTRIES IN gt_stock
    WHERE matnr = gt_stock-matnr AND werks = p_werks AND shkzg = 'H'.
  IF NOT gt_mseg[] IS INITIAL.
    SELECT mblnr mjahr budat FROM mkpf INTO TABLE gt_mkpf FOR ALL ENTRIES IN gt_mseg
      WHERE mblnr = gt_mseg-mblnr AND mjahr = gt_mseg-mjahr.
  ENDIF.
  SORT gt_mkpf BY mblnr mjahr.
  SORT gt_mseg BY matnr.
  SORT gt_stock BY salk3 DESCENDING matnr.
  WRITE: /1 'Slow moving stock, plant', p_werks, 'days', p_days.
  ULINE (100).
  LOOP AT gt_stock.
    CLEAR g_last.
    LOOP AT gt_mseg WHERE matnr = gt_stock-matnr.
      READ TABLE gt_mkpf WITH KEY mblnr = gt_mseg-mblnr mjahr = gt_mseg-mjahr BINARY SEARCH.
      IF sy-subrc = 0 AND gt_mkpf-budat > g_last.
        g_last = gt_mkpf-budat.
      ENDIF.
    ENDLOOP.
    IF g_last IS INITIAL.
      WRITE: /1 gt_stock-matnr, 20 gt_stock-lbkum, 42 gt_stock-salk3, 66 'no issue'.
      g_sum = g_sum + gt_stock-salk3.
      CONTINUE.
    ENDIF.
    g_days = sy-datum - g_last.
    CHECK g_days > p_days.
    WRITE: /1 gt_stock-matnr, 20 gt_stock-lbkum, 42 gt_stock-salk3, 66 g_last, 78 g_days.
    g_sum = g_sum + gt_stock-salk3.
  ENDLOOP.
  ULINE (100).
  WRITE: /1 'Value', 42 g_sum.
