// What people opened without posting anything, and which reports ran. Transactions that posted something are already counted by sys.run().
import { addDays, pad, weekday } from '../core/util.js';

// The year of the company: closing in March and April, holidays in May, the festivals of October and November.
const SEASON = { '01': 1.01, '02': 0.97, '03': 1.2, '04': 1.13, '05': 0.92, '06': 0.96, '07': 1.05, '08': 0.94, '09': 1.07, 10: 0.91, 11: 0.88, 12: 1 };
// How often a screen is opened for one posting: some leave without saving, look something up in it or begin again.
const TRIES = { ME21N: 1.7, ME22N: 1.8, ME51N: 1.5, MIGO: 1.35, MIRO: 1.5, VA01: 1.45, VA02: 1.7, VL02N: 1.25, CO11N: 1.1, CO15: 1.1, MIGO_GO: 1.1, MB26: 1.1, 'F-28': 1.2, FB60: 1.3, FB50: 1.5, 'F-53': 1.4, IW31: 1.4, IW32: 1.6, IW41: 1.1, CO02: 1.6, MM02: 1.6, FK02: 1.6, XD02: 1.6, PA30: 1.5, KO88: 1.1 };
const heavy = { ME23N: 110, MMBE: 60, FBL1N: 120, FB03: 95, MIR4: 80, FBL3N: 60, ME2L: 40, MB51: 45, VA03: 60, CO03: 50, MD04: 45, FBL5N: 60 };

export function usage(sys, c) {
  const rng = sys.rng.fork('usage'), U = sys.users, months = [], unused = new Set(sys.unusedTcodes || []), end = sys.now || c.end, first = c.start.slice(0, 6), days = {};
  for (let d = c.start; d <= end; d = addDays(d, 1)) { const m = d.slice(0, 6); if (months.at(-1) !== m) months.push(m); days[m] = (days[m] || 0) + (weekday(d) ? 1 : 0); }
  for (const k of [...sys.usage.keys()]) if (k.split('|')[3] < first) sys.usage.delete(k); // older months are deleted by the collector
  const level = new Map(), dialog = new Set(sys.db.query("SELECT BNAME b FROM USR02 WHERE USTYP='A'").map(x => x.b)), posted = [...sys.usage].filter(([k]) => k[0] === 'T').map(([k, n]) => [...k.split('|'), n]);
  // How much somebody works in a month: people differ, and they are ill or on leave now and then.
  const mood = new Map(), much = (u, m) => { const k = u + m; if (!mood.has(k)) { if (!level.has(u)) level.set(u, 0.45 + rng.next() * 1.2); mood.set(k, level.get(u) * (rng.chance(0.025) ? 0 : rng.chance(0.11) ? 0.3 + rng.next() * 0.4 : 0.8 + rng.next() * 0.4) * SEASON[m.slice(4)] * days[m] / 26); } return mood.get(k); };
  for (const m of months) {
    const then = sys.staff?.on(m + '15') ?? { users: U, show: sys.displayTcodes || {} }, V = then.users, list = x => x === 'batch' ? [V.batch] : x === 'warehouse' ? Object.values(V.warehouse).flat() : x === 'controller' ? [V.controller] : V[x] ? [].concat(V[x]) : [V.batch];
    for (const [t, who] of Object.entries(then.show)) if (!unused.has(t)) for (const u of who) { const f = much(u, m); if (f && rng.chance(0.88) && sys.allowed(u, t)) sys.use('T', t, u, m + '15', Math.max(1, Math.round((heavy[t] || 12) * (0.6 + rng.next() * 0.8) * f))); }
    for (const p of sys.programs || []) {
      const r = p.runs; if (!r?.perMonth || (r.months && !r.months.includes(+m.slice(4)))) continue;
      const us = list(r.users), n = Math.max(1, Math.round(r.perMonth * (0.7 + rng.next() * 0.6) * (r.months ? 1 : SEASON[m.slice(4)] * days[m] / 26))), few = rng.shuffle(us).slice(0, Math.max(1, Math.ceil(us.length * 0.6)));
      few.forEach((u, i) => { const k = Math.floor(n / few.length) + (i < n % few.length ? 1 : 0); if (!k) return; const via = p.tcode || p.calledBy || r.job || ''; sys.use(p.kind || 'R', p.name, u, m + '15', k, via); if (p.tcode) sys.use('T', p.tcode, u, m + '15', k); });
    }
  }
  for (const [, t, u, m, , n] of posted) if (dialog.has(u) && days[m]) { const more = Math.round(n * ((TRIES[t] || 1.3) - 1) * (0.5 + rng.next())) + (rng.chance(0.4) ? rng.int(1, 3) : 0); if (more) sys.use('T', t, u, m + '15', more); }
  everybody(sys, c);
}

