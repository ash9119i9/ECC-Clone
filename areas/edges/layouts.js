// What stands on the printed papers: windows with their place on the page, and the text elements with the fields the print program fills. For row 02.
// window: name, type (MAIN or VAR), left, top, width, height in cm. Lines: /E text element, /: command, other letters are paragraph formats.
const V = (s, type = 'VAR') => { const [name, ...n] = s.split(' '); return { name, type, at: n.map(Number) }; }, L = s => s.trim().split('\n').map(l => { const i = l.indexOf(' '); return i < 0 ? [l, ''] : [l.slice(0, i), l.slice(i + 1)]; });
const PAGE = [V('LOGO 1.5 1 6 2'), V('SENDER 11 1 8.5 2.6'), V('ADDRESS 2 4 8.5 3.6'), V('INFO 11 4 8.5 4'), V('MAIN 1.5 9 18 15', 'MAIN'), V('FOOTER 1.5 26.5 18 2')];
const COMMON = { LOGO: `
/: BITMAP 'ZLOGO' OBJECT GRAPHICS ID BMAP TYPE BMON DPI 300`, SENDER: `
AS <B>&T001-BUTXT&</>
AS &SADR-STRAS&
AS &SADR-PSTLZ& &SADR-ORT01&
AS GSTIN &T001-STCEG&`, FOOTER: `
F1 Page &PAGE& of &SAPSCRIPT-FORMPAGES(C)&,,Printed on &DATE& &TIME&` };
const DOCS = {
  order: { title: 'Purchase order', win: PAGE, text: { ADDRESS: `
/: ADDRESS PARAGRAPH AS
/: ADDRESSNUMBER &LFA1-ADRNR&
/: ENDADDRESS`, INFO: `
/E HEADER_INFO
IN Purchase order,,<B>&EKKO-EBELN&</>
IN Date,,&EKKO-BEDAT&
IN Vendor,,&EKKO-LIFNR&
IN Contact,,&T024-EKNAM& &T024-EKTEL&
/: IF &EKKO-REVNO& NE ' '
IN Revision,,&EKKO-REVNO&
/: ENDIF`, MAIN: `
/E HEADER_TEXT
/: INCLUDE &EKKO-EBELN& OBJECT EKKO ID F01 LANGUAGE &EKKO-SPRAS&
AS Terms of delivery: &EKKO-INCO1& &EKKO-INCO2&
AS Terms of payment: &T052U-TEXT1&
/E ITEM_HEADER
IH Item,,Material,,Description,,Quantity,,Unit,,Price,,Value
/: ULINE
/E ITEM_LINE
IT &EKPO-EBELP&,,&EKPO-MATNR&,,&EKPO-TXZ01&,,&EKPO-MENGE(13.3)&,,&EKPO-MEINS&,,&EKPO-NETPR&/&EKPO-PEINH&,,&EKPO-NETWR&
IT ,,Delivery date &EKET-EINDT&
/: INCLUDE &EKPO-EBELN&&EKPO-EBELP& OBJECT EKPO ID F01 LANGUAGE &EKKO-SPRAS&
/E TOTAL_AMOUNT
/: ULINE
TO Total net value,,&EKKO-WAERS&,,<B>&KOMK-FKWRT&</>
/E LAST
/: PROTECT
AS Please quote our order number on challan and invoice.
AS For &T001-BUTXT&
AS Authorised signatory
/: ENDPROTECT` }, v2: { HEADER_INFO: `
IN GSTIN of vendor,,&LFA1-STCD3&
IN Place of supply,,&T005U-BEZEI&`, ITEM_LINE: `
IT ,,HSN &EKPO-J_1BNBM&,,GST &KOMV-KBETR& %,,&KOMV-KWERT&` } },
  invoice: { title: 'Tax invoice', win: [...PAGE.slice(0, 4), V('SHIPTO 2 7.6 8.5 1.3'), PAGE[4], V('TAXES 1.5 21 18 3'), PAGE[5]], text: { ADDRESS: `
/: ADDRESS PARAGRAPH AS
/: ADDRESSNUMBER &KNA1-ADRNR&
/: ENDADDRESS
AS GSTIN &KNA1-STCD3&`, SHIPTO: `
AS Goods sent to: &VBPA-KUNNR& &KNA1-NAME1&, &KNA1-ORT01&`, INFO: `
/E TITLE
IN <B>TAX INVOICE</>
IN &COPY_TEXT&
IN Invoice,,<B>&VBRK-VBELN&</>
IN Date,,&VBRK-FKDAT&
IN Your order,,&VBKD-BSTKD&
IN Delivery note,,&VBRP-VGBEL&`, MAIN: `
/E ITEM_HEADER
IH Item,,Material,,Description,,HSN,,Quantity,,Rate,,Value
/: ULINE
/E ITEM_LINE
IT &VBRP-POSNR&,,&VBRP-MATNR&,,&VBRP-ARKTX&,,&MARC-STEUC&,,&VBRP-FKIMG& &VBRP-VRKME&,,&KOMV-KBETR&,,&VBRP-NETWR&
/: IF &VBRP-PSTYV& EQ 'TANN'
IT ,,Free of charge
/: ENDIF
/E TOTAL
TO Net value,,&VBRK-WAERK&,,&VBRK-NETWR&`, TAXES: `
/E TAX_LINES
TO CGST &KOMV-KBETR& %,,&KOMV-KWERT&
TO SGST &KOMV-KBETR& %,,&KOMV-KWERT&
TO IGST &KOMV-KBETR& %,,&KOMV-KWERT&
TO <B>Total</>,,&VBRK-WAERK&,,<B>&KOMK-FKWRT&</>
TO In words: &SPELL-WORD&` }, v2: { TITLE: `
IN IRN,,&ZEINV-IRN&
/: BITMAP &ZEINV-QRCODE& OBJECT GRAPHICS ID BMAP TYPE BMON`, TAX_LINES: `
TO TCS &KOMV-KBETR& %,,&KOMV-KWERT&` } },
  delivery: { title: 'Delivery challan', win: PAGE, text: { ADDRESS: `
/: ADDRESS PARAGRAPH AS
/: ADDRESSNUMBER &VBPA-ADRNR&
/: ENDADDRESS`, INFO: `
/E TITLE
IN <B>DELIVERY CHALLAN</>
IN Number,,<B>&LIKP-VBELN&</>
IN Date,,&LIKP-WADAT_IST&
IN Order,,&LIPS-VGBEL&
IN Lorry,,&LIKP-ZZVEHNO&
IN Transporter,,&VBPA-LIFNR&`, MAIN: `
/E ITEM_HEADER
IH Item,,Material,,Description,,Batch,,Quantity,,Unit
/: ULINE
/E ITEM_LINE
IT &LIPS-POSNR&,,&LIPS-MATNR&,,&LIPS-ARKTX&,,&LIPS-CHARG&,,&LIPS-LFIMG&,,&LIPS-VRKME&
/E TOTAL
/: ULINE
TO Gross weight,,&LIKP-BTGEW& &LIKP-GEWEI&
TO Packages,,&LIKP-ANZPK&
/E SIGNATURES
AS Prepared by,,Checked by,,Received in good condition` }, v2: { TITLE: `
IN E-way bill,,&ZEWAY-EWBNO& valid till &ZEWAY-VALID_TO&`, SIGNATURES: `
AS Goods are the property of &T001-BUTXT& until paid.` } },
  confirm: { title: 'Order confirmation', win: PAGE, text: { ADDRESS: `
/: ADDRESS PARAGRAPH AS
/: ADDRESSNUMBER &KNA1-ADRNR&
/: ENDADDRESS`, INFO: `
/E HEADER_INFO
IN Order confirmation,,<B>&VBDKA-VBELN&</>
IN Date,,&VBDKA-AUDAT&
IN Your order,,&VBDKA-BSTNK&
IN Contact,,&VBDKA-ERNAM&`, MAIN: `
/E HEADER_TEXT
AS We thank you for your order and confirm it as follows.
/E ITEM_HEADER
IH Item,,Material,,Description,,Quantity,,Price,,Value
/: ULINE
/E ITEM_LINE
IT &VBDPA-POSNR&,,&VBDPA-MATNR&,,&VBDPA-ARKTX&,,&VBDPA-KWMENG& &VBDPA-VRKME&,,&VBDPA-NETPR&,,&VBDPA-NETWR&
IT ,,Confirmed for &VBEP-EDATU&
/E END_VALUES
TO Total,,&VBDKA-WAERK&,,&KOMK-FKWRT&` }, v2: { HEADER_INFO: `
IN Free goods and discounts as agreed for your group` } },
  ...Object.fromEntries([['receipt', 'Goods receipt slip', 'Purchase order,,&MSEG-EBELN& &MSEG-EBELP&'], ['gatepass', 'Gate pass', 'Lorry,,&ZMM_GATEPASS-VEHNO&'], ['rejection', 'Rejection note', 'Reason,,&T157E-GRTXT&']].map(([doc, title, more]) => [doc, { title, win: PAGE, text: { INFO: `
/E TITLE
IN <B>${title.toUpperCase()}</>
IN Number,,&MKPF-MBLNR&
IN Date,,&MKPF-BUDAT&`, MAIN: `
/E ITEM_HEADER
IH Item,,Material,,Description,,Quantity,,Unit
/: ULINE
/E ITEM_LINE
IT &MSEG-ZEILE&,,&MSEG-MATNR&,,&MAKT-MAKTX&,,&MSEG-ERFMG&,,&MSEG-ERFME&
/E SIGNATURES
AS Store keeper,,Security,,Received by` }, v2: { TITLE: `
IN ${more}` } }])),
  excise: { title: 'Excise invoice', win: PAGE, text: { INFO: `
/E TITLE
IN Excise invoice,,&J_1IEXCHDR-EXNUM&
IN Date,,&J_1IEXCHDR-EXDAT&`, MAIN: `
/E ITEM_LINE
IT &J_1IEXCDTL-ZEILE&,,&J_1IEXCDTL-MATNR&,,&J_1IEXCDTL-CHAPID&,,&J_1IEXCDTL-MENGE&,,&J_1IEXCDTL-EXBAS&,,&J_1IEXCDTL-EXBED&` }, v2: { TITLE: `
IN Clean energy cess,,&J_1IEXCHDR-ECS&` } },
  cheque: { title: 'Cheque with payment advice', win: [V('CHECKDATE 15.5 1.2 4 0.8'), V('PAYEE 2 2.2 15 0.8'), V('WORDS 2 3.1 13 1.6'), V('AMOUNT 15.5 3.4 4 0.9'), V('SIGN 13 5.6 6.5 1.6'), V('MICR 4 8.4 12 0.7'), V('MAIN 1.5 10.5 18 14', 'MAIN')], text: { CHECKDATE: `
/E 525
CD &REGUH-ZALDT(8)&`, PAYEE: `
/E 540
CP <B>&REGUH-ZNME1&</>`, WORDS: `
/E 545
CP &SPELL-WORD& and &SPELL-DECWORD& paise only`, AMOUNT: `
/E 550
CA **&REGUD-SWNES&**`, SIGN: `
/E 555
CS For &T001-BUTXT&
CS Authorised signatory`, MICR: `
/E 560
CM &PAYR-CHECT&`, MAIN: `
/E 610-C
AS Payment document &REGUD-VBLNR& of &REGUH-ZALDT&, cheque &PAYR-CHECT&
/E 615
IH Document,,Your bill,,Date,,Gross,,Deductions,,Net
/: ULINE
/E 625
IT &REGUP-BELNR&,,&REGUP-XBLNR&,,&REGUP-BLDAT&,,&REGUD-WRBTR&,,&REGUD-ABZUG&,,&REGUD-WNETT&
/E 630
TO Total,,&REGUD-SWRBT&,,&REGUD-SABZG&,,&REGUD-SNETT&` }, v2: { 540: `
CP A/C PAYEE ONLY, valid for three months`, 560: `
CM &PAYR-CHECT& &T012-BANKL&` } },
};
export const titleOf = doc => DOCS[doc].title;
export const windowsOf = doc => DOCS[doc].win;
// The text elements, [[format, text], ...]. In the newer layout some elements have more lines.
export function textOf(doc, name, newer) {
  const d = DOCS[doc], out = [['/:', `FORM ${name}`]];
  for (const w of d.win) { const body = d.text[w.name] ?? COMMON[w.name]; if (!body) continue; out.push(['/W', w.name]); let el = null; const more = () => { if (newer && el && d.v2[el]) out.push(...L(d.v2[el])); }; for (const l of L(body)) { if (l[0] === '/E') { more(); el = l[1]; } out.push(l); } more(); }
  return out;
}
// The definition: page, fonts, paragraphs, windows
export function definitionOf(doc, name) {
  const d = DOCS[doc]; return [['/:', `FORM ${name} CPI 10 LPI 6 START-PAGE FIRST FORMAT DINA4 PORTRAIT`], ['/:', 'FONT HELVE 10 POINT'], ...['AS HELVE 10 LEFT', 'IN HELVE 10 LEFT TAB 1 4 CM LEFT', 'IH HELVE 8 BOLD LEFT TAB 1 1.2 CM LEFT TAB 2 4 CM LEFT TAB 3 11 CM RIGHT', 'IT HELVE 8 LEFT TAB 1 1.2 CM LEFT TAB 2 4 CM LEFT TAB 3 11 CM RIGHT', 'TO HELVE 10 RIGHT', 'F1 HELVE 7 LEFT', ...(doc === 'cheque' ? ['CD COURIER 12 RIGHT', 'CP COURIER 12 LEFT', 'CA COURIER 12 RIGHT', 'CS HELVE 8 RIGHT', 'CM MICR 10 LEFT'] : [])].map(x => ['/:', `PARAGRAPH ${x}`]),
    ...['FIRST NEXT-PAGE NEXT', 'NEXT NEXT-PAGE NEXT'].slice(0, doc === 'cheque' ? 1 : 2).flatMap((p, i) => [['/:', `PAGE ${p}`], ...d.win.filter(w => !i || !['ADDRESS', 'SHIPTO', 'TAXES'].includes(w.name)).map(({ name: n, type, at: [x, y, b, h] }) => ['/:', `WINDOW ${n} TYPE ${type} LEFT ${x} CM TOP ${y} CM WIDTH ${b} CM HEIGHT ${h} CM`])])];
}
