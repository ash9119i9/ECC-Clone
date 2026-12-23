*&---------------------------------------------------------------------*
*&  Include           ZXM08U16
*&---------------------------------------------------------------------*
* RAMESHK 19.06.2014  old bills: warn the clerk, input credit may lapse
DATA: l_age TYPE i.
CONSTANTS: c_days TYPE i VALUE 180.
IF i_rbkpv-bldat IS NOT INITIAL AND i_rbkpv-tcode(4) = 'MIRO'.
  l_age = i_rbkpv-budat - i_rbkpv-bldat.
  IF l_age > c_days.
    MESSAGE w004(zfi) WITH i_rbkpv-xblnr c_days.
  ENDIF.
ENDIF.
* 02.2015 import vendors: reference must have the bill of entry number
IF i_rbkpv-waers <> 'INR' AND i_rbkpv-bktxt IS INITIAL.
  MESSAGE w001(00) WITH 'Enter bill of entry number in header text'.
ENDIF.
