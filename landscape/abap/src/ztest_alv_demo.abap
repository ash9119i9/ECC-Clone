REPORT ztest_alv_demo.
TYPE-POOLS slis.
DATA: it LIKE t001w OCCURS 0 WITH HEADER LINE.
SELECT * FROM t001w INTO TABLE it.
CALL FUNCTION 'REUSE_ALV_GRID_DISPLAY'
  EXPORTING
    i_structure_name = 'T001W'
  TABLES
    t_outtab         = it.
