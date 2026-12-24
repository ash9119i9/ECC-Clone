// The order of a project: billing plan by milestones, down payment request, down payment, retention money.
import { pad, r2 } from '../../core/util.js';
import { settleNoted, specialDoc } from '../../modules/fi-post.js';
import finance from '../finance/post.js';
import sales from '../sales/index.js';
import { ITEM, ORDER } from './settings.js';
import { change, element } from './structure.js';

/* VA01 { ..., project: { projk, plan: [{ pct, date, mlst, down }] } }. Each line of the plan waits with a billing block until its milestone is reached. The down payment does not count in the total. */
function VA01(ctx, p) {
  const r = sales.handlers.VA01(ctx, p); if (!p.project) return r; const { db } = ctx, w = element(ctx, p.project.projk), v = { VBELN: r.vbeln }, k = db.one('VBAK', v), nr = ctx.number('FPLA', '01'), zterm = db.one('VBKD', { ...v, POSNR: '000000' }).ZTERM, plan = p.project.plan, last = plan.map(x => x.date).sort().at(-1);
  if (k.AUART !== ORDER) ctx.error('V1', '320', `No item category available (Table T184 ${k.AUART} ${ITEM} )`); if (!w.FAKKZ) ctx.error('CJ', '052', `WBS element ${w.POSID} is not a billing element`); if (r2(plan.filter(x => !x.down).reduce((s, x) => s + x.pct, 0)) !== 100) ctx.error('00', '398', 'The billing plan does not add up to 100 %');
  db.insert('FPLA', { FPLNR: nr, FPTYP: '0', FPART: '01', BEDAT: ctx.date, ENDAT: last, VBELN: r.vbeln, BASISWRT: k.NETWR }); let left = k.NETWR; const bills = plan.filter(x => !x.down);
  plan.forEach((x, i) => { const end = x === bills.at(-1), value = x.down ? r2(k.NETWR * x.pct / 100) : end ? r2(left) : r2(k.NETWR * x.pct / 100); if (!x.down) left = r2(left - value);
    db.insert('FPLT', { FPLNR: nr, FPLTR: i + 1, FPTTP: x.down ? 'V2' : 'V1', FKDAT: x.date, FPFIX: '0', FAREG: x.down ? '4' : '1', FPROZ: x.pct, WAERS: k.WAERK, KURFP: 1, FAKWR: value, FAKSP: '02', FKARV: x.down ? 'FAZ' : 'F2', FKSAF: 'A', MLSTN: x.mlst, MLBEZ: x.mlst ? pad((i + 1) * 10, 5) : '', ZTERM: zterm, AFDAT: x.date, NFDAT: x.date, TEMAN: 'X' }); });
  db.update('VBKD', { ...v, POSNR: '000000' }, { FPLNR: nr }); db.update('VBAP', v, { PS_PSP_PNR: w.PSPNR, PRCTR: w.PRCTR }); db.update('VBAK', v, { PS_PSP_PNR: w.PSPNR }); change(ctx, { pspid: db.one('PROJ', { PSPNR: w.PSPHI }).PSPID, estat: 'E0002' });
  db.update('VBUP', v, { FKSAA: 'B', GBSTA: 'B' }); db.update('VBUK', v, { FKSAK: 'B', GBSTK: 'B' }); return { ...r, fplnr: nr }; // invoiced from the plan only, never by the list of open orders
}
/* F-37 { bukrs, kunnr, budat, due, wrbtr, vbeln, projk, text }: the request is a noted item of the customer. It closes the line of the down payment in the billing plan. */
function F37(ctx, p) {
  const { db } = ctx; if (!(p.wrbtr > 0)) ctx.error('F5', '696', 'Enter an amount'); if (!db.count('KNB1', { KUNNR: p.kunnr, BUKRS: p.bukrs })) ctx.error('F5', '102', `Customer ${p.kunnr} is not defined in company code ${p.bukrs}`);
  const d = specialDoc(ctx, 'S', { bukrs: p.bukrs, blart: 'DZ', bldat: p.budat, budat: p.budat, xblnr: p.vbeln, bktxt: p.text, lines: [{ koart: 'D', bschl: '09', shkzg: 'S', kunnr: p.kunnr, umskz: 'F', zumsk: 'A', wrbtr: p.wrbtr, zfbdt: p.due || p.budat, zuonr: p.vbeln, sgtxt: p.text }] });
  if (p.vbeln) { const f = db.select('FPLA', { VBELN: p.vbeln })[0]; if (f) db.update('FPLT', { FPLNR: f.FPLNR, FAREG: '4' }, { FKSAF: 'C', FAKSP: '', FKDAT: ctx.date }); } return d;
}
// F-29 { ..., request: { belnr, gjahr } }: the payment that was asked for. The request is no longer open then.
function F29(ctx, p) { const d = finance['F-29'](ctx, p); if (p.request) settleNoted(ctx, 'BSID', { bukrs: p.bukrs, buzei: '001', ...p.request }, { augbl: d.belnr, augdt: p.budat }); return d; }
export const handlers = { VA01, 'F-37': F37, 'F-29': F29 };
