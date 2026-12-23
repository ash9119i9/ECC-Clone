// The company's own tables and the fields it added to SAP's tables. make-dictionary.js turns this text into dictionary/custom.json.
/* NAME|text|author|fields. A field: NAME[=SOURCE][*][>CHECKTABLE]. * is a key field. SOURCE is a field of a standard table with that meaning,
   or an own type: C10 characters, N3 digits, D date, T time, A amount, Q quantity, P5.2 packed, I integer. >- drops the foreign key.
   A text that starts with ? has no documentation. */
export const Z_TABLES = `
ZMM_WMS_LOG|Log of warehouse messages|EXTMANOJ|DOCNUM* POSNR=N6* MBLNR MJAHR ERDAT ERUHR=T STATUS=C2
ZMM_GATE_ENTRY|Gate entry of trucks|VDESHMUKH|WERKS* GATENO=C10* ERDAT LIFNR EBELN XBLNR ERNAM VEHICLE=C12 INTIME=T OUTTIME=T MBLNR REMARKS=C40
ZMM_VENDOR_RATE|Vendor rating per year|NJOSHI|LIFNR* GJAHR* EKORG POINTS=N3 ERNAM
ZMM_MAT_OLD|Material numbers of the old system|EXTMANOJ|OLDNO=C18* MATNR ERDAT
ZMM_PO_REMARK|Reason for price above last price|SKULKARNI|EBELN* EBELP* SGTXT ERNAM AEDAT
ZFI_TDS_SECTION|TDS section per vendor type|RAMESHK|KTOKK* WITHT* TEXT=C40 HKONT
ZFI_PAY_LOG|Payment files sent to the bank|NJOSHI|LAUFD* LAUFI* BUKRS* HBKID FILENAME=C60 ERNAM ERDAT
ZFI_BUDGET|Purchase budget per cost centre|VDESHMUKH|KOKRS* KOSTL* GJAHR* WRBTR WAERS
ZRP_MAIL_LIST|Receivers of report mails|EXTMANOJ|PROGNAME=C40* EMAIL=C60* ACTIVE=C1
ZMM_APPR_MATRIX|Approval matrix for purchase orders|SKULKARNI|EKGRP* WERTV=EKPO-NETWR* WERTB=EKPO-NETWR APPR1=USR02-BNAME APPR2=USR02-BNAME VALID_FROM=D ERNAM
ZMM_APPR_MATRIX_OLD|?Approval matrix for purchase orders|SKULKARNI|EKGRP* WERTV=EKPO-NETWR* WERTB=EKPO-NETWR APPR1=USR02-BNAME APPR2=USR02-BNAME VALID_FROM=D ERNAM
ZMM_PRICE_LOG|Price approvals|SKULKARNI|EBELN* EBELP* SEQNR=N3* NETPR LASTPR=EKPO-NETPR PCT=P5.1 REASON=C2 ERNAM ERDAT APPRBY=USR02-BNAME
ZMM_WEIGHBRIDGE|Weighbridge readings|VDESHMUKH|WERKS* SLIPNO=C10* GATENO=C10 VEHICLE=C12 GROSS=Q TARE=Q NETWT=Q UNIT=EKPO-MEINS EBELN MBLNR ERDAT ERZET=T OPERATOR=C12
ZMM_EWAYBILL|E-way bill numbers|NJOSHI|EWBNO=C12* EWBDT=D VALIDTO=D XBLNR LIFNR EBELN MBLNR MJAHR VEHICLE=C12 DISTKM=N4 STATUS=C1
ZMM_VENDOR_EXT|Extra vendor data (MSME, contact, grade)|NJOSHI|LIFNR* MSMENO=C19 MSMETYP=C1 CONTACT=C40 MOBILE=C15 EMAIL=C60 GRADE=C1 MINBR=C1 ERNAM ERDAT
ZMM_VENDOR_OLD|Vendor numbers before go-live|EXTMANOJ|OLDNO=C10* LIFNR NAME1 REGION=C3 DONE=C1
ZMM_MATGRP_MAP|Material groups old to new|EXTMANOJ|OLDGRP=C6* MATKL TEXT=C30
ZMM_INDENT_HDR|Indents, header|VDESHMUKH|INDNO=C10* WERKS ERDAT ERNAM DEPT=C10 STATUS=C1 BANFN
ZMM_INDENT_ITM|Indents, items|VDESHMUKH|INDNO=C10*>ZMM_INDENT_HDR ITEMNO=N4* MATNR MENGE MEINS REQDT=D PURPOSE=C40 BANFN BNFPO
ZMM_STOCK_SNAP|Month-end stock|RAMESHK|SPMON=N6* MATNR* WERKS* LGORT* LABST=MARD-LABST SALK3 MEINS ERDAT
ZMM_STOCK_SNAP_BKP||RAMESHK|SPMON=N6* MATNR* WERKS* LGORT* LABST=MARD-LABST SALK3 MEINS ERDAT
ZMM_GRN_HDR_2014|?GRN headers of the old system|EXTMANOJ|GRNNO=C12* GRNDT=D OLDVEND=C10 VNAME=C35 CHALLAN=C16 AMT=A
ZMM_LEADTIME|Lead time agreed with vendor|SKULKARNI|LIFNR* MATNR* WERKS* LTDAYS=N3 AGREED=D ERNAM
ZMM_REJ_REASON|Rejection reasons|VDESHMUKH|REJCD=C2* TEXT=C40 RESP=C1
ZMM_REJECTION|Rejection notes|VDESHMUKH|REJNO=C10* WERKS MBLNR MJAHR ZEILE LIFNR MATNR MENGE MEINS REJCD=C2>ZMM_REJ_REASON ERDAT ERNAM GPNO=C10 CLOSED=C1
ZMM_FREIGHT_RATE|Freight rate per lane|SKULKARNI|FROMCITY=C20* TOCITY=C20* VEHTYP=C4* DATAB=D* RATE=A WAERS LIFNR>KNA1
YMM_PRICE|?|NJOSHI|MATNR* LIFNR* PRICE=C15 DT=C10 REM=C50
ZSD_TARGET|Sales targets|RAMESHK|VKORG* PERNR=N8* GJAHR* MONAT* MATKL* TARGET=A WAERS
ZSD_DEALER|Dealer data|RAMESHK|KUNNR* CLASS=C1 ZONE=C3 SALESMAN=N8 ANNIV=D DEPOSIT=A WAERS AGRDT=D
ZSD_CREDIT_LIMIT|Credit limits agreed by management|RAMESHK|KUNNR* KKBER* LIMIT=A WAERS VALIDTO=D APPRBY=USR02-BNAME ERDAT
ZSD_DISC_MATRIX|Dealer discount|RAMESHK|CLASS=C1* MATKL* DATAB=D* DISCPCT=P5.2 ERNAM
ZSD_LR_DETAILS|Lorry receipt per delivery|VDESHMUKH|VBELN* LRNO=C15 LRDT=D TRANSPORTER=C35 VEHICLE=C12 DRIVER=C15 FREIGHT=A POD=C1 PODDT=D
ZSD_ORDER_STAGE|Order progress board|EXTMANOJ|VBELN* POSNR=VBAP-POSNR* STAGE=C2 PLANDT=D ACTDT=D USNAM TEXT=C40
ZSD_INV_EINV|E-invoice numbers|NJOSHI|VBELN* IRN=C64 ACKNO=C15 ACKDT=D STATUS=C1 ERRTEXT=C100 ERDAT ERZET=T
ZSD_ROUTE_KM|Distance per route|VDESHMUKH|WERKS* PSTLZ=KNA1-PSTLZ* KM=N4
ZSD_SCHEME|Dealer schemes|RAMESHK|SCHEME=C6* TEXT=C40 DATAB=D DATBI=D MINQTY=Q PCT=P5.2 ACTIVE=C1
ZSD_SCHEME_CLAIM|Scheme claims|RAMESHK|SCHEME=C6* KUNNR* GJAHR* MONAT* CLAIM=A STATUS=C1 BELNR
ZSD_CUST_OLD|Dealer codes before go-live|EXTMANOJ|OLDCODE=C8* KUNNR NAME1 ORT01
YSD_ROAD_PERMIT|Road permits per state|VDESHMUKH|PERMITNO=C15* REGIO VBELN VALIDTO=D USED=C1
ZFI_BANK_STMT|Bank statement lines from the bank file|NJOSHI|HBKID* STMTDT=D* LINENO=N5* VALDT=D AMOUNT=A DRCR=C1 NARR=C100 UTR=C22 BELNR STATUS=C1
ZFI_GST_2A|GSTR-2A download|NJOSHI|GSTIN=C15* INUM=C16* IDT=D* TAXVAL=A CGST=A SGST=A IGST=A PERIOD=N6 MATCH=C1 BELNR GJAHR
ZFI_GST_CODE|GST rate per HSN code|NJOSHI|HSN=C8* DATAB=D* RATE=P5.2 MWSKZ TEXT=C40
ZFI_CHEQUE|Cheque register|VDESHMUKH|HBKID* CHEQNO=C6* CHEQDT=D LIFNR AMOUNT=A BELNR GJAHR STATUS=C1
ZFI_ACC_MAP|Old account to new account|EXTMANOJ|OLDACC=C8* HKONT>- TEXT=C40
ZFI_CC_MAP|Old department to cost centre|EXTMANOJ|OLDDEPT=C6* KOSTL TEXT=C30
ZFI_BG_TRACK|Bank guarantees|VDESHMUKH|BGNO=C16* LIFNR BANK=C30 AMOUNT=A WAERS VALIDTO=D EBELN RETURNED=C1 ERNAM
ZFI_OPEN_ITEMS_2014|?Open items taken over|EXTMANOJ|LINE=N6* OLDACC=C8 OLDVEND=C10 DOCNO=C16 DOCDT=D AMT=A DRCR=C1 POSTED=C1
ZFI_USER_LIMIT|Posting limit per user|RAMESHK|BNAME* BUKRS* LIMIT=A WAERS ERDAT
ZFI_CLOSE_STATUS|Month-end checklist|EXTMANOJ|BUKRS* SPMON=N6* STEP=N2* TEXT=C50 DONE=C1 USNAM DONEDT=D DONETM=T
YFI_CESS|?|RAMESHK|MWSKZ* PCT=P5.2 VALIDTO=D
ZCO_ALLOC_KEY|Allocation keys for power and rent|VDESHMUKH|KOSTL* KEYTYP=C2* GJAHR* SHARE=P5.2
ZCO_PLAN_UPLOAD|Cost plan as uploaded|EXTMANOJ|GJAHR* VERSN=C3* KOSTL* KSTAR* MONAT* AMT=A UPLBY=USR02-BNAME UPLDT=D
ZAA_TAGGING|Asset tag numbers|NJOSHI|BUKRS* ANLN1* ANLN2* TAGNO=C12 LOCATION=C20 LASTSEEN=D SEENBY=C12 FOUND=C1
ZPP_DOWNTIME|Machine downtime|VDESHMUKH|WERKS* ARBPL=CRHD-ARBPL* DT=D* SHIFT=C1* SEQ=N3* MINUTES=N4 REASON=C2 REMARKS=C40 ERNAM
ZPP_SHIFT_PROD|Production per shift|VDESHMUKH|WERKS* DT=D* SHIFT=C1* ARBPL=CRHD-ARBPL* MATNR* GOODQTY=Q REJQTY=Q MEINS AUFNR ERNAM
ZPP_ROUTE_OLD|Routing times of the old system|EXTMANOJ|OLDITEM=C18* OPNO=N4* WC=C8 SETUP=P5.1 RUN=P5.1 DONE=C1
ZQM_TESTCERT|Test certificate numbers|SKULKARNI|TCNO=C12* MATNR LIFNR CHARG MBLNR MJAHR HEATNO=C15 RESULT=C1 ERDAT ERNAM
ZPM_EQUI_EXT|Extra data of machines|NJOSHI|EQUNR* AMCVEND=LFA1-LIFNR>KNA1 AMCFROM=D AMCTO=D CRITICAL=C1 INSURNO=C20 OLDTAG=C12
ZPM_METER|Meter readings from the data logger|EXTMANOJ|LOGGER=C10* TS=N14* VALUE=P13.2 UNIT=C3 EQUNR FLAG=C1
ZHR_ATTEND|Attendance from the gate machine|NJOSHI|CARDNO=C8* DT=D* TM=T* PERNR=N8 INOUT=C1 POSTED=C1
ZHR_CANTEEN|Canteen coupons|EXTMANOJ|PERNR=N8* SPMON=N6* MEALS=N3 AMT=P7.2 SENT=C1
ZHR_LOAN|Loans to workers|VDESHMUKH|PERNR=N8* LOANNO=N4* AMT=A EMI=P7.2 STARTDT=D CLOSED=C1
ZWM_BIN_MAP|Bin in SAP to bin in warehouse system|EXTMANOJ|LGNUM* LGPLA* WMSBIN=C12 ACTIVE=C1
ZWM_PICKLOG|Picks confirmed by scanner|EXTMANOJ|PICKID=N10* LGNUM MATNR LGPLA QTY=Q SCANUSER=C12 SCANDT=D SCANTM=T
ZCA_NUMBERS|Own number counters|RAMESHK|OBJ=C10* WERKS* GJAHR* LASTNO=N10
ZCA_AUDIT_LOG|Own change log|NJOSHI|LOGNO=N10* TABNAME=C30 KEYVAL=C60 USNAM UDATE=D UTIME=T PROGNAME=C40 DATA=C500
ZCA_PARAM|Parameters of own programs|RAMESHK|PROGNAME=C40* PARAM=C20* SEQ=N3* VALUE=C60 TEXT=C40 AEDAT=D AENAM=USR02-BNAME
ZCA_PRINTER_MAP|Printer per user and form|EXTMANOJ|BNAME* FORM=C16* LDEST=NAST-LDEST COPIES=N1
ZCA_USER_PLANT|Plants a user may see in own reports|SKULKARNI|BNAME* WERKS* DISPONLY=C1
ZCA_HOLIDAY|Holidays per plant|VDESHMUKH|WERKS* DT=D* TEXT=C40
ZIF_STAGE_RAW|?Inbound lines of all interfaces|EXTMANOJ|IFID=C8* RUNID=N14* LINENO=N6* STATUS=C1 ERDAT RAWDATA=C500
ZIF_ERRLOG|Interface errors|EXTMANOJ|IFID=C8* RUNID=N14* LINENO=N6* MSGTY=C1 MSGTX=C100 ERDAT CLEARED=C1
ZBW_DELTA|Last extraction per source|NJOSHI|OLTPSOURCE=C30* LASTDT=D LASTTM=T RECORDS=I STATUS=C1
ZTEST_TAB||EXTMANOJ|F1=C10* F2=C20 F3=N5
ZTMP_NJ|?|NJOSHI|MATNR* WERKS* X1=C10 X2=A
`;
/* Own fields in SAP's tables. TABLE|name of the structure|kind (APPEND, or CI for SAP's prepared include)|text|author|date|fields */
export const Z_FIELDS = `
EKKO|CI_EKKODB|CI|Customer fields purchase order header|SKULKARNI|20140318|ZZDEPT=C10 ZZQREF=C20 ZZPROJ=C12 ZZAPPR=USR02-BNAME ZZIMPLIC=C15
EKPO|CI_EKPODB|CI|Customer fields purchase order item|SKULKARNI|20140318|ZZHSN=C8 ZZCAPEX=C1 ZZOLDPR=EKPO-NETPR
LFA1|ZALFA1|APPEND|Vendor: own fields|NJOSHI|20140402|ZZOLDNR=C10 ZZMSME=C1 ZZUDYAM=C19 ZZGRADE=C1
MARA|ZAMARA|APPEND|Material: own fields|EXTMANOJ|20140326|ZZOLDGRP=C6 ZZDRAWREV=C3 ZZHSN=C8 ZZABC=C1
KNA1|ZAKNA1|APPEND|Dealer: own fields|RAMESHK|20140405|ZZDEALER=C1 ZZZONE=C3 ZZSALESM=N8
VBAK|ZAVBAK|APPEND|Sales order: own fields|RAMESHK|20140411|ZZPROJ=C12 ZZROADP=C15 ZZPORTAL=C1
LIKP|ZALIKP|APPEND|Delivery: own fields|VDESHMUKH|20140604|ZZLRNO=C15 ZZVEHNO=C12
BSEG|CI_COBL|CI|Customer coding fields|RAMESHK|20150316|ZZVEH=C10 ZZSITE=C6
ANLU|CI_ANLU|CI|Customer fields asset|NJOSHI|20150822|ZZTAGNO=C12 ZZLEASE=C1
AUFK|CI_AUFK|CI|Customer fields order|VDESHMUKH|20140719|ZZCUSTPO=C20 ZZSHOPFL=C3
`;
// Fixed values the company gave its own domains.
export const Z_DOMAINS = { ZE_GRADE: ['Vendor grade', 'CHAR', 1, [['A', 'Preferred'], ['B', 'Approved'], ['C', 'Under watch'], ['D', 'Do not order']]], ZE_REASON: ['Reason for price', 'CHAR', 2, [['01', 'Raw material index'], ['02', 'Small lot'], ['03', 'Urgent'], ['04', 'Single source'], ['99', 'Other']]], ZE_REJCD: ['Rejection code', 'CHAR', 2, []], ZE_CLASS: ['Dealer class', 'CHAR', 1, [['P', 'Platinum'], ['G', 'Gold'], ['S', 'Silver'], ['X', 'Closed']]] };
const PREFER = 'EKKO EKPO MSEG MKPF LFA1 LFB1 MARA MARC MARD MBEW KNA1 KNKK VBAK VBAP VBRK LIKP BKPF BSEG REGUH EQUI ANLA AUFK LAGP USR02 EDIDC EBAN QALS CSKB T001W T006 KNVV'.split(' ');
const TYPES = { C: 'CHAR', N: 'NUMC', D: 'DATS', T: 'TIMS', A: 'CURR', Q: 'QUAN', P: 'DEC', I: 'INT4' };
const words = n => n[0] + n.slice(1).toLowerCase().replace(/_/g, ' ');

