*&---------------------------------------------------------------------*
*& Report  ZFI_GRIR_PROVISION
*& Provision for goods received not invoiced
*& VDESHMUKH 29.03.2015
*& 30.03.2016 RAMESHK  posting by batch input instead of journal upload
*&---------------------------------------------------------------------*
REPORT zfi_grir_provision NO STANDARD PAGE HEADING LINE-SIZE 132.
TABLES: ekbe, ekko.
PARAMETERS: p_bukrs LIKE ekko-bukrs DEFAULT '1000', p_stich LIKE sy-datum OBLIGATORY,
            p_age TYPE i DEFAULT 15, p_test AS CHECKBOX DEFAULT 'X'.
CONSTANTS: c_exp LIKE bseg-hkont VALUE '0000400000', c_prov LIKE bseg-hkont VALUE '0000191100'.
DATA: BEGIN OF gt_po OCCURS 0, ebeln LIKE ekko-ebeln, lifnr LIKE ekko-lifnr, END OF gt_po.
DATA: BEGIN OF gt_ekbe OCCURS 0,
        ebeln LIKE ekbe-ebeln, ebelp LIKE ekbe-ebelp, vgabe LIKE ekbe-vgabe, gjahr LIKE ekbe-gjahr, belnr LIKE ekbe-belnr, buzei LIKE ekbe-buzei,
        budat LIKE ekbe-budat, shkzg LIKE ekbe-shkzg, dmbtr LIKE ekbe-dmbtr,
      END OF gt_ekbe.
DATA: BEGIN OF gt_prov OCCURS 0, ebeln LIKE ekbe-ebeln, ebelp LIKE ekbe-ebelp, amount TYPE p LENGTH 9 DECIMALS 2, END OF gt_prov.
DATA: g_limit LIKE sy-datum, g_total TYPE p LENGTH 9 DECIMALS 2, g_amt(16) TYPE c, g_dat(10) TYPE c.
DATA: bdcdata LIKE bdcdata OCCURS 0 WITH HEADER LINE, messtab LIKE bdcmsgcoll OCCURS 0 WITH HEADER LINE.

START-OF-SELECTION.
  g_limit = p_stich - p_age.
  SELECT ebeln lifnr FROM ekko INTO TABLE gt_po WHERE bukrs = p_bukrs AND bstyp = 'F'.
  CHECK sy-subrc = 0.
  SELECT ebeln ebelp vgabe gjahr belnr buzei budat shkzg dmbtr FROM ekbe INTO TABLE gt_ekbe
    FOR ALL ENTRIES IN gt_po WHERE ebeln = gt_po-ebeln AND vgabe IN ('1','2') AND budat <= p_stich.
  LOOP AT gt_ekbe.
    gt_prov-ebeln = gt_ekbe-ebeln.
    gt_prov-ebelp = gt_ekbe-ebelp.
    gt_prov-amount = gt_ekbe-dmbtr.
    IF ( gt_ekbe-vgabe = '1' AND gt_ekbe-shkzg = 'H' ) OR ( gt_ekbe-vgabe = '2' AND gt_ekbe-shkzg = 'S' ).
      gt_prov-amount = gt_prov-amount * -1.
    ENDIF.
    COLLECT gt_prov.
  ENDLOOP.
  DELETE gt_prov WHERE amount <= 0.
  SORT: gt_prov BY ebeln ebelp, gt_ekbe BY ebeln ebelp budat, gt_po BY ebeln.
  WRITE: /1 'Provision for goods received not invoiced as on', p_stich.
  ULINE (90).
  LOOP AT gt_prov.
    READ TABLE gt_ekbe WITH KEY ebeln = gt_prov-ebeln ebelp = gt_prov-ebelp BINARY SEARCH.
    CHECK gt_ekbe-budat <= g_limit.
    READ TABLE gt_po WITH KEY ebeln = gt_prov-ebeln BINARY SEARCH.
    WRITE: /1 gt_prov-ebeln, 13 gt_prov-ebelp, 20 gt_po-lifnr, 32 gt_ekbe-budat, 44 gt_prov-amount.
    g_total = g_total + gt_prov-amount.
  ENDLOOP.
  ULINE (90).
  WRITE: /1 'Total provision', 44 g_total.
  IF p_test IS INITIAL AND g_total > 0.
    PERFORM post_provision.
  ENDIF.

FORM post_provision.
  WRITE g_total TO g_amt LEFT-JUSTIFIED.
  WRITE p_stich TO g_dat DD/MM/YYYY.
  PERFORM bdc_dynpro USING 'SAPMF05A' '0100'.
  PERFORM bdc_field USING 'BKPF-BLDAT' g_dat.
  PERFORM bdc_field USING 'BKPF-BLART' 'SA'.
  PERFORM bdc_field USING 'BKPF-BUKRS' p_bukrs.
  PERFORM bdc_field USING 'BKPF-WAERS' 'INR'.
  PERFORM bdc_field USING 'BKPF-BKTXT' 'GRIR PROVISION'.
  PERFORM bdc_field USING 'RF05A-NEWBS' '40'.
  PERFORM bdc_field USING 'RF05A-NEWKO' c_exp.
  PERFORM bdc_field USING 'BDC_OKCODE' '/00'.
  PERFORM bdc_dynpro USING 'SAPMF05A' '0300'.
  PERFORM bdc_field USING 'BSEG-WRBTR' g_amt.
  PERFORM bdc_field USING 'RF05A-NEWBS' '50'.
  PERFORM bdc_field USING 'RF05A-NEWKO' c_prov.
  PERFORM bdc_field USING 'BDC_OKCODE' '/00'.
  PERFORM bdc_dynpro USING 'SAPMF05A' '0300'.
  PERFORM bdc_field USING 'BSEG-WRBTR' '*'.
  PERFORM bdc_field USING 'BDC_OKCODE' '=BU'.
  CALL TRANSACTION 'F-02' USING bdcdata MODE 'N' UPDATE 'S' MESSAGES INTO messtab.
  LOOP AT messtab.
    WRITE: / messtab-msgtyp, messtab-msgid, messtab-msgnr, messtab-msgv1.
  ENDLOOP.
ENDFORM.                    "post_provision

FORM bdc_dynpro USING program dynpro.
  CLEAR bdcdata.
  bdcdata-program = program.
  bdcdata-dynpro = dynpro.
  bdcdata-dynbegin = 'X'.
  APPEND bdcdata.
ENDFORM.                    "bdc_dynpro

FORM bdc_field USING fnam fval.
  CLEAR bdcdata.
  bdcdata-fnam = fnam.
  bdcdata-fval = fval.
  APPEND bdcdata.
ENDFORM.                    "bdc_field
