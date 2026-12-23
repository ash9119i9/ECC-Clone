// Asset accounting and controlling: everything the build and the checks need from this area.
import { customizing, master } from './settings.js';
import assets from './assets.js';
import cost from './cost.js';
import * as pca from './pca.js';
import profitability from './copa-tx.js';
import { opening } from './opening.js';
import { history } from './history.js';
import { reconcile, verify, derive } from './audit.js';
import { people } from './people.js';
export default {
  customizing, master, handlers: { ...assets, ...cost, ...pca.handlers, ...profitability }, opening, history, reconcile, verify, derive, ...people, indexes: [['COBK', 'MANDT', 'VRGNG', 'GJAHR', 'PERAB'], ['ANEK', 'MANDT', 'BELNR'], ['GLPCA', 'REFDOCNR'],
    ['CE11000', 'MANDT', 'RBELN'], ['CE41000', 'MANDT', 'KNDNR', 'ARTNR'], ['CE41000_ACCT', 'MANDT', 'KAUFN', 'KNDNR', 'KDPOS']],
  tables: ('ANLA ANLB ANLC ANLH ANLT ANLZ ANEK ANEP ANEA ANLP ANKA ANKB ANKT T093 T093A T093B T093C T093D T093T T095 T095B T096 T090NA T090NAT TABW TABWG TABWT AUFK T003O T003P AUAK COBRA COBRB BPGE BPJA BPTR GLPCA GLPCT GLPCO GLPCC T881 COBK COEP COEJ COEJR COSR TKA03 T811S T811F T811K T095A T091 T499S COSP COSS JSTO JEST TJ02 TJ02T ' +
    'CSKS CSKT CSKA CSKB CSKU TKA00 TKA01 TKA02 TKA05 TKA09 T811C SETHEADER SETHEADERT SETNODE SETLEAF ' +
    'CE11000 CE21000 CE31000 CE41000 CE41000_ACCT CE41000_FLAG TKEB TKEBB TKEBL TKEBT TKEL TKELT TKEF TKES TKEFE TKEOE T2501 T2502 T25A1 T25A2 TKEDR TKEDRT TKEDRH TKEDRS TKEDRSF TKEDRST K9RPRD8000010 K9RPRD8000020 T258I T258M T258K TKEVAS TKEVA01 TKEVA02 TKEVA03 A951 KONH KONP T685 T685A T685T T683 T683S T683U ' +
    'TKB9A TKB9B TKB9C TKB9D TKB9F TKB9G TKB1A TKEVG TKEVS TVGA TVGAT TVGAI TVGAP TKETD1 TKETD11 TKETD1T TKETD2 TKETD21 TKETD_RUN TKETD_RUN_DOCNR TKENC1 TKENC2 TKENC3 TKENC4 TKENC5 CEERROR COSB COST COSL COKL COKP COOI').split(' '),
};
