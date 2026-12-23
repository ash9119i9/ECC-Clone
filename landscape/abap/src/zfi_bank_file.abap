*&---------------------------------------------------------------------*
*& Report  ZFI_BANK_FILE
*& Payment file for the bank after the payment run
*& NJOSHI 11.02.2017  the format depends on the house bank
*&---------------------------------------------------------------------*
REPORT zfi_bank_file.
TABLES: reguh.
PARAMETERS: p_laufd LIKE reguh-laufd OBLIGATORY, p_laufi LIKE reguh-laufi, p_bukrs LIKE reguh-zbukr DEFAULT '1000',
            p_file(120) TYPE c DEFAULT '/usr/sap/interface/bank/out/PAY.TXT' LOWER CASE.
DATA: lt_reguh LIKE reguh OCCURS 0 WITH HEADER LINE, lv_func TYPE tvarvc-low, lv_name TYPE tvarvc-name, lv_line(200) TYPE c, lv_cnt TYPE i.
START-OF-SELECTION.
  SELECT * FROM reguh INTO TABLE lt_reguh WHERE laufd = p_laufd AND zbukr = p_bukrs AND xvorl = space AND vblnr <> space.
  IF NOT p_laufi IS INITIAL.
    DELETE lt_reguh WHERE laufi <> p_laufi.
  ENDIF.
  SORT lt_reguh BY hbkid lifnr vblnr.
  OPEN DATASET p_file FOR OUTPUT IN TEXT MODE ENCODING DEFAULT.
  LOOP AT lt_reguh.
    CONCATENATE 'ZFI_PAYFILE_' lt_reguh-hbkid INTO lv_name.
    SELECT SINGLE low FROM tvarvc INTO lv_func WHERE name = lv_name AND type = 'P'.
    IF sy-subrc <> 0.
      WRITE: / 'No format for house bank', lt_reguh-hbkid.
      CONTINUE.
    ENDIF.
    CLEAR lv_line.
    CALL FUNCTION lv_func
      EXPORTING
        is_reguh = lt_reguh
      IMPORTING
        ev_line  = lv_line.
    TRANSFER lv_line TO p_file.
    lv_cnt = lv_cnt + 1.
  ENDLOOP.
  CLOSE DATASET p_file.
  WRITE: / 'Payments in file', lv_cnt.
