*&---------------------------------------------------------------------*
*& Report  ZMM_SPEND_PLANT
*& MIS : purchase spend by plant and material group
*& RAMESHK 02.04.2015  (monthly MIS pack for management)
*&---------------------------------------------------------------------*
REPORT zmm_spend_plant NO STANDARD PAGE HEADING LINE-SIZE 132.
TABLES: ekbe, ekpo.
DATA: BEGIN OF gt_rec OCCURS 0,
        ebeln LIKE ekbe-ebeln,
        ebelp LIKE ekbe-ebelp,
        gjahr LIKE ekbe-gjahr,
        belnr LIKE ekbe-belnr,
        buzei LIKE ekbe-buzei,
        shkzg LIKE ekbe-shkzg,
        dmbtr LIKE ekbe-dmbtr,
      END OF gt_rec.
DATA: BEGIN OF gt_item OCCURS 0,
        ebeln LIKE ekpo-ebeln,
        ebelp LIKE ekpo-ebelp,
        werks LIKE ekpo-werks,
        matkl LIKE ekpo-matkl,
      END OF gt_item.
DATA: BEGIN OF gt_sum OCCURS 0,
        werks LIKE ekpo-werks,
        matkl LIKE ekpo-matkl,
        spend TYPE p LENGTH 9 DECIMALS 2,
        recpt TYPE i,
      END OF gt_sum.
DATA: g_plant LIKE t001w-name1, g_group LIKE t023t-wgbez, g_tot TYPE p LENGTH 9 DECIMALS 2, g_all TYPE p LENGTH 9 DECIMALS 2.
SELECT-OPTIONS: s_budat FOR ekbe-budat OBLIGATORY, s_werks FOR ekpo-werks.

START-OF-SELECTION.
  SELECT ebeln ebelp gjahr belnr buzei shkzg dmbtr FROM ekbe INTO TABLE gt_rec
    WHERE vgabe = '1' AND budat IN s_budat.
  IF sy-subrc NE 0.
    WRITE: / 'No receipts in this period'.
    EXIT.
  ENDIF.
  SELECT ebeln ebelp werks matkl FROM ekpo INTO TABLE gt_item
    FOR ALL ENTRIES IN gt_rec
    WHERE ebeln = gt_rec-ebeln AND ebelp = gt_rec-ebelp AND werks IN s_werks.
  SORT gt_item BY ebeln ebelp.
  LOOP AT gt_rec.
    READ TABLE gt_item WITH KEY ebeln = gt_rec-ebeln ebelp = gt_rec-ebelp BINARY SEARCH.
    CHECK sy-subrc = 0.
    CLEAR gt_sum.
    gt_sum-werks = gt_item-werks.
    gt_sum-matkl = gt_item-matkl.
    gt_sum-spend = gt_rec-dmbtr.
    IF gt_rec-shkzg = 'H'.
      gt_sum-spend = gt_sum-spend * -1.
    ENDIF.
    gt_sum-recpt = 1.
    COLLECT gt_sum.
  ENDLOOP.
  SORT gt_sum BY werks matkl.
  LOOP AT gt_sum.
    AT NEW werks.
      CLEAR g_tot.
      SELECT SINGLE name1 FROM t001w INTO g_plant WHERE werks = gt_sum-werks.
      SKIP.
      WRITE: /1 'Plant', gt_sum-werks, g_plant.
      ULINE (80).
    ENDAT.
    CLEAR g_group.
    SELECT SINGLE wgbez FROM t023t INTO g_group WHERE spras = 'E' AND matkl = gt_sum-matkl.
    WRITE: /3 gt_sum-matkl, 14 g_group, 36 gt_sum-recpt, 50 gt_sum-spend.
    g_tot = g_tot + gt_sum-spend.
    g_all = g_all + gt_sum-spend.
    AT END OF werks.
      WRITE: /3 'Plant total', 50 g_tot.
    ENDAT.
  ENDLOOP.
  SKIP.
  WRITE: /1 'Total spend INR', 50 g_all.
