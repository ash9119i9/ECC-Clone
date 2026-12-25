// What goes wrong with the other approvals, and harmless cases that look alike. The answers come from the finished tables (answers.js), the definitions stand in ../KINDS.md.
import { addDays, pad, weekday } from '../../../core/util.js';
import { give, login, profiles, vendor } from '../../edges/own.js';
import * as W from '../engine.js';
import { isOpen } from './vendors.js';

export function prepare(h) { Object.assign(h.sys.other, { hold: new Set(), slow: new Set() }); }
export function history(h) {
  const { sys, U, last, c } = h, { db } = sys, r = h.rng.fork('problems'), O = sys.other, hr = sys.master.hr, days = (Date.UTC(+last.slice(0, 4), last.slice(4, 6) - 1, +last.slice(6)) - Date.UTC(+c.start.slice(0, 4), c.start.slice(4, 6) - 1, +c.start.slice(6))) / 864e5, long = days >= 120;
  const workday = d => { while (h.off(d) || weekday(d) === 6) d = addDays(d, 1); return d; }, at = (d, t, fn) => { d = workday(d); if (d <= last) h.q.push(d, t, fn); }, clock = (a = 9, b = 16) => `${pad(r.int(a, b), 2)}${pad(r.int(0, 59), 2)}${pad(r.int(0, 59), 2)}`, run = (e, t, user, p) => sys.run(t, { user, date: e.date, time: e.time }, p);
  // n cases spread over the time between two shares of the history
  const some = (a, b, fn, from = 0.08, to = 0.9) => { const n = long ? r.int(a, b) : 1; for (let i = 0; i < n; i++) at(addDays(c.start, Math.round(days * (from + (to - from) * (i + r.next()) / n))), clock(), e => fn(e, i)); };
  const usable = [...(h.vendors?.values() ?? [])].filter(v => !v.avoid && !v.oneTime && !(v.from >= c.start) && (v.waers || 'INR') === 'INR' && !db.one('LFA1', { LIFNR: v.lifnr })?.SPERR && db.count('LFBK', { LIFNR: v.lifnr }) === 1), pool = r.shuffle(usable), used = new Set();
  const changeBank = (e, user, lifnr) => { const b = db.one('LFBK', { LIFNR: lifnr }); return b && run(e, 'FK02', user, { lifnr, bukrs: '1000', bank: { old: { banks: b.BANKS, bankl: b.BANKL, bankn: b.BANKN }, new: { bankn: b.BANKN.replace(/\d/g, (x, i) => i < 3 ? x : String(r.int(0, 9))) } } }).ok; };
  const here = (list, t, d) => list.filter(u => sys.allowed(u, t) && W.canAct(h, u, d)), quiet = v => !used.has(v.lifnr) && !db.one('LFA1', { LIFNR: v.lifnr }).CONFS && !isOpen(db, v.lifnr);

  // --- A clerk of the master data has a second login with the right to confirm, given for the closing of a year and never taken back
  const leaving = new Set((sys.staff?.plan ?? []).flatMap(x => [x.leaver?.id, x.mover?.id])), clerk = U.masterData?.find(u => !leaving.has(u) && !leaving.has(h.sys.staff?.who?.(u, 'FK02', last) ?? u)), other = U.masterData?.find(u => u !== clerk);
  if (clerk && pool.length) { let second; const has = O.second = new Map(), give2 = user => at(addDays(c.start, long ? Math.round(days * r.int(15, 27) / 100) : 6), clock(9, 11), e => { if (!W.canAct(h, user, e.date)) return;
    const a = db.one('ADRP', { PERSNUMBER: db.one('USR21', { BNAME: user }).PERSNUMBER }); for (let i = 2; ; i++) if (!db.count('USR02', { BNAME: user.slice(0, 11) + i })) { second = user.slice(0, 11) + i; break; } has.set(user, second);
    login(sys, e, { id: second, first: a.NAME_FIRST, last: a.NAME_LAST, cls: 'FINANCE', title: 'Stand-in for the closing' }); give(sys, e, second, ['Z_CA_BASIC', 'Z_FI_VENDOR_CONFIRM']); profiles(sys, c, second); }); give2(clerk); if (other && long && !leaving.has(other)) give2(other);
    const own = (e, user, name = user) => { const second = has.get(name) ?? has.get(clerk); if (!second || !W.canAct(h, has.has(name) ? name : clerk, e.date) || !W.canAct(h, user, e.date)) return; const v = pool.find(quiet); if (!v) return; used.add(v.lifnr); O.hold.add(v.lifnr); if (changeBank(e, user, v.lifnr)) h.q.push(e.date, h.later(e.time), f => { run(f, 'FK08', second, { lifnr: v.lifnr }); O.hold.delete(v.lifnr); }); else O.hold.delete(v.lifnr); };
    some(7, 9, (e, i) => own(e, i % 3 === 1 && has.has(other) ? other : clerk), 0.32, 0.93); if (other) some(3, 3, (e, i) => own(e, i ? other : clerk, i || !has.has(other) ? clerk : other), 0.4, 0.88); }

  // --- Paid by hand while the new account waits for the confirmation. The look-alike is paid on the day after the confirmation.
  const pay = (e, early) => {
    const mine = new Set(usable.filter(quiet).map(v => v.lifnr)), item = r.shuffle(db.select('BSIK', { BUKRS: '1000', SHKZG: 'H', UMSKZ: '', ZLSPR: '', WAERS: 'INR', BUDAT: { op: '<=', v: e.date } }, { order: 'BELNR', fields: ['LIFNR', 'BELNR', 'GJAHR', 'BUZEI', 'WRBTR'] }).filter(x => mine.has(x.LIFNR) && x.WRBTR > 5000)); if (!item.length) return; const x = item[0], who = here(U.masterData, 'FK02', e.date)[0]; if (!who) return; used.add(x.LIFNR); O.hold.add(x.LIFNR);
    if (!changeBank(e, who, x.LIFNR)) return O.hold.delete(x.LIFNR); const confirm = f => { O.confirm(f, x.LIFNR); O.hold.delete(x.LIFNR); }; if (early) at(addDays(e.date, r.int(4, 8)), clock(), confirm); else h.q.push(e.date, h.later(e.time), confirm);
    at(addDays(e.date, 1), clock(10, 15), f => { const o = db.one('BSIK', { BUKRS: '1000', LIFNR: x.LIFNR, BELNR: x.BELNR, GJAHR: x.GJAHR, BUZEI: x.BUZEI }), by = here(U.ap, 'F-53', f.date).find(u => u !== who); if (o && by) run(f, 'F-53', by, { bukrs: '1000', lifnr: x.LIFNR, budat: f.date, bldat: f.date, amount: o.WRBTR, items: [{ belnr: x.BELNR, gjahr: x.GJAHR, buzei: x.BUZEI }] }); });
  };
  some(5, 7, e => pay(e, true)); some(3, 3, e => pay(e, false));

  // --- A new supplier gets its first order before accounts have looked at it. The other one waits.
  sys.edges ??= {}; const TRADES = [['Fire Safety', 'Refill of fire extinguishers'], ['Calibration Lab', 'Calibration of gauges'], ['Sign Boards', 'Safety signs shop floor'], ['Glass Works', 'Window panes office'], ['Pump Service', 'Overhaul of water pump'], ['Carpentry', 'Shelves for tool room'], ['Hose Mart', 'Air hoses and couplings'], ['Elevators', 'Service of goods lift'], ['Uniforms', 'Overalls for the shop'], ['Water Tankers', 'Tanker water for test bay'], ['Battery House', 'Batteries for forklifts']], trades = r.shuffle(TRADES);
  const buy = (e, v, text) => {
    const buyer = here(U.buyers, 'ME21N', e.date)[0]; if (!buyer) return; const value = r.int(80, 420) * 100, x = run(e, 'ME21N', buyer, { bsart: 'NB', bukrs: '1000', ekorg: '1000', ekgrp: '002', lifnr: v.lifnr, bedat: e.date, items: [{ txz01: text, matkl: '09003', menge: 1, meins: 'LE', netpr: value, werks: '1010', eindt: addDays(e.date, 14), mwskz: 'V0', knttp: 'K', kostl: r.pick(O.centres('1000')), hkont: '0000417000' }] }); if (!x.ok) return; const { ebeln } = x.result;
    const goods = f => h.plan(f, r.int(5, 14), g => { const y = h.run(g, 'MIGO', U.warehouse['1010'][0], { bwart: '101', budat: g.date, bldat: g.date, items: [{ ebeln, ebelp: '00010', menge: 1 }] }); if (y.ok) h.plan(g, r.int(3, 9), k => h.run(k, 'MIRO', h.mostly(U.ap), { bukrs: '1000', lifnr: v.lifnr, bldat: k.date, budat: k.date, xblnr: `N-${k.date.slice(2, 6)}${r.int(10, 99)}`, items: [{ ebeln, ebelp: '00010', menge: 1, wrbtr: value, mwskz: 'V0', lfbnr: y.result.mblnr, lfgja: y.result.mjahr, lfpos: '0001' }] })); });
    if (db.one('EKKO', { EBELN: ebeln }).FRGKE === 'B' && h.release) h.release(e, { ebeln, bukrs: '1000' }, goods); else goods(e);
  };
  if (U.masterData?.length) { const early = long ? r.int(6, 7) : 1, all = early + (long ? 3 : 1), order = r.shuffle(Array.from({ length: all }, (_, i) => i)); for (let i = 0; i < all; i++) { const [trade, text] = trades[i], day = addDays(c.start, Math.round(days * (long ? 0.49 + 0.45 * (order[i] + r.next()) / all : 0.1 + 0.75 * (i + r.next()) / all))); vendor(h, r, day, trade, { lfm1: {}, then: (e, v) => { if (i < early) { O.slow.add(v.lifnr); at(addDays(e.date, 1), clock(), f => buy(f, v, text)); } else O.vendorReady(e, v.lifnr, f => at(addDays(f.date, 1), clock(), g => buy(g, v, text))); } }); } }

  // --- One journal entry cut into parts below the first limit, so nobody has to release it. Next to it two real entries of one day.
  if (O.accounts?.length) {
    const near = (e, t) => ({ ...e, time: pad(Math.floor((+e.time.slice(0, 2) * 60 + +e.time.slice(2, 4) + t) / 60), 2) + pad((+e.time.slice(2, 4) + t) % 60, 2) + pad(r.int(0, 59), 2) }), post = (e, x) => x.ok && O.released(e, x.result, f => h.plan(f, 1, g => O.post(g, x.result))), pair = bukrs => r.shuffle(O.centres(bukrs));
    some(6, 8, (e, no) => { const bukrs = r.pick(['1000', '1000', '2000']), words = r.pick([i => `Cost shares part ${i + 1}`, () => 'Transfer of costs', i => ['Share first half', 'Share second half', 'Rest'][i], () => `Correction ${e.date.slice(4, 6)}/${e.date.slice(0, 4)}`]), limit = sys.release?.[bukrs]?.[0], l = pair(bukrs), hkont = r.pick(O.accounts), n = r.int(2, 3); if (!limit || l.length < 2) return; for (let i = 0; i < n; i++) h.q.push(e.date, near(e, i * 4).time, f => post(f, O.entry(f, U.accountant, { bukrs, hkont, from: l[0], to: l[1], amount: Math.round(limit * (0.68 + r.next() * 0.29) / 50) * 50, sgtxt: words(i) }))); });
    some(3, 4, e => { const limit = sys.release?.['1000']?.[0], l = pair('1000'), hkont = r.pick(O.accounts); if (!limit || l.length < 4) return; for (let i = 0; i < 2; i++) h.q.push(e.date, near(e, i * 5).time, f => post(f, O.entry(f, U.accountant, { hkont, from: l[2 * i], to: l[2 * i + 1], amount: Math.round(limit * (0.6 + r.next() * 0.3) / 50) * 50, sgtxt: 'Cost shares of the month' }))); });
    // --- Refused, left parked, and posted another way by the same person. The usual case, corrected and released, is in the everyday entries.
    some(6, 8, e => {
      const up = sys.release?.['1000'], l = pair('1000'), hkont = r.pick(O.accounts); if (!up || l.length < 2) return; const amount = Math.round(up[0] * (1.1 + r.next() * 2.4) / 50) * 50, sgtxt = r.pick(['Transfer of costs', 'Costs of the wrong centre', 'Share of repair', 'Costs taken over']);
      O.next = { ask: x => W.plan(h, x.id, (f, a) => h.run(f, 'SBWP', a.user, { item: x.id, how: 'reject', text: r.pick(['Not without the calculation of the plant', 'Please send the papers first', 'The other department does not agree', 'Wrong month']) }), { wait: r.int(0, 2) }),
        change: x => { const by = W.who(db, x.id, x.date).agents[0]; const go = (f, n = 0) => { if (!W.canAct(h, by, f.date)) return n < 20 && at(addDays(f.date, 1), clock(), g => go(g, n + 1)); run(f, 'FB50', by, { bukrs: '1000', budat: f.date, bldat: f.date, text: sgtxt, items: [{ hkont, kostl: l[0], shkzg: 'S', wrbtr: amount }, { hkont, kostl: l[1], shkzg: 'H', wrbtr: amount }] }); }; at(addDays(x.date, r.int(1, 5)), clock(), f => go(f)); } };
      try { O.entry(e, U.accountant, { hkont, from: l[0], to: l[1], amount, sgtxt }); } finally { O.next = null; }
    }, long ? 0.5 : 0.1, long ? 0.93 : 0.86);
  }

  // --- Leave: taken without a request, approved when it had begun, approved by a colleague. O.leave asks O.odd for each earned leave that somebody wishes; the numbers of the cases are drawn before.
  if (hr) {
    const turn = new Map(), free = r.shuffle(Array.from({ length: long ? Math.min(210, Math.round(days / 2)) : 14 }, (_, i) => i + 6)); for (const kind of ['none', 'late', 'other']) for (let n = long ? r.int(7, 9) : 1; n > 0; n--) turn.set(free.pop(), kind); let n = 0; const wait = [], asked = new Set(); // who approved is only in the work item, and those of the first months are in the archive after two years
    const rd = h.rng.fork('problems/leave'), due = long ? Array.from({ length: rd.int(7, 9) }, () => addDays(last, -rd.int(45, 380))).sort() : [];
    const seats = new Set(db.query("SELECT OBJID o FROM HRP1001 WHERE OTYPE='S' AND RSIGN='A' AND RELAT='012'").map(x => x.o)), admin = () => r.pick(U.by.hradmin), clerks = d => hr.staff.filter(p => p.user && !p.left && !seats.has(p.plans) && W.canAct(h, p.user, d) && W.canAct(h, p.user, addDays(d, 1)) && sys.allowed(p.user, 'SBWP'));
    O.odd = (e, p, own) => {
      const k = turn.get(++n); if (k && !(long && k === 'other')) wait.push(k); while (due[0] <= e.date) { due.shift(); wait.unshift('other'); } if (!wait.length) asked.add(p.pernr); if (!wait.length || own.days > 5 || own.begda < addDays(e.date, 3)) return false; const w = wait.findIndex(k => k !== 'none' || asked.has(p.pernr)), kind = w < 0 ? null : wait.splice(w, 1)[0], x = { ...own, pernr: p.pernr };
      asked.add(p.pernr); if (!kind) return false;
      if (kind === 'none') { at(addDays(own.endda, r.int(1, 6)), clock(), f => h.run(f, 'PA61', admin(), { list: [x] })); return true; }
      if (kind === 'late') { O.send(e, p.user, own, { late: r.int(1, 4) }); return true; }
      const list = clerks(e.date).filter(y => y.dept !== p.dept && y.bukrs === p.bukrs); if (!list.length) { wait.unshift(kind); return false; } if (!O.send(e, p.user, own, { to: r.pick(list).user }).ok) { wait.unshift(kind); return false; } return true;
    };
    // --- Nobody has answered for weeks. Some requests are only some days old.
    if (long) { const m = r.int(7, 8), asks = new Set(); for (let i = 0; i <= m + 2; i++) at(addDays(last, i < m ? -r.int(24, 48 + 5 * i) : -r.int(2, 5)), clock(), e => { const p = r.pick(clerks(e.date).filter(y => !asks.has(y.pernr) && W.superior(db, y.user, e.date) && W.pernrOf(db, y.user, e.date) === y.pernr)); if (!p) return; asks.add(p.pernr); const b = workday(addDays(last, r.int(6, 40))), n = r.int(1, 3); let end = b; for (let j = 1; j < n; j++) end = workday(addDays(end, 1)); O.send(e, p.user, { awart: '0100', begda: b, endda: end, days: n }, { never: true }); }); }
  }
}
