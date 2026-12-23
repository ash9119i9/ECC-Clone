// Project System: whole stations for customers, and the company's own investments. See KINDS.md for what is hidden in it.
import { customizing } from './settings.js';
import { master } from './master.js';
import { opening } from './opening.js';
import { history } from './history.js';
import * as structure from './structure.js';
import * as totals from './totals.js';
import * as buying from './purchasing.js';
import * as billing from './billing.js';
import * as results from './results.js';
import * as invest from './invest.js';
import { reconcile, verify, derive, tables } from './audit.js';
import * as people from './people.js';
const { jobs, jobTitles, jobClasses, roles, moreTcodes, tcodes } = people, { CJ20N, CJ02 } = structure.handlers;
// The release of an investment project also makes its assets under construction.
const change = base => (ctx, p) => { const r = base(ctx, p); if (p.do === 'release' && p.pspid) invest.construction(ctx, p.pspid); return r; };
export default {
  customizing, master, opening, history, reconcile, verify, derive, tables, jobs, jobTitles, jobClasses, roles, moreTcodes, tcodes,
  handlers: { ...structure.handlers, ...totals.handlers, ...buying.handlers, ...billing.handlers, ...results.handlers, ...invest.handlers, CJ20N: change(CJ20N), CJ02: change(CJ02) },
  indexes: ['EKKN MANDT PS_PSP_PNR', 'EKKN MANDT AUFPL', 'EBKN MANDT PS_PSP_PNR', 'EBKN MANDT AUFPL', 'AFVC MANDT PROJN', 'AUFK MANDT PSPEL', 'PRHI MANDT UP', 'PRPS MANDT PSPHI', 'PRPS MANDT POSID', 'PROJ MANDT PSPID', 'MLST AUFPL APLZL', 'FPLT MANDT MLSTN', 'FPLA MANDT VBELN', 'BPGE MANDT OBJNR', 'BPJA MANDT OBJNR', 'VBAP MANDT PS_PSP_PNR', 'BSEG MANDT PROJK'].map(x => x.split(' ')),
};
