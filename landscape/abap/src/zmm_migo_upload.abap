*&---------------------------------------------------------------------*
*& Report  ZMM_MIGO_UPLOAD
*& Goods receipts from Excel for the spares depot
*& VDESHMUKH 08.06.2014
*&---------------------------------------------------------------------*
REPORT zmm_migo_upload.
PARAMETERS: p_file LIKE rlgrap-filename OBLIGATORY, p_mode(1) TYPE c DEFAULT 'N'.
DATA: BEGIN OF it_file OCCURS 0, ebeln(10) TYPE c, ebelp(5) TYPE c, werks(4) TYPE c, lgort(4) TYPE c, menge(13) TYPE c, xblnr(16) TYPE c, END OF it_file.
DATA: bdcdata LIKE bdcdata OCCURS 0 WITH HEADER LINE, it_msg LIKE bdcmsgcoll OCCURS 0 WITH HEADER LINE, w_date(10) TYPE c, w_file TYPE string.
START-OF-SELECTION.
  w_file = p_file.
  CALL FUNCTION 'GUI_UPLOAD'
    EXPORTING
      filename            = w_file
      has_field_separator = 'X'
    TABLES
      data_tab            = it_file
    EXCEPTIONS
      OTHERS              = 1.
  WRITE sy-datum TO w_date DD/MM/YYYY.
  LOOP AT it_file.
    REFRESH: bdcdata, it_msg.
    PERFORM dynpro USING 'SAPMM07M' '0200'.
    PERFORM field USING 'MKPF-BLDAT' w_date.
    PERFORM field USING 'MKPF-BUDAT' w_date.
    PERFORM field USING 'MKPF-XBLNR' it_file-xblnr.
    PERFORM field USING 'RM07M-BWARTWE' '101'.
    PERFORM field USING 'RM07M-EBELN' it_file-ebeln.
    PERFORM field USING 'RM07M-EBELP' it_file-ebelp.
    PERFORM field USING 'RM07M-WERKS' it_file-werks.
    PERFORM field USING 'BDC_OKCODE' '/00'.
    PERFORM dynpro USING 'SAPMM07M' '0221'.
    PERFORM field USING 'MSEG-ERFMG(01)' it_file-menge.
    PERFORM field USING 'MSEG-LGORT(01)' it_file-lgort.
    PERFORM field USING 'BDC_OKCODE' '/11'.
    CALL TRANSACTION 'MB01' USING bdcdata MODE p_mode UPDATE 'S' MESSAGES INTO it_msg.
    READ TABLE it_msg WITH KEY msgtyp = 'E'.
    IF sy-subrc = 0.
      WRITE: / it_file-ebeln, it_file-ebelp, 'error', it_msg-msgid, it_msg-msgnr, it_msg-msgv1.
    ELSE.
      WRITE: / it_file-ebeln, it_file-ebelp, 'posted'.
    ENDIF.
  ENDLOOP.

FORM dynpro USING prog scr.
  CLEAR bdcdata.
  bdcdata-program = prog.
  bdcdata-dynpro = scr.
  bdcdata-dynbegin = 'X'.
  APPEND bdcdata.
ENDFORM.                    "dynpro

FORM field USING nam val.
  CLEAR bdcdata.
  bdcdata-fnam = nam.
  bdcdata-fval = val.
  APPEND bdcdata.
ENDFORM.                    "field
