*&---------------------------------------------------------------------*
*& Report  ZMM_PPV
*& Purchase price variance : PO price against valuation price
*& RAMESHK 18.06.2014
*& 11.01.2016 RAMESHK limit in percent added
*&---------------------------------------------------------------------*
REPORT zmm_ppv NO STANDARD PAGE HEADING LINE-SIZE 150.
TABLES: ekpo, ekko.
CONSTANTS: c_limit TYPE p LENGTH 3 DECIMALS 1 VALUE '10.0'.
TYPES: BEGIN OF ty_po,
         ebeln TYPE ekpo-ebeln,
         ebelp TYPE ekpo-ebelp,
         matnr TYPE ekpo-matnr,
         werks TYPE ekpo-werks,
         menge TYPE ekpo-menge,
         netpr TYPE ekpo-netpr,
         peinh TYPE ekpo-peinh,
         wkurs TYPE ekko-wkurs,
         bedat TYPE ekko-bedat,
       END OF ty_po.
TYPES: BEGIN OF ty_val,
         matnr TYPE mbew-matnr,
         bwkey TYPE mbew-bwkey,
         vprsv TYPE mbew-vprsv,
         verpr TYPE mbew-verpr,
         stprs TYPE mbew-stprs,
         peinh TYPE mbew-peinh,
       END OF ty_val.
DATA: lt_po  TYPE STANDARD TABLE OF ty_po, ls_po TYPE ty_po,
      lt_val TYPE STANDARD TABLE OF ty_val, ls_val TYPE ty_val,
      l_unit TYPE p LENGTH 9 DECIMALS 4, l_ref TYPE p LENGTH 9 DECIMALS 4,
      l_pct  TYPE p LENGTH 9 DECIMALS 1, l_var TYPE p LENGTH 9 DECIMALS 2, l_tot TYPE p LENGTH 9 DECIMALS 2.
SELECT-OPTIONS: s_bedat FOR ekko-bedat, s_werks FOR ekpo-werks, s_matnr FOR ekpo-matnr.

START-OF-SELECTION.
  SELECT p~ebeln p~ebelp p~matnr p~werks p~menge p~netpr p~peinh k~wkurs k~bedat
    INTO TABLE lt_po FROM ekpo AS p INNER JOIN ekko AS k ON p~ebeln = k~ebeln
    WHERE k~bstyp = 'F' AND k~bedat IN s_bedat AND p~werks IN s_werks
      AND p~matnr IN s_matnr AND p~matnr <> space AND p~loekz = space AND p~knttp = space.
  IF lt_po IS NOT INITIAL.
    SELECT matnr bwkey vprsv verpr stprs peinh FROM mbew INTO TABLE lt_val
      FOR ALL ENTRIES IN lt_po WHERE matnr = lt_po-matnr AND bwkey = lt_po-werks AND bwtar = space.
  ENDIF.
  SORT lt_val BY matnr bwkey.
  SORT lt_po BY matnr bedat ebeln ebelp.
  WRITE: /1 'Material', 20 'Plnt', 25 'PO', 37 'Date', 48 'PO price', 68 'Valuation', 88 'Var %', 106 'Variance INR'.
  ULINE (130).
  LOOP AT lt_po INTO ls_po.
    READ TABLE lt_val INTO ls_val WITH KEY matnr = ls_po-matnr bwkey = ls_po-werks BINARY SEARCH.
    CHECK sy-subrc = 0 AND ls_val-peinh > 0 AND ls_po-peinh > 0.
    IF ls_val-vprsv = 'S'.
      l_ref = ls_val-stprs / ls_val-peinh.
    ELSE.
      l_ref = ls_val-verpr / ls_val-peinh.
    ENDIF.
    CHECK l_ref > 0.
    l_unit = ls_po-netpr * ls_po-wkurs / ls_po-peinh.
    l_pct = ( l_unit - l_ref ) * 100 / l_ref.
    IF abs( l_pct ) < c_limit.
      CONTINUE.
    ENDIF.
    l_var = ( l_unit - l_ref ) * ls_po-menge.
    l_tot = l_tot + l_var.
    WRITE: /1 ls_po-matnr, 20 ls_po-werks, 25 ls_po-ebeln, 37 ls_po-bedat, 48(18) l_unit, 68(18) l_ref, 88(12) l_pct, 102(18) l_var.
  ENDLOOP.
  ULINE (130).
  WRITE: /1 'Total', 102(18) l_tot.
