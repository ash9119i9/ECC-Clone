REPORT ztest_idoc_seg LINE-SIZE 200.
* show segments of one idoc
PARAMETERS p_docnum LIKE edidc-docnum.
DATA: it LIKE edid4 OCCURS 0 WITH HEADER LINE.
SELECT * FROM edid4 INTO TABLE it WHERE docnum = p_docnum.
SORT it BY segnum.
LOOP AT it.
  WRITE: / it-segnum, it-segnam(12), it-sdata(150).
ENDLOOP.
