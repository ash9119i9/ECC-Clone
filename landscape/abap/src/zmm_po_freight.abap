*&---------------------------------------------------------------------*
*& Report  ZMM_PO_FREIGHT
*&---------------------------------------------------------------------*
*& Conditions per purchase order item
*& SKULKARNI 09.07.2015
*&---------------------------------------------------------------------*
REPORT zmm_po_freight NO STANDARD PAGE HEADING LINE-SIZE 140.
TABLES: ekko, konv.
DATA: BEGIN OF it_po OCCURS 0,
        ebeln LIKE ekko-ebeln,
        lifnr LIKE ekko-lifnr,
        bedat LIKE ekko-bedat,
        waers LIKE ekko-waers,
        knumv LIKE ekko-knumv,
      END OF it_po.
DATA: it_konv LIKE konv OCCURS 0 WITH HEADER LINE.
DATA: w_sum LIKE konv-kwert, w_text LIKE t685t-vtext.
SELECT-OPTIONS: s_ebeln FOR ekko-ebeln, s_bedat FOR ekko-bedat, s_kschl FOR konv-kschl.
PARAMETERS: p_bukrs LIKE ekko-bukrs DEFAULT '1000' OBLIGATORY.

START-OF-SELECTION.
  SELECT ebeln lifnr bedat waers knumv FROM ekko INTO TABLE it_po
    WHERE bukrs = p_bukrs AND ebeln IN s_ebeln AND bedat IN s_bedat AND bstyp = 'F'.
  CHECK NOT it_po[] IS INITIAL.
  SELECT * FROM konv INTO TABLE it_konv FOR ALL ENTRIES IN it_po
    WHERE knumv = it_po-knumv AND kschl IN s_kschl.
  SORT: it_po BY ebeln, it_konv BY knumv kposn stunr zaehk.
  WRITE: /1 'PO', 13 'Item', 21 'Cond', 27 'Description', 50 'Rate', 72 'Per', 82 'Value', 104 'Crcy'.
  ULINE (120).
  LOOP AT it_po.
    CLEAR w_sum.
    LOOP AT it_konv WHERE knumv = it_po-knumv.
      CLEAR w_text.
      SELECT SINGLE vtext FROM t685t INTO w_text
        WHERE spras = sy-langu AND kvewe = 'A' AND kappl = 'M' AND kschl = it_konv-kschl.
      WRITE: /1 it_po-ebeln, 13 it_konv-kposn, 21 it_konv-kschl, 27 w_text(20),
              48 it_konv-kbetr, 67 it_konv-kpein, 78 it_konv-kwert, 104 it_po-waers.
      IF it_konv-kinak = space.
        w_sum = w_sum + it_konv-kwert.
      ENDIF.
    ENDLOOP.
    WRITE: /27 'Total', 78 w_sum.
  ENDLOOP.
