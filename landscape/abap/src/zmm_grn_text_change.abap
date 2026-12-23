REPORT zmm_grn_text_change.
* Change delivery note number after posting (stores asked for it)
* VDESHMUKH 02.2015
TABLES: mkpf, mseg.
PARAMETERS: p_mblnr LIKE mkpf-mblnr OBLIGATORY, p_mjahr LIKE mkpf-mjahr OBLIGATORY, p_xblnr LIKE mkpf-xblnr, p_sgtxt LIKE mseg-sgtxt.
START-OF-SELECTION.
  SELECT SINGLE * FROM mkpf WHERE mblnr = p_mblnr AND mjahr = p_mjahr.
  IF sy-subrc <> 0.
    MESSAGE e012(zca) WITH p_mblnr p_mjahr.
  ENDIF.
  IF NOT p_xblnr IS INITIAL.
    UPDATE mkpf SET xblnr = p_xblnr WHERE mblnr = p_mblnr AND mjahr = p_mjahr.
  ENDIF.
  IF NOT p_sgtxt IS INITIAL.
    UPDATE mseg SET sgtxt = p_sgtxt WHERE mblnr = p_mblnr AND mjahr = p_mjahr.
  ENDIF.
  COMMIT WORK.
  WRITE: / 'Changed', p_mblnr, p_mjahr.
