// Deeper finance: company code 3000 in Germany, postings between companies, down payments, bank statements, valuation and closing work.
import post from './post.js';
import { derive, reconcile, tables, verify } from './answers.js';
import bank from './bank.js';
import { dutyHandlers, duties } from './duties.js';
import { history, opening } from './history.js';
import * as india from './india.js';
import '../../modules/fi-gst.js';
import '../../modules/fi-cofi.js';
import '../../modules/fi-rules.js';
import '../../modules/fi-areas.js';
import { handlers as cashHandlers } from '../../modules/fi-cash.js';
import * as cash from './cash.js';
import { assignCentres, handlers as ledgerHandlers } from './ledger.js';
import * as reverse from './reverse.js';
import { customizing, master, ROLES, tcodes } from './setup.js';
const indexes = [['BKPF', 'MANDT', 'BVORG'], ['BKPF', 'MANDT', 'BUKRS', 'STODT'], ['BSID', 'MANDT', 'BUKRS', 'XBLNR'], ['BSIS', 'MANDT', 'BUKRS', 'HKONT', 'BUDAT'], ['FEBKO', 'MANDT', 'KUKEY']];
export default { customizing: (sys, c) => { customizing(sys, c); reverse.customizing(sys); }, master: (sys, c) => { master(sys, c); assignCentres(sys, c); cash.groups(sys); }, roles: ROLES, tcodes, opening: (sys, c) => { assignCentres(sys, c, true); india.opening(sys, c); cash.groups(sys); opening(sys, c); }, history: h => { history(h); duties(h); india.history(h); cash.history(h); reverse.history(h); }, handlers: { ...post, ...bank, ...dutyHandlers, ...ledgerHandlers, ...india.handlers, ...cashHandlers }, indexes, reconcile, verify: (sys, c, assert) => { verify(sys, c, assert); reverse.verify(sys, c, assert); }, derive, tables };
