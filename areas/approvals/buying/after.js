// After the two years: completed work items of long ago go to the archive (object WORKITEM), and the jobs of the workflow engine are counted.
import { addDays, pad } from '../../../core/util.js';
import { put } from '../../kit.js';
const BY_ITEM = ['SWWLOGHIST', 'SWW_CONTOB', 'SWW_CONT', 'SWW_WI2OBJ', 'SWWORGTASK', 'SWWUSERWI', 'SWWWIDEADL', 'SWWWIRET'];
export function after(sys, c) {
  const { db } = sys, r = sys.rng.fork('approvals/archive'), q = (s, ...a) => db.query(s, ...a), end = [q('SELECT MAX(AEDAT) d FROM EKKO')[0].d ?? c.end, c.end].sort()[0], cut = sys.approvals.cut = addDays(end, -r.int(400, 540));
  db.sql.exec(`CREATE TEMP TABLE wi_old AS SELECT i.WI_ID FROM SWWWIHEAD i WHERE i.TOP_WI_ID IN (SELECT WI_ID FROM SWWWIHEAD WHERE WI_TYPE='F' AND WI_STAT IN ('COMPLETED','CANCELLED') AND WI_AED<'${cut}'); CREATE INDEX temp.wi_old_i ON wi_old(WI_ID)`);
  const archived = q("SELECT COUNT(*) n FROM wi_old w JOIN SWWWIHEAD i ON i.WI_ID=w.WI_ID WHERE i.WI_TYPE='F'")[0].n; if (archived) { for (const t of BY_ITEM) db.sql.exec(`DELETE FROM ${t} WHERE WI_ID IN (SELECT WI_ID FROM wi_old)`); for (const t of ['SWP_HEADER', 'SWPSTEPLOG']) db.sql.exec(`DELETE FROM ${t} WHERE WF_ID IN (SELECT WI_ID FROM wi_old)`); db.sql.exec('DELETE FROM SWWWIHEAD WHERE WI_ID IN (SELECT WI_ID FROM wi_old)');
    let doc = +(q('SELECT MAX(DOCUMENT) d FROM ADMI_RUN')[0].d ?? 0); for (let d = addDays(c.start, 200), k = 0; k < 2; k++, d = addDays(d, 365)) { const day = d > end ? addDays(end, -20) : d, DOCUMENT = pad(++doc, 6); if (k && day <= addDays(c.start, 200)) break;
      put(sys, 'ADMI_RUN', { DOCUMENT, OBJECT: 'WORKITEM', CREAT_DATE: day, CREAT_TIME: '220415', USER_NAME: sys.users.batch, COMMENTS: k ? `completed until ${cut}` : 'completed until go-live year plus ten', CLIENT: '800', SYSID: 'PRD', STATUS: '0', DELETE_FLG: '', ORIGINAL_CLIENT: '800' }); put(sys, 'ADMI_FILES', { DOCUMENT, ARCHIV_KEY: `${DOCUMENT}-001WORKITEM`, CREAT_DATE: day, CREAT_TIME: '220415', OBJ_COUNT: k ? archived : r.int(4000, 9000), FILE_SIZE: (k ? archived : 6000) * 5200, FILENAME: `WORKITEM_${day}_${DOCUMENT}_0.ARCHIVE` }); } }
  db.sql.exec('DROP TABLE temp.wi_old'); sys.approvals.archived = archived;
  for (let d = c.start; d <= end; d = addDays(d, 1)) if (d.endsWith('01')) for (const [p, k] of [['RSWWDHEX', 480], ['RSWWCLEAR', 30], ['RSWWERRE', 700]]) if (db.count('TBTCP', { PROGNAME: p }) || p !== 'RSWWERRE') sys.use('R', p, 'WF-BATCH', d, k);
}
