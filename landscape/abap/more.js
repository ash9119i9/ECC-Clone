// The larger part of the custom code: all business areas, twelve years, eight authors. catalogue.js adds it to its hand-written core.
import { Rng } from '../../core/util.js';
import { tables, custom } from '../../core/dictionary.js';
import { LISTS, FILES, DIRECT, LOADS, INBOUND } from './specs.js';
import { list, file, direct, load, inbound, day, sheetFits } from './styles.js';
import { grow, oldVersions } from './grow.js';
import { FUNCTIONS, functionText, EXITS, BADIS, badiText, FORMS, formText, POOLS, poolText, MAINTAINED, maintainText } from './handmade.js';
import { JOBS, TESTS, CLASSES, classText } from './jobs.js';

const GROUP = new Map(FUNCTIONS.map(f => [f[0], f[1]]));
export const groupOf = n => GROUP.get(n) ?? /^TABLE(?:FRAME|PROC)_(.+)$/.exec(n)?.[1];
const SHORT = [['REGISTER', 'REG'], ['PENDING', 'OPEN'], ['REPORT', 'RPT'], ['ORDER', 'ORD'], ['VENDOR', 'VEND'], ['DEALER', 'CUST'], ['STOCK', 'STK'], ['MACHINE', 'MC'], ['MATERIAL', 'MAT'], ['CHECK', 'CHK'], ['CUSTOMER', 'DLR'], ['LIST', 'LST'], ['PRICE', 'PRC'], ['ASSET', 'FA']];
const GERMAN = ['KWEBER', 'TSCHMITZ', 'HBRANDT', 'JKELLER', 'MVOGEL'], LATE = ['EXTKIRAN', 'EXTPOOJA', 'CONS_ABAP2', 'EXTRAHUL', 'EXTNEHA'];
const rows = s => s.trim().split('\n').map(l => { const i = l.indexOf(' '), f = l.split('|'); return [l.slice(0, i), f[0].slice(i + 1), ...f.slice(1)]; });
const COPY_WAYS = [['_OLD', 'old'], ['_NEW', 'new'], ['_COPY', 'same'], ['_1020', 'plant'], ['_BKP', 'same'], ['_TEST', 'test'], ['2', 'new'], ['_V2', 'new'], ['_FINAL', 'new'], ['_XX', 'test']];

