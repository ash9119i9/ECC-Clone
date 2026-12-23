// The new general ledger, GST, the company's own rules and cash management on a small system that started with the new ledger: node areas/finance/check-ledger.js. Also called by check.js.
import assert from 'node:assert/strict';
process.env.ECC_AREAS ||= 'finance';
const { build } = await import('../../build.js'), { reconcile } = await import('../../modules/reports.js'), { A } = await import('./setup.js'), { G } = await import('./ledger.js'), { ACC } = await import('../../setup/company.js'), { coPost } = await import('../co.js'), { STATE } = await import('./india.js'), { Ctx } = await import('../../core/system.js'), { homeState } = await import('../../modules/fi-gst.js');
const t0 = performance.now(), { sys } = build('zed', { memory: true, days: 1, plain: true }), { db } = sys, eq = assert.deepEqual, U = sys.users, [H] = U.by.de_head, [AP] = U.by.de_ap, [AR] = U.by.de_ar, F = sys.master.finance; let tests = 0, tick = 0;
const run = (t, user, date, p) => { tick++; return sys.run(t, { user, date, time: String(80000 + Math.floor(tick / 60) * 100 + tick % 60).padStart(6, '0') }, p); }, ok = (t, user, date, p) => { const r = run(t, user, date, p); assert.ok(r.ok, `${t}: ${r.message}`); tests++; return r.result; }, no = (code, t, user, date, p) => { const r = run(t, user, date, p); assert.ok(!r.ok && r.message.startsWith(code), `${t} must be refused with ${code}, got ${r.ok ? 'a posting' : r.message}`); tests++; };
const ref = d => ({ belnr: d.belnr, gjahr: d.gjahr }), k = x => x.padStart(10, '0'), books = () => eq(reconcile(db), []);
// The general ledger view of a document: account, profit centre and amount
const view = (d, l = '0L') => db.query(`SELECT "RACCT" a,"PRCTR" p,SUM("HSL") h FROM "FAGLFLEXA" WHERE "RLDNR"=? AND "RBUKRS"=? AND "BELNR"=? AND "GJAHR"=? GROUP BY 1,2 ORDER BY 1,2`, l, d.bukrs, d.belnr, d.gjahr).map(r => `${+r.a} ${r.p} ${Math.round(r.h * 100) / 100}`), has = (d, ...want) => { const v = view(d); for (const w of want) assert.ok(v.includes(w), `${w} is missing in ${v.join(', ')}`); };
books(); eq(db.one('FAGL_ACTIVEC').ACTIVE, 'X');

// Split of an invoice: two cost centres of two profit centres, tax and payable in the same proportion, and every profit centre balances
const D = '20241203', v = F.vendors.find(x => x.tax === 'V1' && !x.freq && !x.cheque && x.from < '20241101'), cost = (kostl, wrbtr) => ({ hkont: ACC.repairs, kostl: k(kostl), wrbtr, mwskz: 'V1' });
const b1 = ok('FB60', AP, D, { bukrs: '3000', lifnr: v.id, bldat: D, budat: D, xblnr: 'L-1', zterm: '0002', items: [cost('301100', 300), cost('301200', 100)] });
has(b1, `${+ACC.vendor} PC3100 -357`, `${+ACC.vendor} PC3200 -119`, `${+A.vst19} PC3100 57`, `${+A.vst19} PC3200 19`); eq(view(b1).length, 6, 'nothing is left over for the clearing account');
eq(db.select('FAGL_SPLINFO', { BUKRS: '3000', BELNR: b1.belnr, GJAHR: b1.gjahr }).filter(x => x.BUZEI === '001').map(x => x.PRCTR).sort(), ['PC3100', 'PC3200']);
// The payment takes the profit centres of the invoice, cash discount and its tax too. The bank account belongs to the same centres.
const z1 = ok('F-53', AP, '20241206', { bukrs: '3000', lifnr: v.id, budat: '20241206', zlsch: 'U', items: [{ ...ref(b1), buzei: '001' }] }); has(z1, `${+ACC.vendor} PC3100 357`, `${+ACC.vendor} PC3200 119`); const paid = view(z1).filter(x => x.startsWith(`${+ACC.bankOut} `)).map(x => x.split(' ')[1]); eq(paid, ['PC3100', 'PC3200']);
// Reset and reversal leave nothing behind on any profit centre
ok('FBRA', H, '20241206', { bukrs: '3000', augbl: z1.belnr, gjahr: z1.gjahr, reverse: true, stgrd: '01' }); const left = d => db.query(`SELECT "RACCT" a,"PRCTR" p,ROUND(SUM("HSL"),2) h FROM "FAGLFLEXA" WHERE "RBUKRS"='3000' AND "RLDNR"='0L' AND "BELNR" IN (?,?) AND "GJAHR"=? GROUP BY 1,2 HAVING ROUND(SUM("HSL"),2)<>0`, d.belnr, db.one('BKPF', { BUKRS: '3000', BELNR: d.belnr, GJAHR: d.gjahr }).STBLG, d.gjahr); if (db.one('BKPF', { BUKRS: '3000', BELNR: z1.belnr, GJAHR: z1.gjahr }).STBLG) eq(left(z1), []);
const r1 = ok('FB08', H, '20241206', { bukrs: '3000', ...ref(b1), stgrd: '01' }); eq(left(b1), [], `reversed by ${r1.belnr}`);
// An entry between two profit centres: the clearing account makes both balance
const m1 = ok('FB50', H, D, { bukrs: '3000', budat: D, text: 'Move of repairs', items: [{ hkont: ACC.repairs, kostl: k('301100'), shkzg: 'S', wrbtr: 50 }, { hkont: ACC.repairs, kostl: k('301200'), shkzg: 'H', wrbtr: 50 }] }); eq(view(m1), [`${+G.zero} PC3100 -50`, `${+G.zero} PC3200 50`, `${+ACC.repairs} PC3100 50`, `${+ACC.repairs} PC3200 -50`]);
books();

