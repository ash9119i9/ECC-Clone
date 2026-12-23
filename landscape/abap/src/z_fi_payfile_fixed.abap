FUNCTION z_fi_payfile_fixed.
*"----------------------------------------------------------------------
*"*"Local Interface:
*"  IMPORTING
*"     REFERENCE(IS_REGUH) TYPE REGUH
*"  EXPORTING
*"     REFERENCE(EV_LINE) TYPE C
*"----------------------------------------------------------------------
* Old fixed length format of the second bank
  DATA: BEGIN OF ls_rec,
          vblnr LIKE reguh-vblnr,
          zaldt LIKE reguh-zaldt,
          paise(15) TYPE n,
          zbnkl LIKE reguh-zbnkl,
          zbnkn LIKE reguh-zbnkn,
          znme1 LIKE reguh-znme1,
        END OF ls_rec.
  DATA: l_paise TYPE p LENGTH 9 DECIMALS 0.
  MOVE-CORRESPONDING is_reguh TO ls_rec.
  l_paise = abs( is_reguh-rwbtr ) * 100.
  ls_rec-paise = l_paise.
  ev_line = ls_rec.
ENDFUNCTION.
