REPORT ztest_ravi.
* test
DATA: a TYPE i, b TYPE i, c TYPE p DECIMALS 2.
PARAMETERS x(10) TYPE c DEFAULT 'abc'.
a = 10. b = 3.
c = a / b.
WRITE: / x, a, b, c.
BREAK-POINT.
SELECT COUNT(*) FROM ekko INTO a.
WRITE / a.
