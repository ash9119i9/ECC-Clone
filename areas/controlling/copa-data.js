// Profitability analysis: what this company's operating concern looks like. make-dictionary.js makes its tables from this, copa-settings.js its settings.
import { lines } from '../kit.js';
export const ERKRS = '1000', KE = (n, more = '') => `CE${n}${ERKRS}${more}`, ACCESS = 'A951', SHEET = 'ZPA001', STRATEGY = 'ZV1', DIVIDE = 'CE7' + ERKRS;

// Characteristics after the fixed ones: field|data element|domain|length|check table|where it comes from|text. Own ones begin with WW.
export const CHARACTERISTICS = lines(`KDGRP|KDGRP|KDGRP|2|T151|KNVV|Customer group
BZIRK|BZIRK|BZIRK|6|T171|KNVV|Sales district
VKGRP|VKGRP|VKGRP|3|TVKGR|KNVV|Sales group
VKBUR|VKBUR|VKBUR|4|TVBUR|KNVV|Sales office
LAND1|LAND1_GP|LAND1|3|T005|KNA1|Country Key
REGIO|REGIO|REGIO|3|T005S|KNA1|Region (State, Province, County)
MATKL|MATKL|MATKL|9|T023|MARA|Material Group
WWREG|RKEG_WWREG|RKEG_WWREG|2|T2501||Sales region
WWPRD|RKEG_WWPRD|PRODH|10|T179|MARA|Product range
WWSEG|RKEG_WWSEG|RKEG_WWSEG|2|T2502||Market segment`).map(([name, elem, domain, len, check, from, text]) => ({ name, elem, domain, len: +len, check, from, text }));
// Everything that can describe a segment. The second list is kept in the line items and in the account assignment only (KEQ3), or there would be a segment for each order.
export const FIXED = ['KNDNR', 'ARTNR', 'FKART', 'KAUFN', 'KDPOS', 'AUFNR', 'BUKRS', 'KOKRS', 'WERKS', 'GSBER', 'VKORG', 'VTWEG', 'SPART', 'PRCTR', 'PPRCTR', 'KSTRG', 'PSPNR'], NOT_KEPT = ['FKART', 'KAUFN', 'KDPOS', 'AUFNR', 'KSTRG', 'PSPNR'];
export const ALL = [...FIXED, ...CHARACTERISTICS.map(c => c.name)];

// Value fields: field|kind|text. kind Q quantity, R revenue, D deduction from revenue, C cost. All are positive in a normal sale.
export const VALUES = lines(`ABSMG|Q|Sales quantity
ERLOS|R|Revenue
VVFRR|R|Freight charged to customer
RABAT|D|Other discounts
MRABA|D|Quantity discount
PRABA|D|Price reduction
VVSKT|D|Cash discount expected
AUSFR|C|Outgoing freight calculated
PROVV|C|External Sales Commission
VRPRS|C|Stock Value
VVMAT|C|Cost of sales: material
VVFER|C|Cost of sales: production
VVGMK|C|Cost of sales: overheads
VVPRV|C|Variance: price
VVQTV|C|Variance: quantity
VVLSV|C|Variance: lot size
VVSCV|C|Variance: scrap
VVOTV|C|Variance: other
VVFRT|C|Freight and other direct selling cost
VVMKT|C|Marketing campaigns
VVLOG|C|Warehouse and shipping
VTRGK|C|Sales overhead costs
VVDEV|C|Design and development
VVABS|C|Production cost not absorbed
VWGK|C|Administration Overhead Costs
VVPRR|R|Project revenue
VVPRO|C|Project cost`).map(([name, kind, text]) => ({ name, kind, text, quantity: kind === 'Q' }));
export const KIND = Object.fromEntries(VALUES.map(v => [v.name, v.kind])), REVENUE = ['ERLOS', 'VVFRR'], DEDUCTIONS = ['RABAT', 'MRABA', 'PRABA'];

