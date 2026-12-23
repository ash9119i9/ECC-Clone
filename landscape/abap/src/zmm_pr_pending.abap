REPORT zmm_pr_pending NO STANDARD PAGE HEADING LINE-SIZE 140.
* Requisitions without purchase order - NJOSHI 17.09.2015
TYPE-POOLS: slis.
TABLES: eban.
DATA: BEGIN OF it_eban OCCURS 0,
        banfn LIKE eban-banfn,
        bnfpo LIKE eban-bnfpo,
        ekgrp LIKE eban-ekgrp,
        werks LIKE eban-werks,
        matnr LIKE eban-matnr,
        txz01 LIKE eban-txz01,
        menge LIKE eban-menge,
        meins LIKE eban-meins,
        badat LIKE eban-badat,
        lfdat LIKE eban-lfdat,
        ernam LIKE eban-ernam,
      END OF it_eban.
DATA: it_fcat TYPE slis_t_fieldcat_alv WITH HEADER LINE, wa_layout TYPE slis_layout_alv.
SELECT-OPTIONS: s_ekgrp FOR eban-ekgrp, s_werks FOR eban-werks, s_badat FOR eban-badat.

DEFINE add_field.
  clear it_fcat.
  it_fcat-fieldname = &1.
  it_fcat-seltext_l = &2.
  append it_fcat.
END-OF-DEFINITION.

START-OF-SELECTION.
  SELECT banfn bnfpo ekgrp werks matnr txz01 menge meins badat lfdat ernam FROM eban
    INTO TABLE it_eban
    WHERE ekgrp IN s_ekgrp AND werks IN s_werks AND badat IN s_badat
      AND loekz = space AND ebakz = space AND ebeln = space.
  SORT it_eban BY lfdat banfn bnfpo.
  add_field 'BANFN' 'Requisition'.
  add_field 'BNFPO' 'Item'.
  add_field 'EKGRP' 'Group'.
  add_field 'WERKS' 'Plant'.
  add_field 'MATNR' 'Material'.
  add_field 'TXZ01' 'Text'.
  add_field 'MENGE' 'Quantity'.
  add_field 'MEINS' 'Unit'.
  add_field 'BADAT' 'Requested on'.
  add_field 'LFDAT' 'Needed on'.
  add_field 'ERNAM' 'Requested by'.
  wa_layout-zebra = 'X'.
  CALL FUNCTION 'REUSE_ALV_GRID_DISPLAY'
    EXPORTING
      i_callback_program = sy-repid
      is_layout          = wa_layout
      it_fieldcat        = it_fcat[]
    TABLES
      t_outtab           = it_eban
    EXCEPTIONS
      program_error      = 1
      OTHERS             = 2.
  IF sy-subrc <> 0.
    MESSAGE i001(00) WITH 'ALV error' sy-subrc.
  ENDIF.
