*&---------------------------------------------------------------------*
*& Report  ZFI_ASSIGNMENT_CHANGE
*& Mass change of assignment and text in G/L items (for clearing)
*& RAMESHK 14.05.2015
*&---------------------------------------------------------------------*
REPORT zfi_assignment_change LINE-SIZE 120.
TABLES: bsis.
PARAMETERS: p_bukrs LIKE bsis-bukrs OBLIGATORY DEFAULT '1000', p_hkont LIKE bsis-hkont OBLIGATORY, p_gjahr LIKE bsis-gjahr OBLIGATORY, p_new LIKE bsis-zuonr, p_test AS CHECKBOX DEFAULT 'X'.
SELECT-OPTIONS: s_belnr FOR bsis-belnr OBLIGATORY.
DATA: it_bsis LIKE bsis OCCURS 0 WITH HEADER LINE.
START-OF-SELECTION.
  SELECT * FROM bsis INTO TABLE it_bsis WHERE bukrs = p_bukrs AND hkont = p_hkont AND gjahr = p_gjahr AND belnr IN s_belnr.
  LOOP AT it_bsis.
    WRITE: / it_bsis-belnr, it_bsis-buzei, it_bsis-zuonr, '->', p_new.
    CHECK p_test = space.
    UPDATE bseg SET zuonr = p_new WHERE bukrs = it_bsis-bukrs AND belnr = it_bsis-belnr AND gjahr = it_bsis-gjahr AND buzei = it_bsis-buzei.
    DELETE bsis FROM it_bsis.
    it_bsis-zuonr = p_new.
    INSERT bsis FROM it_bsis.
  ENDLOOP.
  IF p_test = space.
    COMMIT WORK.
  ENDIF.
