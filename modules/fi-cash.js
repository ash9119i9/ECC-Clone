// Cash management. The cash position shows what goes through the bank accounts and when (FDSB, by planning level SKB1-FDLEV). Items of customers and vendors carry their planning group and the day the money is expected (BSEG-FDGRP, FDTAG).
// What no document shows yet, such as wages or tax, is a planned memo record (FDES, transaction FF63).
// The forecast by group (FDSR) is not kept: that table is missing in the dictionary, the report reads the open items instead.
import { addDays, pad, r2 } from '../core/util.js';
import { hooks, PARTNER } from './fi-post.js';

const once = (db, k, f) => { let m = db.buffer.get('CASH'); if (!m) db.buffer.set('CASH', m = new Map()); if (!m.has(k)) m.set(k, f()); return m.get(k); };
const on = db => once(db, 'on', () => db.count('T036', {}) > 0), group = (db, P, bukrs, nr) => once(db, P.field + bukrs + nr, () => db.select(P.company, { [P.field]: nr, BUKRS: bukrs }, { fields: ['FDGRV'], limit: 1 })[0]?.FDGRV || ''), level = (db, bukrs, k) => once(db, bukrs + k, () => db.select('SKB1', { BUKRS: bukrs, SAKNR: k }, { fields: ['FDLEV'], limit: 1 })[0]?.FDLEV || '');
hooks.before.push((ctx, { bukrs }, lines, doc) => {
  const { db } = ctx; if (!on(db)) return;
  for (const l of lines) {
    const P = PARTNER[l.koart], g = P ? group(db, P, bukrs, l[P.given]) : '', lev = P ? g && (l.umskz ? 'FF' : db.one('T035', { GRUPP: g })?.EBENE) : l.koart === 'S' && level(db, bukrs, l.hkont); if (!lev) continue;
    const from = l.zfbdt || doc.bldat; l.FDLEV = lev; l.FDTAG = P && !l.rebzg ? addDays(from, +l.zbd3t || +l.zbd2t || +l.zbd1t || 0) : doc.budat; l.FDWBT = r2((l.shkzg === 'S' ? 1 : -1) * l.wrbtr); if (P) l.FDGRP = g;
  }
});
hooks.after.push((ctx, { BUKRS }, doc, lines) => {
  const { db } = ctx; if (!on(db)) return;
  for (const l of lines) if (l.FDLEV && !PARTNER[l.koart]) {
    const k = { SEGMT: '', BUKRS, BNKKO: l.hkont, EBENE: l.FDLEV, DISPW: doc.waers, DATUM: l.FDTAG }, s = l.shkzg === 'S' ? 1 : -1, old = db.one('FDSB', k), v = { WRSHB: r2((old?.WRSHB || 0) + s * l.wrbtr), DMSHB: r2((old?.DMSHB || 0) + s * l.dmbtr) }; if (old) db.update('FDSB', k, v); else db.insert('FDSB', { ...k, ...v });
  }
});
/* FF63 { bukrs, hkont, grupp, datum, wrbtr (minus: money goes out), text }: a planned amount that no document shows yet */
export function memo(ctx, p) {
  const { db } = ctx; for (const f of ['bukrs', 'datum', 'wrbtr']) if (!p[f]) ctx.error('00', '055', 'Fill in all required entry fields'); if (p.datum < ctx.date) ctx.error('FP', '050', 'Planning date is in the past');
  const t = db.one('T001', { BUKRS: p.bukrs }), id = ctx.number('FD_IDENR', '01'); if (p.grupp && !db.one('T035', { GRUPP: p.grupp })) ctx.error('F2', '402', `Planning group ${p.grupp} is not defined`);
  db.insert('FDES', { BUKRS: p.bukrs, BNKKO: p.hkont || '', GRUPP: p.grupp || '', EBENE: p.level || 'PL', DISPW: t.WAERS, DATUM: p.datum, IDENR: id, DMSHB: r2(p.wrbtr), WRSHB: r2(p.wrbtr), KURST: 'M', DSART: p.level || 'PL', USRID: ctx.user, HZDAT: ctx.date, AVDAT: p.expires ?? p.datum, SGTXT: (p.text || '').slice(0, 50), MERKM: '' }); return { idenr: id };
}
// The totals of the cash position are the sum of the bank lines.
export function check(db, add) {
  const want = new Map(), have = new Map(), sql = (t, k, v, w) => `SELECT ${k} k,ROUND(SUM(${v}),2) v FROM ${t} WHERE ${w} GROUP BY 1`;
  for (const r of db.query(sql(`"BSEG" b`, `b."BUKRS"||'/'||b."HKONT"||'/'||b."FDLEV"||'/'||b."FDTAG"`, `CASE WHEN b."SHKZG"='S' THEN b."DMBTR" ELSE -b."DMBTR" END`, `b."FDLEV"<>'' AND b."KOART"='S'`))) want.set(r.k, r.v);
  for (const r of db.query(sql(`"FDSB"`, `"BUKRS"||'/'||"BNKKO"||'/'||"EBENE"||'/'||"DATUM"`, `"DMSHB"`, '1=1'))) have.set(r.k, r.v);
  for (const k of new Set([...want.keys(), ...have.keys()])) if (Math.abs((want.get(k) || 0) - (have.get(k) || 0)) > 0.005) add('CASH_POSITION', k, want.get(k) || 0, have.get(k) || 0);
}
export const handlers = { FF63: memo };