export const VALUE_TABLES = { T2501: { field: 'WWREG', texts: 'T25A1', values: { W: 'West', C: 'Central', S: 'South', N: 'North', E: 'East', ME: 'Middle East', EU: 'Europe', AP: 'Asia and Pacific', AM: 'America' } }, T2502: { field: 'WWSEG', texts: 'T25A2', values: { AG: 'Farm and dealers', IN: 'Industry', PU: 'Public works', SV: 'Service', EX: 'Export', GR: 'Group companies' } } };
// Derivation rules (KEDE). SAP keeps their values in tables that it generates: K9R + system + client + number.
const source = (field, len, text) => ({ field, len, text });
export const RULES = [
  { step: '0010', table: 'K9RPRD8000010', to: 'WWREG', text: 'Sales region from country and state', from: [source('LAND1', 3, 'Country Key'), source('REGIO', 3, 'Region')],
    rows: lines(`IN|06|W
IN|12|W
IN|13|W
IN|30|W
IN|10|S
IN|11|S
IN|22|S
IN|36|S
IN|01|S
IN|02|S
IN|07|N
IN|20|N
IN|24|N
IN|05|N
IN|08|N
IN|09|N
IN|14|N
IN|21|N
IN|19|E
IN|25|E
IN|03|E
IN|04|E
IN|18|E
IN|34|E
AE||ME
SA||ME
OM||ME
QA||ME
DE||EU
CH||EU
GB||EU
IT||EU
NL||EU
FR||EU
SG||AP
JP||AP
AU||AP
US||AM
CA||AM`) },
  { step: '0020', table: 'K9RPRD8000020', to: 'WWSEG', text: 'Market segment from channel and customer group', from: [source('VTWEG', 2, 'Distribution Channel'), source('KDGRP', 2, 'Customer group')],
    rows: lines(`10|01|AG
10|02|IN
10|03|PU
10|04|SV
10|06|GR
10|08|IN
20|01|IN
20|02|IN
20|03|PU
20|04|SV
20|06|GR
20|08|IN
30|05|EX
30|06|GR
40|01|SV
40|02|SV
40|03|SV
40|04|SV
40|06|SV
40|08|SV`) },
];
// The other steps read master data: step|table|key fields = characteristics|target = field|text
export const LOOKUPS = lines(`0001|KNVV|KUNNR=KNDNR VKORG=VKORG VTWEG=VTWEG|KDGRP=KDGRP BZIRK=BZIRK VKGRP=VKGRP VKBUR=VKBUR|Customer: sales data
0002|KNA1|KUNNR=KNDNR|LAND1=LAND1 REGIO=REGIO|Customer: country and state
0003|MARA|MATNR=ARTNR|MATKL=MATKL WWPRD=PRDHA|Product: group and range`).map(([step, table, keys, targets, text]) => { const p = s => s.split(' ').map(x => x.split('=')); return { step, table, keys: p(keys), targets: p(targets), text }; });

// Condition types and quantities of billing (KE4I, KE4M): condition|value field|with the sign it has in sales
export const CONDITIONS = lines(`PR00|ERLOS|
PN00|ERLOS|
VA00|ERLOS|X
VA01|ERLOS|X
PI01|ERLOS|
HM00|ERLOS|X
KF00|VVFRR|
HD00|VVFRR|
K004|MRABA|
K005|PRABA|
K007|RABAT|
RB00|PRABA|
SKTO|VVSKT|
VPRS|VRPRS|`);
// The parts of a cost estimate (KE4R): column of KEPH -> value field
export const COMPONENTS = [['001', 'VVMAT'], ['002', 'VVMAT'], ['003', 'VVFER'], ['004', 'VVFER'], ['005', 'VVFER'], ['006', 'VVGMK'], ['007', 'VVGMK']];
// Costs calculated with a rate on the net revenue (KE41): condition|text|value field|sales organization|channel|percent
export const RATES = lines(`ZFRT|Freight calculated|AUSFR|1000|10|1.6
ZFRT|Freight calculated|AUSFR|1000|20|1.1
ZFRT|Freight calculated|AUSFR|1000|40|0.4
ZFRT|Freight calculated|AUSFR|2000|30|3.2
ZPRV|Commission calc.|PROVV|1000|10|1.5
ZPRV|Commission calc.|PROVV|2000|30|2`);

