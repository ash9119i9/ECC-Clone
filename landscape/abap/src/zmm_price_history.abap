REPORT zmm_price_history NO STANDARD PAGE HEADING LINE-SIZE 120.
*----------------------------------------------------------------------*
* Last prices paid for a material, with info record price
* SKULKARNI 30.08.2015
*----------------------------------------------------------------------*
TABLES: ekpo.
SELECT-OPTIONS s_matnr FOR ekpo-matnr.
PARAMETERS: p_last TYPE i DEFAULT 5.
DATA: BEGIN OF t_po OCCURS 0,
        matnr LIKE ekpo-matnr, bedat LIKE ekko-bedat, ebeln LIKE ekko-ebeln, ebelp LIKE ekpo-ebelp, lifnr LIKE ekko-lifnr,
        netpr LIKE ekpo-netpr, peinh LIKE ekpo-peinh, waers LIKE ekko-waers,
      END OF t_po.
DATA: n TYPE i, l_info LIKE eine-netpr, l_infnr LIKE eina-infnr, l_kbetr LIKE konp-kbetr, l_knumh LIKE a017-knumh.
START-OF-SELECTION.
  SELECT p~matnr k~bedat k~ebeln p~ebelp k~lifnr p~netpr p~peinh k~waers INTO TABLE t_po
    FROM ekko AS k INNER JOIN ekpo AS p ON p~ebeln = k~ebeln
    WHERE p~matnr IN s_matnr AND p~matnr <> space AND p~loekz = space AND k~bstyp = 'F'.
  SORT t_po BY matnr ASCENDING bedat DESCENDING ebeln DESCENDING ebelp.
  LOOP AT t_po.
    AT NEW matnr.
      CLEAR n.
      WRITE: / 'Material', t_po-matnr.
    ENDAT.
    n = n + 1.
    CHECK n <= p_last.
    CLEAR: l_infnr, l_info, l_knumh, l_kbetr.
    SELECT SINGLE infnr FROM eina INTO l_infnr WHERE matnr = t_po-matnr AND lifnr = t_po-lifnr AND loekz = space.
    IF sy-subrc = 0.
      SELECT SINGLE netpr FROM eine INTO l_info WHERE infnr = l_infnr AND ekorg = '1000' AND esokz = '0'.
    ENDIF.
    SELECT SINGLE knumh FROM a017 INTO l_knumh WHERE kappl = 'M' AND kschl = 'PB00' AND lifnr = t_po-lifnr
      AND matnr = t_po-matnr AND ekorg = '1000' AND datbi >= sy-datum.
    IF sy-subrc = 0.
      SELECT SINGLE kbetr FROM konp INTO l_kbetr WHERE knumh = l_knumh AND loevm_ko = space.
    ENDIF.
    WRITE: /3 t_po-bedat, t_po-ebeln, t_po-ebelp, t_po-lifnr, t_po-netpr, t_po-peinh, t_po-waers, l_info, l_kbetr.
  ENDLOOP.
