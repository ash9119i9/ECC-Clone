REPORT zfi_payment_advice NO STANDARD PAGE HEADING LINE-SIZE 100.
*----------------------------------------------------------------------*
* Payment advice to vendor, one page per payment         RAMESHK  2014
* 14.12.2016 NJOSHI  bill number and TDS shown separately
*----------------------------------------------------------------------*
TABLES: reguh.
SELECT-OPTIONS: s_laufd FOR reguh-laufd, s_laufi FOR reguh-laufi, s_lifnr FOR reguh-lifnr.
PARAMETERS: p_zbukr LIKE reguh-zbukr DEFAULT '1000'.
DATA: i_reguh LIKE reguh OCCURS 0 WITH HEADER LINE, i_regup LIKE regup OCCURS 0 WITH HEADER LINE.
DATA: w_bills TYPE p LENGTH 8 DECIMALS 2, w_paid TYPE p LENGTH 8 DECIMALS 2, w_diff TYPE p LENGTH 8 DECIMALS 2, w_butxt LIKE t001-butxt.
START-OF-SELECTION.
  SELECT * FROM reguh INTO TABLE i_reguh
    WHERE laufd IN s_laufd AND laufi IN s_laufi AND zbukr = p_zbukr AND lifnr IN s_lifnr AND xvorl = space AND vblnr <> space.
  IF i_reguh[] IS INITIAL.
    WRITE / 'No payments found'.
    LEAVE LIST-PROCESSING.
  ENDIF.
  SELECT * FROM regup INTO TABLE i_regup FOR ALL ENTRIES IN i_reguh
    WHERE laufd = i_reguh-laufd AND laufi = i_reguh-laufi AND xvorl = space AND zbukr = i_reguh-zbukr AND lifnr = i_reguh-lifnr AND vblnr = i_reguh-vblnr.
  SELECT SINGLE butxt FROM t001 INTO w_butxt WHERE bukrs = p_zbukr.
  SORT i_reguh BY laufd lifnr vblnr.
  SORT i_regup BY laufd lifnr vblnr bldat belnr.
  LOOP AT i_reguh.
    CLEAR w_bills.
    WRITE: /1 w_butxt, 50 'PAYMENT ADVICE'.
    WRITE: /1 'To', i_reguh-znme1, 50 'Payment document', i_reguh-vblnr.
    WRITE: /50 'Date', i_reguh-zaldt.
    SKIP.
    LOOP AT i_regup WHERE laufd = i_reguh-laufd AND laufi = i_reguh-laufi AND lifnr = i_reguh-lifnr AND vblnr = i_reguh-vblnr.
      IF i_regup-shkzg = 'H'.
        w_bills = w_bills + i_regup-wrbtr.
      ELSE.
        w_bills = w_bills - i_regup-wrbtr.
      ENDIF.
      WRITE: /3 i_regup-xblnr, 22 i_regup-bldat, 35 i_regup-belnr, 47 i_regup-wrbtr, i_regup-waers.
    ENDLOOP.
    w_paid = abs( i_reguh-rwbtr ).
    w_diff = w_bills - w_paid.
    WRITE: /3 'Bills', 47(18) w_bills.
    WRITE: /3 'Tax and discount deducted', 47(18) w_diff.
    WRITE: /3 'Paid', 47(18) w_paid, i_reguh-waers.
    ULINE (90).
  ENDLOOP.
