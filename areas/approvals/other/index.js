// The other approvals: new vendors and changes of bank details, journal entries, leave requests. Hidden problems in problems.js, their answers in answers.js, listed in ../KINDS.md.
import * as answers from './answers.js';
import * as journal from './journal.js';
import * as leave from './leave.js';
import * as people from './people.js';
import * as problems from './problems.js';
import * as settings from './settings.js';
import * as vendors from './vendors.js';

export const { roles, tcodes, moreTcodes } = people, { derive, reconcile } = answers;
export const handlers = { ...vendors.handlers, ...leave.handlers }, indexes = [...leave.indexes, ['HRP1001', 'SOBID']];
export const tables = 'T055F VBWF01 VBWF02 VBWF03 VBWF04 VBWF05 VBWF06 VBWF07 VBWF08 VBWF09 VBWF10 T778O T554S_WEB HRWEB_RULE_GROUP HRWEB_RULE_GRP_T HRWEB_ABS_REQ PTREQ_TYPE PTREQ_ITEM_TYPES PTREQ_STATUS_TRA PTREQ_XFEREVENTS PTREQ_XFEREVNT_T PTREQ_HEADER PTREQ_ITEMS PTREQ_ACTOR PTREQ_ATTABSDATA PTREQ_NOTICE PTREQ_BATCH'.split(' ');
export function customizing(sys, c) { sys.other = {}; settings.customizing(sys, c); }
export function master(sys, c) { people.chiefs(sys, c); settings.later(sys); }
export function history(h) { problems.prepare(h); vendors.history(h); journal.history(h); leave.history(h); problems.history(h); }
