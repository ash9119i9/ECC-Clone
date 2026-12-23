*&---------------------------------------------------------------------*
*& Report  ZFI_GL_BALANCE
*& Trial balance per period (Excel upload format for head office)
*& VDESHMUKH 15.04.2014
*&---------------------------------------------------------------------*
REPORT zfi_gl_balance NO STANDARD PAGE HEADING LINE-SIZE 132.
TABLES: glt0.
PARAMETERS: p_bukrs LIKE glt0-bukrs DEFAULT '1000', p_ryear LIKE glt0-ryear OBLIGATORY, p_monat TYPE i DEFAULT 12.
SELECT-OPTIONS s_racct FOR glt0-racct.
DATA: i_glt0 LIKE glt0 OCCURS 0 WITH HEADER LINE.
DATA: BEGIN OF i_bal OCCURS 0, racct LIKE glt0-racct, open TYPE p LENGTH 9 DECIMALS 2, debit TYPE p LENGTH 9 DECIMALS 2, credit TYPE p LENGTH 9 DECIMALS 2, END OF i_bal.
DATA: l_close TYPE p LENGTH 9 DECIMALS 2, l_tot TYPE p LENGTH 9 DECIMALS 2, l_txt LIKE skat-txt20, l_mon TYPE i.
FIELD-SYMBOLS <f> TYPE ANY.
START-OF-SELECTION.
  SELECT * FROM glt0 INTO TABLE i_glt0 WHERE rldnr = '00' AND rvers = '001' AND bukrs = p_bukrs AND ryear = p_ryear AND racct IN s_racct.
  LOOP AT i_glt0.
    CLEAR i_bal.
    i_bal-racct = i_glt0-racct.
    i_bal-open = i_glt0-hslvt.
    DO 16 TIMES.
      l_mon = sy-index.
      IF l_mon > p_monat.
        EXIT.
      ENDIF.
      CASE l_mon.
        WHEN 1. ASSIGN i_glt0-hsl01 TO <f>.
        WHEN 2. ASSIGN i_glt0-hsl02 TO <f>.
        WHEN 3. ASSIGN i_glt0-hsl03 TO <f>.
        WHEN 4. ASSIGN i_glt0-hsl04 TO <f>.
        WHEN 5. ASSIGN i_glt0-hsl05 TO <f>.
        WHEN 6. ASSIGN i_glt0-hsl06 TO <f>.
        WHEN 7. ASSIGN i_glt0-hsl07 TO <f>.
        WHEN 8. ASSIGN i_glt0-hsl08 TO <f>.
        WHEN 9. ASSIGN i_glt0-hsl09 TO <f>.
        WHEN 10. ASSIGN i_glt0-hsl10 TO <f>.
        WHEN 11. ASSIGN i_glt0-hsl11 TO <f>.
        WHEN 12. ASSIGN i_glt0-hsl12 TO <f>.
        WHEN 13. ASSIGN i_glt0-hsl13 TO <f>.
        WHEN 14. ASSIGN i_glt0-hsl14 TO <f>.
        WHEN 15. ASSIGN i_glt0-hsl15 TO <f>.
        WHEN 16. ASSIGN i_glt0-hsl16 TO <f>.
      ENDCASE.
      IF i_glt0-drcrk = 'S'.
        i_bal-debit = i_bal-debit + <f>.
      ELSE.
        i_bal-credit = i_bal-credit + <f>.
      ENDIF.
    ENDDO.
    COLLECT i_bal.
  ENDLOOP.
  SORT i_bal BY racct.
  WRITE: /1 'Account', 12 'Name', 34 'Opening', 56 'Debit', 78 'Credit', 100 'Closing'.
  ULINE (122).
  LOOP AT i_bal.
    CLEAR l_txt.
    SELECT SINGLE txt20 FROM skat INTO l_txt WHERE spras = 'E' AND ktopl = 'RPCA' AND saknr = i_bal-racct.
    l_close = i_bal-open + i_bal-debit + i_bal-credit.
    l_tot = l_tot + l_close.
    WRITE: /1 i_bal-racct, 12 l_txt, 33(20) i_bal-open, 55(20) i_bal-debit, 77(20) i_bal-credit, 99(20) l_close.
  ENDLOOP.
  ULINE (122).
  WRITE: /1 'Difference', 99(20) l_tot.
