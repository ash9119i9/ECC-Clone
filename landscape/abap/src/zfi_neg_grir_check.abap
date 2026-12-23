REPORT zfi_neg_grir_check NO STANDARD PAGE HEADING LINE-SIZE 120.
* items where more was invoiced than received - EXTMANOJ 03.2018
PARAMETERS p_bukrs LIKE t001-bukrs DEFAULT '1000'.
TABLES ekbe.
DATA: BEGIN OF it OCCURS 0, ebeln LIKE ekbe-ebeln, ebelp LIKE ekbe-ebelp, vgabe LIKE ekbe-vgabe, shkzg LIKE ekbe-shkzg, menge LIKE ekbe-menge, END OF it.
DATA: BEGIN OF su OCCURS 0, ebeln LIKE ekbe-ebeln, ebelp LIKE ekbe-ebelp, gr LIKE ekbe-menge, ir LIKE ekbe-menge, END OF su.
DATA: n TYPE i, d LIKE ekbe-menge.
START-OF-SELECTION.
  SELECT b~ebeln b~ebelp b~vgabe b~shkzg SUM( b~menge ) INTO TABLE it
    FROM ekbe AS b INNER JOIN ekko AS k ON k~ebeln = b~ebeln
    WHERE k~bukrs = p_bukrs AND b~vgabe IN ('1','2')
    GROUP BY b~ebeln b~ebelp b~vgabe b~shkzg.
  LOOP AT it.
    CLEAR su.
    su-ebeln = it-ebeln.
    su-ebelp = it-ebelp.
    IF it-shkzg = 'H'.
      it-menge = - it-menge.
    ENDIF.
    IF it-vgabe = '1'.
      su-gr = it-menge.
    ELSE.
      su-ir = it-menge.
    ENDIF.
    COLLECT su.
  ENDLOOP.
  SORT su BY ebeln ebelp.
  LOOP AT su WHERE ir > 0.
    CHECK su-ir > su-gr.
    d = su-ir - su-gr.
    n = n + 1.
    WRITE: / su-ebeln, su-ebelp, su-gr, su-ir, d.
  ENDLOOP.
  WRITE: / 'Items:', n.
