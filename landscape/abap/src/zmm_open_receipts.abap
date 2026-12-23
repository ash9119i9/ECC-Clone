*&---------------------------------------------------------------------*
*& Report  ZMM_OPEN_RECEIPTS
*&---------------------------------------------------------------------*
*& Purchase order items still to be received, with open value
*& Author   : SKULKARNI                     Created : 14.03.2014
*&---------------------------------------------------------------------*
*& Change log
*& 22.08.2015  SKULKARNI   value from pricing so that freight is included
*& 05.02.2018  EXTMANOJ    FOR ALL ENTRIES instead of SELECT in LOOP
*&---------------------------------------------------------------------*
REPORT  zmm_open_receipts NO STANDARD PAGE HEADING LINE-SIZE 170 LINE-COUNT 65.

TABLES: ekko, ekpo.

TYPES: BEGIN OF ty_item,
         ebeln TYPE ekpo-ebeln,
         ebelp TYPE ekpo-ebelp,
         matnr TYPE ekpo-matnr,
         txz01 TYPE ekpo-txz01,
         werks TYPE ekpo-werks,
         menge TYPE ekpo-menge,
         meins TYPE ekpo-meins,
         lifnr TYPE ekko-lifnr,
         bedat TYPE ekko-bedat,
         knumv TYPE ekko-knumv,
         wkurs TYPE ekko-wkurs,
       END OF ty_item.
TYPES: BEGIN OF ty_hist,
         ebeln TYPE ekbe-ebeln,
         ebelp TYPE ekbe-ebelp,
         gjahr TYPE ekbe-gjahr,
         belnr TYPE ekbe-belnr,
         buzei TYPE ekbe-buzei,
         shkzg TYPE ekbe-shkzg,
         menge TYPE ekbe-menge,
       END OF ty_hist.
TYPES: BEGIN OF ty_cond,
         knumv TYPE konv-knumv,
         kposn TYPE konv-kposn,
         stunr TYPE konv-stunr,
         zaehk TYPE konv-zaehk,
         kschl TYPE konv-kschl,
         kwert TYPE konv-kwert,
       END OF ty_cond.

DATA: it_item TYPE STANDARD TABLE OF ty_item,
      wa_item TYPE ty_item,
      it_hist TYPE STANDARD TABLE OF ty_hist,
      wa_hist TYPE ty_hist,
      it_cond TYPE STANDARD TABLE OF ty_cond,
      wa_cond TYPE ty_cond.
DATA: l_recd  TYPE ekpo-menge,
      l_open  TYPE ekpo-menge,
      l_kwert TYPE p LENGTH 9 DECIMALS 2,
      l_value TYPE p LENGTH 9 DECIMALS 2,
      l_total TYPE p LENGTH 9 DECIMALS 2,
      l_count TYPE i,
      l_kposn TYPE konv-kposn,
      l_name  TYPE lfa1-name1.

SELECT-OPTIONS: s_werks FOR ekpo-werks,
                s_lifnr FOR ekko-lifnr,
                s_ekgrp FOR ekko-ekgrp,
                s_bedat FOR ekko-bedat.
PARAMETERS:     p_all AS CHECKBOX.

TOP-OF-PAGE.
  PERFORM write_header USING 'Open receipts'.
  WRITE: /1 'PO', 12 'Item', 18 'Plnt', 23 'Material', 42 'Vendor', 73 'Open qty', 95 'UoM', 99 'Open value INR'.
  ULINE.

START-OF-SELECTION.
  SELECT p~ebeln p~ebelp p~matnr p~txz01 p~werks p~menge p~meins
         k~lifnr k~bedat k~knumv k~wkurs
    INTO TABLE it_item
    FROM ekpo AS p INNER JOIN ekko AS k ON k~ebeln = p~ebeln
    WHERE k~bstyp = 'F'
      AND k~lifnr IN s_lifnr
      AND k~ekgrp IN s_ekgrp
      AND k~bedat IN s_bedat
      AND k~loekz = space
      AND p~werks IN s_werks
      AND p~loekz = space
      AND p~elikz = space
      AND p~wepos = 'X'.
  IF it_item[] IS INITIAL.
    MESSAGE s001(00) WITH 'No open items'.
    LEAVE LIST-PROCESSING.
  ENDIF.

  SELECT ebeln ebelp gjahr belnr buzei shkzg menge FROM ekbe
    INTO TABLE it_hist
    FOR ALL ENTRIES IN it_item
    WHERE ebeln = it_item-ebeln
      AND ebelp = it_item-ebelp
      AND vgabe = '1'.

  SELECT knumv kposn stunr zaehk kschl kwert FROM konv
    INTO TABLE it_cond
    FOR ALL ENTRIES IN it_item
    WHERE knumv = it_item-knumv
      AND kinak = space.

  SORT it_item BY werks ebeln ebelp.
  SORT it_hist BY ebeln ebelp.
  SORT it_cond BY knumv kposn.

  LOOP AT it_item INTO wa_item.
    CLEAR: l_recd, l_kwert, l_value.
    LOOP AT it_hist INTO wa_hist WHERE ebeln = wa_item-ebeln AND ebelp = wa_item-ebelp.
      IF wa_hist-shkzg = 'S'.
        l_recd = l_recd + wa_hist-menge.
      ELSE.
        l_recd = l_recd - wa_hist-menge.
      ENDIF.
    ENDLOOP.
    l_open = wa_item-menge - l_recd.
    IF l_open <= 0 AND p_all IS INITIAL.
      CONTINUE.
    ENDIF.
    l_kposn = wa_item-ebelp.
    LOOP AT it_cond INTO wa_cond WHERE knumv = wa_item-knumv AND kposn = l_kposn.
      l_kwert = l_kwert + wa_cond-kwert.
    ENDLOOP.
    IF wa_item-menge > 0.
      l_value = l_kwert * wa_item-wkurs * l_open / wa_item-menge.
    ENDIF.
    PERFORM vendor_name USING wa_item-lifnr CHANGING l_name.
    WRITE: /1 wa_item-ebeln, 12 wa_item-ebelp, 18 wa_item-werks, 23 wa_item-matnr,
           42 l_name(28), 71 l_open, 95 wa_item-meins, 99 l_value.
    l_total = l_total + l_value.
    l_count = l_count + 1.
  ENDLOOP.
  ULINE.
  WRITE: /1 'Items', l_count, 99 l_total.

INCLUDE zrp_list_f01.
