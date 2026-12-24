// The new general ledger (FAGL_ACTIVEC-ACTIVE). Every accounting document also gets a general ledger view: one line per ledger, account, profit centre and segment (FAGLFLEXA) and totals (FAGLFLEXT).
// Document splitting: tax, receivables, payables, bank and cash discount take the profit centres of the lines they belong to, a payment those of the invoices it pays (FAGL_SPLINFO). What is left over per profit centre goes through a clearing account, so every profit centre balances.
// modules/fi-post.js calls the functions in `hooks`. The classic ledger (GLT0) is filled next to it as long as FAGL_ACTIVEC-WRITE_GLT0 is set.
import { r2, pad, sum, fiscal as byVariant } from '../core/util.js';
import { hooks, MONTHS, PARTNER, retainedAccount, periodOpen, totalSide } from './fi-post.js';

const q = n => `"${n}"`, VT = ['VT', ...MONTHS], signed = l => l.shkzg === 'S' ? 1 : -1;
// Kept with the table buffer, so a rollback empties it as well.
const memory = db => { let m = db.buffer.get('FAGL'); if (!m) db.buffer.set('FAGL', m = new Map()); return m; }, once = (db, k, f) => { const m = memory(db); if (!m.has(k)) m.set(k, f()); return m.get(k); };
export const active = db => once(db, 'on', () => { const a = db.one('FAGL_ACTIVEC'); return a?.ACTIVE === 'X' ? a : null; });
// Ledgers of a company code. The leading ledger has the fiscal year of the company code, the others their own.
export const ledgers = (db, bukrs) => once(db, 'led' + bukrs, () => db.select('T882G', { RBUKRS: bukrs }, { order: 'RLDNR' }).map(g => ({ rldnr: g.RLDNR, periv: g.PERIV, leading: db.one('T881', { RLDNR: g.RLDNR }).XLEADING === 'X', scen: new Set(db.select('FAGL_LEDGER_SCEN', { RLDNR: g.RLDNR }).map(s => s.SCENARIO)) })));
const t001 = (db, bukrs) => once(db, 'co' + bukrs, () => db.one('T001', { BUKRS: bukrs })), area = (db, bukrs) => once(db, 'area' + bukrs, () => db.one('TKA02', { BUKRS: bukrs })?.KOKRS || '');
const dummy = (db, kokrs) => once(db, 'dummy' + kokrs, () => db.one('TKA01', { KOKRS: kokrs })?.DPRCT || '');
// The constant of document splitting: the central profit centre of the company code
export const central = (db, bukrs) => once(db, 'pc' + bukrs, () => { const k = area(db, bukrs); return db.select('CEPC', { KOKRS: k, PRCTR: 'PC' + bukrs }, { limit: 1 })[0]?.PRCTR || dummy(db, k); });
export const segmentOf = (db, bukrs, prctr) => prctr ? once(db, 'seg' + area(db, bukrs) + prctr, () => db.select('CEPC', { KOKRS: area(db, bukrs), PRCTR: prctr }, { limit: 1, order: 'DATBI DESC' })[0]?.SEGMENT || '') : '';
const splitting = (db, bukrs) => once(db, 'split' + bukrs, () => !!active(db)?.SPLITMETHD && !db.count('FAGL_SPLIT_ACTC', { BUKRS: bukrs, B_INACTIVE: 'X' }));
// Which part of a business transaction a document type stands for. 0000 has no rule: such documents are not split.
const process = (db, blart) => once(db, 'type' + blart, () => db.one('T8G12', { BLART: blart })?.PROCESS || '0000');
const FOLLOWERS = (db, ktopl) => once(db, 'follow' + ktopl, () => new Set(db.select('T030', { KTOPL: ktopl, KTOSL: ['SKE', 'SKT', 'KDM', 'KDF', 'DIF', 'ZDI'] }).flatMap(r => [r.KONTS, r.KONTH])));
const clearingAccount = (db, ktopl) => once(db, 'zero' + ktopl, () => db.one('T8G30B', { CHARTOFACC: ktopl, LINETYPE: '01001' })?.ACCOUNT);
const CATEGORY = { D: '02000', K: '03000' };
function lineType(db, ktopl, l) {
  if (l.koart === 'D' || l.koart === 'K') return l.umskz ? CATEGORY[l.koart].replace(/00$/, '') + '100' : CATEGORY[l.koart]; if (l.tax) return '05100'; if (l.ktosl === 'WIT') return '05200';
  return once(db, 'item' + ktopl + l.hkont, () => db.select('T8G17', { CHARTOFACC: ktopl, ACCOUNTFRO: { op: '<=', v: l.hkont } }, { order: 'ACCOUNTFRO DESC', limit: 1 }).find(r => l.hkont <= (r.ACCOUNTTO || r.ACCOUNTFRO))?.LINETYPE || '');
}

