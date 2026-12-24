// What every running ECC holds and nobody types in: the ABAP dictionary, delivered settings, what the system writes about itself, and the totals and histories that postings write beside their documents.
// Runs last: nearly everything here follows from finished tables. sorting.json says of every table that was empty whether it belongs here.
import { tables } from '../../core/dictionary.js';
import { isView } from '../../core/views.js';
import { dictionary, indexes, labels, technical, width } from './dictionary.js';
import { FILLED, verify } from './verify.js';
import { known, settings } from './settings.js';
import { stock, buying, selling, making, books, inventory } from './postings.js';
import { added, activities } from './added.js';
import { repository, transports, operation, users, lastTransport, sizes } from './basis.js';
export function counts(db) { const rows = new Map(); for (const t of Object.values(tables)) if (!isView(t.name) && t.category !== 'INTTAB') rows.set(t.name, db.query(`SELECT COUNT(*) n FROM "${t.name}"`)[0].n); return rows; }
export const STEPS = [known, settings, repository, transports, operation, users, stock, buying, selling, making, books, added, activities, dictionary, indexes, function fieldLabels(sys) { labels(sys.db); }, function technicalSettings(sys) { technical(sys, counts(sys.db)); }];
export const LATE = [function addedLast(sys) { added(sys); }, inventory, lastTransport, function tableSizes(sys, c) { return sizes(sys, c, counts(sys.db), t => width(tables[t])); }];
// What the read-only user of the tool may read: the dictionary, the calendars and everything above, but not the profiles of the system, the authorizations in packed form, pay scales with amounts, and spool data
const KEEP_OUT = new Set('TPFET TPFHT TPFID TPFYPROPTY USR04 USR06 USR12 USR13 USRBF2 T510U T510W T510F T510G T569U TST01 ADRCOMC ADRVP CCCFLOW SDBAH'.split(' '));
const readable = ['DD01L DD01T DD03M DD04L DD05S DD06L DD09L DD12L DD17S DDFTX DD25L DD26S DD27S TDEVCT DF14L DF14T DF14VD TPARA TFACD TFACT TFACS THOC THOCD THOCI THOCS THOCT THOL THOLT'.split(' '), [...FILLED].filter(t => !KEEP_OUT.has(t))].flat();
const run = (l, sys, c) => { for (const s of l) { const t = performance.now(); s(sys, c); s.ms = Math.round(performance.now() - t); } };
export default { after: (sys, c) => run(STEPS, sys, c), derive: (sys, c) => run(LATE, sys, c), verify, tables: [...new Set(readable)] };
