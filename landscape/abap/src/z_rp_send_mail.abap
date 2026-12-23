FUNCTION z_rp_send_mail.
*"----------------------------------------------------------------------
*"*"Local Interface:
*"  IMPORTING
*"     VALUE(I_SUBJECT) TYPE SO_OBJ_DES
*"     VALUE(I_RECEIVER) TYPE AD_SMTPADR
*"  TABLES
*"      IT_TEXT STRUCTURE  SOLISTI1
*"  EXCEPTIONS
*"      NOT_SENT
*"----------------------------------------------------------------------
  DATA: ls_doc LIKE sodocchgi1, lt_rec LIKE somlreci1 OCCURS 1 WITH HEADER LINE.
  ls_doc-obj_name = 'ZMAIL'.
  ls_doc-obj_descr = i_subject.
  lt_rec-receiver = i_receiver.
  lt_rec-rec_type = 'U'.
  APPEND lt_rec.
  CALL FUNCTION 'SO_NEW_DOCUMENT_SEND_API1'
    EXPORTING
      document_data  = ls_doc
      commit_work    = 'X'
    TABLES
      object_content = it_text
      receivers      = lt_rec
    EXCEPTIONS
      OTHERS         = 1.
  IF sy-subrc <> 0.
    RAISE not_sent.
  ENDIF.
ENDFUNCTION.