// ---------- Before the lines are written: the profit centre of every line that can have one ----------
const plant = (db, matnr, werks) => matnr && werks ? db.select('MARC', { MATNR: matnr, WERKS: werks }, { fields: ['PRCTR'], limit: 1 })[0] : null;
const centreOfCost = (db, kokrs, kostl) => kostl ? once(db, 'cc' + kokrs + kostl, () => db.select('CSKS', { KOKRS: kokrs, KOSTL: kostl }, { order: 'DATBI DESC', limit: 1, fields: ['PRCTR'] })[0]?.PRCTR || '') : '';
// A purchase order item that is not for stock: the profit centre of its cost centre or order
function ofOrderItem(db, kokrs, ebeln, ebelp) {
  if (!ebeln) return ''; const a = db.select('EKKN', { EBELN: ebeln, EBELP: ebelp || 0 }, { limit: 1, fields: ['KOSTL', 'AUFNR', 'NPLNR', 'PS_PSP_PNR', 'PRCTR', 'ANLN1', 'ANLN2'] })[0]; if (!a) return '';
  return a.PRCTR || centreOfCost(db, kokrs, a.KOSTL) || (+a.PS_PSP_PNR && db.select('PRPS', { PSPNR: a.PS_PSP_PNR }, { fields: ['PRCTR'] })[0]?.PRCTR) || (a.AUFNR && db.select('AUFK', { AUFNR: a.AUFNR }, { fields: ['PRCTR'] })[0]?.PRCTR) || (a.ANLN1 && ofAsset(db, kokrs, a.ANLN1, a.ANLN2)) || '';
}
const ofAsset = (db, kokrs, nr, sub = '0000', bukrs) => centreOfCost(db, kokrs, db.select('ANLZ', { ...(bukrs && { BUKRS: bukrs }), ANLN1: nr, ANLN2: sub }, { order: 'BDATU DESC', limit: 1, fields: ['KOSTL'] })[0]?.KOSTL);
function assign(ctx, { bukrs, kokrs }, lines) {
  const { db } = ctx; if (!active(db) || !kokrs) return; const usual = central(db, bukrs), ktopl = t001(db, bukrs).KTOPL, follow = FOLLOWERS(db, ktopl);
  for (const l of lines) {
    if (PARTNER[l.koart]) continue; const pl = l.ska1.GVTYP;
    // The central profit centre is only a stopgap. Whatever knows better goes first: the material, the sales order item, the default assignment of the account (OKB9, 3KEH).
    if ((!l.prctr || l.prctr === usual) && !l.kostl) {
      let m = plant(db, l.matnr, l.werks); if (!m && l.VBEL2) { const o = db.select('VBAP', { VBELN: l.VBEL2, POSNR: l.POSN2 || 0 }, { limit: 1, fields: ['MATNR', 'WERKS'] })[0]; m = o && plant(db, o.MATNR, o.WERKS); }
      if (m) l.prctr = m.PRCTR || dummy(db, kokrs); // a material without profit centre ends on the dummy profit centre
      else if (pl && follow.has(l.hkont) && !l.aufnr && !+l.projk) l.follow = true; // cash discount and exchange differences follow the invoice
      else l.prctr = (pl ? once(db, 'def' + bukrs + l.hkont, () => db.one('TKA3A', { BUKRS: bukrs, KSTAR: l.hkont })?.PRCTR) : once(db, 'add' + kokrs + l.hkont, () => db.select('T8A30', { KOKRS: kokrs, KONTO_VON: { op: '<=', v: l.hkont }, KONTO_BIS: { op: '>=', v: l.hkont } }, { limit: 1 })[0]?.PRCTR)) || l.prctr;
    }
    if (!l.prctr && !pl && (l.ebeln || l.anln1)) l.prctr = l.anln1 ? ofAsset(db, kokrs, l.anln1, l.anln2 || '0000', bukrs) : ofOrderItem(db, kokrs, l.ebeln, l.ebelp) || lines.find(x => x.prctr && x.ebeln === l.ebeln && x.ebelp === l.ebelp)?.prctr;
    if (!l.prctr && pl) l.prctr = usual;
    if (l.prctr) l.SEGMENT ??= segmentOf(db, bukrs, l.prctr);
  }
}

// ---------- Splitting ----------
// Cuts an amount in the given proportions. The last part takes the rounding.
function cut(h, t, weights) {
  const all = sum(weights, w => w[1]), out = []; let hs = 0, ts = 0;
  weights.forEach(([pc, w], i) => { const end = i === weights.length - 1, a = end ? r2(h - hs) : r2(h * w / all), b = end ? r2(t - ts) : r2(t * w / all); hs = r2(hs + a); ts = r2(ts + b); if (a || b) out.push({ pc, h: a, t: b }); });
  return out;
}
const perCentre = list => { const m = new Map(); for (const p of list) m.set(p.pc, r2((m.get(p.pc) || 0) + p.h)); return [...m].filter(x => x[1]); };
// Usable as proportions only if the parts do not nearly cancel out. Otherwise the size of each part counts.
const weigh = list => { const w = perCentre(list), net = Math.abs(sum(w, x => x[1])), gross = sum(w, x => Math.abs(x[1])); return !w.length ? null : net > 0.3 * gross ? w : w.map(([k, v]) => [k, Math.abs(v)]); };

/* Works out the general ledger view of a document. doc: { id, head, lines, fixed: Map(buzei -> parts) }. fixed holds the parts of lines that clear other items: they are known from those items.
   Gives doc.parts: Map(buzei -> [{ pc, h: local, t: document currency }]) with signs, and doc.zero: the clearing lines. */
