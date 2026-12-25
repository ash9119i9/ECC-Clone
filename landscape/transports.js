// Twelve years of transport requests with their tasks, versions, notes, support packages and changes to SAP's own programs.
import { tables, custom } from '../core/dictionary.js';
import { addDays, pad, weekday } from '../core/util.js';
import { packageOf, inTeam, team } from './custom.js';
import { functionGroups } from './abap/catalogue.js';

const MODS = [['PROG', 'SAPFM06P', 'PRUEFEN_KOPF', 'Purchase order print: payment terms text'], ['PROG', 'RFFOUS_T', 'ZAHLUNGSTRAEGER', 'Payment medium: bank reference'], ['PROG', 'RM07MLBS', 'DATENAUSGABE', 'Stock list: extra column'], ['PROG', 'SAPMM07M', 'BUCHEN_AUSFUEHREN', 'Goods movement: delivery note is compulsory']];
// The form that was changed in the user exits of SAP's own programs
const EXIT_FORM = { MV45AFZZ: 'USEREXIT_SAVE_DOCUMENT_PREPARE', MV50AFZ1: 'USEREXIT_SAVE_DOCUMENT_PREPARE', RV60AFZZ: 'USEREXIT_NUMBER_RANGE' };
// Maintenance views of tables. A change in SM30 goes into the request under the name of the view.
const VIEW = { T001L: 'V_T001L', T023: 'V023', T024: 'V_024', T024D: 'V_T024D', T052: 'V_T052', T003: 'V_T003', TVBUR: 'V_TVBUR', TVRO: 'V_TVRO', T151: 'V_T151', TVAG: 'V_TVAG', T169G: 'V_169G', T001B: 'V_T001B' };
// Settings that change again and again: text|tables. {x} is a number or month. A date in front: only from then, a date with a minus: only until then.
const CUST = `FI|New G/L account {n}|SKB1 SKA1
FI|Document type and number range {y}|T003 NRIV
FI|Tax code for GST rate change|T007A T007S|20170601
FI|VAT {v} percent, tax code|T007A T007S|-20170630
FI|CST against C form|T007A T007S|-20170630
FI|Excise duty accounts|T030K|-20170630
FI|Service tax code and cess|T007A T007S|-20170630
FI|House bank account|T012 T012K
FI|Payment terms|T052 T052U
FI|Payment program: bank order|T042A T042I
FI|Withholding tax section {n}|T059Z
FI|Field status variant for a/c group|T004V
FI|Dunning procedure|T047A
FI|User tolerance|T043T
FI|Posting period variant|T001B
MM|New storage location|T001L
MM|Material group {n}|T023 T023T
MM|Purchasing group|T024
MM|Tolerance keys invoice|T169G
MM|Movement type reason codes|T157D T157E
MM|Release strategy limit|T16FS AUSP
MM|Account determination valuation class|T030
MM|Partner roles vendor|TPAER
MM|Text types purchase order|T166K
SD|New sales office|TVBUR
SD|Pricing condition ZDIS|T685A T683S
SD|Copy control delivery to billing|TVCPFLP
SD|Item category for free goods|TVAP
SD|Route {n}|TVRO
SD|Output type invoice|TNAPR NACH
SD|Reason for rejection|TVAG
SD|Customer group|T151
PP|Order type rework|T003O
PP|MRP controller|T024D
PP|Shift program|TC37A
PP|Scheduling parameters|T436A
PP|Confirmation parameters|TCORU
CO|Cost element group|SETLEAF
CO|Settlement profile|TKB1A
CO|Costing sheet overhead rate {y}|T683S A136
CO|Assessment cycle {y}|T811C
PM|Notification type|TQ80
PM|Order type and settlement|T350
PM|Catalog profile|T352B
HR|Wage type {n}|T512Z
HR|Holiday calendar {y}|THOCI
HR|Absence type|T554S
QM|Inspection type settings|TQ32
WM|Storage type search|T334T
BC|Printer|TSP03D
BC|Table authorization group|TDDAT
BC|Number range object|TNRO`.split('\n').map(l => { const [a, t, x, when = ''] = l.split('|'); return [a, t, x.split(' ').filter(y => tables[y]), when]; }).filter(x => x[2].length);
const NOTES = 'ME21N: conditions are lost after copy|MIGO: short dump in list display|MIRO: wrong tax base for returns|F110: payment advice printed twice|FBL1N: layout is not saved|MB5S: wrong value for services|CO11N: actual activity posted twice|VA02: delivery block is lost|VF04: runtime with many orders|India: withholding tax certificate|F.13: runtime|MD04: planned order not shown|IW32: status is not updated|KO88: settlement stops|PA30: dump for new hires|WE02: selection by date|MB51: performance|AFAB: posting for closed year|ME59N: order without price|KSU5: wrong receiver|S_ALR_87012357: rounding'.split('|'), GST = ['GST: tax code in credit memo', 'GST: invoice number longer than 16 characters', 'GST: reverse charge in FB60', 'GST India: place of supply'];
// Numbers grew by about 145,000 a year and stood just below 2 million in early 2014.
const newest = d => 1955000 + Math.round((+d.slice(0, 4) - 2014 + (+d.slice(4, 6) - 1) / 12) * 145000);
const CORRECTS = { ME21N: ['SAPLMEPO', 'SAPLMEGUI'], MIGO: ['SAPLMIGO'], MIRO: ['SAPLMR1M'], F110: ['SAPF110S'], FBL1N: ['RFITEMAP'], CO11N: ['SAPLCORU'], VA02: ['MV45AF0B_BELEG_SICHERN', 'SAPMV45A'], VF04: ['SDBILLDL'], 'F.13': ['SAPF124'], MD04: ['SAPMM61R'], IW32: ['SAPLCOIH'], KO88: ['RKO7KO8G'], PA30: ['SAPMP50A'], WE02: ['RSEIDOC2'], MB51: ['RM07DOCS'], AFAB: ['RAPOST2000'], ME59N: ['RM06BB30'], MB5S: ['RM07MSAL'], GST: ['SAPLTAX1', 'SAPLV61A'] };

