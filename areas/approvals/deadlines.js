// Deadlines of work items (SWWWIDEADL). The job RSWWDHEX looks every hour and a half: past the requested end the agent gets a reminder, past the latest end the superior of the agent gets the item as well.
import { addDays, pad } from '../../core/util.js';
import { addAgent, headOf, mail, openItems, state, superior, who } from './engine.js';
const EVERY = 90, LOOK = "SELECT WI_ID i, WI_DED d, WI_DET t, WI_LED l, WI_LET m, WI_LEESC e, WI_DH_STAT s FROM SWWWIDEADL WHERE CLIENT=? AND WI_DH_STAT<>'8998' AND ((WI_DED>'00000000' AND WI_DED||WI_DET<=?) OR (WI_LED>'00000000' AND WI_LED||WI_LET<=?)) ORDER BY WI_ID";
const day = d => `${d.slice(6)}.${d.slice(4, 6)}.${d.slice(0, 4)}`;
// The deadline status, SWWWIHEAD-WI_DH_STAT and SWWWIDEADL-WI_DH_STAT: 8997 requested end passed, 8998 latest end passed (from memory).
function RSWWDHEX(ctx) {
  const { db } = ctx, now = ctx.date + ctx.time; let reminded = 0, raised = 0;
  for (const x of db.query(LOOK, db.mandt, now, now)) {
    const w = headOf(db, x.i), k = { WI_ID: x.i }; if (!['READY', 'SELECTED', 'STARTED'].includes(w.WI_STAT)) { db.delete('SWWWIDEADL', k); continue; }
    const { agents } = who(db, x.i, ctx.date), last = x.l > '00000000' && x.l + x.m <= now, note = (METHOD, p = {}) => { const n = db.count('SWWLOGHIST', k); db.insert('SWWLOGHIST', { ...k, METHOD, METH_EDATE: ctx.date, METH_ETIME: ctx.time, LOG_COUNT: n + 1, METH_USER: ctx.user, TIMESTAMP: +now, ...p }); };
    if (last) {
      note('SWW_WI_DEADLINE_CALLBACK', { PARA_NAM_1: 'DEADLINE_TYPE', PARA_VAL_1: 'LATEST_END' }); const boss = agents.map(a => superior(db, a, ctx.date)?.user).find(Boolean); if (boss && addAgent(ctx, x.i, boss)) { raised++; state(ctx.sys).raised?.(x.i, { date: ctx.date, time: ctx.time }); mail(ctx, { from: ctx.user, to: [boss], subject: `Escalation: ${w.WI_TEXT}`, text: `Work item ${+x.i} has been waiting for ${agents.join(', ')} since ${day(w.WI_CD)}. The latest end was ${day(x.l)}.\n${w.WI_TEXT}\nYou can decide in your inbox now.` }); }
      db.update('SWWWIDEADL', k, { WI_DH_STAT: '8998', WI_LEESC: ctx.date }); db.update('SWWWIHEAD', k, { WI_DH_STAT: '8998' });
    } else if (x.s !== '8997') { note('SWW_WI_DEADLINE_CALLBACK', { PARA_NAM_1: 'DEADLINE_TYPE', PARA_VAL_1: 'REQUESTED_END' }); if (agents.length) { reminded++; mail(ctx, { from: ctx.user, to: agents, subject: `Reminder: ${w.WI_TEXT}`, text: `Work item ${+x.i} has been in your inbox since ${day(w.WI_CD)}. It should have been done by ${day(x.d)}.\n${w.WI_TEXT}${x.l > '00000000' ? `\nAfter ${day(x.l)} your superior gets it as well.` : ''}` }); } db.update('SWWWIDEADL', k, { WI_DH_STAT: '8997' }); db.update('SWWWIHEAD', k, { WI_DH_STAT: '8997' }); }
  }
  return { reminded, raised };
}
export const handlers = { RSWWDHEX };
// A report in a job has no transaction code that could be checked.
const job = (sys, report, e) => { const was = sys.checkAuth; sys.checkAuth = false; try { const r = sys.run(report, { user: 'WF-BATCH', date: e.date, time: e.time }); if (!r.ok) throw new Error(`${report}: ${r.message}`); } finally { sys.checkAuth = was; } };
// The job really runs when a deadline is due. The other runs find nothing, they only count as use of the report.
export function history(h) {
  const { sys, q, last } = h, A = state(sys), planned = new Set(), next = (d, t) => { const m = +t.slice(0, 2) * 60 + +t.slice(2, 4) + 1, at = Math.ceil(m / EVERY) * EVERY + 7; return at >= 1440 ? [addDays(d, 1), '000700'] : [d, pad(Math.floor(at / 60), 2) + pad(at % 60, 2) + '00']; };
  A.watch = x => { for (const n of [x.remind, x.late]) if (n) { const [d, t] = next(addDays(x.date, n), x.time); if (d > last || planned.has(d + t)) continue; planned.add(d + t); q.push(d, t, e => { planned.delete(d + t); A.jobs = (A.jobs ?? 0) + 1; job(sys, 'RSWWDHEX', e); }); } };
}
