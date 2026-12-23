*&---------------------------------------------------------------------*
*& Report  ZFI_PERIOD_CHECKS
*& Runs the closing checks one after another. The list of checks is
*& kept in STVARV so that finance can change it without a transport.
*& EXTMANOJ 03.03.2018
*&---------------------------------------------------------------------*
REPORT zfi_period_checks NO STANDARD PAGE HEADING LINE-SIZE 170.
PARAMETERS: p_bukrs TYPE t001-bukrs DEFAULT '1000', p_var TYPE tvarvc-name DEFAULT 'ZFI_PERIOD_CHECKS'.
DATA: lt_var TYPE STANDARD TABLE OF tvarvc, ls_var TYPE tvarvc, lv_prog TYPE trdir-name, lv_name TYPE trdir-name.
START-OF-SELECTION.
  SELECT * FROM tvarvc INTO TABLE lt_var WHERE name = p_var AND type = 'S'.
  SORT lt_var BY numb.
  LOOP AT lt_var INTO ls_var.
    lv_prog = ls_var-low.
    SELECT SINGLE name FROM trdir INTO lv_name WHERE name = lv_prog.
    IF sy-subrc <> 0.
      WRITE: / 'Check not installed:', lv_prog.
      CONTINUE.
    ENDIF.
    WRITE: / '***', lv_prog.
    SUBMIT (lv_prog) WITH p_bukrs = p_bukrs AND RETURN.
  ENDLOOP.
