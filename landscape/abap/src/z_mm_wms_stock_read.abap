FUNCTION z_mm_wms_stock_read.
*"----------------------------------------------------------------------
*"*"Local Interface:
*"  IMPORTING
*"     VALUE(I_WERKS) TYPE WERKS_D
*"     VALUE(I_LGORT) TYPE LGORT_D
*"  TABLES
*"      ET_STOCK STRUCTURE  MARD
*"----------------------------------------------------------------------
* EXTMANOJ 06.2019 stock per storage location
  SELECT * FROM mard INTO TABLE et_stock WHERE werks = i_werks AND lgort = i_lgort AND lvorm = space.
ENDFUNCTION.
