FUNCTION z_mm_get_last_price.
*"----------------------------------------------------------------------
*"*"Local Interface:
*"  IMPORTING
*"     VALUE(I_MATNR) TYPE MATNR
*"     VALUE(I_WERKS) TYPE WERKS_D
*"  EXPORTING
*"     VALUE(E_PRICE) TYPE NETPR
*"     VALUE(E_EBELN) TYPE EBELN
*"  EXCEPTIONS
*"      NOT_FOUND
*"----------------------------------------------------------------------
* Net price of the last order with freight           SKULKARNI 2015
  DATA: ls_ekko LIKE ekko, ls_ekpo LIKE ekpo, l_kwert LIKE konv-kwert, l_kposn LIKE konv-kposn.
  SELECT * FROM ekpo INTO ls_ekpo UP TO 1 ROWS WHERE matnr = i_matnr AND werks = i_werks AND loekz = space
    ORDER BY ebeln DESCENDING ebelp DESCENDING.
  ENDSELECT.
  IF sy-subrc <> 0.
    RAISE not_found.
  ENDIF.
  SELECT SINGLE * FROM ekko INTO ls_ekko WHERE ebeln = ls_ekpo-ebeln.
  l_kposn = ls_ekpo-ebelp.
  SELECT SUM( kwert ) FROM konv INTO l_kwert WHERE knumv = ls_ekko-knumv AND kposn = l_kposn AND kinak = space.
  IF ls_ekpo-menge > 0.
    e_price = l_kwert / ls_ekpo-menge.
  ENDIF.
  e_ebeln = ls_ekpo-ebeln.
ENDFUNCTION.
