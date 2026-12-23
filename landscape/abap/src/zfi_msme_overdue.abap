REPORT zfi_msme_overdue NO STANDARD PAGE HEADING LINE-SIZE 132.
*----------------------------------------------------------------------*
* Dues to small vendors beyond the allowed days, for the annual return
* NJOSHI 12.03.2019
*----------------------------------------------------------------------*
TABLES: bsik.
PARAMETERS: p_bukrs LIKE bsik-bukrs DEFAULT '1000', p_days TYPE i DEFAULT 45, p_rate TYPE p LENGTH 5 DECIMALS 2 DEFAULT '19.50', p_date LIKE sy-datum DEFAULT sy-datum.
SELECT-OPTIONS s_lifnr FOR bsik-lifnr.
DATA: wa_bsik LIKE bsik, l_days TYPE i, l_int TYPE p LENGTH 9 DECIMALS 2, t_amt TYPE p LENGTH 9 DECIMALS 2, t_int TYPE p LENGTH 9 DECIMALS 2, l_name LIKE lfa1-name1.
START-OF-SELECTION.
  SELECT * FROM bsik INTO wa_bsik WHERE bukrs = p_bukrs AND lifnr IN s_lifnr AND shkzg = 'H' AND bldat <= p_date ORDER BY lifnr bldat belnr buzei.
    l_days = p_date - wa_bsik-bldat - p_days.
    CHECK l_days > 0.
    l_int = wa_bsik-dmbtr * p_rate * l_days / 36500.
    SELECT SINGLE name1 FROM lfa1 INTO l_name WHERE lifnr = wa_bsik-lifnr.
    WRITE: /1 wa_bsik-lifnr, l_name(25), wa_bsik-xblnr, wa_bsik-bldat, l_days, wa_bsik-dmbtr, l_int.
    t_amt = t_amt + wa_bsik-dmbtr.
    t_int = t_int + l_int.
  ENDSELECT.
  WRITE: /1 'Total overdue', t_amt, 'Interest', t_int.
