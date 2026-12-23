*&---------------------------------------------------------------------*
*& Report  ZMM_VENDOR_MIG_2014
*& Load of vendors from the old Tally books of the acquired depot
*& EXTMANOJ 12.03.2014  one time program, delete after go-live
*&---------------------------------------------------------------------*
REPORT zmm_vendor_mig_2014.
PARAMETERS: p_file LIKE rlgrap-filename.
DATA: BEGIN OF t_vend OCCURS 0, name1(35) TYPE c, stras(35) TYPE c, ort01(35) TYPE c, pstlz(10) TYPE c, stcd1(16) TYPE c, akont(10) TYPE c, zterm(4) TYPE c, END OF t_vend.
DATA: bdcdata LIKE bdcdata OCCURS 0 WITH HEADER LINE, w_file TYPE string, w_ok TYPE i, w_err TYPE i.
START-OF-SELECTION.
  w_file = p_file.
  CALL FUNCTION 'GUI_UPLOAD'
    EXPORTING
      filename            = w_file
      has_field_separator = 'X'
    TABLES
      data_tab            = t_vend.
  LOOP AT t_vend.
    REFRESH bdcdata.
    PERFORM scr USING 'SAPMF02K' '0100'.
    PERFORM fld USING 'RF02K-BUKRS' '1000'.
    PERFORM fld USING 'RF02K-EKORG' '1000'.
    PERFORM fld USING 'RF02K-KTOKK' 'KRED'.
    PERFORM fld USING 'BDC_OKCODE' '/00'.
    PERFORM scr USING 'SAPMF02K' '0110'.
    PERFORM fld USING 'LFA1-NAME1' t_vend-name1.
    PERFORM fld USING 'LFA1-SORTL' t_vend-name1(10).
    PERFORM fld USING 'LFA1-STRAS' t_vend-stras.
    PERFORM fld USING 'LFA1-ORT01' t_vend-ort01.
    PERFORM fld USING 'LFA1-PSTLZ' t_vend-pstlz.
    PERFORM fld USING 'LFA1-LAND1' 'IN'.
    PERFORM fld USING 'BDC_OKCODE' '/00'.
    PERFORM scr USING 'SAPMF02K' '0120'.
    PERFORM fld USING 'LFA1-STCD1' t_vend-stcd1.
    PERFORM fld USING 'BDC_OKCODE' '/00'.
    PERFORM scr USING 'SAPMF02K' '0210'.
    PERFORM fld USING 'LFB1-AKONT' t_vend-akont.
    PERFORM fld USING 'BDC_OKCODE' '/00'.
    PERFORM scr USING 'SAPMF02K' '0215'.
    PERFORM fld USING 'LFB1-ZTERM' t_vend-zterm.
    PERFORM fld USING 'BDC_OKCODE' '=UPDA'.
    CALL TRANSACTION 'XK01' USING bdcdata MODE 'N' UPDATE 'S'.
    IF sy-subrc = 0.
      w_ok = w_ok + 1.
    ELSE.
      w_err = w_err + 1.
      WRITE: / 'Error', t_vend-name1.
    ENDIF.
  ENDLOOP.
  WRITE: / 'Created', w_ok, 'Errors', w_err.
FORM scr USING p d.
  CLEAR bdcdata.
  bdcdata-program = p.
  bdcdata-dynpro = d.
  bdcdata-dynbegin = 'X'.
  APPEND bdcdata.
ENDFORM.                    "scr
FORM fld USING f v.
  CLEAR bdcdata.
  bdcdata-fnam = f.
  bdcdata-fval = v.
  APPEND bdcdata.
ENDFORM.                    "fld
