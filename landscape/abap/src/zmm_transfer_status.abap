REPORT zmm_transfer_status NO STANDARD PAGE HEADING LINE-SIZE 120.
* Deliveries for customer returns and depot transfers, not yet complete
* SKULKARNI 2015
TABLES: vbak, vbuk.
SELECT-OPTIONS: s_erdat FOR vbak-erdat, s_vkorg FOR vbak-vkorg.
DATA: BEGIN OF it OCCURS 0, vbeln LIKE vbak-vbeln, erdat LIKE vbak-erdat, auart LIKE vbak-auart, kunnr LIKE vbak-kunnr, lfstk LIKE vbuk-lfstk, gbstk LIKE vbuk-gbstk, END OF it.
DATA: BEGIN OF ip OCCURS 0, vbeln LIKE vbup-vbeln, posnr LIKE vbup-posnr, lfsta LIKE vbup-lfsta, END OF ip, n TYPE i.
START-OF-SELECTION.
  SELECT a~vbeln a~erdat a~auart a~kunnr u~lfstk u~gbstk INTO TABLE it
    FROM vbak AS a INNER JOIN vbuk AS u ON u~vbeln = a~vbeln
    WHERE a~erdat IN s_erdat AND a~vkorg IN s_vkorg AND u~gbstk <> 'C'.
  IF NOT it[] IS INITIAL.
    SELECT vbeln posnr lfsta FROM vbup INTO TABLE ip FOR ALL ENTRIES IN it WHERE vbeln = it-vbeln AND lfsta <> 'C'.
  ENDIF.
  LOOP AT it.
    CLEAR n.
    LOOP AT ip WHERE vbeln = it-vbeln.
      n = n + 1.
    ENDLOOP.
    WRITE: / it-vbeln, it-erdat, it-auart, it-kunnr, it-lfstk, it-gbstk, n.
  ENDLOOP.
  WRITE: / 'Documents', sy-tfill.
