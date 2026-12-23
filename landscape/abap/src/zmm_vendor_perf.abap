*&---------------------------------------------------------------------*
*& Report  ZMM_VENDOR_PERF
*& On-time delivery by vendor. Grace period agreed with purchase head.
*& NJOSHI 06.02.2016
*&---------------------------------------------------------------------*
REPORT zmm_vendor_perf NO STANDARD PAGE HEADING LINE-SIZE 132.
TABLES: ekko, ekpo.
PARAMETERS: p_grace TYPE i DEFAULT 3.
SELECT-OPTIONS: s_budat FOR ekko-bedat, s_lifnr FOR ekko-lifnr, s_ekgrp FOR ekko-ekgrp.
TYPES: BEGIN OF ty_rec,
         ebeln TYPE ekbe-ebeln, ebelp TYPE ekbe-ebelp, gjahr TYPE ekbe-gjahr, belnr TYPE ekbe-belnr, buzei TYPE ekbe-buzei,
         budat TYPE ekbe-budat, menge TYPE ekbe-menge,
       END OF ty_rec.
TYPES: BEGIN OF ty_sched, ebeln TYPE eket-ebeln, ebelp TYPE eket-ebelp, etenr TYPE eket-etenr, eindt TYPE eket-eindt, END OF ty_sched.
TYPES: BEGIN OF ty_head, ebeln TYPE ekko-ebeln, lifnr TYPE ekko-lifnr, END OF ty_head.
TYPES: BEGIN OF ty_out, lifnr TYPE ekko-lifnr, total TYPE i, late TYPE i, days TYPE i, END OF ty_out.
DATA: lt_rec TYPE TABLE OF ty_rec, ls_rec TYPE ty_rec, lt_sched TYPE TABLE OF ty_sched, ls_sched TYPE ty_sched,
      lt_head TYPE TABLE OF ty_head, ls_head TYPE ty_head, lt_out TYPE TABLE OF ty_out, ls_out TYPE ty_out,
      l_days TYPE i, l_pct TYPE p LENGTH 5 DECIMALS 1, l_avg TYPE p LENGTH 5 DECIMALS 1, l_name TYPE lfa1-name1.

START-OF-SELECTION.
  SELECT ebeln lifnr FROM ekko INTO TABLE lt_head WHERE bstyp = 'F' AND lifnr IN s_lifnr AND ekgrp IN s_ekgrp.
  IF lt_head[] IS INITIAL. EXIT. ENDIF.
  SELECT ebeln ebelp gjahr belnr buzei budat menge FROM ekbe INTO TABLE lt_rec
    FOR ALL ENTRIES IN lt_head
    WHERE ebeln = lt_head-ebeln AND vgabe = '1' AND bwart = '101' AND budat IN s_budat.
  IF lt_rec[] IS INITIAL. EXIT. ENDIF.
  SELECT ebeln ebelp etenr eindt FROM eket INTO TABLE lt_sched FOR ALL ENTRIES IN lt_rec
    WHERE ebeln = lt_rec-ebeln AND ebelp = lt_rec-ebelp.
  SORT: lt_head BY ebeln, lt_sched BY ebeln ebelp etenr.
  LOOP AT lt_rec INTO ls_rec.
    READ TABLE lt_head INTO ls_head WITH KEY ebeln = ls_rec-ebeln BINARY SEARCH.
    READ TABLE lt_sched INTO ls_sched WITH KEY ebeln = ls_rec-ebeln ebelp = ls_rec-ebelp.
    CHECK sy-subrc = 0.
    CLEAR ls_out.
    ls_out-lifnr = ls_head-lifnr.
    ls_out-total = 1.
    l_days = ls_rec-budat - ls_sched-eindt.
    IF l_days > p_grace.
      ls_out-late = 1.
      ls_out-days = l_days.
    ENDIF.
    COLLECT ls_out INTO lt_out.
  ENDLOOP.
  SORT lt_out BY late DESCENDING lifnr.
  WRITE: /1 'Vendor', 12 'Name', 45 'Receipts', 58 'Late', 70 'On time %', 84 'Avg days late'.
  ULINE (100).
  LOOP AT lt_out INTO ls_out.
    l_pct = ( ls_out-total - ls_out-late ) * 100 / ls_out-total.
    CLEAR l_avg.
    IF ls_out-late > 0.
      l_avg = ls_out-days / ls_out-late.
    ENDIF.
    PERFORM vendor_name USING ls_out-lifnr CHANGING l_name.
    WRITE: /1 ls_out-lifnr, 12 l_name(30), 43 ls_out-total, 54 ls_out-late, 68 l_pct, 84 l_avg.
  ENDLOOP.
INCLUDE zrp_list_f01.
