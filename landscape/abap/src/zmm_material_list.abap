REPORT zmm_material_list.
* material list for stores
* EXTMANOJ
TABLES: mara, marc.
SELECT-OPTIONS: s_mtart FOR mara-mtart, s_werks FOR marc-werks.
DATA: BEGIN OF wa, matnr LIKE mara-matnr, mtart LIKE mara-mtart, matkl LIKE mara-matkl, meins LIKE mara-meins, werks LIKE marc-werks, dispo LIKE marc-dispo, END OF wa.
DATA: txt LIKE makt-maktx.
SELECT a~matnr a~mtart a~matkl a~meins c~werks c~dispo INTO wa
  FROM mara AS a INNER JOIN marc AS c ON c~matnr = a~matnr
  WHERE a~mtart IN s_mtart AND c~werks IN s_werks AND a~lvorm = ' '
  ORDER BY a~matnr c~werks.
  CLEAR txt.
  SELECT SINGLE maktx FROM makt INTO txt WHERE matnr = wa-matnr AND spras = sy-langu.
  WRITE: / wa-matnr, txt, wa-mtart, wa-matkl, wa-meins, wa-werks, wa-dispo.
ENDSELECT.