/* Resolves the texts above against the standard tables. Two authors made data elements for their fields (ZE_...), the others typed the fields directly. */
export function customDictionary(base) {
  const CAREFUL = new Set(['SKULKARNI', 'RAMESHK']), elements = {}, tables = {}, structures = {};
  const source = n => { const [t, f] = n.includes('-') ? n.split('-') : [null, n]; const x = t ? base[t].fields.find(y => y.name === f) : PREFER.map(p => base[p].fields.find(y => y.name === f)).find(Boolean)
      ?? Object.values(base).map(b => b.fields.find(y => y.name === f)).find(Boolean); if (!x) throw new Error(`${n} is not a standard field`); return x; };
  const field = (s, by, own) => {
    const [, name, src, star, check] = /^(\w+?)(?:=([\w.-]+))?(\*)?(?:>([\w-]+))?$/.exec(s) ?? []; if (!name) throw new Error(`Bad field ${s}`);
    const m = /^([CNDTAQPI])(\d+)?(?:\.(\d+))?$/.exec(src ?? '');
    let f; if (!m) f = { ...source(src ?? name), text: src ? words(name) : source(name).text };
    else { const elem = CAREFUL.has(by) || own || Z_DOMAINS['ZE_' + name] ? 'ZE_' + name.replace(/^ZZ/, '') : ''; const type = TYPES[m[1]], len = { D: 8, T: 6, A: 13, Q: 13, I: 10 }[m[1]] ?? +m[2], dec = { A: 2, Q: 3 }[m[1]] ?? +(m[3] ?? 0);
      f = { elem, domain: elem, type, len, dec, text: words(name.replace(/^ZZ/, '')), check: '' };
      if (elem) { const old = elements[elem]; if (old && (old.type !== type || old.len !== len || old.dec !== dec)) f.elem = f.domain = ''; else elements[elem] ??= { type, len, dec, text: f.text, by, values: Z_DOMAINS[elem]?.[3] ?? [] }; } }
    return { name, key: !!star, elem: f.elem, domain: f.domain, type: f.type, len: f.len, dec: f.dec, text: f.text, check: check === '-' ? '' : check ?? (f.check || '') };
  };
  const rows = s => s.trim().split('\n').map(l => l.split('|'));
  for (const [name, text, by, fs] of rows(Z_TABLES)) tables[name] = { text: text.replace(/^\?/, ''), category: 'TRANSP', delivery: 'A', by, documented: text !== '' && text[0] !== '?', fields: [{ ...base.EKKO.fields[0] }, ...fs.split(' ').map(f => field(f, by))] };
  for (const [table, name, kind, text, by, on, fs] of rows(Z_FIELDS)) structures[name] = { table, kind, text, by, on, fields: fs.split(' ').map(f => ({ ...field(f, by, true), key: false, append: name })) };
  return { tables, structures, elements };
}
