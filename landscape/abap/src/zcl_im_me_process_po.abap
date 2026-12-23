CLASS zcl_im_me_process_po DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES if_ex_me_process_po_cust.
ENDCLASS.

CLASS zcl_im_me_process_po IMPLEMENTATION.
  METHOD if_ex_me_process_po_cust~process_item.
* SKULKARNI 11.2014 price far above the last price: warn the buyer
    DATA: ls_item TYPE mepoitem, l_last TYPE netpr, l_ebeln TYPE ebeln, l_pct TYPE p DECIMALS 1.
    ls_item = im_item->get_data( ).
    CHECK ls_item-matnr IS NOT INITIAL AND ls_item-netpr > 0.
    CALL FUNCTION 'Z_MM_GET_LAST_PRICE'
      EXPORTING
        i_matnr   = ls_item-matnr
        i_werks   = ls_item-werks
      IMPORTING
        e_price   = l_last
        e_ebeln   = l_ebeln
      EXCEPTIONS
        not_found = 1.
    IF sy-subrc = 0 AND l_last > 0.
      l_pct = ( ls_item-netpr - l_last ) * 100 / l_last.
      IF l_pct > 25.
        MESSAGE w001(00) WITH 'Price is' l_pct '% above order' l_ebeln.
      ENDIF.
    ENDIF.
  ENDMETHOD.
  METHOD if_ex_me_process_po_cust~check.
  ENDMETHOD.
  METHOD if_ex_me_process_po_cust~close.
  ENDMETHOD.
  METHOD if_ex_me_process_po_cust~fieldselection_header.
  ENDMETHOD.
  METHOD if_ex_me_process_po_cust~fieldselection_header_refkeys.
  ENDMETHOD.
  METHOD if_ex_me_process_po_cust~fieldselection_item.
  ENDMETHOD.
  METHOD if_ex_me_process_po_cust~fieldselection_item_refkeys.
  ENDMETHOD.
  METHOD if_ex_me_process_po_cust~initialize.
  ENDMETHOD.
  METHOD if_ex_me_process_po_cust~open.
  ENDMETHOD.
  METHOD if_ex_me_process_po_cust~post.
  ENDMETHOD.
  METHOD if_ex_me_process_po_cust~process_account.
  ENDMETHOD.
  METHOD if_ex_me_process_po_cust~process_header.
  ENDMETHOD.
  METHOD if_ex_me_process_po_cust~process_schedule.
  ENDMETHOD.
ENDCLASS.
