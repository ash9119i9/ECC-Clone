*&---------------------------------------------------------------------*
*&  Include           ZRP_LIST_F01
*&---------------------------------------------------------------------*
*  Common list routines. Include at the end of the report.
*----------------------------------------------------------------------*
FORM write_header USING p_title.
  DATA: l_name(30) TYPE c.
  SELECT SINGLE butxt FROM t001 INTO l_name WHERE bukrs = '1000'.
  WRITE: /1 l_name, 60 'Date', sy-datum DD/MM/YYYY.
  WRITE: /1 p_title, 60 'User', sy-uname.
  ULINE.
ENDFORM.                    "write_header

*----------------------------------------------------------------------*
FORM vendor_name USING p_lifnr CHANGING p_name.
  CLEAR p_name.
  SELECT SINGLE name1 FROM lfa1 INTO p_name WHERE lifnr = p_lifnr.
  IF sy-subrc <> 0.
    p_name = '** not found **'.
  ENDIF.
ENDFORM.                    "vendor_name
