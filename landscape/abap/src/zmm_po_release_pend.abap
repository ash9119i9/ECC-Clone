REPORT zmm_po_release_pend NO STANDARD PAGE HEADING.
* POs waiting for release            NJOSHI  23.10.2015
TABLES ekko.
SELECT-OPTIONS s_ekgrp FOR ekko-ekgrp.
DATA: wa_ekko LIKE ekko, l_net TYPE p LENGTH 9 DECIMALS 2, l_age TYPE i, l_cnt TYPE i.
START-OF-SELECTION.
  SELECT * FROM ekko INTO wa_ekko WHERE frgke = 'B' AND loekz = space AND ekgrp IN s_ekgrp ORDER BY PRIMARY KEY.
    SELECT SUM( netwr ) FROM ekpo INTO l_net WHERE ebeln = wa_ekko-ebeln AND loekz = space.
    l_age = sy-datum - wa_ekko-bedat.
    l_cnt = l_cnt + 1.
    WRITE: / wa_ekko-ebeln, wa_ekko-lifnr, wa_ekko-frgsx, wa_ekko-frgzu, l_net, wa_ekko-waers, wa_ekko-bedat, l_age.
  ENDSELECT.
  IF l_cnt = 0.
    WRITE / 'Nothing to release'.
  ELSE.
    WRITE: / 'Waiting:', l_cnt.
  ENDIF.
