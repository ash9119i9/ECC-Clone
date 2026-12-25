// Users and roles of the new plants. A role that is restricted to a plant is derived for each plant (Z_MM_WAREHOUSE_1110 from Z_MM_WAREHOUSE), as in the normal plants. The users are not in the lists of the normal company (sys.users), so its work stays with its own people.
import { pad, addDays } from '../../core/util.js';
import { creator } from '../sales/late.js';
import { put } from '../kit.js';
import { build } from '../../landscape/abap/catalogue.js';
import { team } from '../../landscape/custom.js';
import { person, workday } from './places.js';
import { customizing, employees } from './hr.js';
const OPEN = '99991231', cap = s => s.toUpperCase().replace(/[^A-Z]/g, '');
/* Jobs in a plant: [field in sys.group, title, class, people at weight 1 in a factory, distribution centre, service plant, roles]. */
export const JOBS = [
  ['planthead', { factory: 'Plant head', dc: 'Depot manager', service: 'Service centre head' }, 'MANAGEMENT', 1, 1, 1, 'Z_MM_PO_RELEASE_PH Z_MM_PR_RELEASE_2 Z_MM_RELEASE_SUBST Z_CA_MANAGER'],
  ['planner', 'Production planner', 'PLANT', 2, 1, 1, 'Z_PP_PLANNER Z_PP_ORDER_PLANNING'],
  ['scheduler', 'Production scheduler', 'PLANT', 2, 0, 1, 'Z_PP_SCHEDULER Z_PP_ORDER_PLANNING'],
  ['warehouse', 'Stores assistant', 'STORES', 4, 4, 3, 'Z_MM_WAREHOUSE Z_PP_STORES Z_MM_STOCK_COUNT'],
  ['operator', 'Shift supervisor', 'PLANT', 4, 0, 2, 'Z_PP_CONFIRMATION'],
  ['qa', 'Quality inspector', 'QUALITY', 2, 1, 1, 'Z_QM_PRODUCTION Z_QM_INSPECTION'],
  ['buyer', 'Purchase officer', 'PURCHASING', 2, 1, 1, 'Z_MM_BUYER'],
  ['requester', 'Shop engineer', 'PLANT', 4, 2, 2, 'Z_MM_REQUESTER'],
  ['maintenance', 'Maintenance engineer', 'PLANT', 3, 1, 1, 'Z_PM_PLANNER Z_PM_SUPERVISOR Z_PM_TECHNICIAN Z_PM_MASTERDATA'],
  ['sales', 'Sales officer', 'SALES', 2, 3, 3, 'Z_SD_ORDER'],
  ['shipping', 'Dispatch assistant', 'STORES', 2, 3, 1, 'Z_SD_SHIPPING'],
];
const SHORT = { Z_PP_ORDER_PLANNING: 'Z_PP_ORDER_PLAN' };

// Writes a user with address and roles. roles: names; from: first day
export function user(sys, r, { first, last, title, cls, roles, from, by, adrnr, end, id }) {
  const { db } = sys, base = (first[0] + cap(last)).slice(0, 12), free = x => !db.count('USR02', { BNAME: x }) && !sys.group.taken.has(x); id ??= free(base) ? base : null; if (!id) { const two = (cap(first).slice(0, 2) + cap(last)).slice(0, 12); id = free(two) ? two : null; for (let n = 2; !id; n++) { const x = base.slice(0, n > 9 ? 10 : 11) + n; if (free(x)) id = x; } }
  const k = { OBJECT: 'ADRP', NRRANGENR: '01' }, nr = pad(+db.one('NRIV', k).NRLEVEL + 1, 10); db.update('NRIV', k, { NRLEVEL: pad(+nr, 20) }); const trdat = addDays(end, -r.int(0, 9)), clock = () => `${pad(r.int(8, 18), 2)}${pad(r.int(0, 59), 2)}${pad(r.int(0, 59), 2)}`, changed = addDays(trdat, -r.int(4, 85));
  db.insert('USR02', { BNAME: id, GLTGV: from, GLTGB: OPEN, USTYP: 'A', CLASS: cls, UFLAG: 0, ANAME: by, ERDAT: from, TRDAT: trdat, LTIME: clock(), CODVN: 'H', PWDCHGDATE: changed > from ? changed : from, PWDSTATE: 0 });
  db.insert('USR21', { BNAME: id, PERSNUMBER: nr, ADDRNUMBER: adrnr, KOSTL: '', IDADTYPE: 0 });
  db.insert('ADRP', { PERSNUMBER: nr, DATE_FROM: '00010101', DATE_TO: OPEN, NAME_FIRST: first, NAME_LAST: last, NAME_TEXT: `${first} ${last}`, PROFESSION: title, LANGU: 'E', NAMCOUNTRY: 'IN', MC_NAMEFIR: first.toUpperCase(), MC_NAMELAS: last.toUpperCase().slice(0, 25), PERSORIGIN: 'SU01' });
  for (const n of [...roles, 'Z_CA_BASIC']) grant(sys, id, n, from, clock()); return id;
}
const profile = (db, role) => db.select('AGR_1251', { AGR_NAME: role }, { fields: ['AUTH'], order: 'COUNTER', limit: 1 })[0]?.AUTH.slice(0, 10) || '';
export function grant(sys, id, role, from, time = '101500') { const { db } = sys; if (db.count('AGR_USERS', { AGR_NAME: role, UNAME: id })) return; const made = db.one('AGR_DEFINE', { AGR_NAME: role })?.CREATE_DAT || from, on = made > from ? made : from; put(sys, 'AGR_USERS', { AGR_NAME: role, UNAME: id, FROM_DAT: on, TO_DAT: OPEN, CHANGE_DAT: on, CHANGE_TIM: time }); put(sys, 'UST04', { BNAME: id, PROFILE: profile(db, role) }); sys.agrCache.clear(); }

