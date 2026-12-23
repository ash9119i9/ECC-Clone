*&---------------------------------------------------------------------*
*& Report  ZFI_COST_ITEMS
*& Document line items per cost centre
*& EXTMANOJ 16.08.2014
*&---------------------------------------------------------------------*
REPORT zfi_cost_items NO STANDARD PAGE HEADING LINE-SIZE 150.
TABLES: bkpf, bseg.
PARAMETERS p_bukrs LIKE bkpf-bukrs DEFAULT '1000'.
SELECT-OPTIONS: s_budat FOR bkpf-budat OBLIGATORY, s_hkont FOR bseg-hkont.
DATA: BEGIN OF i_bkpf OCCURS 0, bukrs LIKE bkpf-bukrs, belnr LIKE bkpf-belnr, gjahr LIKE bkpf-gjahr, budat LIKE bkpf-budat, blart LIKE bkpf-blart, END OF i_bkpf.
DATA: BEGIN OF i_bseg OCCURS 0, bukrs LIKE bseg-bukrs, belnr LIKE bseg-belnr, gjahr LIKE bseg-gjahr, buzei LIKE bseg-buzei, shkzg LIKE bseg-shkzg, hkont LIKE bseg-hkont, kostl LIKE bseg-kostl, dmbtr LIKE bseg-dmbtr, sgtxt LIKE bseg-sgtxt, END OF i_bseg.
DATA: l_amt TYPE p LENGTH 9 DECIMALS 2, l_doc TYPE p LENGTH 9 DECIMALS 2, l_tab TYPE i.
START-OF-SELECTION.
  SELECT bukrs belnr gjahr budat blart FROM bkpf INTO TABLE i_bkpf WHERE bukrs = p_bukrs AND budat IN s_budat.
  CHECK NOT i_bkpf[] IS INITIAL.
  SELECT bukrs belnr gjahr buzei shkzg hkont kostl dmbtr sgtxt FROM bseg INTO TABLE i_bseg FOR ALL ENTRIES IN i_bkpf
    WHERE bukrs = i_bkpf-bukrs AND belnr = i_bkpf-belnr AND gjahr = i_bkpf-gjahr.
  SORT i_bkpf BY belnr gjahr.
  LOOP AT i_bkpf.
    READ TABLE i_bseg WITH KEY bukrs = i_bkpf-bukrs belnr = i_bkpf-belnr gjahr = i_bkpf-gjahr BINARY SEARCH.
    CHECK sy-subrc = 0.
    l_tab = sy-tabix.
    CLEAR l_doc.
    LOOP AT i_bseg FROM l_tab.
      IF i_bseg-belnr <> i_bkpf-belnr OR i_bseg-gjahr <> i_bkpf-gjahr.
        EXIT.
      ENDIF.
      CHECK i_bseg-hkont IN s_hkont.
      l_amt = i_bseg-dmbtr.
      IF i_bseg-shkzg = 'H'.
        l_amt = - l_amt.
      ENDIF.
      l_doc = l_doc + l_amt.
      WRITE: /1 i_bkpf-belnr, 12 i_bseg-buzei, 16 i_bkpf-blart, 19 i_bkpf-budat, 30 i_bseg-hkont, 41 i_bseg-kostl, 52 l_amt, 76 i_bseg-sgtxt.
    ENDLOOP.
  ENDLOOP.
