REPORT zfi_tax_vs_gl_check NO STANDARD PAGE HEADING LINE-SIZE 120.
* tax register total against GL for the open year - EXTMANOJ 03.2018
PARAMETERS: p_bukrs LIKE t001-bukrs DEFAULT '1000', p_gjahr LIKE bkpf-gjahr.
DATA: l_reg_s LIKE bset-hwste, l_reg_h LIKE bset-hwste, l_reg TYPE p LENGTH 9 DECIMALS 2, l_gl TYPE p LENGTH 9 DECIMALS 2, l_diff TYPE p LENGTH 9 DECIMALS 2, l_acct LIKE glt0-racct, wa LIKE glt0.
START-OF-SELECTION.
  IF p_gjahr IS INITIAL.
    CALL FUNCTION 'GET_CURRENT_YEAR'
      EXPORTING
        bukrs = p_bukrs
        date  = sy-datum
      IMPORTING
        curry = p_gjahr.
  ENDIF.
  DO 3 TIMES.
    CASE sy-index.
      WHEN 1. l_acct = '0000154010'.
      WHEN 2. l_acct = '0000154011'.
      WHEN 3. l_acct = '0000154012'.
    ENDCASE.
    CLEAR: l_reg_s, l_reg_h, l_gl.
    SELECT SUM( hwste ) FROM bset INTO l_reg_s WHERE bukrs = p_bukrs AND gjahr = p_gjahr AND hkont = l_acct AND shkzg = 'S'.
    SELECT SUM( hwste ) FROM bset INTO l_reg_h WHERE bukrs = p_bukrs AND gjahr = p_gjahr AND hkont = l_acct AND shkzg = 'H'.
    l_reg = l_reg_s - l_reg_h.
    SELECT * FROM glt0 INTO wa WHERE rldnr = '00' AND rrcty = '0' AND rvers = '001' AND bukrs = p_bukrs AND ryear = p_gjahr AND racct = l_acct.
      l_gl = l_gl + wa-hsl01 + wa-hsl02 + wa-hsl03 + wa-hsl04 + wa-hsl05 + wa-hsl06 + wa-hsl07 + wa-hsl08 + wa-hsl09 + wa-hsl10 + wa-hsl11 + wa-hsl12.
    ENDSELECT.
    l_diff = l_reg - l_gl.
    WRITE: / l_acct, p_gjahr, l_reg, l_gl, l_diff.
  ENDDO.
