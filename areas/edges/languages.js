// Words for row 08: settings and master data texts in German and Hindi, names of firms in Devanagari, and what broken interfaces make of such letters.
const lines = s => s.trim().split('\n').map(l => l.split('|'));
export const HI = '묩'; // SAP's one-character key for Hindi, see checks/REALISM.md, round 5
export const LANGUAGES = lines(`E|English|Englisch|अंग्रेज़ी
D|German|Deutsch|जर्मन
F|French|Französisch|फ़्रेंच
I|Italian|Italienisch|इतालवी
N|Dutch|Niederländisch|डच
1|Chinese|Chinesisch|चीनी
J|Japanese|Japanisch|जापानी
S|Spanish|Spanisch|स्पेनिश
${HI}|Hindi|Hindi|हिन्दी`);
export const COUNTRIES = Object.fromEntries(lines(`IN|Indien|भारत|indisch
DE|Deutschland|जर्मनी|deutsch
US|USA|अमेरिका|amerikanisch
IT|Italien|इटली|italienisch
CN|China|चीन|chinesisch
GB|Großbritannien|ब्रिटेन|britisch
JP|Japan|जापान|japanisch
AE|Ver.Arab.Emir.|यू.ए.ई.|
SG|Singapur|सिंगापुर|singapurisch
NL|Niederlande|नीदरलैंड|niederländisch
FR|Frankreich|फ़्रांस|französisch
ES|Spanien|स्पेन|spanisch
CH|Schweiz|स्विट्ज़रलैंड|schweizerisch
KW|Kuwait|कुवैत|kuwaitisch`).map(([k, ...v]) => [k, v]));
// Text as it stands in English | German | Hindi. Not everything has a translation: nobody ever finished the work.
export const TEXTS = new Map(lines(`Land|Grundstücke|भूमि
Buildings|Gebäude|भवन
Acc. depreciation buildings|Wertberichtigung Gebäude|
Plant and machinery|Maschinen und Anlagen|संयंत्र और मशीनरी
Acc. depreciation plant and machinery|Wertberichtigung Maschinen und Anlagen|
Vehicles|Fuhrpark|वाहन
Furniture and fittings|Büroeinrichtung|फर्नीचर और फिटिंग
Computers and IT equipment|EDV-Anlagen|कंप्यूटर उपकरण
Office equipment|Büromaschinen|कार्यालय उपकरण
Low value assets|Geringwertige Wirtschaftsgüter|
Assets under construction|Anlagen im Bau|निर्माणाधीन परिसंपत्तियाँ
Equity capital|Eigenkapital|इक्विटी पूंजी
Main bank account|Hausbank|मुख्य बैंक खाता
Cheques issued|Ausgestellte Schecks|जारी किए गए चेक
Petty cash|Kasse|खुदरा रोकड़
Receivables domestic|Forderungen Inland|घरेलू प्राप्य
Receivables foreign|Forderungen Ausland|विदेशी प्राप्य
Payables domestic|Verbindlichkeiten Inland|घरेलू देय
Payables foreign|Verbindlichkeiten Ausland|विदेशी देय
Advances to vendors|Geleistete Anzahlungen|विक्रेताओं को अग्रिम
Down payments received|Erhaltene Anzahlungen|प्राप्त अग्रिम
Input VAT 19 %|Vorsteuer 19 %|
Output VAT 19 %|Umsatzsteuer 19 %|
VAT payable|Umsatzsteuerzahllast|
Input CGST||इनपुट सीजीएसटी
Input SGST||इनपुट एसजीएसटी
Input IGST||इनपुट आईजीएसटी
Output CGST||आउटपुट सीजीएसटी
Output SGST||आउटपुट एसजीएसटी
Output IGST||आउटपुट आईजीएसटी
TDS payable||देय टीडीएस
Salaries payable|Verbindlichkeiten Löhne und Gehälter|देय वेतन
Wage tax payable|Verbindlichkeiten Lohnsteuer|
Social insurance payable|Verbindlichkeiten Sozialversicherung|
Provident fund payable||देय भविष्य निधि
GR/IR clearing|WE/RE-Verrechnung|
Provisions|Rückstellungen|प्रावधान
Depreciation|Abschreibungen|मूल्यह्रास
Exchange differences|Kursdifferenzen|विनिमय अंतर
Inventory differences|Inventurdifferenzen|स्टॉक अंतर
Other income|Sonstige Erträge|अन्य आय
Interest income|Zinserträge|ब्याज आय
Cash discount received|Erhaltene Skonti|प्राप्त नकद छूट
Cash discount granted|Gewährte Skonti|दी गई नकद छूट
Price differences|Preisdifferenzen|मूल्य अंतर
Income tax|Körperschaftsteuer|आयकर
Trade tax|Gewerbesteuer|
Stock raw material|Rohstoffe|कच्चा माल
Stock spare parts|Ersatzteile|स्पेयर पार्ट्स स्टॉक
Stock packaging|Verpackungsmaterial|पैकिंग सामग्री स्टॉक
Stock trading goods|Handelswaren|व्यापारिक माल स्टॉक
Raw material consumed|Rohstoffverbrauch|कच्चे माल की खपत
Spares consumed|Ersatzteilverbrauch|स्पेयर पार्ट्स की खपत
Packaging consumed|Verbrauch Verpackung|पैकिंग सामग्री की खपत
External services|Fremdleistungen|बाहरी सेवाएँ
Direct labour|Fertigungslöhne|प्रत्यक्ष श्रम
Overtime|Überstunden|ओवरटाइम
Salaries|Gehälter|वेतन
Social insurance, employer|Sozialversicherung Arbeitgeberanteil|
Staff welfare|Freiwillige Sozialleistungen|कर्मचारी कल्याण
Training|Aus- und Weiterbildung|प्रशिक्षण
Repairs and maintenance|Instandhaltung|मरम्मत और रखरखाव
Rent|Miete|किराया
Leasing|Leasing|
Electricity|Strom|बिजली
Fuel and water|Brennstoffe und Wasser|ईंधन और पानी
Telephone and internet|Telefon und Internet|टेलीफोन और इंटरनेट
Freight|Fracht|भाड़ा
Freight outward|Ausgangsfracht|जावक भाड़ा
Travel|Reisekosten|यात्रा व्यय
Insurance|Versicherungen|बीमा
Office expenses|Bürokosten|कार्यालय व्यय
Advertising|Werbung|विज्ञापन
Legal and audit fees|Rechts- und Prüfungskosten|कानूनी और लेखा परीक्षा शुल्क
Bank charges|Bankgebühren|बैंक शुल्क
Semi-finished products|Unfertige Erzeugnisse|अर्ध-तैयार उत्पाद
Stock finished goods|Fertige Erzeugnisse|तैयार माल स्टॉक
Work in process|Ware in Arbeit|प्रगति पर कार्य
Sales revenue|Umsatzerlöse|बिक्री राजस्व
Sales revenue trading goods|Umsatzerlöse Handelsware|
Revenue export|Exporterlöse|निर्यात राजस्व
Service revenue|Erlöse Service|सेवा राजस्व
Scrap|Ausschuss|स्क्रैप
Profit carried forward|Gewinnvortrag|आगे लाया गया लाभ
Machine shop|Mechanische Werkst.|मशीन शॉप
Assembly|Montage|असेंबली
Paint and test|Lackieren und Prüfen|पेंट और परीक्षण
Plant maintenance|Instandhaltung|संयंत्र रखरखाव
Quality laboratory|Qualitätslabor|गुणवत्ता प्रयोगशाला
Factory stores|Werkslager|फैक्टरी भंडार
Spares depot|Ersatzteillager|
Administration|Verwaltung|प्रशासन
Finance and accounts|Finanzen|वित्त और लेखा
Information systems|EDV|
Export warehouse|Exportlager|
Export office|Exportbüro|निर्यात कार्यालय
Service centre|Servicecenter|सेवा केंद्र
Field service|Außendienst|
Sales|Vertrieb|बिक्री
Tool room|Werkzeugbau|टूल रूम
Production planning|Fertigungsplanung|उत्पादन योजना
Purchasing|Einkauf|खरीद
Sales and marketing|Vertrieb u. Marketing|बिक्री और विपणन
Human resources|Personalabteilung|मानव संसाधन
Canteen and welfare|Kantine|कैंटीन और कल्याण
Export sales|Exportvertrieb|
Pattern shop|Modellbau|
Project office|Projektbüro|परियोजना कार्यालय
Raw material|Rohstoff|कच्चा माल
Spare parts|Ersatzteile|स्पेयर पार्ट्स
Packaging|Verpackung|पैकिंग सामग्री
Finished product|Fertigerzeugnis|तैयार उत्पाद
Semi-finished product|Halbfabrikat|अर्ध-तैयार उत्पाद
Operating supplies|Hilfs-/Betriebsstoff|
Trading goods|Handelsware|व्यापारिक माल
Service|Dienstleistung|सेवा
Non-stock material|Nichtlagermaterial|
Nonvaluated material|Unbewertetes Mat.|
Configurable material|Konfigurierbares Mat.|
Waste|Abfall|
Asset posting|Anlagenbuchung|
Accounting document|Buchhaltungsbeleg|लेखा दस्तावेज़
Customer document|Debitorenbeleg|ग्राहक दस्तावेज़
Customer credit memo|Debitorengutschrift|
Customer invoice|Debitorenrechnung|ग्राहक चालान
Customer payment|Debitorenzahlung|ग्राहक भुगतान
Vendor document|Kreditorenbeleg|विक्रेता दस्तावेज़
Vendor credit memo|Kreditorengutschrift|
Vendor invoice|Kreditorenrechnung|विक्रेता चालान
Vendor payment|Kreditorenzahlung|विक्रेता भुगतान
Price change|Preisänderung|मूल्य परिवर्तन
Invoice - gross|Rechnung - brutto|
Invoice - net|Rechnung - netto|
Billing doc.transfer|Fakturaüberleitung|
G/L account document|Sachkontenbeleg|
Goods issue|Warenausgang|माल निर्गम
Goods receipt|Wareneingang|माल प्राप्ति
Inventory document|Inventurbeleg|
Goods issue/delivery|Warenausg./Lieferung|
Payment posting|Zahlungsbuchung|
Payment clearing|Zahlungsausgleich|
Standard PO|Normalbestellung|मानक क्रय आदेश
Framework order|Rahmenbestellung|
Stock transport ord.|Umlagerungsbestell.|
Import order|Importbestellung|आयात आदेश
Purchase requisition|Bestellanforderung|क्रय मांग
Request for quot.|Anfrage|
Quantity contract|Mengenkontrakt|
Value contract|Wertkontrakt|
Scheduling agreement|Lieferplan|
Repair PO|Reparaturbestellung|
Standard Order|Terminauftrag|मानक आदेश
Rush Order|Sofortauftrag|
Free of Charge Del.|Kostenlose Lieferung|
Returns|Retoure|वापसी
Credit Memo Request|Gutschriftsanforder.|
Debit Memo Request|Lastschriftsanforder|
Inquiry|Anfrage|पूछताछ
Quotation|Angebot|कोटेशन
Quantity Contract|Mengenkontrakt|
Scheduling Agreement|Lieferplan|
Payable immediately Due net|Sofort zahlbar ohne Abzug|तुरंत देय
within 14 days 2 % cash discount, 30 days net|14 Tage 2 % Skonto, 30 Tage netto|
within 30 days due net|30 Tage netto|30 दिनों के भीतर देय
within 30 days due net from invoice date|30 Tage netto ab Rechnungsdatum|चालान की तारीख से 30 दिनों में देय
within 15 days due net|15 Tage netto|15 दिनों के भीतर देय
within 45 days due net (MSME limit)|45 Tage netto|45 दिनों के भीतर देय
within 60 days due net|60 Tage netto|60 दिनों के भीतर देय
within 120 days due net|120 Tage netto|
Steel and alloy bar|Stabstahl|इस्पात छड़
Sheet and plate|Bleche|चादर और प्लेट
Castings and forging|Guss- u. Schmiedet.|
Rubber and seals|Gummi u. Dichtungen|रबर और सील
Bearings|Wälzlager|बेयरिंग
Electrical spares|Elektroersatzteile|विद्युत स्पेयर
Cutting tools|Zerspanwerkzeuge|कटिंग टूल्स
Fasteners|Verbindungselemente|
Oils and lubricants|Öle und Schmierst.|तेल और स्नेहक
Cartons and boxes|Kartons|डिब्बे
Pallets and wood|Paletten und Holz|
Films and labels|Folien u. Etiketten|
Finished products|Fertigerzeugnisse|तैयार उत्पाद
Maintenance services|Wartung|
Transport and logist|Transport u.Logistik|
Trading spares|Handelsersatzteile|
GR goods receipt|WE Wareneingang|माल प्राप्ति
GR goods rcpt rvrsl|WE Wareneingang St.|
RE return to vendor|RL Rückl. Lieferant|
GI for cost center|WA Kostenstelle|
RE for cost center|RL Kostenstelle|
GI for project|WA Projekt|
GI for order|WA Auftrag|
RE for order|RL Auftrag|
TF trfr within plant|UB Uml. im Werk|
TF qual. to unrestr.|UB Qualität an frei|
GI scrapping|WA Verschrottung|
GI samples|WA Stichprobe|
Receipt per initial|Eingang Bestandsauf.|
GD goods issue:delvy|WL Warenausg. Lief.|`).map(([e, d, h]) => [e, { D: d, [HI]: h }]));
// Beginnings of material texts, the longest first. What follows (sizes, numbers) stays as it is, except a few words in between.
const MATERIAL = lines(`Mechanical seal|Gleitringdichtung|मैकेनिकल सील
Cartridge seal|Cartridge-Dichtung|
Oil seal|Wellendichtring|ऑयल सील
O-ring|O-Ring|ओ-रिंग
Gasket set|Dichtungssatz|गैस्केट सेट
Gasket|Flachdichtung|गैस्केट
Gland packing|Stopfbuchspackung|ग्लैंड पैकिंग
Ball bearing|Rillenkugellager|बॉल बेयरिंग
Spherical roller bearing|Pendelrollenlager|
Taper bearing|Kegelrollenlager|
Hex bolt|Sechskantschraube|हेक्स बोल्ट
Hex nut|Sechskantmutter|हेक्स नट
Allen screw|Zylinderschraube|
Spring washer|Federring|
Dowel pin|Zylinderstift|
Stud|Stiftschraube|
Shaft blank|Wellenrohling|
Pinion shaft|Ritzelwelle|
Bearing bracket|Lagerbock|
Bearing cap|Lagerdeckel|
Back plate|Rückwand|
Cover plate|Abdeckplatte|
Volute casing|Spiralgehäuse|
Gear case|Getriebegehäuse|
Gear blank|Zahnradrohling|
Impeller|Laufrad|इम्पेलर
Copper rod|Kupferstab|तांबे की छड़
Copper strip|Kupferband|
Winding wire|Wickeldraht|वाइंडिंग तार
Enamelled wire|Lackdraht|
SS sheet|Edelstahlblech|
CR sheet|Kaltband|
GI sheet|Verzinktes Blech|
HR plate|Warmblech|
MS plate|Stahlblech|
Rubber bush|Gummibuchse|रबर बुश
End mill|Schaftfräser|
HSS drill|HSS-Bohrer|
Reamer|Reibahle|
Grinding wheel|Schleifscheibe|ग्राइंडिंग व्हील
Hydraulic hose|Hydraulikschlauch|हाइड्रोलिक होज़
Hydraulic oil|Hydrauliköl|हाइड्रोलिक तेल
Gear oil|Getriebeöl|गियर तेल
Cutting oil|Schneidöl|
Compressor oil|Kompressorenöl|
Limit switch|Endschalter|
Proximity switch|Näherungsschalter|
Push button|Drucktaster|
Solenoid valve|Magnetventil|
Pressure gauge|Manometer|प्रेशर गेज
Contactor|Schütz|
Overload relay|Überlastrelais|
Printed carton|Bedruckter Karton|छपा हुआ डिब्बा
Corrugated box|Wellpappkarton|
Wooden crate|Holzkiste|लकड़ी का बक्सा
Pine pallet|Kiefernpalette|
Stretch film|Stretchfolie|
Bubble wrap|Luftpolsterfolie|
Barcode label|Barcode-Etikett|
Pump|Pumpe|पंप
Gear|Getriebe|गियर
Fan|Ventilator|पंखा
Motor|Motor|मोटर
Valve|Ventil|वाल्व
Compressor|Kompressor|कंप्रेसर
Boiler|Kessel|बॉयलर`);
export const materialText = (text, lang) => { const m = MATERIAL.find(([e]) => text.startsWith(e + ' ')), t = m?.[lang === 'D' ? 1 : 2]; return t ? (t + text.slice(m[0].length)).slice(0, 40).trim() : ''; };