function split(ctx, doc) {
  const { db } = ctx, { lines, fixed, head } = doc, { bukrs } = head, usual = central(db, bukrs), parts = doc.parts = new Map(), own = l => [{ pc: l.prctr || '', h: l.h, t: l.t }]; doc.zero = [];
  if (!splitting(db, bukrs)) { for (const l of lines) parts.set(l.buzei, own(l)); return; }
  const base = lines.filter(l => l.prctr && !l.follow), rest = lines.filter(l => !l.prctr || l.follow), only = base[0]?.prctr;
  for (const l of base) parts.set(l.buzei, own(l));
  if (doc.copy) for (const l of rest) if (doc.copy.has(l.buzei)) parts.set(l.buzei, doc.copy.get(l.buzei));
  for (const l of rest) if (fixed.has(l.buzei)) parts.set(l.buzei, fixed.get(l.buzei)); else if (l.rebzg && PARTNER[l.koart] && !parts.has(l.buzei)) { const w = weigh(partsOf(ctx, { bukrs, belnr: l.rebzg, gjahr: l.rebzj, buzei: pad(l.rebzz || 1, 3) })); if (w) parts.set(l.buzei, cut(l.h, l.t, w)); }
  const left = rest.filter(l => !parts.has(l.buzei)); if (!left.length && parts.size && base.every(l => l.prctr === only) && !fixed.size && !doc.copy) return;
  const none = process(db, head.blart) === '0000', flat = l => l.map(x => parts.get(x.buzei)).flat();
  if (!none) for (const l of left.filter(x => x.tax)) { const w = weigh(flat(base.filter(x => x.mwskz === l.mwskz))) || weigh(flat(lines.filter(x => parts.has(x.buzei)))); if (w) parts.set(l.buzei, cut(l.h, l.t, w)); }
  const w = !none && weigh(flat(lines.filter(x => parts.has(x.buzei)))) || [[usual, 1]];
  for (const l of left) if (!parts.has(l.buzei)) parts.set(l.buzei, cut(l.h, l.t, w));
  // Every profit centre has to balance. Rounding goes into the largest line that was split, anything more through the clearing account.
  const open = new Map(); for (const list of parts.values()) for (const p of list) { const x = open.get(p.pc) || [0, 0]; open.set(p.pc, [r2(x[0] + p.h), r2(x[1] + p.t)]); }
  let off = [...open].filter(([, x]) => x[0] || x[1]); if (!off.length) return;
  if (off.every(([, x]) => Math.abs(x[0]) < 0.05 && Math.abs(x[1]) < 0.05)) { const big = left.filter(l => off.every(([pc]) => parts.get(l.buzei).some(p => p.pc === pc))).sort((a, b) => Math.abs(b.h) - Math.abs(a.h))[0]; if (big) { for (const [pc, x] of off) { const p = parts.get(big.buzei).find(y => y.pc === pc); p.h = r2(p.h - x[0]); p.t = r2(p.t - x[1]); } return; } }
  doc.zero = off.map(([pc, x]) => ({ pc, h: r2(-x[0]), t: r2(-x[1]) }));
}
// The parts of a posted line: from the split information of open items, else its own profit centre, else its lines in the leading ledger
export function partsOf(ctx, { bukrs, belnr, gjahr, buzei }) {
  const { db } = ctx, recent = memory(db).get('recent')?.get(bukrs + belnr + gjahr); if (recent) return recent.parts.get(buzei) || [];
  const k = { BUKRS: bukrs, BELNR: belnr, GJAHR: gjahr, BUZEI: buzei }, info = db.select('FAGL_SPLINFO', k, { order: 'SPL_NO', fields: ['SPL_NO', 'PRCTR', 'SHKZG'] });
  if (info.length) { const v = new Map(db.select('FAGL_SPLINFO_VAL', k, { fields: ['SPL_NO', 'CURTP', 'WRBTR'] }).map(x => [x.SPL_NO + x.CURTP, x.WRBTR])); return info.map(i => { const s = i.SHKZG === 'S' ? 1 : -1; return { pc: i.PRCTR, h: r2(s * (v.get(i.SPL_NO + '10') || 0)), t: r2(s * (v.get(i.SPL_NO + '00') || 0)) }; }); }
  const b = db.select('BSEG', k, { fields: ['PRCTR', 'SHKZG', 'DMBTR', 'WRBTR'] })[0]; if (!b) return []; const s = b.SHKZG === 'S' ? 1 : -1;
  if (!b.PRCTR) { const v = db.prep(`SELECT "PRCTR" pc,"HSL" h,"WSL" t FROM "FAGLFLEXA" WHERE "RCLNT"=? AND "RYEAR"=? AND "DOCNR"=? AND "RLDNR"=? AND "RBUKRS"=? AND "BUZEI"=?`).all(db.mandt, gjahr, belnr, ledgers(db, bukrs).find(l => l.leading).rldnr, bukrs, buzei); if (v.length) return v; }
  return [{ pc: b.PRCTR || central(db, bukrs), h: s * b.DMBTR, t: s * b.WRBTR }];
}