/* What every user does: the menu after the logon, messages, print lists, authorization errors. Can be called again when more people have worked.
   The last logon follows from the last day somebody did something. */
export function everybody(sys, c) {
  const { db } = sys, rng = sys.rng.fork('everybody'), end = sys.now || c.end, seen = new Map(), months = new Map(), users = new Map(db.query("SELECT BNAME b, USTYP t, GLTGV v, GLTGB w, UFLAG l, ERDAT e FROM USR02").map(x => [x.b, x])), done = sys.usage;
  for (const [k, n] of done) { const [kind, , u, m] = k.split('|'); if (!seen.has(u) || seen.get(u) < m) seen.set(u, m); if (kind === 'T' && users.get(u)?.t === 'A' && m >= c.start.slice(0, 6)) { const x = u + '|' + m; months.set(x, (months.get(x) || 0) + n); } }
  const failed = new Map(); for (const f of sys.failed) if (f.message.startsWith('S#077')) { const x = f.user + '|' + f.date.slice(0, 6); failed.set(x, (failed.get(x) || 0) + 1); }
  for (const [x, n] of months) { const [u, m] = x.split('|'); if (done.has(`T|SESSION_MANAGER|${u}|${m}|`)) continue; const on = Math.max(1, Math.min(48, Math.round(Math.min(26, 4 + n / 6) * (0.8 + rng.next() * 0.7)))), d = m + '15', may = t => sys.allowed(u, t);
    sys.use('T', 'SESSION_MANAGER', u, d, on); if (may('SP02') && rng.chance(0.55)) sys.use('T', 'SP02', u, d, rng.int(1, 14)); if (may('SBWP') && rng.chance(0.4)) sys.use('T', 'SBWP', u, d, rng.int(1, 25)); if (may('SU3') && rng.chance(0.04)) sys.use('T', 'SU3', u, d, 1);
    const no = (failed.get(x) || 0) + (rng.chance(0.14) ? rng.int(1, 3) : 0); if (no && may('SU53')) sys.use('T', 'SU53', u, d, no); }
  // Last logon, wrong passwords and the change of the password every 90 days
  const known = sys.loggedOn ??= new Set(), last = new Map([...(sys.staff?.plan ?? []).map(p => [p.leaver.id, p.last]), ...(sys.legacy?.left ?? []).map(x => [x.id, x.to])]), was = new Map(db.query("SELECT BNAME||MODDA k, 1 n FROM USH02").map(x => [x.k, 1]));
  for (const [u, m] of seen) { const x = users.get(u); if (!x || known.has(u)) continue; known.add(u); const day = sys.staff?.seen.get(u) ?? '', guess = m === end.slice(0, 6) ? addDays(end, -rng.int(0, Math.min(5, +end.slice(6) - 1))) : m + pad(rng.int(10, 28), 2), out = last.get(u);
    const TRDAT = [out && out <= end ? out : [guess, day].sort()[1], end].sort()[0], set = { TRDAT, LTIME: pad(rng.int(8, 18), 2) + pad(rng.int(0, 59), 2) + pad(rng.int(0, 59), 2) };
    if (x.t === 'A') { let d = [addDays(TRDAT, -rng.int(3, 88)), x.e].sort()[1]; set.PWDCHGDATE = d; if (!x.l && rng.chance(0.04)) set.LOCNT = rng.int(1, 3); for (; d > c.start && d > x.e; d = addDays(d, -rng.int(76, 91))) if (!was.has(u + d)) { was.set(u + d, 1); db.insert('USH02', { BNAME: u, MODDA: d, MODTI: pad(rng.int(8, 11), 2) + pad(rng.int(0, 59), 2) + pad(rng.int(0, 59), 2), MODBE: u, GLTGV: x.v, GLTGB: '99991231', USTYP: 'A' }); } }
    db.update('USR02', { BNAME: u }, set); }
}
