*&---------------------------------------------------------------------*
*& Report  ZFI_PRICE_CHANGES
*& Purchase order price changes for internal audit
*& NJOSHI 25.01.2017
*&---------------------------------------------------------------------*
REPORT zfi_price_changes NO STANDARD PAGE HEADING LINE-SIZE 150.
TABLES cdhdr.
SELECT-OPTIONS: s_udate FOR cdhdr-udate, s_user FOR cdhdr-username.
DATA: i_hdr LIKE cdhdr OCCURS 0 WITH HEADER LINE, i_pos LIKE cdpos OCCURS 0 WITH HEADER LINE, n TYPE i.
DATA: l_ebeln LIKE ekpo-ebeln, l_ebelp LIKE ekpo-ebelp, l_first LIKE mkpf-budat, l_flag(10) TYPE c.
START-OF-SELECTION.
  SELECT * FROM cdhdr INTO TABLE i_hdr WHERE objectclas = 'EINKBELEG' AND udate IN s_udate AND username IN s_user AND tcode LIKE 'ME22%'.
  CHECK sy-subrc = 0.
  SELECT * FROM cdpos INTO TABLE i_pos FOR ALL ENTRIES IN i_hdr
    WHERE objectclas = i_hdr-objectclas AND objectid = i_hdr-objectid AND changenr = i_hdr-changenr AND tabname = 'EKPO' AND fname = 'NETPR'.
  SORT i_hdr BY objectid changenr.
  SORT i_pos BY objectid changenr tabkey.
  WRITE: /1 'PO', 12 'Item', 18 'Date', 30 'User', 43 'Old price', 63 'New price', 82 'After GR'.
  ULINE (100).
  LOOP AT i_pos.
    READ TABLE i_hdr WITH KEY objectid = i_pos-objectid changenr = i_pos-changenr BINARY SEARCH.
    l_ebeln = i_pos-tabkey+3(10).
    l_ebelp = i_pos-tabkey+13(5).
    CLEAR: l_first, l_flag.
    SELECT MIN( budat ) FROM ekbe INTO l_first WHERE ebeln = l_ebeln AND ebelp = l_ebelp AND vgabe = '1'.
    IF NOT l_first IS INITIAL AND l_first <= i_hdr-udate.
      l_flag = 'X'.
    ENDIF.
    n = n + 1.
    WRITE: /1 l_ebeln, 12 l_ebelp, 18 i_hdr-udate, 30 i_hdr-username, 43 i_pos-value_old(18), 63 i_pos-value_new(18), 82 l_flag.
  ENDLOOP.
  WRITE: /1 'Changes', n.
