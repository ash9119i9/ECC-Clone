// Maintenance: a confirmation taken back, notifications of any type, many notifications completed at once.
import { pad, r2, r3 } from '../../core/util.js';
import { activityObject, coPost, isStatus, status } from '../co.js';
import { LABOUR } from '../maintenance/settings.js';
import { handlers as plant, IW22, setStatus } from '../maintenance/plant.js';
import { need } from './kit.js';

// IW45: { rueck, rmzhl, budat } takes the hours of a maintenance confirmation back at the price they were charged with. A second row of AFRU points to the first (STZHL).
function IW45(ctx, p) {
  need(ctx, p, 'rueck', 'rmzhl'); const { db } = ctx, key = { RUECK: p.rueck, RMZHL: p.rmzhl }, r = db.one('AFRU', key), a = r && db.one('AUFK', { AUFNR: r.AUFNR }), budat = p.budat || ctx.date;
  if (a?.AUTYP !== '30') ctx.error('RU', '122', `Confirmation ${p.rueck} counter ${p.rmzhl} does not exist (check entry)`); if (r.STOKZ || +r.STZHL) ctx.error('RU', '062', `Confirmation ${p.rueck} counter ${p.rmzhl} is already cancelled`); if (+r.CATSBELNR) ctx.error('RU', '123', `You cannot cancel confirmation ${p.rueck} counter ${p.rmzhl}`); if (isStatus(db, a.OBJNR, 'I0046')) ctx.error('RU', '494', `Order ${r.AUFNR} closed`);
  const w = { AUFPL: r.AUFPL, APLZL: r.APLZL }, v = db.one('AFVC', w), rmzhl = pad(+v.RMZHL + 1, 8), kstar = LABOUR.kstar, line = db.query('SELECT SUM("WKGBTR") v FROM "COEP" WHERE "KOKRS"=? AND "BELNR"=? AND "OBJNR"=?', '1000', r.BELNR_IST, a.OBJNR)[0].v;
  const co = coPost(ctx, { bukrs: a.BUKRS, budat, vrgng: 'RKL', text: 'Cancellation ' + r.AUFNR, awtyp: 'AFRU', awkey: p.rueck + rmzhl, lines: [{ from: a.OBJNR, to: activityObject(r.SKOSTL, LABOUR.lstar), kstar, value: r2(line), qty: r.ISMNW, unit: 'STD' }] });
  db.update('AFRU', key, { STOKZ: 'X' }); db.insert('AFRU', { ...r, RMZHL: rmzhl, ERSDA: ctx.date, ERNAM: ctx.user, ERZET: ctx.time, BUDAT: budat, STOKZ: 'X', STZHL: r.RMZHL, BELNR_IST: co.belnr });
  db.update('AFVC', w, { RMZHL: rmzhl }); db.update('AFVV', w, { ISMNW: r3(db.one('AFVV', w).ISMNW - r.ISMNW) }); const left = db.select('AFRU', { RUECK: p.rueck, STOKZ: '' }, { fields: ['AUERU'] }), full = left.some(x => x.AUERU === 'X');
  status(ctx, v.OBJNR, full ? ['I0009'] : left.length ? ['I0010'] : [], full ? [] : left.length ? ['I0009'] : ['I0009', 'I0010']); if (!full) { const any = db.query('SELECT COUNT(*) n FROM "AFRU" WHERE "MANDT"=? AND "AUFNR"=? AND "STOKZ"=\'\'', db.mandt, r.AUFNR)[0].n; setStatus(ctx, a.OBJNR, 'ORI', any ? ['I0010'] : [], any ? ['I0009'] : ['I0009', 'I0010']); }
  return { rueck: p.rueck, rmzhl, belnr: co.belnr };
}
// IW28: the list of notifications, all marked ones completed together. { notifications: [numbers] }. One that cannot be completed does not stop the others.
function IW28(ctx, p) {
  need(ctx, p, 'notifications'); const { db } = ctx, done = [], failed = [];
  for (const qmnum of p.notifications) { const o = 'QM' + qmnum; if (!db.count('QMEL', { QMNUM: qmnum })) ctx.error('IM', '502', `Notification ${qmnum} does not exist`); if (isStatus(db, o, 'I0072')) failed.push({ qmnum, message: `IM268: Notification ${qmnum} can not be completed` }); else { IW22(ctx, { qmnum }); done.push(qmnum); } }
  if (!done.length) ctx.error('IM', '261', 'PM notification already completed'); return { done, failed };
}
// IW21: any type of maintenance notification { qmart, equnr, qmtxt, priok, breakdown, ... }
const IW21 = (ctx, p) => { need(ctx, p, 'qmart', 'equnr'); if (ctx.db.one('TQ80', { QMART: p.qmart })?.QMTYP !== '01') ctx.error('IM', '421', `Notification type ${p.qmart} not defined`); return plant.IW24(ctx, p); };
export default { IW45, IW28, IW21 };
