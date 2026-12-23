*&---------------------------------------------------------------------*
*& Report  ZFI_DAYBOOK
*& Day book. Native SQL because the Open SQL version took 40 minutes
*& EXTMANOJ 22.01.2015
*&---------------------------------------------------------------------*
REPORT zfi_daybook NO STANDARD PAGE HEADING LINE-SIZE 120.
PARAMETERS: p_bukrs LIKE bkpf-bukrs DEFAULT '1000', p_budat LIKE bkpf-budat DEFAULT sy-datum.
DATA: BEGIN OF wa, belnr LIKE bkpf-belnr, blart LIKE bkpf-blart, usnam LIKE bkpf-usnam, xblnr LIKE bkpf-xblnr, lifnr LIKE bsik-lifnr, dmbtr LIKE bsik-dmbtr, END OF wa.
START-OF-SELECTION.
  EXEC SQL PERFORMING write_line.
    SELECT /*+ INDEX(BKPF "BKPF~5") */ b.belnr, b.blart, b.usnam, NVL(b.xblnr,'-'), k.lifnr, k.dmbtr
      INTO :wa
      FROM bkpf b, bsik k
      WHERE b.mandt = :sy-mandt AND b.bukrs = :p_bukrs AND b.budat = :p_budat
        AND k.mandt(+) = b.mandt AND k.bukrs(+) = b.bukrs AND k.belnr(+) = b.belnr AND k.gjahr(+) = b.gjahr
        AND ROWNUM < 10000
  ENDEXEC.
FORM write_line.
  WRITE: / wa-belnr, wa-blart, wa-usnam, wa-xblnr, wa-lifnr, wa-dmbtr.
ENDFORM.                    "write_line
