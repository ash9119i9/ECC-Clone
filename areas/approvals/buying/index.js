// Approvals in purchasing: orders, contracts, scheduling agreements, requisitions and blocked bills.
import { customizing, definitions, landscape, master, roles } from './settings.js';
import { begin } from './flows.js';
import { history } from './history.js';
import { after } from './after.js';
import { derive, reconcile, verify } from './answers.js';
import { state } from '../engine.js';
export default {
  roles, customizing(sys, c) { state(sys).prepare = () => definitions(sys); customizing(sys, c); }, master, landscape, history(h) { begin(h); history(h); }, after, derive, reconcile, verify,
  moreTcodes: { Z_MM_REQUESTER: 'ME52N' }, indexes: [['EKBE', 'EBELN'], ['T16FS', 'FRGGR']], tables: 'T16FW HRUS_D2 T16FC T16FD T16FS T16FT T16FV T16FK T16FG T16FH AUSP KSSK KLAH CABN KSML ADMI_RUN ADMI_FILES'.split(' '),
};