// Ledger L1 only: another fiscal year, no line in the classic view, and no way to use it for the leading ledger
const l1 = ok('FB50L', H, D, { bukrs: '3000', budat: D, ldgrp: 'L1', text: 'Lease', items: [{ hkont: G.leaseCost, shkzg: 'S', wrbtr: 100 }, { hkont: G.rightDepreciation, shkzg: 'H', wrbtr: 100 }] }); const h1 = db.select('BKPF', { BUKRS: '3000', BELNR: l1.belnr }).find(x => x.LDGRP === 'L1');
eq([h1.BSTAT, h1.LDGRP, db.count('BSEG', { BUKRS: '3000', BELNR: l1.belnr, GJAHR: h1.GJAHR }), db.count('BSEG_ADD', { BUKRS: '3000', BELNR: l1.belnr, GJAHR: h1.GJAHR })], ['L', 'L1', 0, 2]); eq(db.count('FAGLFLEXA', { RBUKRS: '3000', BELNR: l1.belnr, GJAHR: h1.GJAHR, RLDNR: '0L' }), 0);
eq(db.select('FAGLFLEXA', { RBUKRS: '3000', BELNR: l1.belnr, RLDNR: 'L1' }).map(x => [x.RYEAR, x.POPER]), [['2024', '009'], ['2024', '009']], 'December is the ninth period from April'); no('FAGL', 'FB50L', H, D, { bukrs: '3000', budat: D, ldgrp: '0L', items: [] });
// The leading ledger of 3000 goes to a new year in January, L1 stays in its old one
ok('OB52', H, '20250101', { bukrs: '3000', from: '2024012', to: '2025001' }); ok('FAGLGVTR', H, '20250102', { bukrs: '3000', gjahr: '2025', rldnr: '0L' }); const vt = db.query(`SELECT ROUND(SUM("HSLVT"),2) v,COUNT(*) n FROM "FAGLFLEXT" WHERE "RBUKRS"='3000' AND "RLDNR"='0L' AND "RYEAR"='2025'`)[0]; assert.ok(vt.n > 10); assert.ok(Math.abs(vt.v) < 0.01);
for (const t of ['F.07', 'F.16']) ok(t, H, '20250102', { bukrs: '3000', gjahr: '2025' }); books();

// Costs moved inside controlling between two profit centres appear in the ledger at once
const [ca, cb] = [...Map.groupBy(db.select('CSKS', { BUKRS: '1000' }, { order: 'KOSTL' }), x => x.PRCTR).values()].map(l => l[0]), moved = (from, to) => { const n = db.count('BKPF', { BLART: 'CF' }); coPost(new Ctx(sys, 'KB11N', U.controller, D, '120000'), { bukrs: '1000', budat: D, vrgng: 'RKU1', text: 'Move', lines: [{ from: 'KS1000' + from.KOSTL, to: 'KS1000' + to.KOSTL, kstar: ACC.repairs, value: 700 }] }); tests++; return db.count('BKPF', { BLART: 'CF' }) - n; };
eq(moved(ca, cb), 1); const f = db.select('BKPF', { BLART: 'CF' }, { order: 'BELNR DESC', limit: 1 })[0]; has({ bukrs: '1000', belnr: f.BELNR, gjahr: f.GJAHR }, `${+G.cofi} ${cb.PRCTR} 700`, `${+G.cofi} ${ca.PRCTR} -700`);
const same = db.select('CSKS', { BUKRS: '1000', PRCTR: ca.PRCTR }, { order: 'KOSTL' }); eq(moved(same[0], same[1]), 0, 'no document inside one profit centre');
books();

