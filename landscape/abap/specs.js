// The company's many lists, files and one-time programs, one line each. styles.js turns a line into ABAP in the style of its author.
// Only landscape.js, run.js and the checks read this. a: 0-6 is the author (see more.js).
/* LISTS: AREA NAME|title|a|created|changed|use|selection|tables|columns|conditions
   use       '9 SD' nine runs a month by people of that area, '3:4 FI' only in April, 'job daily 0630', 'param' started through ZCA_PARAM, '-' never, '?' in front: only some companies still use it
   selection table-field, * obligatory      tables  first is the main one, then table:key,key or table:key=field of an earlier table
   columns   table-field, + total, @ name from that text table      conditions  table-field op value, joined with & */
export const LISTS = `
SD ORDER_BOOK|Order book of the period|1|20140422|20190311|22 SD|vbak-erdat* vbak-vkorg vbak-kunnr|vbak vbap:vbeln|vbak-vbeln vbak-erdat vbak-auart vbak-kunnr@kna1 vbap-posnr vbap-matnr vbap-kwmeng+ vbap-netwr+|vbap-abgru = space
SD PENDING_DELIVERY|Orders not yet delivered|2|20140619|20180822|30 SD|vbep-edatu vbap-werks|vbap vbep:vbeln,posnr vbak:vbeln|vbap-vbeln vbap-posnr vbak-kunnr@kna1 vbap-matnr vbep-edatu vbep-wmeng+ vbep-bmeng|vbap-abgru = space & vbep-wmeng > 0 & vbak-vbtyp = 'C'
SD BILLING_REGISTER|Billing register|1|20140511|20170712|12 SD|vbrk-fkdat* vbrk-vkorg vbrk-fkart|vbrk vbrp:vbeln|vbrk-vbeln vbrk-fkdat vbrk-fkart vbrk-kunag@kna1 vbrp-matnr vbrp-fkimg+ vbrp-netwr+ vbrp-mwsbp+|vbrk-fksto = space
SD BILLING_MONTHLY|Billing by month for directors|3|20160308|20160308|2 CO|vbrk-fkdat* vbrk-bukrs|vbrk vbrp:vbeln|vbrk-bukrs vbrk-vbeln vbrk-fkdat vbrp-prctr vbrp-netwr+ vbrp-wavwr+|vbrk-rfbsk <> 'E'
SD DEALER_SALES|Sales per dealer class|1|20150604|20210419|6 SD|vbrk-fkdat* zsd_dealer-class|vbrk zsd_dealer:kunnr=kunag|zsd_dealer-class zsd_dealer-zone vbrk-kunag@kna1 vbrk-vbeln vbrk-netwr+|vbrk-fksto = space
SD TARGET_VS_ACTUAL|Target per salesman|1|20150702|20220405|?3 SD|zsd_target-gjahr* zsd_target-monat|zsd_target|zsd_target-pernr@pa0001 zsd_target-monat zsd_target-matkl zsd_target-target+|zsd_target-target > 0
SD DISPATCH_LIST|Dispatch of the day|2|20140604|20161120|24 SD|likp-wadat_ist* likp-vstel|likp lips:vbeln|likp-vbeln likp-wadat_ist likp-kunnr@kna1 lips-matnr lips-lfimg+ lips-meins likp-zzvehno|lips-lfimg > 0
SD LR_PENDING|Lorry receipts not back|2|20150119|20190902|8 SD|zsd_lr_details-lrdt|zsd_lr_details likp:vbeln|zsd_lr_details-vbeln likp-kunnr@kna1 zsd_lr_details-lrno zsd_lr_details-transporter zsd_lr_details-freight+|zsd_lr_details-pod = space
SD CREDIT_EXPOSURE|Dealer dues against limit|1|20141107|20180514|7 SD|knkk-kunnr knkk-kkber|knkk|knkk-kunnr@kna1 knkk-klimk+ knkk-skfor+ knkk-ctlpc knkk-crblb|knkk-klimk > 0
SD PRICE_LIST|Price list for dealers|0|20150212|20160905|2 SD|a304-matnr a304-vkorg|a304 konp:knumh|a304-vkorg a304-matnr@makt a304-datab a304-datbi konp-kbetr konp-konwa|konp-loevm_ko = space
SD RETURNS|Goods returned by dealers|3|20170314|20170314|?2 SD|vbak-erdat*|vbak vbap:vbeln|vbak-vbeln vbak-erdat vbak-augru vbak-kunnr@kna1 vbap-matnr vbap-kwmeng+ vbap-netwr+|vbak-vbtyp = 'H'
SD EINV_STATUS|Invoices without IRN|3|20201105|20210218|14 SD|zsd_inv_einv-erdat|zsd_inv_einv vbrk:vbeln|zsd_inv_einv-vbeln vbrk-fkdat vbrk-kunag@kna1 zsd_inv_einv-status zsd_inv_einv-errtext|zsd_inv_einv-status <> 'S'
SD QUOTATION_AGE|Quotations not converted|0|20160620|20160620|-|vbak-audat|vbak|vbak-vbeln vbak-audat vbak-bnddt vbak-kunnr@kna1 vbak-netwr+|vbak-vbtyp = 'B'
SD EXCISE_INVOICE_LIST|Excise invoices of the day|2|20140507|20160303|-|j_1iexchdr-exdat|j_1iexchdr|j_1iexchdr-docno j_1iexchdr-exnum j_1iexchdr-exdat j_1iexchdr-werks|j_1iexchdr-trntyp = 'DLFC'
SD SCHEME_REPORT|Scheme claims per dealer|1|20151015|20190408|?1 SD|zsd_scheme_claim-gjahr*|zsd_scheme_claim zsd_scheme:scheme|zsd_scheme_claim-scheme zsd_scheme-text zsd_scheme_claim-kunnr@kna1 zsd_scheme_claim-claim+|zsd_scheme_claim-status <> 'X'
SD ROAD_PERMIT_STOCK|Road permits in hand|2|20140908|20150611|-|ysd_road_permit-regio|ysd_road_permit|ysd_road_permit-permitno ysd_road_permit-regio ysd_road_permit-validto|ysd_road_permit-used = space
SD EXPORT_REGISTER|Export invoices with currency|0|20160119|20180730|2 FI|vbrk-fkdat*|vbrk|vbrk-vbeln vbrk-fkdat vbrk-land1 vbrk-waerk vbrk-kurrf vbrk-netwr|vbrk-bukrs = '2000' & vbrk-waerk <> 'INR'
SD CUSTOMER_LIST|Dealer list with contact|2|20140610|20140610|3 SD|kna1-kunnr kna1-regio|kna1 knb1:kunnr|kna1-kunnr kna1-name1 kna1-ort01 kna1-regio kna1-telf1 knb1-zterm|kna1-loevm = space
SD STAGE_BOARD|Order progress board|4|20190812|20200316|?20 SD|zsd_order_stage-plandt|zsd_order_stage|zsd_order_stage-vbeln zsd_order_stage-posnr zsd_order_stage-stage zsd_order_stage-plandt zsd_order_stage-text|zsd_order_stage-actdt = '00000000'
PP ORDER_STATUS|Production orders open|2|20140715|20190104|26 PP|afko-gltrp afpo-dwerk|aufk afko:aufnr afpo:aufnr|aufk-aufnr afpo-matnr@makt afko-gstrp afko-gltrp afpo-psmng+ afpo-wemng+|aufk-loekz = space & afpo-elikz = space
PP SHORTAGE_LIST|Parts missing for orders|2|20140821|20170615|28 PP|resb-bdter resb-werks|resb|resb-aufnr resb-matnr@makt resb-werks resb-bdter resb-bdmng+ resb-enmng+|resb-xloek = space & resb-kzear = space & resb-aufnr <> space
PP DAILY_PRODUCTION|Receipts from production|2|20140801|20200129|25 PP|mkpf-budat* mseg-werks|mkpf mseg:mblnr,mjahr|mkpf-budat mseg-werks mseg-matnr@makt mseg-aufnr mseg-menge+ mseg-dmbtr+|mseg-bwart = '101' & mseg-kzbew = 'F'
PP CONFIRMATIONS|Confirmed hours per work centre|3|20160412|20160412|6 PP|afru-budat* afru-werks|afru crhd:objid=arbid|crhd-arbpl afru-budat afru-aufnr afru-vornr afru-lmnga+ afru-xmnga+ afru-ism01+|afru-stokz = space
PP DOWNTIME_REPORT|Machine downtime by reason|2|20150923|20190516|?8 PP|zpp_downtime-dt* zpp_downtime-werks|zpp_downtime|zpp_downtime-arbpl zpp_downtime-dt zpp_downtime-shift zpp_downtime-reason zpp_downtime-remarks|zpp_downtime-minutes > 0
PP SHIFT_REPORT|Production per shift|2|20150923|20180810|?22 PP|zpp_shift_prod-dt* zpp_shift_prod-werks|zpp_shift_prod|zpp_shift_prod-dt zpp_shift_prod-shift zpp_shift_prod-arbpl zpp_shift_prod-matnr@makt zpp_shift_prod-goodqty+ zpp_shift_prod-rejqty+|
PP BOM_LIST|Bill of material, one level|0|20140903|20140903|4 PP|mast-matnr* mast-werks|mast stpo:stlnr|mast-matnr mast-werks stpo-posnr stpo-idnrk@makt stpo-menge stpo-meins stpo-ausch|mast-stlan = '1'
PP ROUTING_LIST|Routings with times|5|20140528|20140617|-|mapl-matnr mapl-werks|mapl plpo:plnnr|mapl-matnr mapl-plnnr plpo-vornr plpo-ltxa1 plpo-vgw01 plpo-vgw02 plpo-vge01|mapl-loekz = space & plpo-loekz = space
PP PLANNED_ORDERS|Planned orders past the date|0|20150318|20150318|5 PP|plaf-psttr plaf-plwrk|plaf|plaf-plnum plaf-matnr@makt plaf-plwrk plaf-psttr plaf-pedtr plaf-gsmng+|plaf-auffx = space
PP YIELD|Yield per material|4|20180611|20180611|-|afpo-dwerk*|afpo|afpo-matnr afpo-dwerk afpo-aufnr afpo-psmng+ afpo-wemng+|afpo-wemng > 0
PP COMPONENT_USE|Material used per order|5|20140702|20150127|3 CO|mseg-aufnr mseg-werks|mseg mkpf:mblnr,mjahr|mseg-aufnr mseg-matnr@makt mkpf-budat mseg-bwart mseg-menge+ mseg-dmbtr+|mseg-aufnr <> space & mseg-bwart = '261'
QM LOT_PENDING|Inspection lots without decision|0|20140930|20170206|18 MM|qals-enstehdat qals-werk|qals|qals-prueflos qals-art qals-werk qals-matnr@makt qals-enstehdat qals-losmenge+|qals-bearbstatu <> '3'
QM REJECTION_PPM|Rejections per vendor|2|20160815|20190520|?4 MM|zmm_rejection-erdat*|zmm_rejection|zmm_rejection-lifnr@lfa1 zmm_rejection-matnr zmm_rejection-rejcd zmm_rejection-menge+|zmm_rejection-closed <> 'X'
QM TESTCERT_LIST|Test certificates|0|20150127|20150127|?3 MM|zqm_testcert-erdat|zqm_testcert|zqm_testcert-tcno zqm_testcert-lifnr@lfa1 zqm_testcert-matnr zqm_testcert-heatno zqm_testcert-result|
QM DEFECT_PARETO|Defects by code|3|20170822|20170822|-|qmfe-erdat|qmfe qmel:qmnum|qmfe-qmnum qmel-qmart qmel-matnr qmfe-fegrp qmfe-fecod qmfe-anzfehler+|qmfe-kzloesch = space
FI CUSTOMER_AGEING|Customer ageing|1|20141103|20191118|11 FI|bsid-kunnr bsid-bukrs*|bsid|bsid-bukrs bsid-kunnr@kna1 bsid-belnr bsid-budat bsid-zfbdt bsid-shkzg bsid-dmbtr|bsid-umskz = space
FI ADVANCE_LIST|Advances to vendors not adjusted|2|20150209|20160118|3 FI|bsik-budat bsik-bukrs|bsik|bsik-bukrs bsik-lifnr@lfa1 bsik-belnr bsik-budat bsik-umskz bsik-dmbtr+|bsik-umskz <> space
FI CHEQUE_REGISTER|Cheques issued|2|20140523|20150904|?3 FI|payr-laufd payr-zbukr|payr|payr-zbukr payr-hbkid payr-chect payr-lifnr@lfa1 payr-laufd payr-rwbtr|payr-voidr = '00'
FI BANK_RECO|Bank lines not matched|3|20180416|20200811|9 FI|zfi_bank_stmt-stmtdt* zfi_bank_stmt-hbkid|zfi_bank_stmt|zfi_bank_stmt-hbkid zfi_bank_stmt-stmtdt zfi_bank_stmt-utr zfi_bank_stmt-drcr zfi_bank_stmt-amount+ zfi_bank_stmt-narr|zfi_bank_stmt-status <> 'M'
FI GST_2A_MISMATCH|Input GST not in portal|3|20181009|20230622|4 FI|zfi_gst_2a-period*|zfi_gst_2a|zfi_gst_2a-gstin zfi_gst_2a-inum zfi_gst_2a-idt zfi_gst_2a-taxval+ zfi_gst_2a-cgst+ zfi_gst_2a-sgst+ zfi_gst_2a-igst+|zfi_gst_2a-match <> 'Y'
FI PARKED_DOCS|Parked documents by user|4|20160929|20160929|4 FI|vbkpf-budat vbkpf-bukrs|vbkpf|vbkpf-bukrs vbkpf-belnr vbkpf-gjahr vbkpf-budat vbkpf-usnam vbkpf-bktxt|vbkpf-bstat = 'V'
FI BG_EXPIRY|Bank guarantees about to expire|2|20160504|20160504|?2 FI|zfi_bg_track-validto|zfi_bg_track|zfi_bg_track-bgno zfi_bg_track-lifnr@lfa1 zfi_bg_track-bank zfi_bg_track-validto zfi_bg_track-amount+|zfi_bg_track-returned = space
FI SERVICE_TAX_REG|Service tax register|1|20140618|20160602|-|bset-gjahr* bset-mwskz|bset|bset-bukrs bset-belnr bset-gjahr bset-mwskz bset-hwbas+ bset-hwste+|bset-ktosl = 'VS1'
FI CASH_BOOK|Cash book|5|20140505|20140812|-|bkpf-budat* bkpf-bukrs|bkpf bsis:bukrs,belnr,gjahr|bkpf-budat bkpf-belnr bkpf-bktxt bsis-hkont bsis-shkzg bsis-dmbtr|bsis-hkont = '0000100000'
FI MANUAL_JOURNALS|Journals entered by hand|4|20190207|20190207|2:3,4 FI|bkpf-cpudt* bkpf-bukrs|bkpf|bkpf-bukrs bkpf-belnr bkpf-budat bkpf-cpudt bkpf-usnam bkpf-bktxt|bkpf-blart = 'SA' & bkpf-tcode <> space
FI REVERSALS|Reversed documents|4|20190207|20190207|1:4 FI|bkpf-budat* bkpf-bukrs|bkpf|bkpf-bukrs bkpf-belnr bkpf-gjahr bkpf-stblg bkpf-stgrd bkpf-usnam|bkpf-stblg <> space
FI GL_LINE_ITEMS|Line items of an account|1|20140902|20160323|9 FI|bsis-hkont* bsis-budat|bsis|bsis-bukrs bsis-hkont bsis-belnr bsis-budat bsis-zuonr bsis-sgtxt bsis-shkzg bsis-dmbtr|
CO BUDGET_VS_ACTUAL|Budget against actual|2|20150406|20210412|3 CO|zfi_budget-gjahr*|zfi_budget|zfi_budget-kostl@cskt zfi_budget-gjahr zfi_budget-wrbtr+|zfi_budget-wrbtr > 0
CO COST_CENTRE_SPEND|Actual cost per cost centre|2|20140923|20161005|6 CO|cosp-gjahr* cosp-objnr|cosp|cosp-objnr cosp-gjahr cosp-kstar cosp-wkg001+ cosp-wkg002+ cosp-wkg003+|cosp-wrttp = '04'
CO ORDER_COST|Cost per production order|5|20140811|20150316|4 CO|coep-aufnr=resb-aufnr coep-gjahr*|coep|coep-objnr coep-kstar coep-perio coep-wkgbtr+ coep-mbgbtr+|coep-wrttp = '04'
CO POWER_ALLOCATION|Sharing of power cost|2|20160411|20220408|?1 CO|zco_alloc_key-gjahr*|zco_alloc_key|zco_alloc_key-kostl@cskt zco_alloc_key-keytyp zco_alloc_key-share+|zco_alloc_key-keytyp = 'PW'
CO PLAN_CHECK|Plan as uploaded|4|20170320|20170320|1:3 CO|zco_plan_upload-gjahr*|zco_plan_upload|zco_plan_upload-kostl zco_plan_upload-kstar zco_plan_upload-monat zco_plan_upload-amt+|zco_plan_upload-versn = '000'
CO MARGIN|Margin per material|3|20190611|20210706|2 CO|vbrk-fkdat*|vbrk vbrp:vbeln|vbrp-matnr@makt vbrp-fkimg+ vbrp-netwr+ vbrp-wavwr+|vbrk-fksto = space
AA ASSET_REGISTER|Asset register|3|20150305|20190322|2 CO|anla-bukrs* anla-anlkl|anla anlz:bukrs,anln1,anln2|anla-bukrs anla-anlkl anla-anln1 anla-anln2 anla-txt50 anla-aktiv anlz-kostl|anla-deakt = '00000000'
AA TAG_MISSING|Assets not found in the count|3|20160118|20160118|?1:3 CO|zaa_tagging-bukrs*|zaa_tagging anla:bukrs,anln1,anln2|zaa_tagging-anln1 anla-txt50 zaa_tagging-tagno zaa_tagging-location zaa_tagging-lastseen|zaa_tagging-found = space
AA DEPRECIATION_CHECK|Depreciation posted per class|1|20150411|20150411|-|anlp-gjahr*|anlp|anlp-bukrs anlp-anln1 anlp-peraf anlp-gjahr anlp-afaber anlp-nafaz+|anlp-afaber = '01'
PM BREAKDOWN_LIST|Breakdowns per machine|3|20150907|20180413|9 PM|qmel-qmdat* viqmel-equnr|qmel viqmel:qmnum|qmel-qmnum viqmel-equnr@eqkt qmel-qmdat qmel-qmtxt viqmel-ausvn viqmel-ausbs|qmel-qmart = 'M2'
PM ORDER_COST|Maintenance cost per machine|3|20151102|20190807|4 PM|afih-equnr aufk-erdat|afih aufk:aufnr|aufk-aufnr aufk-auart aufk-ktext afih-equnr@eqkt aufk-erdat aufk-user4|aufk-loekz = space
PM AMC_EXPIRY|Service contracts about to end|3|20160121|20160121|?2 PM|zpm_equi_ext-amcto|zpm_equi_ext|zpm_equi_ext-equnr@eqkt zpm_equi_ext-amcvend zpm_equi_ext-amcfrom zpm_equi_ext-amcto zpm_equi_ext-critical|zpm_equi_ext-amcvend <> space
PM METER_LIST|Meter readings of a machine|4|20190221|20190221|?6 PM|zpm_meter-equnr* zpm_meter-ts|zpm_meter|zpm_meter-logger zpm_meter-ts zpm_meter-value zpm_meter-unit zpm_meter-flag|
PM SPARES_USE|Spares drawn for maintenance|2|20150812|20150812|-|mkpf-budat*|mkpf mseg:mblnr,mjahr|mkpf-budat mseg-aufnr mseg-matnr@makt mseg-menge+ mseg-dmbtr+|mseg-bwart = '261' & mseg-lgort = '0003'
HR ATTENDANCE|Attendance of the month|3|20160524|20190903|16 HR|zhr_attend-dt* zhr_attend-pernr|zhr_attend|zhr_attend-pernr@pa0001 zhr_attend-dt zhr_attend-tm zhr_attend-inout|zhr_attend-posted <> 'E'
HR HEADCOUNT|Head count per department|3|20160610|20160610|2 HR|pa0001-werks|pa0001|pa0001-pernr pa0001-ename pa0001-werks pa0001-btrtl pa0001-kostl pa0001-stell|pa0001-endda = '99991231'
HR CANTEEN_LIST|Canteen deductions|4|20170711|20170711|?1 HR|zhr_canteen-spmon*|zhr_canteen|zhr_canteen-pernr@pa0001 zhr_canteen-spmon zhr_canteen-meals zhr_canteen-amt+|zhr_canteen-sent = space
HR BIRTHDAYS|Birthdays|4|20160715|20160715|-|pa0002-gbdat|pa0002|pa0002-pernr pa0002-vorna pa0002-nachn pa0002-gbdat|pa0002-endda = '99991231'
HR LOAN_BALANCE|Loans open|2|20151006|20151006|-|zhr_loan-pernr|zhr_loan|zhr_loan-pernr@pa0001 zhr_loan-loanno zhr_loan-amt+ zhr_loan-emi+|zhr_loan-closed = space
WM BIN_STOCK|Stock per bin|4|20190702|20200114|12 MM|lqua-lgnum* lqua-matnr|lqua|lqua-lgtyp lqua-lgpla lqua-matnr@makt lqua-verme+ lqua-meins lqua-wdatu|lqua-skzua = space
WM OPEN_TRANSFER|Transfer orders not confirmed|4|20190702|20190702|10 MM|ltak-bdatu ltak-lgnum|ltak ltap:lgnum,tanum|ltak-lgnum ltak-tanum ltak-bdatu ltap-tapos ltap-matnr ltap-vsolm+|ltap-pquit = space
WM PICK_LOG|Picks by scanner|4|20200226|20200226|?7 MM|zwm_picklog-scandt*|zwm_picklog|zwm_picklog-pickid zwm_picklog-matnr@makt zwm_picklog-lgpla zwm_picklog-qty+ zwm_picklog-scanuser|
MM GATE_REGISTER|Gate register|2|20140528|20180119|21 MM|zmm_gate_entry-erdat* zmm_gate_entry-werks|zmm_gate_entry|zmm_gate_entry-gateno zmm_gate_entry-erdat zmm_gate_entry-lifnr@lfa1 zmm_gate_entry-ebeln zmm_gate_entry-xblnr zmm_gate_entry-vehicle|
MM WEIGH_DIFF|Weighbridge against receipt|2|20151105|20170810|7 MM|zmm_weighbridge-erdat* zmm_weighbridge-werks|zmm_weighbridge mseg:mblnr|zmm_weighbridge-slipno zmm_weighbridge-ebeln zmm_weighbridge-netwt+ mseg-matnr mseg-menge+ mseg-meins|mseg-bwart = '101'
MM PRICE_APPROVALS|Price approvals of the period|0|20160217|20190724|5 MM|zmm_price_log-erdat*|zmm_price_log ekko:ebeln|zmm_price_log-ebeln zmm_price_log-ebelp ekko-lifnr@lfa1 zmm_price_log-lastpr zmm_price_log-netpr zmm_price_log-pct zmm_price_log-reason|
MM EWAY_PENDING|E-way bills about to end|3|20180404|20180511|11 MM|zmm_ewaybill-validto|zmm_ewaybill|zmm_ewaybill-ewbno zmm_ewaybill-ewbdt zmm_ewaybill-validto zmm_ewaybill-lifnr@lfa1 zmm_ewaybill-vehicle|zmm_ewaybill-status = 'A'
MM RATING_LIST|Vendor rating|3|20150928|20180611|2 MM|zmm_vendor_rate-gjahr*|zmm_vendor_rate|zmm_vendor_rate-lifnr@lfa1 zmm_vendor_rate-gjahr zmm_vendor_rate-points zmm_vendor_rate-ernam|
MM LEADTIME_LIST|Agreed lead time per vendor|0|20160811|20160811|?2 MM|zmm_leadtime-werks|zmm_leadtime|zmm_leadtime-lifnr@lfa1 zmm_leadtime-matnr zmm_leadtime-werks zmm_leadtime-ltdays zmm_leadtime-agreed|
MM STOCK_TREND|Stock value by month|1|20150702|20190403|3 CO|zmm_stock_snap-spmon* zmm_stock_snap-werks|zmm_stock_snap|zmm_stock_snap-spmon zmm_stock_snap-werks zmm_stock_snap-matnr zmm_stock_snap-labst+ zmm_stock_snap-salk3+|zmm_stock_snap-salk3 <> 0
MM NO_MOVEMENT|Material without any movement|5|20140926|20141030|-|marc-werks*|marc mara:matnr|marc-matnr@makt marc-werks mara-mtart mara-matkl mara-ersda marc-dismm|marc-lvorm = space
MM VENDOR_CONTACTS|Vendor list with contact|2|20140714|20160222|2 MM|lfa1-lifnr lfa1-ktokk|lfa1 lfb1:lifnr|lfa1-lifnr lfa1-name1 lfa1-ort01 lfa1-telf1 lfa1-telx1 lfb1-zterm|lfa1-loevm = space
MM CONTRACT_LEFT|Contracts with quantity left|0|20170517|20170517|3 MM|ekko-kdate|ekko ekpo:ebeln|ekko-ebeln ekko-lifnr@lfa1 ekko-kdate ekpo-ebelp ekpo-matnr ekpo-ktmng+|ekko-bstyp = 'K' & ekpo-loekz = space
MM INDENT_STATUS|Indents without requisition|2|20140516|20150820|-|zmm_indent_hdr-erdat|zmm_indent_hdr zmm_indent_itm:indno|zmm_indent_hdr-indno zmm_indent_hdr-erdat zmm_indent_hdr-dept zmm_indent_itm-matnr zmm_indent_itm-menge+|zmm_indent_itm-banfn = space
MM CONSIGNMENT_LIST|Vendor stock in our plant|0|20180809|20180809|2 MM|mkol-werks|mkol|mkol-lifnr@lfa1 mkol-matnr mkol-werks mkol-lgort mkol-slabs+|mkol-slabs > 0
CA PRINTER_LIST|Printers per user|4|20160630|20160630|-|zca_printer_map-bname|zca_printer_map|zca_printer_map-bname zca_printer_map-form zca_printer_map-ldest zca_printer_map-copies|
CA CHANGE_LOG|Own change log|3|20180712|20180712|param|zca_audit_log-udate|zca_audit_log|zca_audit_log-logno zca_audit_log-tabname zca_audit_log-keyval zca_audit_log-usnam zca_audit_log-udate zca_audit_log-utime|
CA INTERFACE_ERRORS|Errors of the interfaces|4|20190514|20210903|13 BC|zif_errlog-erdat zif_errlog-ifid|zif_errlog|zif_errlog-ifid zif_errlog-runid zif_errlog-lineno zif_errlog-msgtx|zif_errlog-cleared = space
CA CHANGED_PRICES|Who changed prices|4|20180712|20180712|1 CO|cdhdr-udate*|cdhdr cdpos:objectclas,objectid,changenr|cdhdr-udate cdhdr-username cdhdr-tcode cdpos-tabkey cdpos-value_old cdpos-value_new|cdhdr-objectclas = 'EINKBELEG' & cdpos-fname = 'NETPR'
CA ROLE_LIST|Roles per user|4|20170904|20170904|1:3,9 BC|agr_users-uname|agr_users usr02:bname=uname|agr_users-uname agr_users-agr_name agr_users-from_dat usr02-trdat usr02-uflag|
`;
// Files for other systems. Same line, plus a file name. The loop is the same as in a list, the rows go to a file.
export const FILES = `
SD DEALER_PORTAL_ORD|Order status for the dealer portal|6|20210614|20230220|job daily 2315|vbak-erdat|vbak vbap:vbeln|vbak-vbeln vbak-kunnr vbak-erdat vbap-posnr vbap-matnr vbap-kwmeng vbap-abgru||portal/out/ORDERS.CSV
SD DEALER_PORTAL_DUES|Dues for the dealer portal|6|20210614|20210702|job daily 2330|bsid-bukrs|bsid|bsid-kunnr bsid-belnr bsid-budat bsid-zfbdt bsid-shkzg bsid-dmbtr||portal/out/DUES.CSV
SD EINV_EXPORT|Invoices to the e-invoice portal|3|20201028|20210218|job daily 2130|vbrk-fkdat|vbrk|vbrk-vbeln vbrk-fkdat vbrk-kunag vbrk-netwr vbrk-mwsbk|vbrk-fksto = space|einv/out/INV.TXT
SD EXCISE_RG23D|RG23D file for excise|2|20140619|20160120|-|j_1irg23d-werks|j_1irg23d|j_1irg23d-docyr j_1irg23d-docno j_1irg23d-werks||excise/out/RG23D.TXT
MM VENDOR_PORTAL_PO|Orders for the vendor portal|6|20220310|20220517|job daily 2245|ekko-bedat|ekko ekpo:ebeln|ekko-ebeln ekko-lifnr ekko-bedat ekpo-ebelp ekpo-matnr ekpo-menge ekpo-netpr|ekko-bstyp = 'F' & ekpo-loekz = space|vportal/out/PO.CSV
MM MATERIAL_TO_WMS|Materials for the warehouse system|4|20190618|20190801|job daily 2145|mara-mtart|mara marc:matnr|mara-matnr mara-mtart mara-meins mara-brgew marc-werks marc-dispo|marc-lvorm = space|wms/out/MAT.TXT
MM VENDOR_TALLY|Vendors for the depot books|5|20140422|20140422|-|lfa1-ktokk|lfa1|lfa1-lifnr lfa1-name1 lfa1-ort01 lfa1-stcd1||tally/out/VEND.TXT
FI TDS_RETURN|TDS lines for the quarterly return|1|20140714|20220418|3:1,4,7,10 FI|with_item-gjahr*|with_item|with_item-bukrs with_item-belnr with_item-gjahr with_item-witht with_item-wt_qsshh with_item-wt_qbshh||tds/out/26Q.TXT
FI GSTR1|Outward supplies for the return|3|20170811|20230714|2 FI|vbrk-fkdat*|vbrk vbrp:vbeln|vbrk-vbeln vbrk-fkdat vbrk-kunag vbrp-matnr vbrp-netwr vbrp-mwsbp|vbrk-fksto = space|gst/out/GSTR1.CSV
FI BUDGET_TO_BOARD|Cost per account for head office|2|20160407|20190405|job monthly 0430|cosp-gjahr|cosp|cosp-objnr cosp-kstar cosp-gjahr cosp-wkg001 cosp-wkg002 cosp-wkg003|cosp-wrttp = '04'|ho/out/COST.CSV
HR PAYROLL_OUT|Attendance for the payroll firm|3|20160720|20200305|job monthly 0515|zhr_attend-dt|zhr_attend|zhr_attend-pernr zhr_attend-dt zhr_attend-tm zhr_attend-inout||payroll/out/ATT.TXT
HR EMPLOYEE_OUT|Employees for the payroll firm|3|20160720|20160901|job monthly 0500|pa0001-werks|pa0001|pa0001-pernr pa0001-ename pa0001-kostl pa0001-begda|pa0001-endda = '99991231'|payroll/out/EMP.TXT
BW SALES_EXTRACT|Sales lines for the BI system|4|20170608|20180226|job daily 0115|vbrk-fkdat|vbrk vbrp:vbeln|vbrk-vbeln vbrk-fkdat vbrk-kunag vbrp-matnr vbrp-fkimg vbrp-netwr||bi/out/SALES.CSV
BW STOCK_EXTRACT|Stock for the BI system|4|20170608|20170608|job weekly 0130|mard-werks|mard|mard-matnr mard-werks mard-lgort mard-labst mard-insme mard-speme||bi/out/STOCK.CSV
BW COST_EXTRACT|Cost lines for the BI system|4|20170622|20170622|?job monthly 0145|coep-gjahr|coep|coep-belnr coep-objnr coep-kstar coep-perio coep-wkgbtr||bi/out/COST.CSV
PP PLAN_TO_VENDORS|Schedule for job workers|2|20180725|20180725|?job weekly 0600|resb-bdter|resb|resb-matnr resb-werks resb-bdter resb-bdmng|resb-xloek = space|jobwork/out/PLAN.TXT
QM CERT_ARCHIVE|Certificates for the archive|0|20150518|20150518|-|qals-enstehdat|qals|qals-prueflos qals-matnr qals-charg qals-losmenge||archive/out/QM.TXT
AA INSURANCE_FILE|Assets for the insurance|3|20160322|20190318|1:3 CO|anla-bukrs*|anla|anla-anln1 anla-txt50 anla-aktiv anla-ord41|anla-deakt = '00000000'|ins/out/ASSET.CSV
`;
// Programs that write straight into SAP's tables: AREA NAME|title|a|created|changed|use|TABLE|fields to set|selection fields|extra condition
export const DIRECT = `
MM VENDOR_RATING_SET|Set rating in vendor sort field|2|20160204|20160204|1 MM|lfa1|sortl|lifnr ktokk|
MM ORDER_DATE_SHIFT|Shift delivery dates of orders|0|20170523|20181015|3 MM|eket|eindt|ebeln eindt|wemng = 0
MM CLOSE_OLD_ORDERS|Set delivery completed on old orders|0|20180329|20210330|1:3 MM|ekpo|elikz|ebeln werks aedat|elikz = space
MM MRP_CONTROLLER_SET|Mass change of MRP controller|5|20140827|20140827|-|marc|dispo|matnr werks|
MM BUYER_CHANGE|Mass change of purchasing group|0|20190611|20190611|?1 MM|ekko|ekgrp|ebeln ekgrp|
SD DEALER_TERMS|Payment terms of dealers|1|20150827|20200401|1 SD|knb1|zterm|kunnr bukrs|
SD CREDIT_LIMIT_SET|Credit limits from management list|1|20160120|20190806|2 SD|knkk|klimk|kunnr kkber|
SD ORDER_REF_CHANGE|Change customer order number|1|20160713|20160713|3 SD|vbak|bstnk|vbeln erdat|
SD REJECT_OLD_ORDERS|Reject open lines of old orders|4|20190318|20190318|-|vbap|abgru|vbeln erdat|abgru = space
FI HEADER_TEXT|Change header text of documents|2|20150316|20150316|2 FI|bkpf|bktxt|bukrs belnr gjahr|
FI PAYMENT_BLOCK|Set payment block for vendors|1|20151204|20171109|4 FI|lfb1|zahls|lifnr bukrs|
CO COST_CENTRE_PERSON|Person in charge of cost centres|2|20160510|20160510|-|csks|verak|kostl kokrs|
PP ORDER_CLOSE|Close old production orders|4|20180920|20200331|1:3 PP|afpo|elikz|aufnr dwerk|elikz = space
PM EQUIPMENT_MOVE|Move machines to another cost centre|3|20170405|20170405|-|iloa|kostl|iloan swerk|
HR MAIL_ADDRESS|Mail addresses of employees|3|20160622|20160622|?1 HR|pa0105|usrid_long|pernr subty|
AA ASSET_LOCATION|Location of assets after the count|3|20160402|20160402|1:4 CO|anlz|stort|bukrs anln1|
CA USER_VALIDITY|End date of users who left|4|20180417|20180417|-|usr02|gltgb|bname|
QM LOT_TEXT|Change text of inspection lots|0|20170119|20170119|-|qals|ktextlos|prueflos|
`;
// Loads from 2014 (and a few later ones) by recorded screens: AREA NAME|title|a|created|changed|transaction|program screen field=column ...
export const LOADS = `
SD CUSTOMER_MIG|Dealers from the old system|4|20140320|20140401|FD01|SAPMF02D 0105 RF02D-BUKRS='1000' RF02D-KTOKD='ZDEA' / SAPMF02D 0110 KNA1-NAME1=name1 KNA1-SORTL=code KNA1-ORT01=ort01 KNA1-PSTLZ=pstlz KNA1-LAND1='IN' / SAPMF02D 0210 KNB1-AKONT='140000' KNB1-ALTKN=code
SD CUSTMAT_LOAD|Dealer part numbers|1|20140611|20140611|VD51|SAPMV10A 0100 MV10A-KUNNR=kunnr MV10A-VKORG='1000' MV10A-VTWEG='10' / SAPMV10A 0200 MV10A-MATNR(01)=matnr MV10A-KDMAT(01)=kdmat
SD PRICE_LOAD|Price list from Excel|1|20140418|20150401|VK11|SAPMV13A 0100 RV13A-KSCHL='PR00' / SAPMV13A 1004 KOMG-VKORG='1000' KOMG-MATNR(01)=matnr KONP-KBETR(01)=price RV13A-DATAB(01)=datab
SD CREDIT_LOAD|Credit limits at go-live|1|20140402|20140402|FD32|SAPMF02C 0100 RF02L-KUNNR=kunnr RF02L-KKBER='1000' RF02L-D0210='X' / SAPMF02C 0210 KNKK-KLIMK=limit
MM MATERIAL_MIG|Materials from the old system|4|20140318|20140402|MM01|SAPLMGMM 0060 RMMG1-MATNR=matnr RMMG1-MBRSH='M' RMMG1-MTART=mtart / SAPLMGMM 4004 MAKT-MAKTX=maktx MARA-MEINS=meins MARA-MATKL=matkl MARA-BISMT=oldno
MM INFOREC_LOAD|Info records|0|20140407|20140409|ME11|SAPMM06I 0100 EINA-LIFNR=lifnr EINA-MATNR=matnr EINE-EKORG='1000' / SAPMM06I 0101 EINA-MEINS=meins / SAPMM06I 0102 EINE-APLFZ=days EINE-EKGRP=ekgrp EINE-NETPR=price
MM SOURCE_LIST_LOAD|Source list|0|20140612|20140612|ME01|SAPLMEOR 0200 EORD-MATNR=matnr EORD-WERKS=werks / SAPLMEOR 0205 EORD-VDATU(01)=vdatu EORD-LIFNR(01)=lifnr EORD-EKORG(01)='1000'
MM CONTRACT_LOAD|Rate contracts|0|20150330|20150330|ME31K|SAPMM06E 0200 EKKO-LIFNR=lifnr RM06E-EVART='MK' EKKO-EKORG='1000' EKKO-EKGRP=ekgrp / SAPMM06E 0201 EKKO-KDATE=kdate
PP BOM_MIG|Bills of material from Excel|2|20140324|20140519|CS01|SAPLCSDI 0100 RC29N-MATNR=matnr RC29N-WERKS=werks RC29N-STLAN='1' / SAPLCSDI 0110 RC29K-BMENG=bmeng / SAPLCSDI 0140 RC29P-IDNRK(01)=idnrk RC29P-MENGE(01)=menge RC29P-POSTP(01)='L'
PP ROUTING_MIG|Routings from the old system|5|20140326|20140528|CA01|SAPLCPDI 1010 RC27M-MATNR=matnr RC27M-WERKS=werks / SAPLCPDA 1200 PLKOD-VERWE='1' PLKOD-STATU='4' / SAPLCPDI 1400 PLPOD-ARBPL(01)=arbpl PLPOD-LTXA1(01)=text
PP WORK_CENTRE_MIG|Work centres|5|20140321|20140325|CR01|SAPLCRA0 0101 RC68A-WERKS=werks RC68A-ARBPL=arbpl RC68A-VERWE='0001' / SAPLCRA0 4000 P1000-STEXT=text P3000-VERAN=veran
PP PLAN_LOAD|Yearly plan from Excel|2|20150322|20190327|MD61|SAPMM60X 0106 AM60X-MATAWR='X' RM60X-MATNR=matnr RM60X-WERKS=werks RM60X-VERSB='00' / SAPLM60E 0200 PBPT-PLNMG(01)=menge
QM INSPECTION_PLAN_MIG|Inspection plans|5|20140401|20140606|QP01|SAPLCPDI 8010 RC27M-MATNR=matnr RC27M-WERKS=werks / SAPLCPDA 1200 PLKOD-VERWE='5' PLKOD-STATU='4'
FI GL_BALANCE_MIG|Opening balances|2|20140403|20140407|F-02|SAPMF05A 0100 BKPF-BLDAT=bldat BKPF-BLART='SA' BKPF-BUKRS='1000' BKPF-WAERS='INR' RF05A-NEWBS='40' RF05A-NEWKO=hkont / SAPMF05A 0300 BSEG-WRBTR=wrbtr BSEG-SGTXT='Opening balance'
FI CUSTOMER_ITEMS_MIG|Open dealer bills|1|20140404|20140411|F-02|SAPMF05A 0100 BKPF-BLDAT=bldat BKPF-BLART='DR' BKPF-BUKRS='1000' RF05A-NEWBS='01' RF05A-NEWKO=kunnr / SAPMF05A 0301 BSEG-WRBTR=wrbtr BSEG-ZFBDT=zfbdt BSEG-ZUONR=billno
FI BANK_LOAD|Bank keys|2|20140310|20140310|FI01|SAPMF02B 0100 BNKA-BANKS='IN' BNKA-BANKL=ifsc / SAPMF02B 0110 BNKA-BANKA=banka BNKA-ORT01=ort01 BNKA-BRNCH=brnch
CO COST_CENTRE_MIG|Cost centres from old departments|2|20140313|20140313|KS01|SAPLKMA1 0200 CSKSZ-KOSTL=kostl CSKSZ-DATAB_ANFO='01.04.2014' / SAPLKMA1 0299 CSKSZ-KTEXT=ktext CSKSZ-VERAK=verak CSKSZ-KOSAR=kosar
AA ASSET_MIG|Assets with values|2|20140405|20140417|AS91|SAPLAIST 0105 ANLA-ANLKL=anlkl ANLA-BUKRS='1000' / SAPLAIST 1000 ANLA-TXT50=txt50 ANLA-AKTIV=aktiv ANLZ-KOSTL=kostl
PM EQUIPMENT_MIG|Machines|3|20150716|20150803|IE01|SAPMIEQ0 0100 RM63E-EQUNR=equnr RM63E-EQTYP='M' / SAPMIEQ0 0101 ITOB-SHTXT=eqktx ITOB-HERST=herst ITOB-SERGE=serge ITOB-SWERK=werks
PM PLAN_LOAD|Maintenance plans|3|20150922|20150922|IP41|SAPLIWP3 0100 RMIPM-MPTYP='PM' / SAPLIWP3 0201 RMIPM-WPTXT=text RMIPM-EQUNR=equnr RMIPM-ZYKL1=days
HR EMPLOYEE_MIG|Employees from the old payroll|3|20160405|20160518|PA30|SAPMP50A 1000 RP50G-PERNR=pernr RP50G-CHOIC='0002' / MP000200 2000 P0002-NACHN=nachn P0002-VORNA=vorna P0002-GBDAT=gbdat
WM BIN_LOAD|Storage bins|4|20190618|20190624|LS01N|SAPML01S 0100 LAGP-LGNUM='100' LAGP-LGTYP='001' LAGP-LGPLA=lgpla / SAPML01S 0101 LAGP-LGBER='001' LAGP-LPTYP=lptyp
`;
// Files from other systems: AREA NAME|title|a|created|changed|use|file|Z table that takes the rows|columns in the file|function module that posts them
export const INBOUND = `
FI BANK_STMT_IN|Bank statement from the bank|3|20180409|20200811|job daily 0730|bank/in/STMT.CSV|zfi_bank_stmt|hbkid stmtdt lineno valdt amount drcr narr utr|
FI GST_2A_IN|GSTR-2A from the portal|3|20181002|20210705|4 FI|gst/in/2A.CSV|zfi_gst_2a|gstin inum idt taxval cgst sgst igst period|
HR ATTEND_IN|Swipes from the gate machine|3|20160516|20190110|job daily 0545|hr/in/SWIPE.TXT|zhr_attend|cardno dt tm pernr inout|
HR PAYROLL_IN|Payroll journal from the payroll firm|3|20160801|20190408|job monthly 0615|payroll/in/JV.TXT||hkont kostl wrbtr shkzg sgtxt|BAPI_ACC_DOCUMENT_POST
PM METER_IN|Readings from the data logger|4|20190214|20190328|?job daily 0215|logger/in/METER.TXT|zpm_meter|logger ts value unit equnr|
SD PORTAL_ORDERS_IN|Orders from the dealer portal|6|20210614|20230220|job daily 1130|portal/in/ORDERS.CSV||kunnr matnr menge edatu bstnk|BAPI_SALESORDER_CREATEFROMDAT2
SD EINV_RESPONSE|Answers of the e-invoice portal|3|20201028|20210218|job daily 2230|einv/in/IRN.TXT|zsd_inv_einv|vbeln irn ackno ackdt status errtext|
MM EWAY_IN|E-way bills from the portal|3|20180402|20190617|job daily 1900|gst/in/EWB.CSV|zmm_ewaybill|ewbno ewbdt validto xblnr lifnr ebeln vehicle distkm|
WM PICK_CONFIRM|Picks from the scanners|4|20200219|20200311|?job daily 2030|wms/in/PICK.TXT|zwm_picklog|pickid lgnum matnr lgpla qty scanuser scandt scantm|
MM WEIGH_IN|Slips from the weighbridge PC|2|20151028|20160217|job daily 2100|weigh/in/SLIP.TXT|zmm_weighbridge|werks slipno gateno vehicle gross tare netwt unit ebeln erdat|
CO PLAN_IN|Cost plan from Excel|4|20170313|20220316|2:3 CO|plan/in/PLAN.CSV|zco_plan_upload|gjahr versn kostl kstar monat amt|
MM VENDOR_EXT_IN|MSME numbers from the survey|3|20180926|20180926|-|survey/in/MSME.CSV|zmm_vendor_ext|lifnr msmeno msmetyp contact mobile email|
SD ROUTE_KM_IN|Distances from the map service|2|20180411|20180411|-|gst/in/KM.CSV|zsd_route_km|werks pstlz km|
`;