// PA transfer structures (KEI1, KEI2): structure|assignment|from cost element|to|category of the variance|value field|text. The first match counts.
export const STRUCTURES = { FI: 'Direct postings from finance', PV: 'Variances of production orders', OR: 'Internal orders', E1: 'Projects to CO-PA' };
export const TRANSFER = lines(`FI|010|0000888000|0000888999||PRABA|Deductions from revenue
FI|020|0000808000|0000808999||VVFRR|Freight charged
FI|030|0000800000|0000889999||ERLOS|Revenue
FI|040|0000400000|0000499999||VVFRT|Direct selling cost
PV|010|0000895000|0000895000|01|VVPRV|Price variance
PV|020|0000895000|0000895000|04|VVQTV|Quantity variance
PV|030|0000895000|0000895000|22|VVLSV|Lot size variance
PV|040|0000895000|0000895000|41|VVSCV|Scrap
PV|050|0000895000|0000895000|31|VVOTV|Other variances
OR|010|0000800000|0000889999||VVPRR|Revenue of the order
OR|020|0000200000|0000699999||VVMKT|Costs of the order
E1|010|0000400000|0000419999||VVPRO|Material and site works
E1|020|0000600000|0000699999||VVPRO|Own hours and overhead
E1|030|0000800000|0000809999||VVPRR|Project revenue
E1|040|0000200000|0000599999||VVPRO|Other project costs`).map(([ersch, erzuo, min, max, abkat, field, text]) => ({ ersch, erzuo, min, max, abkat, field, text }));
// Settlement profile|transfer structure|variances go to profitability analysis|segment allowed
export const PROFILES = lines(`FERT|PV|X|1
RPOH|OR||1
RPINV|OR||0
RPAUC|||0
40|||0
ZPS_CO|E1||1
ZPS_IM|||0`);

export const RECORD_TYPES = { A: 'Incoming sales orders', B: 'Direct posting from FI', C: 'Order/project settlement', D: 'Overhead costs', E: 'Single trans. costing', F: 'Billing data', G: 'Customer agreements', H: 'Statistical key figs' };

// Assessment of cost centres to profitability analysis (KEU5): cycle|company|segment|cost centres|value field|traced by|text
export const COPA_CYCLES = lines(`PADOM|1000|SALES|103200|VTRGK|ERLOS|Sales and marketing
PADOM|1000|STORES|102100 101600|VVLOG|ERLOS|Stores and depot
PADOM|1000|DEVELOPM|103300|VVDEV|ERLOS|Design and development
PADOM|1000|ADMIN|109100 109200 109300 109400 109700 103100|VWGK|ERLOS|Administration
PADOM|1000|PLANT|101100 101200 101300|VVABS|VVFER|Production cost centres
PADOM|1000|SERVICES|101400 101500 101700 101800 101900 109500 109600|VVABS|VVFER|Plant services
PAEXP|2000|SALES|203200|VTRGK|ERLOS|Export sales
PAEXP|2000|STORES|201100|VVLOG|ERLOS|Export warehouse
PAEXP|2000|ADMIN|209100|VWGK|ERLOS|Export office`).map(([cycle, bukrs, name, from, field, by, text]) => ({ cycle, bukrs, name, from: from.split(' '), field, by, text }));
export const ASSESSED = '0000636000', LEVEL = ['VKORG', 'VTWEG', 'KDGRP', 'WWPRD'];