// ---------- Writing ----------
const ITEM = 'RCLNT RYEAR DOCNR RLDNR RBUKRS DOCLN ACTIV RTCUR AWTYP RRCTY RVERS LOGSYS RACCT PRCTR RFAREA RBUSA KOKRS SEGMENT RASSC TSL HSL KSL WSL DRCRK POPER RWCUR GJAHR BUDAT BELNR BUZEI BSCHL BSTAT LINETYPE XSPLITMOD USNAM TIMESTAMP'.split(' '), insertItem = `INSERT INTO "FAGLFLEXA" (${ITEM.map(q)}) VALUES (${ITEM.map(() => '?')})`;
const INFO = 'MANDT BELNR GJAHR BUKRS BUZEI SPL_NO AWTYP AWREF AWORG PRCTR SEGMENT SHKZG BSCHL MWSKZ HKONT PSWSL PSWBT'.split(' '), insertInfo = `INSERT INTO "FAGL_SPLINFO" (${INFO.map(q)}) VALUES (${INFO.map(() => '?')})`, insertValue = `INSERT INTO "FAGL_SPLINFO_VAL" ("MANDT","BELNR","GJAHR","BUKRS","BUZEI","SPL_NO","CURTP","WAERS","WRBTR") VALUES (?,?,?,?,?,?,?,?,?)`;
// SAP keeps groups of fields once and puts their number into the key: 00 currency and transaction, 01 ledger, 02 account, 03 profit centre and company, 04 partner, 05 business and functional area.
const GROUPS = { OBJNR00: ['RTCUR', 'ACTIV', 'AWTYP'], OBJNR01: ['RLDNR', 'RRCTY', 'RVERS'], OBJNR02: ['RACCT'], OBJNR03: ['RBUKRS', 'PRCTR', 'SEGMENT', 'KOKRS'], OBJNR04: ['RASSC'], OBJNR05: ['RBUSA', 'RFAREA'] }, TKEY = ['RCLNT', 'RYEAR', ...Array.from({ length: 9 }, (_, i) => 'OBJNR0' + i), 'DRCRK', 'RPMAX'];
const number = (db, g, r) => once(db, g + GROUPS[g].map(f => r[f] ?? '').join('|'), () => {
  const w = GROUPS[g].map(f => `"${f}"=?`).join(' AND '), old = db.prep(`SELECT "${g}" n FROM "FAGLFLEXT" WHERE ${w} LIMIT 1`).get(...GROUPS[g].map(f => r[f] ?? '')); if (old) return old.n;
  const top = Math.max(memory(db).get('top' + g) || 0, db.prep(`SELECT COALESCE(MAX("${g}"),0) n FROM "FAGLFLEXT"`).get().n) + 1; memory(db).set('top' + g, top); return top;
});
// Adds to a totals row. slot: VT or 01 to 16.
function add(db, r, slot, t, h) {
  const all = { RCLNT: db.mandt, RYEAR: r.RYEAR, DRCRK: r.DRCRK, RPMAX: '016' }; for (const g in GROUPS) all[g] = number(db, g, r); const key = TKEY.map(k => all[k] ?? 0), fields = Object.values(GROUPS).flat(), f = ['TSL', 'HSL'].map(x => x + slot);
  db.prep(`INSERT INTO "FAGLFLEXT" (${[...TKEY, ...fields, ...f].map(q)}) VALUES (${[...TKEY, ...fields, ...f].map(() => '?')}) ON CONFLICT (${TKEY.map(q)}) DO UPDATE SET ${f.map(x => `${q(x)}=ROUND(${q(x)}+excluded.${q(x)},2)`)}`).run(...key, ...fields.map(x => r[x] ?? ''), r2(t), r2(h));
  return key;
}
const yearOf = (l, d) => { const f = byVariant(d.budat, l.periv); return l.leading ? { gjahr: d.gjahr, monat: d.monat } : l.own && +d.monat > 12 ? { gjahr: f.gjahr, monat: d.monat } : f; };
// Late postings also correct the balances that were already carried forward. P&L goes to retained earnings.
function forward(ctx, l, bukrs, year, r, gvtyp, t, h) {
  const now = +byVariant(ctx.date, l.periv).gjahr; for (let y = +year + 1; y <= now; y++) if (carried(ctx.db, l.rldnr, bukrs, String(y))) opening(ctx.db, { ...r, RYEAR: String(y), ACTIV: '', AWTYP: '', RFAREA: '', ...(gvtyp && { RACCT: retainedAccount(ctx, bukrs, gvtyp), RTCUR: t001(ctx.db, bukrs).WAERS, RASSC: '' }) }, gvtyp ? h : t, h);
}
const carried = (db, rldnr, bukrs, year) => once(db, 'cf' + rldnr + bukrs + year, () => !!db.prep(`SELECT 1 x FROM "FAGLFLEXT" WHERE "RYEAR"=? AND "RLDNR"=? AND "RBUKRS"=? AND "RRCTY"='0' AND "HSLVT"<>0 LIMIT 1`).get(year, rldnr, bukrs));
// The opening balance sits in one row, debit or credit, by its sign.
function opening(db, r, t, h) {
  const w = ['RYEAR', 'RLDNR', 'RRCTY', 'RVERS', 'RBUKRS', 'RACCT', 'RTCUR', 'PRCTR', 'SEGMENT', 'RASSC', 'RBUSA', 'RFAREA', 'ACTIV', 'AWTYP'], old = db.prep(`SELECT "DRCRK" d,"TSLVT" t,"HSLVT" h FROM "FAGLFLEXT" WHERE ${w.map(f => q(f) + '=?').join(' AND ')}`).all(...w.map(f => r[f] ?? '')), T = r2(t + sum(old, o => o.t)), H = r2(h + sum(old, o => o.h)), side = H < 0 || (!H && T < 0) ? 'H' : 'S';
  for (const o of old) if (o.t || o.h) add(db, { ...r, DRCRK: o.d }, 'VT', -o.t, -o.h); if (T || H) add(db, { ...r, DRCRK: side }, 'VT', T, H);
}