export function transports(sys, c, cat, r, { events, put, tadir, refs }) {
  const { db } = sys, objects = cat.objects, there = d => { const l = inTeam(cat, c.end, d); return l.length ? l : cat.people; }, working = d => weekday(d) === 0 ? addDays(d, 1) : d;
  const objKey = o => o.t === 'F' ? ['LIMU', 'FUNC', o.name] : o.t === 'C' ? ['R3TR', 'CLAS', o.name] : ['R3TR', 'PROG', o.name], areaOf = o => o.more ? { CA: 'BC', BW: 'BC', AA: 'FI', WM: 'MM' }[o.area] ?? o.area : /^(Z|Y)(FI|F)/.test(o.name) || o.id.startsWith('Z_FI') ? 'FI' : 'MM';
  const filled = new Map(CUST.map(x => [x, x[2].filter(t => db.count(t))])), settings = CUST.filter(x => filled.get(x).length).map(([a, t, , w]) => [a, t, filled.get(CUST.find(x => x[0] === a && x[1] === t)), w]);
  const between = (a, b) => { const n = Math.round((Date.UTC(b.slice(0, 4), b.slice(4, 6) - 1, b.slice(6)) - Date.UTC(a.slice(0, 4), a.slice(4, 6) - 1, a.slice(6))) / 864e5); return addDays(a, r.int(0, Math.max(0, n))); };
  // The first transport takes the whole program. Later ones take the part that was changed: source, texts, a screen, a menu, one method.
  const part = o => o.t === 'F' ? [['LIMU', 'FUNC', o.name]] : o.t === 'C' ? [['LIMU', 'METH', o.name.padEnd(30) + r.pick([...o.text.matchAll(/^\s*METHOD\s+([\w~]+)\s*\./gim)].map(x => x[1].toUpperCase()).concat(o.text.match(/METHOD/i) ? [] : ['MAIN']))]]
    : [r.chance(.93) || o.t === 'I' ? ['LIMU', 'REPS', o.name] : null, o.t === 'P' && o.subc !== 'M' && r.chance(.24) || o.t === 'P' && r.chance(.05) ? ['LIMU', 'REPT', o.name] : null, o.subc === 'M' && r.chance(.6) ? ['LIMU', 'DYNP', o.name.padEnd(40) + '0100'] : null, o.subc === 'M' && r.chance(.3) || o.list && r.chance(.1) ? ['LIMU', 'CUAD', o.name] : null].filter(Boolean);
  const change = o => { const l = part(o); return l.length ? l : [['LIMU', 'REPS', o.name]]; }, sapRows = [];
  // Own programs: created, corrected at once, changed over the years. A function group travels with its first function.
  const firstOf = new Map(); for (const o of [...objects].sort((a, b) => a.on < b.on ? -1 : a.on > b.on ? 1 : 0)) if (o.t === 'F' && !firstOf.has(functionGroups(o.name))) firstOf.set(functionGroups(o.name), o.id);
  for (const o of objects.filter(o => packageOf(o) !== '$TMP' && o.t !== 'I' || o.exit)) {
    const more = [o.t === 'F' && firstOf.get(functionGroups(o.name)) === o.id && ['R3TR', 'FUGR', functionGroups(o.name)], o.tcode && ['R3TR', 'TRAN', o.tcode], o.impl && ['R3TR', 'SXCI', o.impl], o.prj && ['R3TR', 'CMOD', o.prj], o.form && ['R3TR', o.script === 'F' ? 'SSFO' : 'FORM', o.form], ...(o.subc === 'M' ? objects.filter(x => x.main === o.name).map(x => ['R3TR', 'PROG', x.name]) : [])].filter(Boolean);
    const born = [o.on, o.by, `${areaOf(o)}: ${o.title}`, [EXIT_FORM[o.name] ? ['LIMU', 'REPS', o.name] : objKey(o), ...more], {}]; events.push(born); if (EXIT_FORM[o.name]) sapRows.push([o, born[4]]); if (o.chg === o.on) continue;
    for (let n = r.weighted([[0, 3], [1, 3], [2, 2], [4, 2], [8, 1]]); n > 0; n--) { const d = working(between(o.on, o.chg)), l = there(d); if (d >= o.chg) continue; events.push([d, l.includes(o.by) && r.chance(.8) ? o.by : r.pick(l), r.pick([`Change ${o.title}`, `Correction ${o.title}`, `${areaOf(o)}: ${o.title}, new field`, `Error in ${o.title}`, `${o.name} performance`, `${o.name}`, 'correction', `${areaOf(o)} ${r.int(1000, 9800)}: ${o.title}`]), change(o)]); }
    events.push([o.chg, o.by, `Change ${o.title}`, change(o)]);
  }
  const mods = r.shuffle(MODS).slice(0, r.int(2, 4)); for (const m of mods) { m.on = addDays('20140401', r.int(0, 1800)); m.by = r.pick(there(m.on)); m.row = [m.on, m.by, m[3], [['LIMU', 'REPS', m[1]]], m]; events.push(m.row); }
  // Somebody changed a list of SAP and switched the modification assistant off. Only the transport and the program header show it.
  { const q = sys.rng.fork('transports/unlogged'), up = sys.upgraded, list = q.shuffle([['RM06EL00', 'Orders by vendor: own column'], ['RM07MLBD', 'Stock on date: sum by plant'], ['RM06BA00', 'Requisition list: department'], ['RFDABL00', 'Customer changes: no prices'], ['RM07RESL', 'Reservations: sort by bin'], ['RM06EM00', 'Orders by material: old number'], ['RFKABL00', 'Vendor changes: only bank data'], ['RVKRED77', 'Credit rebuild: one area'], ['RM07MSAL', 'Stock overview: no empty lines'], ['RFDOPO00', 'Open items: sales office'], ['RM07IDIF', 'Count differences: value column'], ['RFKOPO00', 'Vendor items: buyer name']]).slice(0, q.int(6, 9)); sys.quietChanges = [];
    for (const [n, text] of list) { const d = working(addDays('20150601', q.int(0, 2900))), u = q.pick(there(d)); events.push([d, u, text, [['LIMU', 'REPS', n]]]); sys.quietChanges.push([n, d, u]); }
    // After the upgrade every registered change was looked at once more.
    const again = mods.filter(m => m.on < up), d = working(addDays(up, q.int(1, 3))); if (again.length) events.push([d, q.pick(there(d)), 'SPAU: adjust modifications after upgrade', again.map(m => ['LIMU', 'REPS', m[1]])]); }
  // Own tables, elements and own fields in SAP's tables
  for (const [n, t] of Object.entries(custom.tables)) { const x = sys.customTableDates[n], by = cat.rename(t.by); events.push([x, by, `Table ${t.text || n}`.trim(), [['R3TR', 'TABL', n], ...new Set(t.fields.filter(f => f.elem?.startsWith('ZE_')).map(f => f.elem))].flatMap(y => Array.isArray(y) ? [y] : [['R3TR', 'DOMA', y], ['R3TR', 'DTEL', y]])]); }
  for (const [n, x] of Object.entries(custom.structures)) events.push([x.on, cat.rename(x.by), `${x.table}: ${x.text}`, [['R3TR', 'TABL', n]]]);
  // What is left in the repository: packages, messages, search helps, views, workflows. One request for a day, a person and a type.
  const has = new Set(events.flatMap(e => e[3].map(x => x[1] + ' ' + x[2]))), LEFT = { DEVC: 'Package', MSAG: 'Messages', SHLP: 'Search help', VIEW: 'View', ENQU: 'Lock object', PDWS: 'Workflow', PDTS: 'Workflow task', ENHO: 'Enhancement', DOMA: 'Domain', DTEL: 'Data element', SXCI: 'BAdI implementation', CMOD: 'Enhancement project', PROG: 'Include' }, elements = Object.entries(custom.elements).flatMap(([n, x]) => ['DOMA', 'DTEL'].map(o => ({ o, n, a: cat.rename(x.by), d: '20140318' })));
  const rest = [...db.query("SELECT OBJECT o, OBJ_NAME n, AUTHOR a, CREATED_ON d FROM TADIR WHERE PGMID='R3TR' AND SRCSYSTEM='DEV' AND DEVCLASS<>'$TMP' ORDER BY 1,2"), ...elements].filter(x => !has.has(x.o + ' ' + x.n) && !(x.o === 'PROG' && has.has('REPS ' + x.n)) && LEFT[x.o]);
  for (const l of Map.groupBy(rest, x => [x.d, x.a, x.o].join()).values()) events.push([working(l[0].d), l[0].a, `${LEFT[l[0].o]} ${l.map(x => x.n).join(' ')}`.slice(0, 60), l.map(x => ['R3TR', x.o, x.n])]);
  // Settings, notes, roles
  const rate = { 2014: 420, 2015: 210, 2016: 170, 2017: 250, 2018: 150, 2019: 140, 2020: 90, 2021: 120, 2022: 110, 2023: 100, 2024: 95, 2025: 90, 2026: 80 }, admins = (sys.users?.basisTeam ?? []).map(u => [u, db.one('USR02', { BNAME: u })?.ERDAT ?? '99999999']), roles = db.query('SELECT AGR_NAME a, CREATE_DAT d FROM AGR_DEFINE ORDER BY 1'), notes = [];
  for (const [y, n] of Object.entries(rate)) for (let i = r.int(Math.round(n * .85), Math.round(n * 1.15)); i > 0; i--) {
    const d = working(between(y === '2014' ? '20140303' : y + '0102', y === c.end.slice(0, 4) ? addDays(c.end, -4) : y + '1230')), user = r.pick([...there(d), ...there(d), ...admins.filter(x => x[1] <= d).map(x => x[0])]), way = r.next();
    const made = way < .07 ? roles.filter(x => x.d < d).map(x => x.a) : []; if (made.length) { events.push([d, user, `Role ${r.pick(['change', 'new tcode', 'copy', 'authorization'])} ${r.int(100, 999)}`, r.shuffle(made).slice(0, r.int(1, 3)).map(a => ['R3TR', 'ACGR', a]), null, { KORRDEV: 'CUST', TRFUNCTION: 'W' }]); continue; }
    if (way < .15) { const NUMM = pad(newest(addDays(d, -r.weighted([[r.int(20, 200), 5], [r.int(200, 900), 4], [r.int(900, 2500), 2]]))) + r.int(-4000, 0), 10); if (notes.some(x => x.NUMM === NUMM)) continue; const text = d > '20170615' && r.chance(.18) ? r.pick(GST) : r.pick(NOTES); const n = { NUMM, text, d, user }; notes.push(n); events.push([d, user, `Note ${+NUMM} ${text}`, [['R3TR', 'NOTE', NUMM]], n]); continue; }
    const [a, text, tabs] = r.pick(settings.filter(x => !x[3] || (x[3][0] === '-' ? d <= x[3].slice(1) : d >= x[3]))), t = text.replace('{v}', () => r.pick(['5', '12.5', '13.5', '6'])).replace('{n}', () => r.int(10, 990)).replace('{y}', y); events.push([d, user, r.pick([`${a}: ${t}`, `${a}: ${t}`, `${a} ${t} ${r.pick(['1010', '1020', '2010', 'correction', 'again', 'final', 'plant head mail'])}`, t.toUpperCase(), `${a}_${user.slice(0, 3)}_${t}`]), tabs.map(x => VIEW[x] && r.chance(.8) ? ['R3TR', 'VDAT', VIEW[x], x] : ['R3TR', 'TABU', x]), null, { KORRDEV: 'CUST', TRFUNCTION: 'W' }]);
  }
  for (let i = r.int(25, 60); i > 0; i--) { const o = r.pick(objects.filter(o => packageOf(o) !== '$TMP' && o.t !== 'I' && o.on < o.chg)), d = between(o.on, o.chg); if (o) events.push([d, r.pick(there(d)), `Copy for test ${o.title}`, [objKey(o)], null, { TRFUNCTION: 'T' }]); }

  // Requests still open. Some belong to people who left: their objects stay locked.
  const open = [], gone = team(cat, c.end).filter(t => t.to), here = team(cat, c.end).filter(t => !t.to), busy = new Set();
  for (const t of r.shuffle([...gone, ...gone, ...gone]).slice(0, Math.min(gone.length * 2, r.int(9, 12)))) {
    const mine = r.shuffle(objects.filter(o => o.by === t.id && packageOf(o) !== '$TMP' && o.t !== 'I' && !busy.has(o.id))).slice(0, r.int(1, 3)); if (!mine.length) continue; mine.forEach(o => busy.add(o.id)); const last = mine.map(o => o.chg).sort().at(-1), d = between(last, t.to);
    open.push([d, t.id, r.pick([`Change ${mine[0].title}`, `${mine[0].name} do not release`, 'test', `${areaOf(mine[0])}: waiting for approval`]), mine.map(objKey), { left: t.to, objects: mine }]); }
  for (let i = r.int(3, 4); i > 0; i--) { const t = r.pick(here), o = r.pick(objects.filter(o => (o.use || o.breaks.length) && o.t === 'P' && !busy.has(o.id))); busy.add(o.id); open.push([working(addDays(c.end, -r.int(5, 40))), t.id, `Change ${o.title}`, [objKey(o)], { objects: [o] }]); }
  for (const [d, u, text, list, m] of open) events.push([d, u, text, list, m, { TRSTATUS: 'D' }]);
  // Requests that a hard case needs (areas/edges). Each is a function that gives one event, or nothing.
  for (const make of sys.moreRequests || []) { const e = make({ cat, objects, there, working, open: busy }); if (e) events.push(e); }

  let nr = 900010; const names = new Set(), clock = x => pad(x[0], 2) + pad(r.int(0, 59), 2) + pad(r.int(0, 59), 2), HOURS = [[9, 6], [10, 11], [11, 12], [12, 9], [13, 3], [14, 8], [15, 11], [16, 13], [17, 12], [18, 7], [19, 3], [20, 1]].map(([h, w]) => [[h], w]), LATE = [...HOURS, [[21], 9], [[22], 6], [[23], 3]], moment = d => clock(r.weighted(d < '20140501' ? LATE : HOURS)), before = (t, s) => { const n = Math.max(28800, +t.slice(0, 2) * 3600 + +t.slice(2, 4) * 60 + +t.slice(4) - s); return pad(Math.floor(n / 3600), 2) + pad(Math.floor(n / 60) % 60, 2) + pad(n % 60, 2); };
  // The key of a changed entry: client 100, then the key fields.
  const rowsOf = new Map(), keyOf = t => { const T = tables[t], own = T.keys.filter(k => T.byName[k].type !== 'CLNT'); if (!rowsOf.has(t)) rowsOf.set(t, own.length ? db.query(`SELECT ${own.map(k => `"${k}"`).join(',')} FROM "${t}" ORDER BY rowid LIMIT 300`) : []); const l = rowsOf.get(t), head = T.fields[0].type === 'CLNT' ? '100' : ''; if (!l.length || r.chance(.03)) return head + '*'; const x = r.pick(l); return (head + own.map(k => String(x[k]).padEnd(T.byName[k].len)).join('')).trimEnd().slice(0, 120); };
  const request = (date, time, user, text, list, x = {}) => {
    const k = `DEVK${pad(++nr, 6)}`, D = x.TRSTATUS === 'D', head = { TRFUNCTION: 'K', TRSTATUS: 'R', KORRDEV: 'SYST', AS4USER: user, AS4DATE: date, AS4TIME: time, ...x }, begun = addDays(date, D ? -r.int(0, 3) : -r.weighted([[0, 5], [1, 3], [3, 2], [9, 1], [30, 1]])), made = begun < '20140301' || !weekday(begun) ? date : begun, C = head.KORRDEV === 'CUST', birth = made === date ? before(time, r.int(3600, 9000)) : moment(made);
    const write = (n, h, t = birth) => { db.insert('E070', { TRKORR: n, ...h }); db.insert('E07T', { TRKORR: n, LANGU: 'E', AS4TEXT: text.slice(0, 60) }); db.insert('E070C', { TRKORR: n, CLIENT: C ? '100' : '' }); db.insert('E070CREATE', { TRKORR: n, CRE_DATE: made, CRE_TIME: t, CRE_USER: h.AS4USER }); };
    const items = (n, l, lock) => l.forEach(([PGMID, OBJECT, OBJ_NAME, of], i) => { const T = of ?? OBJ_NAME; db.insert('E071', { TRKORR: n, AS4POS: i + 1, PGMID, OBJECT, OBJ_NAME, OBJFUNC: ['TABU', 'VDAT'].includes(OBJECT) ? 'K' : '', LOCKFLAG: lock ? 'X' : '' }); if (l.cells?.has(T)) l.cells.get(T).forEach((TABKEY, j) => db.insert('E071K', { TRKORR: n, PGMID, OBJECT: 'TABU', OBJNAME: T, AS4POS: j + 1, MASTERTYPE: OBJECT, MASTERNAME: OBJ_NAME, VIEWNAME: of ? OBJ_NAME : '', TABKEY })); });
    if (C && !list.cells) list.cells = new Map(list.filter(y => ['TABU', 'VDAT'].includes(y[1])).map(y => [y[3] ?? y[2], [...new Set(Array.from({ length: r.weighted([[1, 5], [2, 3], [4, 1]]) }, () => keyOf(y[3] ?? y[2])))]]).filter(([t]) => tables[t].keys.length));
    write(k, { ...head, TARSYSTEM: 'QAS' }); if (!D) items(k, list); if (head.TRFUNCTION === 'T') return k;
    // Every developer has an own task. Tasks are released before the request.
    const mates = there(date).filter(u => u !== user), many = D ? 1 : list.length > 1 && mates.length && r.chance(.5) ? Math.min(list.length, r.int(2, 3)) : 1, kind = C ? 'Q' : EXIT_FORM[list[0][2]] || /^(SAP|MV|RV|RF|RM)/.test(list[0][2]) ? 'R' : 'S'; let first, t = time;
    for (let i = 0; i < many; i++) { const task = `DEVK${pad(++nr, 6)}`, mine = many === 1 ? list : list.filter((_, j) => j % many === i); if (many > 1) mine.cells = list.cells; first ??= task; if (!D) t = before(t, r.int(20, 900)); write(task, { ...head, AS4TIME: t, AS4USER: i ? r.pick(mates) : user, TRFUNCTION: kind, STRKORR: k }, i ? before(t, r.int(200, 4000)) : birth); items(task, mine, D); }
    if (D) for (const [PGMID, OBJECT, OBJ] of list) if (!names.has(OBJ)) { names.add(OBJ); put('TLOCK', { OBJECT, HIKEY: OBJ, LEN: OBJ.length, TRKORR: first, AUTHOR: user, LOKEY: OBJ }); }
    if (!D && mates.length && r.chance(.08)) { t = before(t, r.int(5, 60)); write(`DEVK${pad(++nr, 6)}`, { ...head, AS4TIME: t, TRFUNCTION: 'X', AS4USER: r.pick(mates), STRKORR: k }, before(t, r.int(60, 900))); }
    return k;
  };
  const versions = new Map();
  events.forEach(e => { e.time = moment(e[0]); });
  for (const e of events.sort((a, b) => a[0] + a.time < b[0] + b.time ? -1 : 1)) {
    const [d, u, text, list, m, x] = e, k = request(d, e.time, u, text, list, x); if (m) m.k = k;
    if (!x?.TRSTATUS && (x?.TRFUNCTION ?? 'K') === 'K') for (const [, type, name] of list) if (['PROG', 'FUNC', 'REPS', 'REPT', 'METH'].includes(type)) { const OBJTYPE = type === 'PROG' ? 'REPS' : type, v = (versions.get(OBJTYPE + name)?.v ?? 0) + 1; versions.set(OBJTYPE + name, { v, name, OBJTYPE, d, u, time: e.time }); db.insert('VRSD', { OBJTYPE, OBJNAME: name, VERSNO: v, KORRNUM: k, AUTHOR: u, DATUM: d, ZEIT: e.time, RELS: d < sys.upgraded ? '740' : '750' }); }
  }
  // Each activation counts, and most of them are never transported.
  const counted = new Set([...versions.values()].filter(x => x.OBJTYPE === 'REPS').map(x => x.name)); for (const x of versions.values()) if (x.OBJTYPE === 'REPS') { const p = db.one('TRDIR', { NAME: x.name }); if (p) db.update('TRDIR', { NAME: x.name }, { VERN: pad(Math.min(999, x.v * r.int(2, 9) + r.int(0, 6)), 6), ...(x.d > p.UDAT && { UDAT: x.d, UNAM: x.u, SDATE: x.d, IDATE: x.d }) }); }
  for (const x of db.query("SELECT NAME n FROM TRDIR WHERE VERN='000001' ORDER BY 1")) if (!counted.has(x.n) && r.chance(.8)) db.update('TRDIR', { NAME: x.n }, { VERN: pad(r.int(2, 24), 6) });
  for (const [o, m] of sapRows) if (m.k) mods.push(Object.assign(['PROG', o.name, EXIT_FORM[o.name]], { on: o.on, by: o.by, k: m.k }));
  for (const m of mods) db.insert('SMODILOG', { OBJ_TYPE: m[0], OBJ_NAME: m[1], SUB_TYPE: 'REPS', SUB_NAME: m[1], INT_TYPE: 'FORM', INT_NAME: m[2], OPERATION: 'MOD', MAIN_PROG: m[1], INCLUDE: m[1], MOD_LANGU: 'E', MOD_USER: m.by, MOD_DATE: m.on, MOD_TIME: '143000', ACTIVE: '', TRKORR: m.k });
  for (const n of notes) { const PRSTATUS = r.chance(.12) ? '' : 'E', on = CORRECTS[n.text.split(':')[0]] ?? ['SAPLTAX1']; put('CWBNTCUST', { NUMM: n.NUMM, NTSTATUS: 'A', PRSTATUS, CWBUSER: n.user });
    if (PRSTATUS && n.k) for (const p of on.slice(0, r.int(1, on.length))) db.insert('SMODILOG', { OBJ_TYPE: 'PROG', OBJ_NAME: p, SUB_TYPE: 'REPS', SUB_NAME: p, INT_TYPE: 'NOTE', INT_NAME: n.NUMM, OPERATION: 'NOTE', MAIN_PROG: p, INCLUDE: p, MOD_LANGU: 'E', MOD_USER: n.user, MOD_DATE: n.d, MOD_TIME: moment(n.d), ACTIVE: '', TRKORR: n.k }); put('CWBNTHEAD', { NUMM: n.NUMM, VERSNO: r.int(1, 9), THEMK: { M: 'MM', F: 'FI', V: 'SD', C: 'PP', G: 'FI-LOC',  I: 'FI-LOC', K: 'CO', P: 'PA', W: 'BC' }[n.text[0]] ?? 'CA' }); put('CWBNTSTXT', { NUMM: n.NUMM, VERSNO: db.one('CWBNTHEAD', { NUMM: n.NUMM }).VERSNO, LANGU: 'E', STEXT: n.text }); }
  for (const [, u, text, list, m] of open) if (m.left) sys.truth?.push({ sub: 'code', kind: 'TRANSPORT_OPEN', key: m.k, objects: [m.k, ...list.map(x => x[2])], fact: `Request ${m.k} ("${text.slice(0, 60)}") of ${u}, who left about ${m.left}, was never released. It locks ${list.map(x => x[2]).join(', ')}`, expected: 'check, then release or delete', confidence: 'high', note: 'E070-TRSTATUS D, TLOCK' });
    else sys.truth?.push({ sub: 'code', kind: 'TRANSPORT_OPEN_DECOY', key: m.k, objects: [m.k], fact: `Request ${m.k} of ${u} is a few weeks old and its owner still works here`, expected: 'normal work', confidence: 'high', note: 'E070-AS4DATE, USR02' });
}
// Release changes and support packages since the start in 2014.
export function packagesOfSap(sys, c, put, r) {
  const up = sys.upgraded = addDays('20180203', 7 * r.int(0, 60)), basis = sys.users?.basisTeam?.[0] ?? 'BASIS1';
  put('UVERS', { COMPONENT: 'SAP_APPL', NEWRELEASE: '617', STARTDATE: '20140120', STARTTIME: '200000', ENDDATE: '20140121', ENDTIME: '140000', PUTSTATUS: '+' }); put('UVERS', { COMPONENT: 'SAP_APPL', NEWRELEASE: '618', OLDRELEASE: '617', STARTDATE: up, STARTTIME: '180000', ENDDATE: addDays(up, 2), ENDTIME: '041500', PUTSTATUS: '+' }); put('UVERS', { COMPONENT: 'SAP_BASIS', NEWRELEASE: '740', STARTDATE: '20140120', ENDDATE: '20140121', PUTSTATUS: '+' }); put('UVERS', { COMPONENT: 'SAP_BASIS', NEWRELEASE: '750', OLDRELEASE: '740', STARTDATE: up, ENDDATE: addDays(up, 2), PUTSTATUS: '+' });
  const waves = [['20140125', 0, 1], ['20150815', 1, 1], ['20161112', 2, 1], [up, 3, 0], [addDays(up, 540), 4, 0], ['20210213', 5, 0], ['20230304', 6, 0], ['20250118', 7, 0]].filter(w => w[0] >= up || w[2]);
  const lines = [['SAP_APPL', '617', 'SAPK-617%INSAPAPPL', 1], ['SAP_APPL', '618', 'SAPK-618%INSAPAPPL', 0], ['SAP_BASIS', '740', 'SAPK-740%INSAPBASIS', 1], ['SAP_BASIS', '750', 'SAPK-750%INSAPBASIS', 0], ['SAP_ABA', '750', 'SAPK-750%INSAPABA', 0], ['SAP_HR', '608', 'SAPK-608%INSAPHR', 0]], top = { '617': 8, '618': 21, '740': 9, '750': 26, '608': 98 };
  for (const [COMPONENT, COMP_REL, name, old] of lines) { const mine = waves.filter(w => w[2] === old), n = COMP_REL === '608' ? 40 : top[COMP_REL], step = Math.ceil(n / mine.length); for (let i = 0; i < n; i++) { const [d] = mine[Math.floor(i / step)], sp = COMP_REL === '608' ? 59 + i : i + 1; put('PAT03', { PATCH: name.replace('%', pad(sp, 2)), SHORT_TEXT: `Support Package ${pad(sp, 2)} for ${COMPONENT} ${COMP_REL}`, STATUS: d === up ? 'U' : 'I', DELIV_DATE: addDays(d, -r.int(40, 200)), RESPONSIBL: basis, IMPLE_DATE: d, IMPLE_TIME: `${pad(10 + i % 12, 2)}2000`, CONFIRMED: 'X', PATCH_TYPE: 'CSP', ADDON_ID: COMPONENT.slice(0, 10), ADDON_REL: COMP_REL, COMP_REL, COMPONENT }); } }
}
