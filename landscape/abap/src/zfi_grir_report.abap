*&---------------------------------------------------------------------*
*& Report  ZFI_GRIR_REPORT
*& Goods received not invoiced / invoiced not received, per PO item
*& RAMESHK 28.03.2014
*&---------------------------------------------------------------------*
REPORT zfi_grir_report NO STANDARD PAGE HEADING LINE-SIZE 150.
TABLES: bsis.
PARAMETERS: p_bukrs LIKE bsis-bukrs DEFAULT '1000', p_hkont LIKE bsis-hkont DEFAULT '0000191100', p_date LIKE sy-datum DEFAULT sy-datum, p_min TYPE p LENGTH 7 DECIMALS 2 DEFAULT '1.00'.
DATA: BEGIN OF t_bsis OCCURS 0,
        gjahr LIKE bsis-gjahr, belnr LIKE bsis-belnr, buzei LIKE bsis-buzei, zuonr LIKE bsis-zuonr, budat LIKE bsis-budat, shkzg LIKE bsis-shkzg, dmbtr LIKE bsis-dmbtr,
      END OF t_bsis.
DATA: BEGIN OF t_bal OCCURS 0,
        zuonr LIKE bsis-zuonr, amount TYPE p LENGTH 9 DECIMALS 2, items TYPE i,
      END OF t_bal.
DATA: t_old LIKE t_bsis OCCURS 0 WITH HEADER LINE.
DATA: l_lifnr LIKE ekko-lifnr, l_name LIKE lfa1-name1, l_ebeln LIKE ekko-ebeln, l_days TYPE i, l_db TYPE p LENGTH 9 DECIMALS 2, l_cr TYPE p LENGTH 9 DECIMALS 2, l_cnt TYPE i.
START-OF-SELECTION.
  SELECT gjahr belnr buzei zuonr budat shkzg dmbtr FROM bsis INTO TABLE t_bsis
    WHERE bukrs = p_bukrs AND hkont = p_hkont AND budat <= p_date.
  LOOP AT t_bsis.
    CLEAR t_bal.
    t_bal-zuonr = t_bsis-zuonr.
    IF t_bsis-shkzg = 'S'.
      t_bal-amount = t_bsis-dmbtr.
    ELSE.
      t_bal-amount = 0 - t_bsis-dmbtr.
    ENDIF.
    t_bal-items = 1.
    COLLECT t_bal.
  ENDLOOP.
  t_old[] = t_bsis[].
  SORT t_old BY zuonr budat.
  SORT t_bal BY zuonr.
  WRITE: /1 'PO/Item', 21 'Vendor', 54 'Balance', 76 'Items', 88 'Oldest', 100 'Days', 112 'Remark'.
  ULINE (140).
  LOOP AT t_bal.
    CHECK abs( t_bal-amount ) >= p_min.
    l_ebeln = t_bal-zuonr(10).
    CLEAR: l_lifnr, l_name.
    SELECT SINGLE lifnr FROM ekko INTO l_lifnr WHERE ebeln = l_ebeln.
    SELECT SINGLE name1 FROM lfa1 INTO l_name WHERE lifnr = l_lifnr.
    READ TABLE t_old WITH KEY zuonr = t_bal-zuonr BINARY SEARCH.
    l_days = p_date - t_old-budat.
    l_cnt = l_cnt + 1.
    WRITE: /1 t_bal-zuonr, 21 l_name(30), 52 t_bal-amount, 74 t_bal-items, 88 t_old-budat, 99(6) l_days.
    IF t_bal-amount < 0.
      WRITE 112 'Invoice pending'.
      l_cr = l_cr + t_bal-amount.
    ELSE.
      WRITE 112 'Receipt pending'.
      l_db = l_db + t_bal-amount.
    ENDIF.
  ENDLOOP.
  ULINE (140).
  WRITE: /1 'Received, not invoiced', 52 l_cr.
  WRITE: /1 'Invoiced, not received', 52 l_db.
  WRITE: /1 'Open items', l_cnt.
