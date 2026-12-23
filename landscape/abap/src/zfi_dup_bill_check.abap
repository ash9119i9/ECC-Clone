REPORT zfi_dup_bill_check NO STANDARD PAGE HEADING LINE-SIZE 130.
* same bill number booked twice for one vendor        APTEAM request 2018
* NJOSHI
TABLES: rbkp.
SELECT-OPTIONS: s_lifnr FOR rbkp-lifnr, s_budat FOR rbkp-budat.
DATA: BEGIN OF it OCCURS 0,
        lifnr LIKE rbkp-lifnr, xblnr LIKE rbkp-xblnr, rmwwr LIKE rbkp-rmwwr, belnr LIKE rbkp-belnr, gjahr LIKE rbkp-gjahr, bldat LIKE rbkp-bldat, budat LIKE rbkp-budat,
      END OF it.
DATA: prev LIKE LINE OF it, cnt TYPE i, nm LIKE lfa1-name1.
START-OF-SELECTION.
  SELECT lifnr xblnr rmwwr belnr gjahr bldat budat FROM rbkp INTO TABLE it
    WHERE lifnr IN s_lifnr AND budat IN s_budat AND stblg = space AND xblnr <> space.
  SORT it BY lifnr xblnr belnr.
  LOOP AT it.
    IF it-lifnr = prev-lifnr AND it-xblnr = prev-xblnr.
      cnt = cnt + 1.
      SELECT SINGLE name1 FROM lfa1 INTO nm WHERE lifnr = it-lifnr.
      WRITE: / it-lifnr, nm, it-xblnr, prev-belnr, prev-rmwwr, it-belnr, it-rmwwr.
    ENDIF.
    prev = it.
  ENDLOOP.
  WRITE: / 'Pairs found', cnt.
