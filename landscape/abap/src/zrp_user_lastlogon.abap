REPORT zrp_user_lastlogon NO STANDARD PAGE HEADING.
* users not logged on for n days (SOX / internal audit)     EXTMANOJ 2017
TABLES usr02.
PARAMETERS: p_days TYPE i DEFAULT 90.
DATA: it LIKE usr02 OCCURS 0 WITH HEADER LINE, d TYPE i, role LIKE agr_users-agr_name, r TYPE i.
START-OF-SELECTION.
  SELECT * FROM usr02 INTO TABLE it WHERE ustyp = 'A'.
  SORT it BY bname.
  LOOP AT it.
    IF it-trdat IS INITIAL.
      WRITE: / it-bname, it-class, 'never'.
      CONTINUE.
    ENDIF.
    d = sy-datum - it-trdat.
    CHECK d > p_days.
    SELECT COUNT(*) FROM agr_users INTO r WHERE uname = it-bname.
    WRITE: / it-bname, it-class, it-trdat, d, 'roles', r.
  ENDLOOP.
