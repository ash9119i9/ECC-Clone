REPORT zfi_vendor_turnover NO STANDARD PAGE HEADING LINE-SIZE 120.
* Purchases per vendor and year for tax audit             VDESHMUKH 2015
TABLES: lfc1.
PARAMETERS: p_bukrs LIKE lfc1-bukrs DEFAULT '1000', p_gjahr LIKE lfc1-gjahr OBLIGATORY, p_limit TYPE p LENGTH 8 DECIMALS 2 DEFAULT '5000000.00'.
DATA: wa LIKE lfc1, BEGIN OF tab OCCURS 0, lifnr LIKE lfc1-lifnr, purch TYPE p LENGTH 9 DECIMALS 2, paid TYPE p LENGTH 9 DECIMALS 2, END OF tab, nm LIKE lfa1-name1, tot TYPE p LENGTH 9 DECIMALS 2.
START-OF-SELECTION.
SELECT * FROM lfc1 INTO wa WHERE bukrs = p_bukrs AND gjahr = p_gjahr.
  CLEAR tab.
  tab-lifnr = wa-lifnr.
  tab-purch = wa-um01h + wa-um02h + wa-um03h + wa-um04h + wa-um05h + wa-um06h + wa-um07h + wa-um08h + wa-um09h + wa-um10h + wa-um11h + wa-um12h.
  tab-paid = wa-um01s + wa-um02s + wa-um03s + wa-um04s + wa-um05s + wa-um06s + wa-um07s + wa-um08s + wa-um09s + wa-um10s + wa-um11s + wa-um12s.
  APPEND tab.
ENDSELECT.
SORT tab BY purch DESCENDING lifnr.
LOOP AT tab.
  SELECT SINGLE name1 FROM lfa1 INTO nm WHERE lifnr = tab-lifnr.
  WRITE: / tab-lifnr, nm, tab-purch, tab-paid.
  IF tab-purch > p_limit.
    WRITE '194Q'.
  ENDIF.
  tot = tot + tab-purch.
ENDLOOP.
WRITE: / 'Total purchases', tot.