// The role of one plant. Everything is as in the role it is derived from, only the plant is filled in. Transactions that nobody of the normal company runs with this role are left out
function derived(sys, r, parent, p, by) {
  const { db } = sys, name = `${SHORT[parent] || parent}_${p.werks}`; if (db.count('AGR_DEFINE', { AGR_NAME: name })) return name;
  const x = db.one('AGR_DEFINE', { AGR_NAME: parent }); if (!x) return ''; const on = addDays(p.since, r.int(-25, -3)), later = addDays(on, r.int(300, 1500)), changed = later < sys.group.start ? later : on, clock = () => `${pad(r.int(9, 18), 2)}${pad(r.int(0, 59), 2)}${pad(r.int(0, 59), 2)}`;
  const start = on > x.CREATE_DAT ? on : x.CREATE_DAT; put(sys, 'AGR_DEFINE', { AGR_NAME: name, PARENT_AGR: parent, CREATE_USR: by(start), CREATE_DAT: start, CREATE_TIM: clock(), CHANGE_USR: by(changed > start ? changed : start), CHANGE_DAT: changed > start ? changed : start, CHANGE_TIM: clock() });
  const t = db.select('AGR_TEXTS', { AGR_NAME: parent, SPRAS: 'E', LINE: 0 })[0]?.TEXT || parent; put(sys, 'AGR_TEXTS', { AGR_NAME: name, SPRAS: 'E', LINE: 0, TEXT: `${t}, ${p.werks}`.slice(0, 80) });
  const pro = 'T-R8' + pad(sys.group.profile = (sys.group.profile ?? 570000) + r.int(2, 9), 6); for (const { MANDT, ...a } of db.select('AGR_1251', { AGR_NAME: parent }, { order: 'COUNTER' })) db.insert('AGR_1251', { ...a, AGR_NAME: name, AUTH: pro + a.AUTH.slice(10) });
  for (const { MANDT, ...a } of db.select('AGR_TCODES', { AGR_NAME: parent })) db.insert('AGR_TCODES', { ...a, AGR_NAME: name }); for (const { MANDT, ...a } of db.select('AGR_1250', { AGR_NAME: parent })) put(sys, 'AGR_1250', { ...a, AGR_NAME: name, AUTH: pro + String(a.AUTH || '').slice(10) });
  put(sys, 'AGR_1252', { AGR_NAME: name, COUNTER: 1, VARBL: '$WERKS', LOW: p.werks }); return name;
}
// A name that nobody in the new plants has yet
export function fresh(r, regio, G) { G.names ??= new Set(); for (let i = 0; ; i++) { const x = person(r, regio), k = `${x.first} ${x.last}`; if (G.names.has(k) && i < 40) continue; G.names.add(k); return x; } }
function master(sys, c) {
  const { db } = sys, G = sys.group, r = sys.rng.fork('group/03/users'), by = d => creator(c, r, d, 'basis'); G.start = c.start; G.taken = new Set(team(build(sys.seed), c.end).map(t => t.id)); // the developers get their users later
  G.staff = []; // everybody who works in the new plants and has a user: { user, first, last, job, werks, from }
  const byPlant = new Set(db.query(`SELECT DISTINCT "AGR_NAME" n FROM "AGR_1251" WHERE "LOW"='$WERKS'`).map(x => x.n));
  for (const p of G.plants) {
    p.users = {}; p.roles = {}; const at = { factory: 3, dc: 4, service: 5 }[p.kind];
    for (const job of JOBS) {
      const [field, t, cls] = job, n = job[at] && Math.max(field === 'planthead' ? 1 : field === 'warehouse' || field === 'operator' ? 2 : 1, Math.round(job[at] * (field === 'planthead' ? 1 : Math.sqrt(p.weight)))), title = t[p.kind] || t; p.users[field] = [];
      const roles = p.roles[field] = job[6].split(' ').map(x => byPlant.has(x) ? derived(sys, r, x, p, by) : db.count('AGR_DEFINE', { AGR_NAME: x }) ? x : '').filter(Boolean);
      for (let i = 0; i < n; i++) { const who = fresh(r, p.regio, G), from = workday(i === 0 ? addDays(p.since, -r.int(0, 20)) : addDays(p.since, r.int(0, Math.max(30, +c.start.slice(0, 4) * 365 - +p.since.slice(0, 4) * 365 - 200)))), id = user(sys, r, { ...who, title, cls, roles: field !== 'warehouse' || i > 1 ? roles : i ? [...roles, 'Z_MM_STOCK_CONTROL'] : roles.map(x => x === 'Z_MM_STOCK_COUNT' ? 'Z_MM_STOCK_CONTROL' : x), from, by: by(from), adrnr: p.adrnr, end: c.end }); p.users[field].push(id); G.staff.push({ user: id, ...who, job: field, title, werks: p.werks, from }); }
    }
    // Where a plant has no person for a job, a neighbour of the same plant does it
    for (const [a, b] of [['planner', 'warehouse'], ['scheduler', 'planner'], ['operator', 'warehouse'], ['qa', 'warehouse'], ['shipping', 'warehouse'], ['maintenance', 'requester'], ['buyer', 'requester']]) if (!p.users[a].length) { p.users[a] = [...p.users[b]]; for (const id of p.users[b]) for (const n of p.roles[a]) grant(sys, id, n, p.since); }
  }
  // Their display transactions are used as in the normal company
  const shows = sys.displayTcodes || {}, tcodes = new Map(); for (const s of G.staff) for (const { AGR_NAME: n } of db.select('AGR_USERS', { UNAME: s.user })) { let t = tcodes.get(n); if (!t) tcodes.set(n, t = db.select('AGR_1251', { AGR_NAME: n, OBJECT: 'S_TCODE' }).map(x => x.LOW)); for (const x of t) if (shows[x] && !shows[x].includes(s.user)) shows[x].push(s.user); }
  const names = r.fork('names'); employees(sys, c, p => fresh(names, p.regio, G));
}
function verify(sys, c, assert) {
  const { db } = sys, area = sys.group.plants.map(p => `'${p.werks}'`).join(','); assert.deepEqual(db.query(`SELECT o."PERNR" FROM "PA0001" o LEFT JOIN "CSKS" k ON k."MANDT"=o."MANDT" AND k."KOKRS"='1000' AND k."KOSTL"=o."KOSTL" WHERE o."WERKS" IN (${area}) AND (k."WERKS" IS NULL OR k."WERKS"<>o."WERKS")`), []);
  for (const p of sys.group.plants) for (const [k, l] of Object.entries(p.users)) { assert.ok(l.length, `no ${k} in ${p.werks}`); for (const u of l) assert.ok(db.count('AGR_USERS', { UNAME: u }) > 1, `${u} has no role`); }
}
// Transactions in the roles of one plant that nobody there ran, as in truth/KINDS.md
function derive(sys) {
  const { db } = sys, ran = new Set([...sys.usage.keys()].map(k => k.split('|')).filter(k => k[0] === 'T').map(k => k[2] + '|' + k[1])), known = new Set(sys.truth.filter(t => t.kind === 'ROLE_UNUSED_TCODE').map(t => t.key));
  for (const role of new Set(sys.group.plants.flatMap(p => Object.values(p.roles).flat().filter(x => x.endsWith('_' + p.werks))))) {
    const members = db.select('AGR_USERS', { AGR_NAME: role }, { fields: ['UNAME'] }).map(x => x.UNAME); if (!members.length) continue;
    for (const { LOW: t } of db.select('AGR_1251', { AGR_NAME: role, OBJECT: 'S_TCODE' }, { order: 'LOW', fields: ['LOW'] })) { const key = `${role}/${t}`; if (known.has(key) || members.some(u => ran.has(u + '|' + t))) continue; known.add(key); sys.truth.push({ kind: 'ROLE_UNUSED_TCODE', sub: 'access', key, objects: [role, t], fact: `Role ${role} contains ${t}, which nobody with this role ran in the two years`, expected: 'remove', note: 'AGR_1251 S_TCODE' }); }
  }
}
export default { customizing, master, derive, verify };
