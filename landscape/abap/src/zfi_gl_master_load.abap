REPORT zfi_gl_master_load.
* new G/L accounts for the second company code       VDESHMUKH 11.2014
TABLES: ska1, skb1, skat, cska.
PARAMETERS: p_file LIKE rlgrap-filename, p_bukrs LIKE skb1-bukrs DEFAULT '2000'.
DATA: BEGIN OF it OCCURS 0, saknr(10) TYPE c, txt20(20) TYPE c, txt50(50) TYPE c, xbilk(1) TYPE c, ktoks(4) TYPE c, katyp(2) TYPE c, END OF it, w_file TYPE string.
START-OF-SELECTION.
  w_file = p_file.
  CALL FUNCTION 'GUI_UPLOAD' EXPORTING filename = w_file has_field_separator = 'X' TABLES data_tab = it.
  LOOP AT it.
    CALL FUNCTION 'CONVERSION_EXIT_ALPHA_INPUT' EXPORTING input = it-saknr IMPORTING output = it-saknr.
    CLEAR: ska1, skb1, skat, cska.
    ska1-mandt = sy-mandt.
    ska1-ktopl = 'RPCA'.
    ska1-saknr = it-saknr.
    ska1-xbilk = it-xbilk.
    ska1-ktoks = it-ktoks.
    ska1-erdat = sy-datum.
    ska1-ernam = sy-uname.
    INSERT ska1.
    skat-spras = 'E'.
    skat-ktopl = 'RPCA'.
    skat-saknr = it-saknr.
    skat-txt20 = it-txt20.
    skat-txt50 = it-txt50.
    INSERT skat.
    skb1-bukrs = p_bukrs.
    skb1-saknr = it-saknr.
    skb1-waers = 'INR'.
    INSERT skb1.
    IF it-xbilk = space.
      cska-ktopl = 'RPCA'.
      cska-kstar = it-saknr.
      cska-ersda = sy-datum.
      cska-usnam = sy-uname.
      INSERT cska.
    ENDIF.
  ENDLOOP.
  COMMIT WORK.