export function more({ seed, ravi, prefix, people, taken, nameOf }) {
  const root = new Rng(seed).fork('code2'), r = root.fork('names'), authors = [...people, ravi ? GERMAN[0] : r.pick(GERMAN), ravi ? LATE[0] : r.pick(LATE)], out = [], byId = {}, used = new Set(taken), codes = new Set(), later = [];
  const form = prefix.MM.replace('MM', '#').replace(/^ZM_$/, 'Z*_'), one = { SD: 'S', PP: 'P', CO: 'C', AA: 'A', PM: 'I', HR: 'H', QM: 'Q', WM: 'W', BW: 'X', CA: 'G' };
  const pre = a => prefix[a] ?? (form.includes('*') ? `Z${one[a]}_` : form.replace('#', a)), plainPre = a => pre(a).replace(/_$/, '');
  const short = SHORT.filter(() => !ravi && r.chance(.4)), abbreviate = s => short.reduce((t, [a, b]) => t.replace(a, b), s), counter = {};
  const fresh = (n, set = used, max = 30) => { let x = n.slice(0, max), i = 2; while (set.has(x)) x = n.slice(0, max - 2) + i++; set.add(x); return x; };
  // Three naming styles: area and words, area and number, own initials.
  const name = (area, words, a, letter) => { const w = abbreviate(words), x = r.next(); if (a === 1 && x < .45 || a === 6 && x < .3) { const k = plainPre(area) + letter; counter[k] = (counter[k] ?? 0) + r.int(1, 4); return fresh(`${k}${String(counter[k]).padStart(a === 1 ? 3 : 4, '0')}`); } if (a === 4 && x < .25 || a === 3 && x < .12) return fresh(`Z${authors[a].replace(/^(EXT|CONS_)/, '').slice(0, 2)}_${w}`); return fresh(pre(area) + w); };
  const uses = (s, id, area) => { if (s === '-' || !s) return undefined; const maybe = s[0] === '?', rr = root.fork('use/' + id); if (maybe && !rr.chance(.55)) return undefined; const t = maybe ? s.slice(1) : s, scale = n => ravi ? n : Math.max(1, Math.round(n * (.6 + rr.next() * .9)));
    if (t === 'param') return { n: 3, who: 'at_CO', menu: true }; let m = /^job (\w+) (\d{4})$/.exec(t); if (m) return { job: id.split(' ')[1], freq: m[1], time: m[2] + '00' }; m = /^(\d+)(?::([\d,]+))? (\w+)$/.exec(t); return { n: scale(+m[1]), who: 'at_' + m[3], ...(m[2] && { months: m[2].split(',').map(Number) }) }; };
  const add = o => { o.by ??= authors[o.a]; o.breaks = []; o.more = true; if (o.use?.months?.every(m => m === 3 || m === 4)) o.year = true; out.push(o); byId[o.id] = o; return o; };
  const n = id => byId[id]?.name ?? nameOf(id) ?? (() => { throw new Error(`No object ${id}`); })();
  const helper = o => { const vals = {}, rr = root.fork('limits/' + o.id); return { n, by: authors[o.a], on: o.on, chg: o.chg, day, boss: people[2], gen: 'ZTMPQL', r: rr, vals, v: k => vals[k] ??= ravi ? o.vals[k][0] : rr.pick(o.vals[k]) }; };
  const code = (area, words, o, letter = 'R') => { const id = `${area} ${words}`, nr = String(r.int(1, 99)).padStart(2, '0'); o = add({ id, area, t: 'P', words, ...o, name: name(area, words, o.a, letter), use: uses(o.useText, id, area) }); if (o.use?.n && !o.use.menu ? r.chance(.75) : !o.use && !o.once && r.chance(.3)) o.tcode = fresh(o.a === 1 ? `${plainPre(area)}${nr}` : pre(area) + abbreviate(words).slice(0, 14), codes, 20); return o; };
  const styled = (o, fn) => () => { o.r = root.fork('text/' + (o.copyId ?? o.id)); o.text = fn(o); if (o.versions) o.text = oldVersions(o, o.versions); delete o.r; }, keep = () => ravi || r.chance(.94);

  // --- Lists, files, mass changes, loads, incoming files
  for (const [area, w, title, a, on, chg, u, ...spec] of rows(LISTS)) if (keep()) { const o = code(area, w, { title, a: +a, on, chg, useText: u, spec, runs: true, kind: 'list' }); later.push(styled(o, list)); }
  for (const [area, w, title, a, on, chg, u, s, t, c, k, path] of rows(FILES)) if (keep() || w === 'EINV_EXPORT') { const o = code(area, w, { title, a: +a, on, chg, useText: u, spec: [s, t, c, k], path, runs: true, kind: 'file' }, 'F'); later.push(styled(o, file)); }
  for (const [area, w, title, a, on, chg, u, ...spec] of rows(DIRECT)) if (keep()) { const o = code(area, w, { title, a: +a, on, chg, useText: u, spec, runs: true, kind: 'direct' }, 'U'); later.push(styled(o, direct)); }
  for (const [area, w, title, a, on, chg, ...spec] of rows(LOADS)) if (keep()) { const o = code(area, w, { title, a: +a, on, chg, spec, once: true, kind: 'load' }, 'C'); later.push(styled(o, load)); }
  for (const [area, w, title, a, on, chg, u, ...spec] of rows(INBOUND)) { const o = code(area, w, { title, a: +a, on, chg, useText: u, spec, runs: !spec[3], kind: 'inbound' }, 'I'); later.push(styled(o, inbound)); }
  // --- Programs that keep the own tables going
  for (const [id, title, a, on, chg, u, body, runs, vals] of JOBS) { const [area, w] = id.split(' '), o = code(area, w, { title, a, on, chg, useText: u, runs: !!runs, vals, kind: 'job' }); later.push(() => { const x = helper(o); o.r = root.fork('text/' + o.id); o.text = grow(o, `REPORT ${o.name.toLowerCase()} NO STANDARD PAGE HEADING LINE-SIZE 132.\n*${'-'.repeat(60)}*\n* ${title}\n* ${x.by} ${day(on)}${chg !== on ? `, changed ${day(chg)}` : ''}\n*${'-'.repeat(60)}*\n${body(x)}`); delete o.r; }); }
  // Generated by the program above. One of them is still in use.
  if (byId['CA QUICK_LIST']) for (const [i, t] of ['t001w', 't024', 'zca_param', 'tvarvc', 't052'].entries()) { const o = add({ id: `GEN ${i}`, area: 'CA', t: 'P', a: 4, title: `Generated list ${i + 1}`, on: '20161018', chg: `2017${10 + i % 3}12`, name: fresh(`ZTMPQL00${i + 1}`), generated: true, runs: true, use: i ? undefined : { n: 2, who: 'at_BC', via: 'CA QUICK_LIST' }, dyn: i ? undefined : 'Written with INSERT REPORT and started with SUBMIT (l_prog) by the list generator' }); o.text = `REPORT ${o.name} .\nTABLES ${t.toUpperCase()} .\nSELECT * FROM ${t.toUpperCase()} .\nWRITE: / ${t.toUpperCase()} .\nENDSELECT.\n`; }
  for (const [id, title, a, on, text, runs = 1] of root.fork('tests').shuffle([...TESTS]).slice(0, 7)) add({ id, area: 'CA', t: 'P', name: fresh(id), title, a, on, chg: on, text, runs: !!runs, local: true });

  // --- Function modules, classes
  for (const f of FUNCTIONS) { const [id, , title, a, on, chg, u, , body] = f; add({ id, area: id.split('_')[1].replace('IF', 'CA'), t: 'F', name: id, title, a, on, chg, group: f[1], fmUse: u, remote: !!u?.remote, text: functionText(f), runs: !/CALL FUNCTION|zif_portal/i.test(body), dyn: u?.remote && `Called from outside by ${u.remote} through RFC. No program in this system calls it` }); }
  for (const [id, w, title, a, on, chg, via, methods, bodies, attrs] of CLASSES) { const o = add({ id, area: id.split(' ')[0].replace('IF', 'CA'), t: 'C', a, title, on, chg, name: fresh(`${prefix.MM[0]}CL_${id.split(' ')[0]}_${w}`), clsVia: via }); o.text = classText(o.name, methods, bodies, attrs); }
  // --- Exits and BAdIs
  for (const e of EXITS) { const o = add({ ...e, t: e.pool ? 'P' : 'I', name: e.id, keep: true, exit: e.of, subc: e.pool ? 'S' : 'I', use: e.count || e.use ? { by: 'exit', ...e.use } : undefined, rule: undefined, src: undefined }); later.push(() => { const x = helper(o); o.text = `*&---------------------------------------------------------------------*\n*&  Include           ${e.id}\n*&---------------------------------------------------------------------*\n${e.src(x)}`.replace(/^(?=[\s\S]*^PROGRAM )/m, ''); o.rule = e.rule?.(x); }); }
  for (const b of BADIS) { const o = add({ ...b, t: 'C', name: `ZCL_IM_${b.id}`, keep: true, impl: `Z${b.id}`.slice(0, 20), use: { by: 'badi' }, rule: undefined, code: undefined, auto: `Implements the BAdI ${b.badi}. SAP runs it, no custom program names it` }); later.push(() => { const x = helper(o); o.text = badiText(b, o.name, x); o.rule = b.rule?.(x); }); }
  // --- Forms, dialogs, table maintenance
  for (const [area, w, title, a, on, chg, kschl, kappl, form2, script, head, item, fields, u] of rows(FORMS)) { const id = `${area} ${w}`, o = add({ id, area, t: 'P', a: +a, title, on, chg, name: name(area, w, +a, 'P'), spec: [kschl, form2, script, head, item, fields], kschl, kappl, form: form2, script, use: uses(u, id), kind: 'form', dyn: kschl ? `Named in the output settings TNAPR (output type ${kschl}). SAP starts it with PERFORM (RONAM) IN PROGRAM (PGNAM)` : undefined }); byId[`FORM ${w}`] = o; if (!kschl) o.tcode = fresh(pre(area) + w.slice(0, 14), codes, 20); else if (o.use) o.use = { by: 'output', via: 'RSNAST00' }; // its calls are counted from NAST
    later.push(() => { o.text = formText(o, helper(o)); }); }
  for (const [area, w, title, a, on, chg, tab, num, u] of rows(POOLS)) {
    const stem = plainPre(area) + w, id = `POOL ${w}`, o = add({ id, area, t: 'P', subc: 'M', a: +a, title, on, chg, name: fresh(`SAPM${stem}`), base: `M${stem}`, spec: [tab, num], use: uses(u, id), kind: 'pool', tcode: fresh(pre(area) + w, codes, 20) }); later.push(() => { o.text = poolText(o, '', helper(o)); });
    for (const p of ['TOP', 'O01', 'I01', 'F01']) { const i = add({ id: `${id} ${p}`, area, t: 'I', a: +a, title: `${title}: ${{ TOP: 'data', O01: 'output modules', I01: 'input modules', F01: 'routines' }[p]}`, on, chg: p === 'TOP' ? on : chg, name: `M${stem}${p}`, pool: undefined, main: o.name }); later.push(() => { i.text = `*----------------------------------------------------------------------*\n*   INCLUDE ${i.name}\n*----------------------------------------------------------------------*\n${poolText(o, p, helper(o))}`; }); }
  }
  for (const l of MAINTAINED.trim().split('\n')) { const [tab, group, a, on, u] = l.split('|'), area = group.slice(1, 3); for (const w of ['TABLEPROC', 'TABLEFRAME']) { const o = add({ id: `${w}_${group}`, area, t: 'F', a: +a, title: `Table maintenance ${tab}`, on, chg: on, name: `${w}_${group}`, group, maintains: tab, use: uses(u, group), generated: true, text: maintainText(w, group, tab, on), dyn: `SM30 calls it by name for table ${tab} (function group in TVDIR)` }); if (o.use) o.use = { ...o.use, via: 'SM30' }; } }

  // --- Copies with small changes. The first lines still show where they come from.
  const originals = r.shuffle(out.filter(o => (o.kind === 'list' || o.kind === 'file') && o.words.length < 24)), nCopies = ravi ? 46 : r.int(36, 52);
  for (const of of originals.slice(0, nCopies)) {
    let [end0, way] = r.pick(COPY_WAYS); if (way === 'plant' && !of.spec[1].split(' ').some(x => tables[x.split(':')[0].toUpperCase()].byName.WERKS)) [end0, way] = COPY_WAYS[2]; const a2 = way === 'old' || r.chance(.4) ? of.a : r.pick([0, 1, 2, 3, 4].filter(x => authors[x])), end = end0 === '_XX' ? '_' + authors[a2].replace(/^(EXT|CONS_)/, '').slice(0, 2) : end0, [s, t, c, w] = of.spec, cols = c.split(' '), main = t.split(' ')[0];
    const werks = [main, ...t.split(' ').slice(1).map(x => x.split(':')[0])].find(x => tables[x.toUpperCase()].byName.WERKS), spec = [...of.spec];
    let note = ''; if (way === 'old') { if (cols.length > 4) spec[2] = cols.slice(0, -1).join(' '); } else if (way === 'plant' && werks) { spec[3] = [w, `${werks}-werks = '1020'`].filter(Boolean).join(' & '); note = 'only plant 1020'; } else if (way === 'new' && cols.length > 5) { spec[2] = [cols[1], cols[0], ...cols.slice(2)].join(' '); note = r.pick(['date first', 'new order of columns', 'as asked by head office']); } else if (w && way === 'test') { spec[3] = w.split(' & ').slice(1).join(' & '); note = 'test without filter'; } else if (cols.length > 5) { spec[2] = cols.filter((_, i) => i !== 3).join(' '); note = r.pick(['', 'one column less']); }
    const on = way === 'old' || of.on > '20250101' ? of.on : [Math.min(20251230, +of.chg.slice(0, 4) * 10000 + 1231), +of.on].map(String)[0], later2 = way === 'old' ? of.on : `${Math.min(2025, +of.chg.slice(0, 4) + r.int(0, 3))}${String(r.int(1, 12)).padStart(2, '0')}${String(r.int(1, 28)).padStart(2, '0')}`, date = later2 < of.on ? on : later2;
    const o = add({ id: `COPY ${of.id}`, area: of.area, t: 'P', a: of.a, by: authors[a2], title: of.title, on: date, chg: date, name: fresh(of.name.slice(0, 24) + end), spec, path: of.path, runs: true, kind: of.kind, copyId: of.id, copy: { of: of.id, note }, use: of.kind === 'list' && way === 'new' && r.chance(.35) ? { ...(of.use?.n ? of.use : { n: r.int(1, 6), who: 'at_' + ({ CA: 'BC', QM: 'MM', WM: 'MM', AA: 'CO', BW: 'BC' }[of.area] ?? of.area) }), menu: undefined, via: undefined } : undefined });
    if (o.use) o.tcode = fresh(pre(of.area) + 'N' + r.int(10, 99), codes, 20);
    later.push(() => { const from = root.fork('text/' + of.id), fn = o.kind === 'file' ? file : list, shown = r.chance(.3) ? of : o; o.r = from; const real = { ...o, name: o.name, by: of.by, on: of.on, use: of.use, chg: way === 'old' ? of.on : of.chg }; let text = fn(real); if (shown === of) text = text.replace(new RegExp(`(${LINE}.*)${o.name}`, 'm'), `$1${of.name}`); else if (note || r.chance(.6)) { const l = text.split('\n'), i = l.findIndex(x => /^REPORT/i.test(x)); l.splice(i + 1, 0, `* ${day(date)} ${o.by}  copy of ${of.name}${note ? ', ' + note : ''}`); text = l.join('\n'); } o.text = text; delete o.r; });
  }

  // Four old lists became monsters: a form for each month and plant.
  const copied = new Set(out.map(o => o.copyId)); root.fork('sheets').shuffle(out.filter(o => o.kind === 'list' && o.use?.n && !copied.has(o.id) && !o.copy && o.a !== 3 && +o.chg.slice(0, 4) - +o.on.slice(0, 4) > 2 && sheetFits(o))).slice(0, 4).forEach((o, i) => { const y = +o.chg.slice(0, 4), n = Math.min([4, 5, 4, 6][i], y - +o.on.slice(0, 4) + 1); o.sheet = Array.from({ length: n }, (_, k) => y - n + k); });
  // More lists have such a sheet for one or two years, for one plant or by quarter.
  { const rs = root.fork('small sheets'); rs.shuffle(out.filter(o => o.kind === 'list' && !o.sheet && !copied.has(o.id) && !o.copy && o.a !== 3 && +o.chg.slice(0, 4) - +o.on.slice(0, 4) > 0 && sheetFits(o))).slice(0, 13).forEach((o, i) => { const y = +o.chg.slice(0, 4), n = Math.min([1, 2, 1, 3][i % 4], y - +o.on.slice(0, 4) + 1); o.sheet = Object.assign(Array.from({ length: n }, (_, k) => y - n + k), i % 3 ? { plants: 1 + i % 2 } : { quarter: true }); }); }

  { const rs = root.fork('old versions'); rs.shuffle(out.filter(o => ['list', 'file', 'direct'].includes(o.kind) && !o.sheet && !copied.has(o.id) && !o.copy && +o.chg.slice(0, 4) - +o.on.slice(0, 4) > 0)).slice(0, 18).forEach(o => { o.versions = rs.weighted([[1, 3], [2, 4], [3, 3], [5, 1]]); }); }

  // --- Programs started by a name in ZCA_PARAM, by the menu and by the dispatcher
  const menu = byId['CA MENU'], disp = byId['CA DISPATCHER'], params = [];
  const viaMenu = [...out.filter(o => o.use?.menu), ...r.shuffle(out.filter(o => o.kind === 'list' && o.use?.n && !o.tcode && !o.use.menu)).slice(0, r.int(2, 5))]; viaMenu.forEach((o, i) => { o.use = { n: o.use.n, who: 'at_CO', ...(o.use.months && { months: o.use.months }), via: menu.name }; o.dyn = `Named in ZCA_PARAM (MENU) and started by ${menu.name} with SUBMIT (g_prog)`; params.push(['MENU', `LIST${String(i + 1).padStart(2, '0')}`, 1, o.name, o.title]); });
  r.shuffle(out.filter(o => ['file', 'inbound'].includes(o.kind) && o.use?.freq === 'daily')).slice(0, r.int(3, 6)).forEach((o, i) => { o.use = { n: 26, who: 'batch', via: disp.name }; o.dyn = `Named in ZCA_PARAM (INTERFACE) and started by ${disp.name} with SUBMIT (lv_prog)`; params.push(['INTERFACE', 'PROGRAM', (i + 1) * 10, o.name, o.title]); });
  params.push(['INTERFACE', 'PROGRAM', 90, pre('SD') + r.pick(['FAX_OUT', 'VAT_FILE', 'CFORM_OUT']), 'old, keep']); // removed long ago, the entry stayed
  // Tables that only the BI extract reads, by a name in ZCA_PARAM
  const biTables = r.shuffle(['ZSD_ROUTE_KM', 'ZFI_CC_MAP', 'ZSD_CUST_OLD', 'ZFI_TDS_SECTION', 'ZMM_REJ_REASON']).slice(0, r.int(1, 3)); biTables.forEach((t, i) => params.push(['BI_EXTRACT', 'TABLE', i + 1, t, '']));

  // Uses that follow from others
  for (const o of out) { if (o.fmUse?.via) { const v = byId[o.fmUse.via] ?? byId[o.fmUse.via.replace(/^(EXIT|BADI) /, '')]; if (!v) throw new Error(`${o.id}: ${o.fmUse.via}`); if (v.use) o.use = v.use.n ? { n: v.use.n * 2, who: v.use.who ?? 'at_MM', ...(v.use.months && { months: v.use.months }), via: v.name } : { by: 'caller', via: v.name }; } else if (o.fmUse?.n) o.use = { n: o.fmUse.n, who: o.fmUse.who, via: 'RFC' }; if (o.clsVia && byId[o.clsVia]?.use) o.use = { by: 'caller', via: byId[o.clsVia].name }; if (o.use?.via) o.use.via = byId[o.use.via]?.name ?? o.use.via; }
  for (const f of later) f();
  for (const o of out) { delete o.sheet; delete o.versions; delete o.src; delete o.useText; delete o.vals; }
  return { objects: out, authors, params, biTables, pre, similar: [['CO ORDER_COST', 'PM ORDER_COST'], ['SD BILLING_REGISTER', 'SD BILLING_MONTHLY']].filter(p => p.every(i => byId[i])).map(p => p.map(i => byId[i].name)), customTables: Object.keys(custom.tables) };
}
const LINE = '^\\*[^\\n]*';
