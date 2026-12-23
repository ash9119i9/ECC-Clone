FUNCTION z_fi_payfile_neft.
*"----------------------------------------------------------------------
*"*"Local Interface:
*"  IMPORTING
*"     REFERENCE(IS_REGUH) TYPE REGUH
*"  EXPORTING
*"     REFERENCE(EV_LINE) TYPE C
*"----------------------------------------------------------------------
* NEFT / RTGS format, pipe separated
  DATA: l_amt(16) TYPE c, l_abs TYPE p LENGTH 8 DECIMALS 2, l_type(4) TYPE c.
  l_abs = abs( is_reguh-rwbtr ).
  l_type = 'NEFT'.
  IF l_abs >= 200000.
    l_type = 'RTGS'.
  ENDIF.
  l_amt = l_abs.
  CONDENSE l_amt NO-GAPS.
  CONCATENATE l_type is_reguh-vblnr is_reguh-zaldt l_amt is_reguh-zbnkl is_reguh-zbnkn is_reguh-znme1 INTO ev_line SEPARATED BY '|'.
ENDFUNCTION.
