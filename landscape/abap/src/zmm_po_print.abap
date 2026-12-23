*&---------------------------------------------------------------------*
*& Report  ZMM_PO_PRINT
*& Print program for purchase orders, copy of SAPFM06P
*& SKULKARNI 12.03.2014
*&---------------------------------------------------------------------*
REPORT zmm_po_print.
TABLES: nast, tnapr, ekko, ekpo, lfa1, konv, t052u.
DATA: xekpo LIKE ekpo OCCURS 0 WITH HEADER LINE, xkonv LIKE konv OCCURS 0 WITH HEADER LINE, retco LIKE sy-subrc, xscreen(1) TYPE c.

FORM entry_neu USING ent_retco ent_screen.
  CLEAR retco.
  xscreen = ent_screen.
  PERFORM read_order.
  IF retco = 0.
    PERFORM print_order.
  ENDIF.
  ent_retco = retco.
ENDFORM.                    "entry_neu

FORM read_order.
  SELECT SINGLE * FROM ekko WHERE ebeln = nast-objky.
  IF sy-subrc <> 0.
    retco = sy-subrc.
    EXIT.
  ENDIF.
  SELECT SINGLE * FROM lfa1 WHERE lifnr = ekko-lifnr.
  SELECT SINGLE * FROM t052u WHERE spras = nast-spras AND zterm = ekko-zterm.
  SELECT * FROM ekpo INTO TABLE xekpo WHERE ebeln = ekko-ebeln AND loekz = space.
  SELECT * FROM konv INTO TABLE xkonv WHERE knumv = ekko-knumv AND kinak = space.
  SORT: xekpo BY ebelp, xkonv BY kposn stunr.
ENDFORM.                    "read_order

FORM print_order.
  CALL FUNCTION 'OPEN_FORM'
    EXPORTING
      device   = 'PRINTER'
      form     = tnapr-fonam
      language = nast-spras
    EXCEPTIONS
      OTHERS   = 1.
  IF sy-subrc <> 0.
    retco = 1.
    EXIT.
  ENDIF.
  LOOP AT xekpo.
    ekpo = xekpo.
    CALL FUNCTION 'WRITE_FORM'
      EXPORTING
        element = 'ITEM_LINE'
      EXCEPTIONS
        OTHERS  = 1.
    LOOP AT xkonv WHERE kposn = xekpo-ebelp AND kschl <> 'PB00'.
      konv = xkonv.
      CALL FUNCTION 'WRITE_FORM'
        EXPORTING
          element = 'ITEM_CONDITION'
        EXCEPTIONS
          OTHERS  = 1.
    ENDLOOP.
  ENDLOOP.
  CALL FUNCTION 'CLOSE_FORM'.
ENDFORM.                    "print_order
