REPORT zmm_po_upload.
*----------------------------------------------------------------------*
* Purchase orders from the planning sheet                SKULKARNI 2014
*----------------------------------------------------------------------*
PARAMETERS: p_file LIKE rlgrap-filename, p_lifnr LIKE lfa1-lifnr, p_ekgrp LIKE ekko-ekgrp DEFAULT '001', p_sess(12) TYPE c DEFAULT 'ZPO_UPLOAD'.
DATA: BEGIN OF it OCCURS 0, matnr(18) TYPE c, menge(13) TYPE c, netpr(14) TYPE c, eindt(10) TYPE c, werks(4) TYPE c, END OF it.
DATA: bdcdata LIKE bdcdata OCCURS 0 WITH HEADER LINE, w_file TYPE string.
START-OF-SELECTION.
  w_file = p_file.
  CALL FUNCTION 'GUI_UPLOAD' EXPORTING filename = w_file has_field_separator = 'X' TABLES data_tab = it.
  CALL FUNCTION 'BDC_OPEN_GROUP' EXPORTING client = sy-mandt group = p_sess user = sy-uname keep = 'X'.
  PERFORM add USING 'X' 'SAPMM06E' '0100'.
  PERFORM add USING ' ' 'EKKO-LIFNR' p_lifnr.
  PERFORM add USING ' ' 'RM06E-BSART' 'NB'.
  PERFORM add USING ' ' 'EKKO-EKORG' '1000'.
  PERFORM add USING ' ' 'EKKO-EKGRP' p_ekgrp.
  PERFORM add USING ' ' 'BDC_OKCODE' '/00'.
  LOOP AT it.
    PERFORM add USING 'X' 'SAPMM06E' '0120'.
    PERFORM add USING ' ' 'EKPO-EMATN(01)' it-matnr.
    PERFORM add USING ' ' 'EKPO-MENGE(01)' it-menge.
    PERFORM add USING ' ' 'EKPO-NETPR(01)' it-netpr.
    PERFORM add USING ' ' 'RM06E-EEIND(01)' it-eindt.
    PERFORM add USING ' ' 'EKPO-WERKS(01)' it-werks.
    PERFORM add USING ' ' 'BDC_OKCODE' '=NP'.
  ENDLOOP.
  PERFORM add USING ' ' 'BDC_OKCODE' '=BU'.
  CALL FUNCTION 'BDC_INSERT' EXPORTING tcode = 'ME21' TABLES dynprotab = bdcdata.
  CALL FUNCTION 'BDC_CLOSE_GROUP'.
  WRITE: / 'Session created', p_sess.
FORM add USING flag a b.
  CLEAR bdcdata.
  IF flag = 'X'.
    bdcdata-program = a.
    bdcdata-dynpro = b.
    bdcdata-dynbegin = 'X'.
  ELSE.
    bdcdata-fnam = a.
    bdcdata-fval = b.
  ENDIF.
  APPEND bdcdata.
ENDFORM.                    "add
