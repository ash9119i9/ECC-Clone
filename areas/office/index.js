// Everyday office work: master data created while the company runs, prices, invoices parked and posted, documents cancelled, stuck goods movements cleared.
import partner from './partner.js';
import material from './material.js';
import prices from './prices.js';
import engineering from './engineering.js';
import stock from './stock.js';
import buying from './buying.js';
import billing from './billing.js';
import ledger from './ledger.js';
import selling from './selling.js';
import works from './works.js';
import store from './store.js';
import quality from './quality.js';
import costs from './costs.js';
import * as people from './people.js';
import { customizing } from './customizing.js';
import { history } from './history.js';
import { derive, reconcile, verify } from './answers.js';
const { jobs, jobTitles, jobClasses, roles, moreTcodes, tcodes } = people;
export default {
  customizing, history, reconcile, verify, derive, jobs, jobTitles, jobClasses, roles, moreTcodes, tcodes,
  handlers: { ...partner, ...material, ...prices, ...engineering, ...stock, ...buying, ...billing, ...ledger, ...selling, ...works, ...store, ...quality, ...costs },
  tables: ['AFFW', 'VBSEGK', 'VBSEGS', 'VBKPF', 'TQ80', 'TQ80_T'], indexes: [['AFFW', 'MANDT', 'AUFNR']],
};
