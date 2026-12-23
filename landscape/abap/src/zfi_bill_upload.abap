REPORT zfi_bill_upload.
* Freight bills from the transporter sheet            RAMESHK 06.2014
PARAMETERS: p_file LIKE rlgrap-filename.
DATA: BEGIN OF it OCCURS 0, lifnr(10) TYPE c, xblnr(16) TYPE c, bldat(10) TYPE c, wrbtr(13) TYPE c, ebeln(10) TYPE c, END OF it.
DATA: bdcdata LIKE bdcdata OCCURS 0 WITH HEADER LINE, w_file TYPE string.
START-OF-SELECTION.
  w_file = p_file.
  CALL FUNCTION 'GUI_UPLOAD' EXPORTING filename = w_file has_field_separator = 'X' TABLES data_tab = it.
  LOOP AT it.
    REFRESH bdcdata.
    PERFORM a USING 'X' 'SAPMM08R' '0100'.
    PERFORM a USING '' 'RBKP-BLDAT' it-bldat.
    PERFORM a USING '' 'BKPF-XBLNR' it-xblnr.
    PERFORM a USING '' 'BKPF-BUKRS' '1000'.
    PERFORM a USING '' 'RM08M-EBELN' it-ebeln.
    PERFORM a USING '' 'BSEG-WRBTR' it-wrbtr.
    PERFORM a USING '' 'BDC_OKCODE' '/11'.
    CALL TRANSACTION 'MR01' USING bdcdata MODE 'E'.
  ENDLOOP.
FORM a USING f x y.
  CLEAR bdcdata.
  IF f = 'X'.
    bdcdata-program = x. bdcdata-dynpro = y. bdcdata-dynbegin = 'X'.
  ELSE.
    bdcdata-fnam = x. bdcdata-fval = y.
  ENDIF.
  APPEND bdcdata.
ENDFORM.                    "a
