REPORT zrp_idoc_summary NO STANDARD PAGE HEADING LINE-SIZE 100.
* IDoc count by message and status                          EXTMANOJ 2016
TABLES edidc.
SELECT-OPTIONS: s_credat FOR edidc-credat, s_mestyp FOR edidc-mestyp.
DATA: BEGIN OF it OCCURS 0, mestyp LIKE edidc-mestyp, direct LIKE edidc-direct, status LIKE edidc-status, cnt TYPE i, END OF it.
START-OF-SELECTION.
  SELECT mestyp direct status COUNT(*) INTO TABLE it FROM edidc WHERE credat IN s_credat AND mestyp IN s_mestyp GROUP BY mestyp direct status.
  SORT it BY mestyp direct status.
  LOOP AT it.
    WRITE: / it-mestyp(12), it-direct, it-status, it-cnt.
    IF it-status = '51' OR it-status = '02' OR it-status = '56'.
      WRITE 'check'.
    ENDIF.
  ENDLOOP.