function write(ctx, doc, sign = 1) {
  const { db } = ctx, { head: d, lines } = doc, item = db.prep(insertItem), stamp = +(ctx.date + ctx.time), local = t001(db, d.bukrs).WAERS, ktopl = t001(db, d.bukrs).KTOPL;
  const out = doc.rows || (doc.rows = lines.flatMap(l => { const p = doc.parts.get(l.buzei), type = lineType(db, ktopl, l); return p.map(x => ({ ...l, ...x, type, mod: p.length > 1 || !l.prctr ? 'X' : '' })); }).concat(zeroRows(db, d.bukrs, doc.zero)));
  if (sign < 0) { for (const n of doc.numbers) db.prep(`DELETE FROM "FAGLFLEXA" WHERE "RCLNT"=? AND "RYEAR"=? AND "DOCNR"=? AND "RLDNR"=? AND "RBUKRS"=?`).run(db.mandt, n.gjahr, n.docnr, n.rldnr, d.bukrs); for (const t of ['FAGL_SPLINFO', 'FAGL_SPLINFO_VAL']) db.prep(`DELETE FROM "${t}" WHERE "MANDT"=? AND "BELNR"=? AND "GJAHR"=? AND "BUKRS"=?`).run(db.mandt, d.belnr, d.gjahr, d.bukrs); }
  else doc.numbers = d.infoOnly ? [] : doc.numbers || ledgers(db, d.bukrs).filter(l => !d.only || d.only.includes(l.rldnr)).map(l => { const { gjahr, monat } = yearOf(l, d), same = l.leading || l.periv === t001(db, d.bukrs).PERIV || d.only; return { l, rldnr: l.rldnr, gjahr, monat, docnr: same ? d.belnr : ctx.number('FAGL_DOCNR', '01', { sub: d.bukrs + l.rldnr, year: gjahr }) }; });
  for (const n of doc.numbers) {
    const partner = n.l.scen.has('FIN_CONS'), centre = n.l.scen.has('FIN_PCA'), seg = n.l.scen.has('FIN_SEGM'), busa = n.l.scen.has('FIN_GSBER'), ukv = n.l.scen.has('FIN_UKV'), totals = new Map(); let i = n.from || 0;
    for (const r of out) {
      const side = totalSide({ SHKZG: r.shkzg, XNEGP: r.negative }), ba = busa ? r.gsber || '' : '', fa = ukv ? r.fkber || '' : '', h = r2(r.h), t = r2(r.t), own = r.localOnly, pc = centre ? r.pc : '', sg = seg ? segmentOf(db, d.bukrs, r.pc) : '', rassc = partner ? r.vbund || '' : '', cur = own ? local : d.waers, tsl = own ? h : t;
      if (sign > 0) item.run(db.mandt, n.gjahr, n.docnr, n.rldnr, d.bukrs, pad(++i, 6), d.activ, cur, d.awtyp, '0', '001', d.logsys || '', r.hkont, pc, fa, ba, d.kokrs, sg, rassc, tsl, h, 0, t, side, '0' + n.monat, d.waers, d.gjahr, d.budat, d.belnr, r.buzei, r.bschl || '', d.bstat || '', r.type, r.mod, ctx.user, stamp);
      const k = [r.hkont, pc, sg, rassc, cur, side, ba, fa].join('|'), x = totals.get(k); if (x) { x.t += tsl; x.h += h; } else totals.set(k, { t: tsl, h, gv: r.gvtyp, r: { RYEAR: n.gjahr, RTCUR: cur, ACTIV: d.activ, AWTYP: d.awtyp, RLDNR: n.rldnr, RRCTY: '0', RVERS: '001', RACCT: r.hkont, RBUKRS: d.bukrs, PRCTR: pc, SEGMENT: sg, KOKRS: d.kokrs, RASSC: rassc, RBUSA: ba, RFAREA: fa, DRCRK: side } });
    }
    n.to = i; for (const { t, h, gv, r } of totals.values()) if (r2(t) || r2(h)) { const key = add(db, r, n.monat, sign * t, sign * h); if (sign < 0) db.prep(`DELETE FROM "FAGLFLEXT" WHERE ${TKEY.map(f => q(f) + '=?').join(' AND ')} AND ${VT.map(m => `"HSL${m}"=0 AND "TSL${m}"=0`).join(' AND ')}`).run(...key); if (+n.gjahr < +byVariant(ctx.date, n.l.periv).gjahr) forward(ctx, n.l, d.bukrs, n.gjahr, r, gv, sign * t, sign * h); }
  }
  if (sign > 0 && !d.only) { // split information of items that will be cleared later
    const info = db.prep(insertInfo), value = db.prep(insertValue); for (const l of lines) if (PARTNER[l.koart] || l.open && !l.prctr) doc.parts.get(l.buzei).forEach((p, i) => { const no = pad(i + 1, 6), s = l.shkzg === 'S' ? 1 : -1; info.run(db.mandt, d.belnr, d.gjahr, d.bukrs, l.buzei, no, d.awtyp, d.awref || '', d.aworg || '', p.pc, segmentOf(db, d.bukrs, p.pc), l.shkzg, l.bschl || '', l.mwskz || '', l.hkont, l.localOnly ? local : d.waers, r2(s * (l.localOnly ? p.h : p.t)));
      value.run(db.mandt, d.belnr, d.gjahr, d.bukrs, l.buzei, no, '00', d.waers, r2(s * p.t)); value.run(db.mandt, d.belnr, d.gjahr, d.bukrs, l.buzei, no, '10', local, r2(s * p.h)); });
  }
}
const zeroRows = (db, bukrs, zero) => zero.map(z => ({ hkont: clearingAccount(db, t001(db, bukrs).KTOPL), pc: z.pc, h: z.h, t: z.t, shkzg: z.h < 0 || !z.h && z.t < 0 ? 'H' : 'S', bschl: z.h < 0 || !z.h && z.t < 0 ? '50' : '40', buzei: '000', type: '01001', mod: 'X' }));
const remember = (db, doc) => { const m = memory(db); let r = m.get('recent'); if (!r) m.set('recent', r = new Map()); r.set(doc.head.bukrs + doc.head.belnr + doc.head.gjahr, doc); if (r.size > 6) r.delete(r.keys().next().value); };

// Turns posted lines into what splitting needs. Also used for documents from before the switch (areas/finance/ledger.js).
export function view(ctx, head, lines, { fixed = new Map(), copy, only } = {}) { const doc = { head: { ...head, only }, lines, fixed, copy }; split(ctx, doc); write(ctx, doc); if (!only) remember(ctx.db, doc); return doc; }
function follow(ctx, id, d, lines, reversed) {
  const { db } = ctx; if (!active(db) || memory(db).get('wait') || db.beforeLedger) return;
  const own = lines.map((l, i) => ({ buzei: pad(i + 1, 3), koart: l.koart, shkzg: l.shkzg, h: signed(l) * l.dmbtr, t: signed(l) * l.wrbtr, hkont: l.hkont, prctr: l.prctr, follow: l.follow, umskz: l.umskz, mwskz: l.mwskz, ktosl: l.ktosl, bschl: l.bschl, vbund: l.VBUND, rebzg: l.rebzg, rebzj: l.rebzj, rebzz: l.rebzz, gvtyp: l.ska1.GVTYP, gsber: l.GSBER, fkber: l.FKBER_LONG, negative: l.XNEGP, localOnly: !!l.skb1.XSALH, open: l.skb1.XOPVW === 'X', tax: !!d.taxes?.some(t => t.hkont === l.hkont && t.mwskz === l.mwskz) }));
  // A reversal takes the profit centres of the document it reverses
  let copy; if (reversed) { copy = new Map(); for (const l of own) if (!l.prctr) { const p = partsOf(ctx, { bukrs: id.BUKRS, belnr: reversed.BELNR, gjahr: reversed.GJAHR, buzei: l.buzei }); if (p.length && r2(sum(p, x => x.h)) === r2(-l.h)) copy.set(l.buzei, p.map(x => ({ pc: x.pc, h: -x.h, t: -x.t }))); } if (!copy.size) copy = undefined; }
  view(ctx, { bukrs: id.BUKRS, belnr: id.BELNR, gjahr: id.GJAHR, monat: d.monat, budat: d.budat, blart: d.blart, waers: d.waers, activ: d.glvor || 'RFBU', awtyp: d.awtyp || 'BKPF', awref: d.awkey.slice(0, 10), aworg: d.awkey.slice(10, 20), kokrs: d.kokrs }, own, { copy });
}

