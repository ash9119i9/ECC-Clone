*&---------------------------------------------------------------------*
*& Report  ZMM_STOCK_FILE
*& Stock balance file for the warehouse system. Layout agreed with the
*& vendor of the warehouse system, see mail of 14.06.2019.
*& EXTMANOJ 20.06.2019
*&---------------------------------------------------------------------*
REPORT zmm_stock_file.
TABLES: mard.
TYPES: BEGIN OF ty_line,
         werks TYPE mard-werks,
         lgort TYPE mard-lgort,
         matnr TYPE mard-matnr,
         sign(1) TYPE c,
         labst(13) TYPE n,
         meins TYPE mara-meins,
         maktx TYPE makt-maktx,
       END OF ty_line.
TYPES: BEGIN OF ty_mard, matnr TYPE mard-matnr, werks TYPE mard-werks, lgort TYPE mard-lgort, labst TYPE mard-labst, END OF ty_mard.
DATA: gt_mard TYPE TABLE OF ty_mard, gs_mard TYPE ty_mard, gs_line TYPE ty_line, g_text(90) TYPE c, g_count TYPE i, g_qty TYPE p LENGTH 9 DECIMALS 0.
SELECT-OPTIONS: s_werks FOR mard-werks.
PARAMETERS: p_file(120) TYPE c DEFAULT '/usr/sap/interface/wms/out/STOCK.TXT' LOWER CASE.
START-OF-SELECTION.
  SELECT matnr werks lgort labst FROM mard INTO TABLE gt_mard WHERE werks IN s_werks.
  SORT gt_mard BY werks lgort matnr.
  OPEN DATASET p_file FOR OUTPUT IN TEXT MODE ENCODING DEFAULT.
  IF sy-subrc <> 0.
    MESSAGE e001(zca) WITH p_file.
  ENDIF.
  LOOP AT gt_mard INTO gs_mard.
    CLEAR gs_line.
    gs_line-werks = gs_mard-werks.
    gs_line-lgort = gs_mard-lgort.
    gs_line-matnr = gs_mard-matnr.
    gs_line-sign = '+'.
    IF gs_mard-labst < 0.
      gs_line-sign = '-'.
    ENDIF.
    g_qty = abs( gs_mard-labst ) * 1000.
    gs_line-labst = g_qty.
    SELECT SINGLE meins FROM mara INTO gs_line-meins WHERE matnr = gs_mard-matnr.
    SELECT SINGLE maktx FROM makt INTO gs_line-maktx WHERE matnr = gs_mard-matnr AND spras = 'E'.
    g_text = gs_line.
    TRANSFER g_text TO p_file.
    g_count = g_count + 1.
  ENDLOOP.
  CLOSE DATASET p_file.
  WRITE: / 'Records written', g_count.