// ---------- Firms in Devanagari. A name is written so only when every word of it is known. ----------
const WORDS = new Map(lines(`Pump|पंप
Pumps|पंप्स
Gear|गियर
Gears|गियर्स
Works|वर्क्स
Stores|स्टोअर्स
Store|स्टोअर
Centre|सेंटर
Corporation|कॉर्पोरेशन
Agencies|एजन्सीज
Service|सर्व्हिस
Services|सर्व्हिसेस
Machinery|मशिनरी
Agro|ॲग्रो
Industries|इंडस्ट्रीज
Irrigation|इरिगेशन
Traders|ट्रेडर्स
Trading|ट्रेडिंग
House|हाऊस
Water|वॉटर
Sales|सेल्स
Engineering|इंजिनिअरिंग
Equipments|इक्विपमेंट्स
Repairs|रिपेअर्स
Rewinding|रिवाइंडिंग
Sugar|शुगर
Chemicals|केमिकल्स
Technical|टेक्निकल
Hydraulics|हायड्रॉलिक्स
Enterprises|एंटरप्रायझेस
&|अँड
Co|कंपनी
Pvt|प्रा.
Ltd|लि.
Raghuvir|रघुवीर
Triveni|त्रिवेणी
Vinayak|विनायक
Kalpataru|कल्पतरू
Parvati|पार्वती
Sanskar|संस्कार
Yashraj|यशराज
Somnath|सोमनाथ
Agastya|अगस्त्य
Chinmay|चिन्मय
Vasudha|वसुधा
Harsiddhi|हरसिद्धी
Atharva|अथर्व
Sainath|साईनाथ
Nageshwar|नागेश्वर
Pandurang|पांडुरंग
Kailas|कैलास
Pushkar|पुष्कर
Balaram|बलराम
Shrinath|श्रीनाथ
Gayatri|गायत्री
Dattaguru|दत्तगुरू
Koyna|कोयना
Rameshwar|रामेश्वर
Bhagyashri|भाग्यश्री
Khandoba|खंडोबा
Arunodaya|अरुणोदय
Swastik|स्वस्तिक
Satyam|सत्यम
Kesari|केसरी
Laxmikant|लक्ष्मीकांत
Malhari|मल्हारी
Pratap|प्रताप
Trinetra|त्रिनेत्र
Omshree|ओमश्री
Nishigandh|निशिगंध
Yamuna|यमुना
Meenakshi|मीनाक्षी
Akshar|अक्षर
Abhinav|अभिनव
Sharada|शारदा
Uttam|उत्तम
Jayhind|जयहिंद
Deepali|दीपाली
Ishwari|ईश्वरी
Chamunda|चामुंडा
Gurukrupa|गुरुकृपा
Amardeep|अमरदीप
Ashirwad|आशीर्वाद
Gajraj|गजराज
Kamdhenu|कामधेनू
Jaikisan|जयकिसान
Manasi|मानसी
Ambika|अंबिका
Ganadhish|गणाधीश
Sudarshan|सुदर्शन
Bhaskar|भास्कर
Mauli|माऊली
Krishnai|कृष्णाई
Shreyas|श्रेयस
Narmada|नर्मदा
Saraswati|सरस्वती
Dinkar|दिनकर
Vijaylaxmi|विजयलक्ष्मी
Jagdamba|जगदंबा
Mukund|मुकुंद
Samruddhi|समृद्धी
Vishwakarma|विश्वकर्मा
Navjeevan|नवजीवन
Neelkanth|नीलकंठ
Suryodaya|सूर्योदय
Mahavir|महावीर`));
export const TOWNS = { Pune: 'पुणे', Mumbai: 'मुंबई', Nashik: 'नाशिक', Nagpur: 'नागपूर', Solapur: 'सोलापूर', Sangli: 'सांगली', Kolhapur: 'कोल्हापूर', Ahmedabad: 'अहमदाबाद', Surat: 'सूरत', Delhi: 'दिल्ली', Jaipur: 'जयपूर', Lucknow: 'लखनऊ', Kanpur: 'कानपूर', Indore: 'इंदूर', Bhopal: 'भोपाळ', Hyderabad: 'हैदराबाद', Bengaluru: 'बेंगळुरू', Hubli: 'हुबळी' };
export const devanagari = name => { const l = name.split(/\s+/).map(w => WORDS.get(w)); return l.every(Boolean) ? l.join(' ') : ''; };

// ---------- Damage ----------
const cp1252 = new TextDecoder('windows-1252'), bytes = new TextEncoder();
// UTF-8 that was read as if it had one byte for each letter. Bytes without a letter in that code page are lost.
export const misread = s => cp1252.decode(bytes.encode(s)).replace(/[\u0080-\u009f]/g, '');
// A target that knows only the letters of Western Europe, or only plain ones
export const replaced = (s, sign, known = /[\x20-\x7e]/) => [...s].map(x => known.test(x) ? x : sign).join('');
// A field that is measured in bytes, not in letters: 35 bytes hold 35 plain letters, but only 11 of Devanagari
export const cutBytes = (s, n) => { let out = ''; for (const x of s) { if (bytes.encode(out + x).length > n) break; out += x; } return out.trim(); };
// "Ã¼", "à¤¶", the sign for an unknown letter, or # and ? where letters should be
export const BROKEN = /Ã[\u0080-\u00bf\u0152-\u2122]|à¤|à¥|\ufffd|[#?]{3,}|\p{L}[#?]{1,2}\p{Ll}/u;