// ---------- Clearing ----------
// items: rows of the index tables. The line of the clearing document itself takes over the profit centres of what it clears. Then its other lines (bank, cash discount) are split anew.
function cleared(ctx, items, { bukrs, augbl, auggj, augdt }) {
  const { db } = ctx; if (!active(db) || db.beforeLedger || !splitting(db, bukrs)) return; const doc = memory(db).get('recent')?.get(bukrs + augbl + auggj), mine = r => r.BELNR === augbl && r.GJAHR === auggj, own = doc ? items.filter(mine) : [], others = items.filter(r => !own.includes(r)), at = r => ({ bukrs, belnr: r.BELNR, gjahr: r.GJAHR, buzei: r.BUZEI });
  const signs = r => r.SHKZG === 'S' ? 1 : -1;
  if (own.length) {
    const rest = perCentre(others.flatMap(r => partsOf(ctx, at(r)))).map(([pc, h]) => ({ pc, h: -h })), total = r2(sum(rest, x => x.h)); if (!rest.length) return; let left = rest;
    write(ctx, doc, -1); doc.rows = null;
    for (const r of own) { const h = signs(r) * r.DMBTR, t = signs(r) * r.WRBTR; if (own.length === 1 && total === h) { const parts = rest.map(x => ({ ...x, t: 0 })); let ts = 0; parts.forEach((p, i) => { p.t = i === parts.length - 1 ? r2(t - ts) : r2(p.h * t / h); ts = r2(ts + p.t); }); doc.fixed.set(r.BUZEI, parts); } else { const w = weigh(left); if (w) doc.fixed.set(r.BUZEI, cut(h, t, w)); } }
    for (const l of doc.lines) if (doc.fixed.has(l.buzei)) l.prctr = ''; split(ctx, doc); write(ctx, doc); return;
  }
  // Nothing is posted, but the profit centres of the items differ: the general ledger view moves the amount between them.
  const accounts = Map.groupBy(others, r => r.HKONT), rows = []; for (const [hkont, list] of accounts) for (const [pc, h] of perCentre(list.flatMap(r => partsOf(ctx, at(r))))) rows.push({ hkont, pc, h: -h, t: -h, shkzg: h > 0 ? 'H' : 'S', buzei: '000', bschl: h > 0 ? '50' : '40', type: list[0].LIFNR ? '03000' : list[0].KUNNR ? '02000' : '01000', mod: 'X', localOnly: true, koart: 'S' });
  if (!rows.length) return; const bal = perCentre(rows).map(([pc, h]) => ({ pc, h: -h, t: -h })); extra(ctx, { bukrs, belnr: augbl, gjahr: auggj, budat: augdt }, [...rows, ...zeroRows(db, bukrs, bal).map(z => ({ ...z, localOnly: true }))]);
}
// Lines that exist only in the general ledger view of a document
function extra(ctx, { bukrs, belnr, gjahr, budat }, rows) {
  const { db } = ctx, f = byVariant(budat, t001(db, bukrs).PERIV), local = t001(db, bukrs).WAERS, head = { bukrs, belnr, gjahr, monat: f.monat, budat, waers: local, activ: 'RFBU', awtyp: 'BKPF', kokrs: area(db, bukrs) }, doc = { head: { ...head, only: undefined }, lines: [], parts: new Map(), rows };
  doc.numbers = ledgers(db, bukrs).map(l => { const y = l.leading ? f : byVariant(budat, l.periv), old = db.prep(`SELECT "DOCNR" n,MAX("DOCLN") m FROM "FAGLFLEXA" WHERE "RCLNT"=? AND "RYEAR"=? AND "RLDNR"=? AND "RBUKRS"=? AND "BELNR"=? AND "GJAHR"=? ${l.leading || l.periv === t001(db, bukrs).PERIV ? 'AND "DOCNR"="BELNR"' : ''}`).get(db.mandt, y.gjahr, l.rldnr, bukrs, belnr, gjahr); return { l, rldnr: l.rldnr, gjahr: y.gjahr, monat: y.monat, from: +(old?.m || 0), docnr: old?.n || (l.leading || l.periv === t001(db, bukrs).PERIV ? belnr : ctx.number('FAGL_DOCNR', '01', { sub: bukrs + l.rldnr, year: y.gjahr })) }; });
  write(ctx, doc);
}
// FBRA: the items are open again. Lines that only moved amounts between profit centres are taken back.
function reopened(ctx, { bukrs, augbl, gjahr, budat }) {
  const { db } = ctx; if (!active(db) || db.beforeLedger) return; const l = ledgers(db, bukrs).find(x => x.leading), was = db.prep(`SELECT * FROM "FAGLFLEXA" WHERE "RCLNT"=? AND "RYEAR"=? AND "DOCNR"=? AND "RLDNR"=? AND "RBUKRS"=?`).all(db.mandt, gjahr, augbl, l.rldnr, bukrs); if (!was.length || was.some(r => r.BUZEI !== '000')) return;
  extra(ctx, { bukrs, belnr: augbl, gjahr, budat }, was.map(r => ({ hkont: r.RACCT, pc: r.PRCTR, h: -r.HSL, t: -r.TSL, shkzg: r.DRCRK === 'S' ? 'H' : 'S', buzei: '000', bschl: r.BSCHL === '40' ? '50' : '40', type: r.LINETYPE, mod: 'X', localOnly: true })));
}
hooks.before.push(assign); hooks.after.push(follow); hooks.cleared.push(cleared); hooks.reopened.push(reopened);

