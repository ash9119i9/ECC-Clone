// Production of plant 1010: planning, orders, product costing, inspection of our own output. See KINDS.md for what is hidden in it.
import purchasing from '../../modules/mm-purchasing.js';
import { settings } from './settings.js';
import { master } from './master.js';
import costing from './costing.js';
import mto from './mto.js';
import { IQ01 } from './serials.js';
import planning from './planning.js';
import orders from './orders.js';
import quality from './quality.js';
import closing from './closing.js';
import changes from './masterdata.js';
import { opening } from './opening.js';
import { history } from './history.js';
import { MMPV } from './periods.js';
import { reconcile, verify, derive, tables } from './books.js';
import * as people from './people.js';
import * as both from './coproducts.js';
const { jobs, jobTitles, jobClasses, roles, moreTcodes, tcodes } = people;
export default {
  customizing(sys, c) { settings(sys, c); both.settings(sys); }, master(sys, c) { master(sys, c); both.allowed(sys); both.master(sys, c); }, opening(sys, c) { opening(sys, c); both.opening(sys, c); }, history(h) { history(h); both.history(h); }, reconcile, verify, derive(sys, c) { derive(sys, c); both.derive(sys, c); }, tables: [...tables, ...'MAKV MAKG MAKZ TKB1A TKB2A TCO41 TJ03'.split(' ')], jobs, jobTitles, jobClasses, roles, moreTcodes, tcodes,
  handlers: { ...changes, ...costing, ...planning, ...orders, ...quality, ...closing, ...both.handlers, ...mto, IQ01, MMPV, ME21N: (ctx, p) => purchasing.ME21N(ctx, p) },
  indexes: ['COEP OBJNR', 'LTBK MANDT MBLNR MJAHR', 'MSEG MANDT AUFNR', 'AFRU MANDT AUFNR', 'AFKO MANDT AUFPL', 'RESB MANDT WERKS KZEAR MATNR', 'RESB MANDT AUFNR', 'AFPO MANDT DNREL ELIKZ', 'EKPO MANDT WERKS ELIKZ LOEKZ', 'EBAN MANDT WERKS EBAKZ', 'AUFK AUTYP IDAT3', 'QALS AUFNR', 'PLAF MANDT PLWRK PSTTR', 'VBUP MANDT LFSTA', 'COSB WRTTP', 'VBBE MANDT MATNR', 'EQUI MANDT MATNR', 'EQUI MANDT KUNDE', 'SER01 MANDT LIEF_NR', 'SER03 MANDT MBLNR', 'SER05 MANDT PPAUFNR', 'SER02 MANDT SDAUFNR', 'OBJK MANDT EQUNR', 'AFPO MANDT KDAUF', 'STPO MANDT IDNRK', 'EKKN MANDT VBELN', 'KBED MANDT AUFPL'].map(x => x.split(' ')),
};