// GST: a vendor of our state is billed with CGST and SGST, the place of supply is the state of the plant; the code of the service comes from the account
const home = homeState(db, '1000'), mine = sys.master.vendors.find(x => x.waers === 'INR' && !x.avoid && !x.oneTime && x.bukrs.includes('1000') && !db.count('LFBW', { LIFNR: x.lifnr }) && x.from < '20240101' && db.one('LFA1', { LIFNR: x.lifnr }).REGIO === home), cc = sys.master.costCentres.find(x => (x.bukrs || '1000') === '1000').kostl;
const g1 = ok('FB60', U.ap[0], D, { bukrs: '1000', lifnr: mine.lifnr, bldat: D, budat: D, xblnr: 'GST-1', items: [{ hkont: ACC.repairs, kostl: cc, wrbtr: 1000, mwskz: 'G1' }] }), gl = db.select('BSEG', { BUKRS: '1000', BELNR: g1.belnr, GJAHR: g1.gjahr }, { order: 'BUZEI' });
eq([...new Set(gl.map(l => `${l.GST_PART} ${l.PLC_SUP}`))], [`${mine.lifnr} ${home}`]); eq([...new Set(gl.filter(l => l.KOART === 'S').map(l => l.HSN_SAC))], ['998717']); eq(gl.filter(l => l.BUZID === 'T').map(l => l.KTOSL).sort(), ['JIC', 'JIS']); eq(db.one('J_1BBRANCH', { BUKRS: '1000' }).GSTIN.slice(0, 2), STATE[home]);
for (const l of db.query(`SELECT "STCD3" n,"REGIO" r FROM "LFA1" WHERE "LAND1"='IN' AND "STCD3"<>''`)) assert.match(l.n, /^\d{2}[A-Z]{5}\d{4}[A-Z]\w{3}$/); const odd = db.query(`SELECT "KUNNR" k,"STCD3" n,"REGIO" r FROM "KNA1" WHERE "LAND1"='IN' AND "STCD3"<>''`).filter(x => STATE[x.r] !== x.n.slice(0, 2)); eq(odd, [], 'customers have the number of their state');

// Rules of the company: a text is required, a missing invoice number is refused, invoices above 5000 are paid by transfer
no('ZFI051', 'FB50', H, D, { bukrs: '3000', budat: D, items: [{ hkont: A.provisions, shkzg: 'S', wrbtr: 5 }, { hkont: ACC.bank, shkzg: 'H', wrbtr: 5 }] }); no('ZFI052', 'FB60', AP, D, { bukrs: '3000', lifnr: v.id, bldat: D, budat: D, items: [cost('301100', 5)] });
const big = ok('FB60', AP, D, { bukrs: '3000', lifnr: v.id, bldat: D, budat: D, xblnr: 'L-9', items: [cost('301100', 6000)] }), item = db.select('BSIK', { BUKRS: '3000', LIFNR: v.id, BELNR: big.belnr })[0]; eq(item.ZLSCH, 'U'); eq(db.select('BSEG', { BUKRS: '1000', BELNR: g1.belnr, GJAHR: g1.gjahr, KOART: 'K' })[0].SGTXT, 'GST-1');
db.update('T001D', { BUKRS: '3000', EVENT: 2 }, { ACTIV: 0 }); db.buffer.clear(); ok('FB50', H, D, { bukrs: '3000', budat: D, items: [{ hkont: A.provisions, shkzg: 'S', wrbtr: 5 }, { hkont: ACC.bank, shkzg: 'H', wrbtr: 5 }] });

// Cash management: the bank line is in the position of its day, a planned payment is a memo record, and nothing can be planned for yesterday
assert.ok(db.one('FDSB', { BUKRS: '3000', BNKKO: ACC.bank, EBENE: 'F0', DISPW: 'EUR', DATUM: D })); const f1 = ok('FF63', U.accountant, D, { bukrs: '1000', hkont: ACC.bank, grupp: 'A8', datum: '20241220', wrbtr: -500000, text: 'Tax' }); eq(db.select('FDES', { IDENR: f1.idenr })[0].DMSHB, -500000); no('FP050', 'FF63', U.accountant, D, { bukrs: '1000', datum: '20241201', wrbtr: 1 });
for (const t of ['F.07', 'F.16']) ok(t, H, '20250103', { bukrs: '3000', gjahr: '2025' }); ok('FAGLGVTR', H, '20250103', { bukrs: '3000', gjahr: '2025', rldnr: '0L' }); books(); const ms = performance.now() - t0; assert.ok(ms < 25000, `took ${ms} ms`); console.log(`New ledger, GST, rules and cash: ${tests} steps tested in ${Math.round(ms)} ms, the books agree`);