// ---------- Year end, plan and postings to one ledger ----------
/* FAGLGVTR { bukrs, gjahr, rldnr = all }: carries the balances per profit centre and segment into gjahr. P&L goes to retained earnings of the same profit centre. Can be repeated. */
export function carryForward(ctx, { bukrs, gjahr, rldnr }) {
  const { db } = ctx; if (!active(db)) ctx.error('FAGL_LEDGER_CUST', '080', 'New General Ledger Accounting is not active'); const list = ledgers(db, bukrs).filter(l => !rldnr || l.rldnr === rldnr); if (!list.length) ctx.error('FAGL_LEDGER_CUST', '069', `Ledger ${rldnr || ''} is not active in company code ${bukrs}`); const year = String(gjahr), T = t001(db, bukrs), out = {};
  for (const l of list) {
    const rows = db.query(`SELECT "RACCT" a,"RTCUR" w,"PRCTR" p,"SEGMENT" s,"RASSC" r,"RBUSA" u,ROUND(SUM(${VT.map(m => `"TSL${m}"`).join('+')}),2) t,ROUND(SUM(${VT.map(m => `"HSL${m}"`).join('+')}),2) h FROM "FAGLFLEXT" WHERE "RYEAR"=? AND "RLDNR"=? AND "RBUKRS"=? AND "RRCTY"='0' GROUP BY 1,2,3,4,5,6 ORDER BY 1,2,3,4,5,6`, String(year - 1), l.rldnr, bukrs), bal = new Map();
    db.query(`UPDATE "FAGLFLEXT" SET "TSLVT"=0,"HSLVT"=0 WHERE "RYEAR"=? AND "RLDNR"=? AND "RBUKRS"=? AND "RRCTY"='0' AND ("TSLVT"<>0 OR "HSLVT"<>0)`, year, l.rldnr, bukrs);
    for (const x of rows) { const gv = once(db, 'gv' + T.KTOPL + x.a, () => db.one('SKA1', { KTOPL: T.KTOPL, SAKNR: x.a })?.GVTYP || ''), k = gv ? [retainedAccount(ctx, bukrs, gv), T.WAERS, x.p, x.s, '', x.u] : [x.a, x.w, x.p, x.s, x.r, x.u], b = bal.get(k.join('|')) || bal.set(k.join('|'), { k, t: 0, h: 0 }).get(k.join('|')); b.t += gv ? x.h : x.t; b.h += x.h; }
    for (const { k: [a, w, p, s, r, u], t, h } of bal.values()) if (r2(t) || r2(h)) add(db, { RYEAR: year, RTCUR: w, ACTIV: '', AWTYP: '', RLDNR: l.rldnr, RRCTY: '0', RVERS: '001', RACCT: a, RBUKRS: bukrs, PRCTR: p, SEGMENT: s, KOKRS: area(db, bukrs), RASSC: r, RBUSA: u, DRCRK: r2(h) < 0 || !r2(h) && r2(t) < 0 ? 'H' : 'S' }, 'VT', r2(t), r2(h));
    memory(db).delete('cf' + l.rldnr + bukrs + year); out[l.rldnr] = bal.size;
  }
  return { from: String(year - 1), to: year, accounts: out };
}
/* FB50L { bukrs, ldgrp, budat, bldat, text, blart, items: [{ hkont, shkzg, wrbtr, kostl, prctr, sgtxt }] }: posts only into the ledgers of the group. The entry has status L, its lines are in BSEG_ADD, not in BSEG, and the classic ledger stays as it is. */
export function postLedger(ctx, p) {
  const { db } = ctx, { bukrs, ldgrp, budat } = p, T = db.one('T001', { BUKRS: bukrs }) || ctx.error('F5', '165', `Company code ${bukrs} is not defined`), map = db.select('FAGL_TLDGRP_MAP', { LDGRP: ldgrp || '' }), main = map.find(m => m.REPRESENT === 'X') || map[0]; if (!main) ctx.error('FAGL_LEDGER_CUST', '003', `Ledger group ${ldgrp || ''} not found`);
  const l = ledgers(db, bukrs).find(x => x.rldnr === main.RLDNR) || ctx.error('FAGL_LEDGER_CUST', '069', `Ledger ${main.RLDNR} is not active in company code ${bukrs}`); if (l.leading) ctx.error('FAGL_LEDGER_CUST', '013', 'Changes cannot be made to leading ledger');
  const blart = p.blart || 'SL', t003 = db.one('T003', { BLART: blart }) || ctx.error('F5', '814', `Document type ${blart} not defined`), { gjahr, monat } = byVariant(budat, l.periv), local = T.WAERS, kokrs = area(db, bukrs); if (!periodOpen(db, bukrs, '+', byVariant(budat, T.PERIV).gjahr, byVariant(budat, T.PERIV).monat)) ctx.error('F5', '201', `Posting period ${monat} ${gjahr} is not open`);
  const lines = p.items.map((i, n) => {
    const skb1 = db.one('SKB1', { BUKRS: bukrs, SAKNR: i.hkont }), ska1 = db.one('SKA1', { KTOPL: T.KTOPL, SAKNR: i.hkont }); if (!skb1 || !ska1) ctx.error('F5', '506', `G/L account ${i.hkont} is not defined in company code ${bukrs}`); if (skb1.MITKZ) ctx.error('F5', '354', `Account ${i.hkont} in company code ${bukrs} cannot be directly posted to`);
    const prctr = i.prctr || centreOfCost(db, kokrs, i.kostl) || central(db, bukrs), s = i.shkzg === 'S' ? 1 : -1, v = r2(i.wrbtr); return { buzei: pad(n + 1, 3), koart: 'S', shkzg: i.shkzg, h: s * v, t: s * v, hkont: i.hkont, prctr, bschl: i.shkzg === 'S' ? '40' : '50', gvtyp: ska1.GVTYP, xbilk: ska1.XBILK, kostl: i.kostl, sgtxt: i.sgtxt || p.text, localOnly: false };
  });
  const diff = r2(sum(lines, x => x.h)); if (diff || lines.length < 2) ctx.error('F5', '702', 'Balance in transaction currency');
  const belnr = ctx.number('RF_BELEG', t003.NUMKR, { sub: bukrs, year: gjahr }), id = { BUKRS: bukrs, BELNR: belnr, GJAHR: gjahr };
  db.insert('BKPF', { ...id, BLART: blart, BLDAT: p.bldat || budat, BUDAT: budat, MONAT: monat, CPUDT: ctx.date, CPUTM: ctx.time, WWERT: budat, USNAM: ctx.user, TCODE: ctx.tcode, BKTXT: (p.text || '').slice(0, 25), XBLNR: (p.xblnr || '').slice(0, 16), WAERS: local, HWAER: local, GLVOR: 'RFBU', AWTYP: 'BKPF', AWKEY: belnr + bukrs + gjahr, BSTAT: 'L', LDGRP: ldgrp });
  for (const x of lines) db.insert('BSEG_ADD', { ...id, BUZEI: x.buzei, BSTAT: 'L', BSCHL: x.bschl, KOART: 'S', SHKZG: x.shkzg, DMBTR: Math.abs(x.h), WRBTR: Math.abs(x.t), PSWSL: local, PSWBT: Math.abs(x.t), SGTXT: (x.sgtxt || '').slice(0, 50), VORGN: 'RFBU', KOKRS: kokrs, KOSTL: x.kostl, HKONT: x.hkont, XBILK: x.xbilk, GVTYP: x.gvtyp, PRCTR: x.prctr, SEGMENT: segmentOf(db, bukrs, x.prctr) });
  view(ctx, { bukrs, belnr, gjahr, monat, budat, blart, waers: local, activ: 'RFBU', awtyp: 'BKPF', kokrs, bstat: 'L' }, lines, { only: map.map(m => m.RLDNR) });
  return { bukrs, belnr, gjahr };
}
/* GP12N { bukrs, gjahr, rldnr, version, text, items: [{ racct, prctr, months: [12 values] }] }: plan of a year. Plan line items in FAGLFLEXP, totals in FAGLFLEXT with record type 1. A new plan replaces the old one of the same account. */
export function plan(ctx, p) {
  const { db } = ctx, { bukrs } = p, rldnr = p.rldnr || '0L', year = String(p.gjahr), local = t001(db, bukrs)?.WAERS || ctx.error('F5', '165', `Company code ${bukrs} is not defined`), docnr = ctx.number('FAGL_PL', '01', { year: '0000' }), kokrs = area(db, bukrs); let n = 0;
  if (!active(db)) ctx.error('FAGL_LEDGER_CUST', '080', 'New General Ledger Accounting is not active');
  for (const i of p.items) {
    if (!db.count('SKB1', { BUKRS: bukrs, SAKNR: i.racct })) ctx.error('F5', '506', `G/L account ${i.racct} is not defined in company code ${bukrs}`);
    const seg = segmentOf(db, bukrs, i.prctr), months = i.months.map(r2), side = sum(months, m => m) < 0 ? 'H' : 'S', was = MONTHS.slice(0, 12).map(m => r2(db.query(`SELECT COALESCE(SUM("HSL${m}"),0) v FROM "FAGLFLEXT" WHERE "RYEAR"=? AND "RLDNR"=? AND "RBUKRS"=? AND "RRCTY"='1' AND "RVERS"=? AND "RACCT"=? AND "PRCTR"=?`, year, rldnr, bukrs, p.version || '001', i.racct, i.prctr)[0].v)), delta = months.map((m, x) => r2(m - was[x])); if (!delta.some(Boolean)) continue;
    const r = { RYEAR: year, RTCUR: local, ACTIV: 'RGP0', AWTYP: 'GLPLA', RLDNR: rldnr, RRCTY: '1', RVERS: p.version || '001', RACCT: i.racct, RBUKRS: bukrs, PRCTR: i.prctr, SEGMENT: seg, KOKRS: kokrs, RASSC: '', DRCRK: side }; delta.forEach((v, x) => v && add(db, r, MONTHS[x], v, v));
    db.insert('FAGLFLEXP', { RYEAR: year, DOCNR: docnr, RLDNR: rldnr, RBUKRS: bukrs, DOCLN: pad(++n, 6), DOCCT: 'P', RPMAX: '016', ACTIV: r.ACTIV, RTCUR: local, AWTYP: r.AWTYP, RRCTY: '1', RVERS: r.RVERS, RACCT: i.racct, PRCTR: i.prctr, KOKRS: kokrs, SEGMENT: seg, ...Object.fromEntries(delta.flatMap((v, x) => [['TSL' + MONTHS[x], v], ['HSL' + MONTHS[x], v]])) });
  }
  return { docnr, lines: n };
}
export { add as addTotals, cleared as relink, clearingAccount };
