// Documents inside controlling: cost moves from one object to another. No accounting document. Every such posting goes through coPost().
import { r2, r3, pad } from '../core/util.js';
import { costTotals } from '../modules/fi-post.js';
// Profitability analysis (areas/controlling/copa.js) hangs in here: after a document it takes settlements and assessments over. Called with (ctx, doc), doc as given to coPost() plus kokrs, belnr, gjahr, monat, awkey.
export const hooks = { after: [] };
export const orderObject = aufnr => 'OR' + pad(aufnr, 12), costCentreObject = (kostl, kokrs = '1000') => 'KS' + kokrs + pad(kostl, 10), activityObject = (kostl, lstar, kokrs = '1000') => 'KL' + kokrs + pad(kostl, 10) + lstar;

/* coPost(ctx, { bukrs, budat, vrgng, text, awtyp, awkey, lines }) -> { belnr }
   vrgng: business transaction, e.g. RKL activity allocation, RKIU assessment, RKIV distribution, KOAO settlement, RKU1 repost.
   line: { from, to, kstar, value, qty, unit }. from is relieved and to is charged with value in the controlling area currency, under cost element kstar.
   from or to may be left out when the other side is outside controlling (settlement to an asset or to stock).
   to can be a profitability segment, 'EO' + operating concern + PAOBJNR: assignment() in areas/controlling/copa.js gives the number. It gets no line of its own here, but one in profitability analysis. field: value field (needed for a cost centre; an order or project uses its transfer structure without it). A revenue field turns the sign, so revenue is positive there. Two COEP lines per pair. Totals are in COSS, for reposted primary costs (RKU...) in COSP, where they lower and raise the original cost. */
export function coPost(ctx, p) {
  if (p.lines.length > 499) { let first; for (let i = 0; i < p.lines.length; i += 499) { const x = coPost(ctx, { ...p, lines: p.lines.slice(i, i + 499) }); first ??= x; } return first; } // a document has at most 999 lines, so a long assessment makes several
  const { bukrs, budat, vrgng, text = '', awtyp = 'COBK', awkey = '', lines } = p;
  const { db } = ctx, kokrs = db.one('TKA02', { BUKRS: bukrs }).KOKRS, waers = db.one('TKA01', { KOKRS: kokrs }).WAERS, { gjahr, monat } = ctx.fiscal(bukrs, budat), period = pad(monat, 3), belnr = ctx.number('RK_BELEG', '01', { sub: kokrs });
  const rows = []; for (const l of lines) { const v = r2(l.value); if (!v && !l.qty) continue; if (l.from) rows.push({ ...l, obj: l.from, other: l.to || '', sg: -1, v }); if (l.to && !l.to.startsWith('EO')) rows.push({ ...l, obj: l.to, other: l.from || '', sg: 1, v }); }
  if (!rows.length) ctx.error('00', '398', 'Nothing to post in controlling');
  db.insert('COBK', { KOKRS: kokrs, BELNR: belnr, GJAHR: gjahr, VERSN: '000', VRGNG: vrgng, PERAB: period, PERBI: period, BLDAT: budat, BUDAT: budat, CPUDT: ctx.date, CPUTM: ctx.time, USNAM: ctx.user, BLTXT: text.slice(0, 50), ORGVG: vrgng, SUMBZ: rows.length, WSDAT: budat, KURST: 'M', KWAER: waers, REFBT: 'K', REFBN: awkey.slice(0, 10) || belnr, AWTYP: awtyp, AWORG: awkey.slice(10) });
  const primary = vrgng.startsWith('RKU'); rows.forEach((l, i) => {
    const v = r2(l.sg * l.v), q = r3(l.sg * (l.qty || 0)), beknz = l.sg < 0 && vrgng === 'KOAO' ? 'A' : v < 0 || (!v && l.sg < 0) ? 'H' : 'S'; // A: the sender's side of a settlement
    db.insert('COEP', { KOKRS: kokrs, BELNR: belnr, BUZEI: i + 1, PERIO: period, GJAHR: gjahr, WTGBTR: v, WOGBTR: v, WKGBTR: v, MEGBTR: q, MBGBTR: q, MEINH: l.unit || '', MEINB: l.unit || '', LEDNR: '00', OBJNR: l.obj, PAROB: l.other, WRTTP: '04', VERSN: '000', KSTAR: l.kstar, VRGNG: vrgng, BEKNZ: beknz, TWAER: waers, OWAER: waers, SGTXT: (l.text || text).slice(0, 50), BUKRS: bukrs, ...(l.to?.startsWith('EO') && { PAOBJNR: l.to.slice(6) }) });
    costTotals(ctx, primary ? 'COSP' : 'COSS', { OBJNR: l.obj, GJAHR: gjahr, WRTTP: '04', KSTAR: l.kstar, VRGNG: vrgng, ...(!primary && { PAROB: l.other }), BEKNZ: beknz, TWAER: waers }, period, { WTG: v, WOG: v, WKG: v, ...(q && { MEG: q }) });
  });
  for (const f of hooks.after) f(ctx, { bukrs, budat, vrgng, awtyp, awkey, lines, kokrs, belnr, gjahr, monat });
  return { belnr };
}
// What is on an object now: actual costs from outside and inside, plus is charged.
export const balance = (db, objnr) => r2(db.query('SELECT COALESCE(SUM("WKGBTR"),0) v FROM "COEP" WHERE "OBJNR"=? AND "WRTTP"=\'04\'', objnr)[0].v);

// Status of orders, operations, inspection lots and notifications (JSTO, JEST), with every change in JCDS. SAP's fixed codes: I0001 created, I0002 released, I0009 confirmed, I0010 partly confirmed, I0012 delivered, I0045 technically completed, I0046 closed, I0076 deletion flag.
const OBTYP = { OV: 'OVG', QL: 'QL1', QM: 'QMI' };
export function status(ctx, objnr, on = [], off = [], stsma = '') {
  const { db } = ctx; if (!db.count('JSTO', { OBJNR: objnr })) db.insert('JSTO', { OBJNR: objnr, OBTYP: OBTYP[objnr.slice(0, 2)] || 'ORK', STSMA: stsma, CHGKZ: 'X' });
  const change = (k, nr, inact) => db.insert('JCDS', { ...k, CHGNR: nr, USNAM: ctx.user, UDATE: ctx.date, UTIME: ctx.time, TCODE: ctx.tcode?.length > 4 ? '' : ctx.tcode, CDTCODE: ctx.tcode, INACT: inact, CHIND: nr === '001' ? 'I' : 'U' });
  for (const [list, inact] of [[off, 'X'], [on, '']]) for (const s of list) {
    const k = { OBJNR: objnr, STAT: s }, r = db.one('JEST', k); if (!r) { if (!inact) { db.insert('JEST', { ...k, INACT: '', CHGNR: '001' }); change(k, '001', ''); } }
    else if (r.INACT !== inact) { const nr = pad(+r.CHGNR + 1, 3); db.update('JEST', k, { INACT: inact, CHGNR: nr }); change(k, nr, inact); }
  }
}
export const isStatus = (db, objnr, stat) => db.count('JEST', { OBJNR: objnr, STAT: stat, INACT: '' }) > 0;
