// Plant maintenance, human resources and payroll.
import { settings, jobs, jobTitles, jobClasses, roles, moreTcodes, tcodes } from './settings.js';
import * as plant from './plant.js';
import * as people from './people.js';
import * as payroll from './payroll.js';
import * as plantWork from './plant-history.js';
import * as peopleWork from './people-history.js';
import * as hours from './hours.js';
import { definitions } from '../../core/views.js';
import { reconcile, verify, derive, tables } from './books.js';

export default {
  customizing: settings, jobs, jobTitles, jobClasses, roles, moreTcodes, tcodes, reconcile, verify, tables, derive(sys, c) { derive(sys, c); hours.derive(sys); },
  handlers: { ...plant.handlers, ...people.handlers, ...payroll.handlers },
  indexes: ['MHIS ABRUD HORDA', 'MSEG AUFNR', 'CATSDB WORKDATE', 'PA2001 PERNR BEGDA', 'PEVST NAME', 'HRPY_RGDIR INPER', 'BKPF BLART'].map(x => { const [t, ...f] = x.split(' '); return [t, 'MANDT', ...f]; }),
  master(sys, c) { sys.master.maintenance = plant.master(sys, c); sys.master.hr = people.master(sys, c); },
  landscape(sys) { for (const [t, row] of definitions()) sys.db.insert(t, row); },
  opening(sys, c) { plant.linkAssets(sys, c); plantWork.opening(sys, c); peopleWork.opening(sys, c); },
  history(h) { plantWork.plantHistory(h); hours.history(h); peopleWork.peopleHistory(h); },
};
