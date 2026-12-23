*&---------------------------------------------------------------------*
*& Report  ZFI_VENDOR_AGEING
*&---------------------------------------------------------------------*
*& Vendor ageing as on key date
*& Author : RAMESHK            19.10.2014
*& 07.07.2017  RAMESHK  key date selection, items cleared later included
*&---------------------------------------------------------------------*
REPORT zfi_vendor_ageing NO STANDARD PAGE HEADING LINE-SIZE 160.
TABLES: lfb1.
CONSTANTS: c_b1 TYPE i VALUE 30, c_b2 TYPE i VALUE 60, c_b3 TYPE i VALUE 90.
TYPES: BEGIN OF ty_item,
         bukrs TYPE bsik-bukrs, lifnr TYPE bsik-lifnr, gjahr TYPE bsik-gjahr, belnr TYPE bsik-belnr, buzei TYPE bsik-buzei,
         shkzg TYPE bsik-shkzg, dmbtr TYPE bsik-dmbtr, zfbdt TYPE bsik-zfbdt, zbd1t TYPE bsik-zbd1t,
       END OF ty_item.
TYPES: BEGIN OF ty_age, lifnr TYPE lfa1-lifnr, notdue TYPE p LENGTH 8 DECIMALS 2, b1 TYPE p LENGTH 8 DECIMALS 2, b2 TYPE p LENGTH 8 DECIMALS 2,
         b3 TYPE p LENGTH 8 DECIMALS 2, b4 TYPE p LENGTH 8 DECIMALS 2, total TYPE p LENGTH 8 DECIMALS 2, END OF ty_age.
DATA: gt_item TYPE TABLE OF ty_item, gs_item TYPE ty_item, gt_age TYPE TABLE OF ty_age, gs_age TYPE ty_age, gs_tot TYPE ty_age,
      g_due TYPE d, g_days TYPE i, g_disc TYPE i, g_amt TYPE p LENGTH 8 DECIMALS 2, g_name TYPE lfa1-name1.
PARAMETERS: p_bukrs TYPE lfb1-bukrs OBLIGATORY DEFAULT '1000', p_key TYPE sy-datum DEFAULT sy-datum.
SELECT-OPTIONS: s_lifnr FOR lfb1-lifnr.

TOP-OF-PAGE.
  PERFORM write_header USING 'Vendor ageing'.
  WRITE: /1 'Company', p_bukrs, 'Key date', p_key.
  WRITE: /1 'Vendor', 40 'Not due', 60 '1-30', 78 '31-60', 96 '61-90', 113 'Over 90', 132 'Total'.
  ULINE.

START-OF-SELECTION.
  AUTHORITY-CHECK OBJECT 'F_BKPF_BUK' ID 'BUKRS' FIELD p_bukrs ID 'ACTVT' FIELD '03'.
  IF sy-subrc <> 0.
    MESSAGE e001(00) WITH 'No authorization for company code' p_bukrs.
  ENDIF.
  SELECT bukrs lifnr gjahr belnr buzei shkzg dmbtr zfbdt zbd1t FROM bsik INTO TABLE gt_item
    WHERE bukrs = p_bukrs AND lifnr IN s_lifnr AND budat <= p_key.
  SELECT bukrs lifnr gjahr belnr buzei shkzg dmbtr zfbdt zbd1t FROM bsak APPENDING TABLE gt_item
    WHERE bukrs = p_bukrs AND lifnr IN s_lifnr AND budat <= p_key AND augdt > p_key.

  LOOP AT gt_item INTO gs_item.
    CLEAR gs_age.
    gs_age-lifnr = gs_item-lifnr.
    g_disc = gs_item-zbd1t.
    g_due = gs_item-zfbdt + g_disc.
    g_days = p_key - g_due.
    g_amt = gs_item-dmbtr.
    IF gs_item-shkzg = 'S'.
      g_amt = - g_amt.
    ENDIF.
    IF g_days <= 0.
      gs_age-notdue = g_amt.
    ELSEIF g_days <= c_b1.
      gs_age-b1 = g_amt.
    ELSEIF g_days <= c_b2.
      gs_age-b2 = g_amt.
    ELSEIF g_days <= c_b3.
      gs_age-b3 = g_amt.
    ELSE.
      gs_age-b4 = g_amt.
    ENDIF.
    gs_age-total = g_amt.
    COLLECT gs_age INTO gt_age.
  ENDLOOP.
  SORT gt_age BY lifnr.
  LOOP AT gt_age INTO gs_age.
    PERFORM vendor_name USING gs_age-lifnr CHANGING g_name.
    WRITE: /1 gs_age-lifnr, 12 g_name(18), 30(17) gs_age-notdue, 48(17) gs_age-b1, 66(17) gs_age-b2, 84(17) gs_age-b3, 102(17) gs_age-b4, 120(17) gs_age-total.
    gs_tot-notdue = gs_tot-notdue + gs_age-notdue.
    gs_tot-b1 = gs_tot-b1 + gs_age-b1.
    gs_tot-b2 = gs_tot-b2 + gs_age-b2.
    gs_tot-b3 = gs_tot-b3 + gs_age-b3.
    gs_tot-b4 = gs_tot-b4 + gs_age-b4.
    gs_tot-total = gs_tot-total + gs_age-total.
  ENDLOOP.
  ULINE.
  WRITE: /12 'Total', 30(17) gs_tot-notdue, 48(17) gs_tot-b1, 66(17) gs_tot-b2, 84(17) gs_tot-b3, 102(17) gs_tot-b4, 120(17) gs_tot-total.

INCLUDE zrp_list_f01.
