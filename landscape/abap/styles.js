// Turns a line of specs.js into ABAP. Every author writes in his own way: joins, header lines, nested SELECTs, ALV, field symbols.
// o: { name, title, by, on, chg, r (Rng), a (author number), spec }
import { tables } from '../../core/dictionary.js';
import { grow, monster, caption, sheetOf } from './grow.js';

const day = d => `${d.slice(6)}.${d.slice(4, 6)}.${d.slice(0, 4)}`, low = s => s.toLowerCase(), fld = (t, f) => tables[t.toUpperCase()]?.byName[f.toUpperCase()] ?? (() => { throw new Error(`${t}-${f} does not exist`); })();
// Name tables: key field, name field, further conditions
const NAMES = { kna1: ['kunnr', 'name1'], lfa1: ['lifnr', 'name1'], makt: ['matnr', 'maktx', "spras = 'E'"], cskt: ['kostl', 'ktext', "spras = 'E' AND kokrs = '1000'"], pa0001: ['pernr', 'ename', "endda = '99991231'"], eqkt: ['equnr', 'eqktx', "spras = 'E'"] };
const NUM = new Set(['CURR', 'QUAN', 'DEC', 'FLTP', 'INT4', 'INT2', 'INT1']), wide = f => NUM.has(f.type) ? f.type === 'QUAN' ? 16 : 17 : f.type === 'DATS' ? 10 : f.type === 'TIMS' ? 8 : Math.min(f.len, 30);
const uniq = a => [...new Set(a)], pick2 = (r, a) => r.shuffle(a).slice(0, 2);

export function parse(sel, tabs, cols, where) {
  const [main, ...js] = tabs.split(' '), T = [{ t: main, keys: [] }], count = {}, names = {};
  for (const j of js) { const [t, ks] = j.split(':'); T.push({ t, keys: ks.split(',').map(k => { const [own, other = own] = k.split('='), from = [...T].find(x => tables[x.t.toUpperCase()].byName[other.toUpperCase()]); return { own, from: from.t, other }; }) }); }
  const C = cols.split(' ').map(c => { const [, t, f, sum, look] = /^(\w+)-(\w+)(\+)?(?:@(\w+))?$/.exec(c), d = fld(t, f); count[f] = (count[f] ?? 0) + 1; return { t, f, d, sum: !!sum, look, name: count[f] > 1 ? f.slice(0, 26) + count[f] : f, w: wide(d) }; });
  const S = sel ? sel.split(' ').map(s => { const m = s.endsWith('*'), [t, f] = s.replace('*', '').split('=').at(-1).split('-'), [t0, f0] = s.replace('*', '').split('=')[0].split('-'); let n = 's_' + f0.slice(0, 6); for (let i = 2; names[n]; i++) n = n.slice(0, 7) + i; names[n] = 1; return { t: t0, f: f0, for: `${t}-${f}`, must: m, name: n }; }).filter(s => T.some(x => x.t === s.t)) : [];
  const W = where ? where.split(' & ').map(w => { const [, t, f, op, v] = /^(\w+)-(\w+) (\S+) (.+)$/.exec(w); return { t, f, op, v }; }) : [];
  return { T, C, S, W, main };
}
const conds = (s, t, q = f => f, extra = []) => [...extra, ...s.W.filter(w => w.t === t).map(w => `${q(w.f)} ${w.op} ${w.v}`), ...s.S.filter(x => x.t === t).map(x => `${q(x.f)} IN ${x.name}`)];
const all = (list, ind) => list.length ? `\n${ind}WHERE ${list.join(`\n${ind}  AND `)}` : '';
const selects = s => s.S.length ? `SELECT-OPTIONS: ${s.S.map(x => `${x.name} FOR ${x.for}${x.must ? ' OBLIGATORY' : ''}`).join(',\n                ')}.\n` : '';
// Column positions and headings
function layout(o, s, withName = true) { let p = 1; const out = []; for (const c of s.C) { out.push({ ...c, pos: p, head: caption(o, c, c.w) }); p += c.w + 1; if (c.look && withName) { out.push({ look: c.look, of: c, pos: p, w: 25, head: 'Name', isName: true }); p += 26; } } return { cols: out, width: Math.max(80, p + 2) }; }
const headLine = (L, ind = '  ') => `${ind}WRITE: ${L.cols.map((c, i) => `${i ? '' : '/'}${c.pos} '${c.head.replace(/'/g, "''")}'`).join(', ')}.\n${ind}ULINE (${L.width}).\n`;
const lookup = (c, val, target, ind = '    ') => { const [k, n, x] = NAMES[c.look]; return `${ind}CLEAR ${target}.\n${ind}SELECT SINGLE ${n} FROM ${c.look} INTO ${target} WHERE ${k} = ${val}${x ? ' AND ' + x : ''}.\n`; };

// ---- comments ------------------------------------------------------------------------------------------------
const WHY = { gen: ['new column asked by the users', 'selection extended', 'wrong total corrected', 'runtime problem, select changed', 'heading corrected', 'as per mail from head office'], SD: ['cancelled bills excluded', 'dealer name added', 'as per sales meeting'], MM: ['deleted items excluded', 'plant 1020 included', 'as per stores'], FI: ['auditor wants this column', 'reversed documents excluded', 'as per CA'], PP: ['only open orders', 'shop floor asked for it'], HR: ['left employees excluded'] };
const MARATHI = ['* MIS sathi, GM la daily pahije', '* he change karu naka, audit madhe problem yeto', '* stores walyanni sangitla mhanun add kela', '* total barobar yet navta, fixed', '* ha report slow aahe, date range chhota thev', '* juna logic, nantar kadhu', '* accounts la vicharun bagha', '* temporary aahe, udya kadhto'];
const GERMAN = ['* Nur offene Positionen lesen', '* Achtung: Werk ist fest verdrahtet', '* Alte Logik, bitte nicht loeschen', '* Summen pro Beleg', '* Laufzeit pruefen, evtl. Index anlegen', '* Vorlage: Report aus dem Werk Kassel', '* TODO: Berechtigungspruefung'];
const ENGLISH = ['* do not change, sir uses this format', '* checked with sample of 10 documents', '* same logic as old system', '* temporary, to be removed after audit', '* dont know why but without this it dumps', '* ask user before changing'];
const LONG = '*----------------------------------------------------------------------*';
const remark = o => o.r.pick(o.a === 5 ? GERMAN : [1, 2].includes(o.a) && o.r.chance(.6) ? MARATHI : ENGLISH);
const initials = o => o.by.replace(/^(EXT|CONS_)/, '').slice(0, 2);
export function header(o, what = 'Report') {
  const why = [...(WHY[o.area] ?? []), ...WHY.gen], changed = o.chg !== o.on, line = changed ? `${day(o.chg)}  ${o.by}  ${o.r.pick(why)}` : '';
  if (o.a === 5) return `${LONG}\n* ${what.toUpperCase()} ${o.name}\n* ${o.title}\n* Autor: ${o.by}   Datum: ${day(o.on)}\n${changed ? `* Aenderung: ${line}\n` : ''}${LONG}\n`;
  if (o.a === 4) return o.r.chance(.5) ? `* ${low(o.title)}\n* ${o.by} ${day(o.on)}\n${changed ? `* ${line}\n` : ''}` : `*& ${o.name} - ${o.title}, ${o.by} ${day(o.on)}\n${changed ? `*& ${line}\n` : ''}`;
  if (o.a === 2) return `*&---------------------------------------------------------------------*\n*& ${what}  ${o.name}\n*& ${o.title}\n*& ${o.by} ${day(o.on)}\n${changed ? `*& ${line}\n` : ''}*&---------------------------------------------------------------------*\n`;
  if (o.a === 3) return `${LONG}\n* Program     : ${o.name}\n* Description : ${o.title}\n* Author      : ${o.by}\n* Created     : ${day(o.on)}\n${changed ? `* Changed     : ${line}\n` : ''}${LONG}\n`;
  return `*&---------------------------------------------------------------------*\n*& ${what}  ${o.name}\n*&---------------------------------------------------------------------*\n*& ${o.title}\n*& Created: ${o.by}, ${day(o.on)}\n${changed ? `*& ${initials(o)} ${line}\n` : ''}*&---------------------------------------------------------------------*\n`;
}
const DEAD = [o => `*  IF sy-uname = '${o.by}'.\n*    BREAK-POINT.\n*  ENDIF.\n`, () => `*  DELETE i_tab WHERE werks = '1090'.\n`, () => `*  SELECT * FROM t001w INTO TABLE i_plant WHERE land1 = 'IN'.\n*  SORT i_plant BY werks.\n`, () => `*  CALL FUNCTION 'WS_DOWNLOAD'\n*    EXPORTING\n*      filename = 'C:\\TEMP\\LIST.XLS'\n*      filetype = 'DAT'.\n`, () => `*  PERFORM send_mail.\n`];
const dead = (o, p = .4) => o.r.chance(p) ? o.r.pick(DEAD)(o) : '';
const deadForm = o => o.r.chance(.25) ? `\n${LONG}\nFORM ${o.r.pick(['old_total', 'check_user', 'print_footer', 'get_text'])}.\n  WRITE: / '${o.r.pick(['Prepared by', 'Checked by', 'End of list', 'Signature'])}'.\nENDFORM.\n` : '';
const none = o => `    ${o.r.pick(["MESSAGE s002(zca).", "MESSAGE s001(00) WITH 'No documents selected'.", "WRITE: / 'Nothing found for this selection'."])}\n    EXIT.\n`;
const report = (o, L) => `REPORT ${low(o.name)}${L ? ` NO STANDARD PAGE HEADING LINE-SIZE ${Math.min(L.width, 255)}` : ''}.\n`;
const top = o => o.a === 4 || o.r.chance(.5) ? (x => report(o, x) + header(o)) : (x => header(o) + report(o, x));

// ---- lists ---------------------------------------------------------------------------------------------------
const join = (s, q) => `${s.main} AS ${q[s.main]}${s.T.slice(1).map(x => `\n      INNER JOIN ${x.t} AS ${q[x.t]} ON ${x.keys.map(k => `${q[x.t]}~${k.own} = ${q[k.from]}~${k.other}`).join(' AND ')}`).join('')}`;
const alias = (s, abc = 'abc') => Object.fromEntries(s.T.map((x, i) => [x.t, abc[i]]));
const joined = (s, q) => s.T.flatMap(x => conds(s, x.t, f => `${q[x.t]}~${f}`));
const totals = (s, p) => s.C.filter(c => c.sum).map(c => ({ ...c, v: p + c.name.slice(0, 20) }));
const typeP = c => `TYPE p LENGTH ${c.d.type === 'QUAN' ? 9 : 12} DECIMALS ${c.d.dec}`;

function listTypes(o, s) { // a structure, one join, two forms
  const L = layout(o, s), q = alias(s, o.r.pick(['abc', 'khp', 'xyz'])), t = totals(s, 'g_'), names = s.C.filter(c => c.look), sort = s.C.slice(0, 2).map(c => c.name).join(' ');
  return `${top(o)(L)}TABLES: ${uniq(s.S.map(x => x.for.split('-')[0]).concat(s.main)).join(', ')}.
TYPES: BEGIN OF ty_out,
${s.C.map(c => `         ${c.name} TYPE ${c.t}-${c.f},`).join('\n')}
       END OF ty_out.
DATA: it_out TYPE STANDARD TABLE OF ty_out,
      wa_out TYPE ty_out${names.length ? ',\n      ' + names.map(c => `l_${c.look} TYPE ${c.look}-${NAMES[c.look][1]}`).join(',\n      ') : ''}${t.length ? ',\n      ' + t.map(c => `${c.v} ${typeP(c)}`).join(',\n      ') : ''}.
${selects(s)}
TOP-OF-PAGE.
  WRITE: /1 '${o.title.replace(/'/g, "''")}', 60 sy-datum DD/MM/YYYY.
${headLine(L)}
START-OF-SELECTION.
  PERFORM get_data.
  PERFORM show_data.
${LONG}
FORM get_data.
${o.r.chance(.5) ? remark(o) + '\n' : ''}  SELECT ${s.C.map(c => `${q[c.t]}~${c.f}`).join(' ')}
    INTO TABLE it_out
    FROM ${join(s, q)}${all(joined(s, q), '    ')}.
  IF sy-subrc <> 0.
${none(o)}  ENDIF.
${dead(o, .3)}  SORT it_out BY ${sort}.
ENDFORM.                    "get_data
${LONG}
FORM show_data.
  LOOP AT it_out INTO wa_out.
${names.map(c => lookup(c, `wa_out-${c.name}`, `l_${c.look}`)).join('')}    WRITE: ${L.cols.map((c, i) => `${i ? '' : '/'}${c.pos} ${c.isName ? `l_${c.look}(25)` : `wa_out-${c.name}${c.d.len > 30 && !NUM.has(c.d.type) ? '(30)' : ''}`}`).join(', ')}.
${t.map(c => `    ${c.v} = ${c.v} + wa_out-${c.name}.\n`).join('')}    "@ROW
  ENDLOOP.
${t.length ? `  ULINE (${L.width}).\n  WRITE: /1 'Total'${t.map(c => `, ${L.cols.find(x => x.name === c.name).pos} ${c.v}`).join('')}.\n` : ''}  "@END
ENDFORM.                    "show_data
${deadForm(o)}`;
}
const needed = (s, t) => uniq([...s.C.filter(c => c.t === t).map(c => c.f), ...s.T.flatMap(x => x.t === t ? x.keys.map(k => k.own) : x.keys.filter(k => k.from === t).map(k => k.other))]);
function listHeaderLines(o, s) { // tables with header lines, FOR ALL ENTRIES
  const L = layout(o, s), t = totals(s, 't_'), names = s.C.filter(c => c.look), i = x => `i_${x.slice(0, 20)}`, inner = '  '.repeat(s.T.length + 1);
  const sel = x => `  SELECT ${needed(s, x.t).join(' ')} FROM ${x.t} INTO TABLE ${i(x.t)}${x.keys.length ? `\n    FOR ALL ENTRIES IN ${i(x.keys[0].from)}` : ''}${all(conds(s, x.t, f => f, x.keys.filter(k => k.from === x.keys[0].from).map(k => `${k.own} = ${i(k.from)}-${k.other}`)), '    ')}.\n`;
  return `${top(o)(L)}TABLES: ${uniq([...s.S.map(x => x.for.split('-')[0]), ...s.T.map(x => x.t)]).join(', ')}.
${s.T.map(x => `DATA: BEGIN OF ${i(x.t)} OCCURS 0,\n${needed(s, x.t).map(f => `        ${f} LIKE ${x.t}-${f},`).join('\n')}\n      END OF ${i(x.t)}.\n`).join('')}${names.length || t.length ? `DATA: ${[...names.map(c => `w_${c.look} LIKE ${c.look}-${NAMES[c.look][1]}`), ...t.map(c => `${c.v} ${typeP(c)}`)].join(', ')}.\n` : ''}${selects(s)}
START-OF-SELECTION.
${sel(s.T[0])}  IF sy-subrc <> 0.
${none(o)}  ENDIF.
${s.T.slice(1).map(x => (o.r.chance(.4) ? remark(o) + '\n' : '') + sel(x)).join('')}${dead(o)}${headLine(L)}${s.T.map((x, n) => `${'  '.repeat(n + 1)}LOOP AT ${i(x.t)}${x.keys.length ? ` WHERE ${x.keys.map(k => `${k.own} = ${i(k.from)}-${k.other}`).join(' AND ')}` : ''}.\n`).join('')}${names.map(c => lookup(c, `${i(c.t)}-${c.f}`, `w_${c.look}`, inner)).join('')}${inner}WRITE: ${L.cols.map((c, n) => `${n ? '' : '/'}${c.pos} ${c.isName ? `w_${c.look}(25)` : `${i(c.t)}-${c.f}${c.d.len > 30 && !NUM.has(c.d.type) ? '(30)' : ''}`}`).join(', ')}.
${t.map(c => `${inner}${c.v} = ${c.v} + ${i(c.t)}-${c.f}.\n`).join('')}${inner}"@ROW
${s.T.map((x, n) => `${'  '.repeat(s.T.length - n)}ENDLOOP.\n`).join('')}${t.length ? `  WRITE: /1 'Total'${t.map(c => `, ${L.cols.find(x => x.name === c.name).pos} ${c.v}`).join('')}.\n` : ''}  "@END
`;
}
function listNested(o, s) { // SELECT inside SELECT, work areas from TABLES
  const L = layout(o, s), t = totals(s, 'tot_'), names = s.C.filter(c => c.look), ind = n => '  '.repeat(n + 1), inner = ind(s.T.length);
  const src = `${top(o)(L)}TABLES: ${uniq([...s.T.map(x => x.t), ...s.S.map(x => x.for.split('-')[0]), ...names.map(c => c.look)]).join(', ')}.
${t.length ? `DATA: ${t.map(c => `${c.v} ${typeP(c)}`).join(', ')}.\n` : ''}DATA: cnt TYPE i.
${selects(s)}
START-OF-SELECTION.
${headLine(L)}${s.T.map((x, n) => `${n && o.r.chance(.4) ? remark(o) + '\n' : ''}${ind(n)}SELECT * FROM ${x.t}${all(conds(s, x.t, f => f, x.keys.map(k => `${k.own} = ${k.from}-${k.other}`)), ind(n) + '  ')}.\n`).join('')}${names.map(c => { const [k, , x] = NAMES[c.look]; return s.T.some(y => y.t === c.look) ? '' : `${inner}CLEAR ${c.look}.\n${inner}SELECT SINGLE * FROM ${c.look} WHERE ${k} = ${c.t}-${c.f}${x ? ' AND ' + x : ''}.\n`; }).join('')}${inner}WRITE: ${L.cols.map((c, n) => `${n ? '' : '/'}${c.pos} ${c.isName ? `${c.look}-${NAMES[c.look][1]}(25)` : `${c.t}-${c.f}${c.d.len > 30 && !NUM.has(c.d.type) ? '(30)' : ''}`}`).join(', ')}.
${t.map(c => `${inner}${c.v} = ${c.v} + ${c.t}-${c.f}.\n`).join('')}${inner}cnt = cnt + 1.
${inner}"@ROW
${s.T.map((x, n) => `${ind(s.T.length - 1 - n)}ENDSELECT.\n`).join('')}${dead(o)}  ULINE (${L.width}).
  WRITE: /1 '${o.a === 5 ? 'Anzahl' : 'Lines'}', 10 cnt${t.map(c => `, ${L.cols.find(x => x.name === c.name).pos} ${c.v}`).join('')}.
  "@END
`;
  return o.a === 5 ? src.split('\n').map(l => l[0] === '*' ? l : l.replace(/('(?:[^']|'')*')|[^']+/g, (m, q) => q ? m : m.toUpperCase())).join('\n') : src;
}
function listAlv(o, s) { // the ALV grid with a field catalogue
  const q = alias(s, 'abc'), names = s.C.filter(c => c.look), f = o.r.pick(['gt_out', 'gt_data', 'gt_list']), w = f.replace('gt_', 'gs_');
  return `${top(o)()}TYPE-POOLS: slis.
TABLES: ${uniq(s.S.map(x => x.for.split('-')[0]).concat(s.main)).join(', ')}.
TYPES: BEGIN OF ty_data,
${s.C.map(c => `         ${c.name} TYPE ${c.t}-${c.f},`).join('\n')}
${names.map(c => `         n_${c.look} TYPE ${c.look}-${NAMES[c.look][1]},`).join('\n')}${names.length ? '\n' : ''}       END OF ty_data.
DATA: ${f} TYPE STANDARD TABLE OF ty_data, ${w} TYPE ty_data, gt_fcat TYPE slis_t_fieldcat_alv, gs_fcat TYPE slis_fieldcat_alv${names.length ? ', gv_tabix TYPE sy-tabix' : ''}.
${selects(s)}
START-OF-SELECTION.
  PERFORM get_data.
  PERFORM build_fcat.
  PERFORM display.
*&---------------------------------------------------------------------*
FORM get_data.
  SELECT ${s.C.map(c => `${q[c.t]}~${c.f}`).join(' ')}
    INTO TABLE ${f}
    FROM ${join(s, q)}${all(joined(s, q), '    ')}.
${names.length ? `  LOOP AT ${f} INTO ${w}.\n    gv_tabix = sy-tabix.\n${names.map(c => lookup(c, `${w}-${c.name}`, `${w}-n_${c.look}`)).join('')}    MODIFY ${f} FROM ${w} INDEX gv_tabix.\n  ENDLOOP.\n` : ''}${dead(o)}ENDFORM.
*&---------------------------------------------------------------------*
FORM build_fcat.
${s.C.map(c => `  PERFORM add_col USING '${c.name.toUpperCase()}' '${caption(o, c)}' '${c.sum ? 'X' : ''}'.\n${c.look ? `  PERFORM add_col USING 'N_${c.look.toUpperCase()}' 'Name' ''.\n` : ''}`).join('')}ENDFORM.
*&---------------------------------------------------------------------*
FORM add_col USING p_name p_text p_sum.
  CLEAR gs_fcat.
  gs_fcat-fieldname = p_name.
  gs_fcat-seltext_l = p_text.
  gs_fcat-do_sum = p_sum.
  APPEND gs_fcat TO gt_fcat.
ENDFORM.
*&---------------------------------------------------------------------*
FORM display.
  CALL FUNCTION 'REUSE_ALV_GRID_DISPLAY'
    EXPORTING
      i_callback_program = sy-repid
      it_fieldcat        = gt_fcat
    TABLES
      t_outtab           = ${f}
    EXCEPTIONS
      program_error      = 1
      OTHERS             = 2.
ENDFORM.
`;
}
function listSymbols(o, s) { // field symbols, old code left as comments
  const L = layout(o, s), q = alias(s, 'abc'), t = totals(s, 'lv_'), names = s.C.filter(c => c.look);
  return `${top(o)(L)}TABLES: ${uniq(s.S.map(x => x.for.split('-')[0]).concat(s.main)).join(', ')}.
DATA: BEGIN OF ls_out,
${s.C.map(c => `        ${c.name} LIKE ${c.t}-${c.f},`).join('\n')}
      END OF ls_out.
DATA: lt_out LIKE TABLE OF ls_out, lv_name(40) TYPE c${t.length ? ', ' + t.map(c => `${c.v} ${typeP(c)}`).join(', ') : ''}.
FIELD-SYMBOLS <fs> LIKE LINE OF lt_out.
${selects(s)}
START-OF-SELECTION.
${dead(o, .7)}  SELECT ${s.C.map(c => `${q[c.t]}~${c.f}`).join(' ')}
    INTO TABLE lt_out FROM ${join(s, q)}${all(joined(s, q), '    ')}.
${o.r.chance(.5) ? remark(o) + '\n' : ''}  SORT lt_out BY ${s.C[0].name}.
${headLine(L)}  LOOP AT lt_out ASSIGNING <fs>.
${names.map(c => lookup(c, `<fs>-${c.name}`, 'lv_name') + `    WRITE: ${c === names[0] ? '/' : ''}${L.cols.find(x => x.isName && x.of.name === c.name).pos} lv_name(25).\n`).join('')}    WRITE: ${L.cols.filter(c => !c.isName).map((c, n) => `${n || names.length ? '' : '/'}${c.pos} <fs>-${c.name}${c.d.len > 30 && !NUM.has(c.d.type) ? '(30)' : ''}`).join(', ')}.
${t.map(c => `    ADD <fs>-${c.name} TO ${c.v}.\n`).join('')}    "@ROW
  ENDLOOP.
${t.length ? `  ULINE (${L.width}).\n  WRITE: /1 'Total'${t.map(c => `, ${L.cols.find(x => x.name === c.name).pos} ${c.v}`).join('')}.\n` : ''}${dead(o, .5)}  "@END
`;
}
// How a field of the current line is called in each style
const ROW = [c => `wa_out-${c.name}`, c => `i_${c.t.slice(0, 20)}-${c.f}`, c => `${c.t}-${c.f}`, null, c => `<fs>-${c.name}`, c => `${c.t}-${c.f}`, c => `<fs>-${c.name}`];
const WORDS = { get_data: ['get_data', 'read_data', 'select_data', 'fetch', 'data_lesen', 'read_docs', 'collect'], show_data: ['show_data', 'print_list', 'write_list', 'output', 'liste_ausgeben', 'print', 'show'], build_fcat: ['build_fcat', 'fill_fieldcat', 'fieldcatalog', 'columns'], add_col: ['add_col', 'add_field', 'fcat_line', 'col'], display: ['display', 'show_alv', 'display_grid', 'call_alv'] };
const rename = (o, t) => { const r = o.r.fork('forms'), to = Object.fromEntries(Object.entries(WORDS).map(([k, v]) => [k, r.pick(v)])); return t.replace(/((?:PERFORM|FORM|ENDFORM\. +") ?)(get_data|show_data|build_fcat|add_col|display)\b/g, (_, a, b) => a + to[b]); };
export const sheetFits = o => !!sheetOf(parse(...o.spec));
const grown = (o, text) => { const out = grow(o, o.sheet ? monster(o, text, o.src, o.sheet) : text); delete o.row; return out; };
export const list = o => { o.src = parse(...o.spec); o.row = ROW[o.a]; return grown(o, rename(o, [listTypes, listHeaderLines, listNested, listAlv, listSymbols, listNested, listSymbols][o.a](o, o.src))); };

// ---- files to other systems ----------------------------------------------------------------------------------
export const file = o => { o.row = c => (o.a === 6 ? '<ls_data>-' : 'ls_data-') + c.name; return grown(o, fileText(o)); };
function fileText(o) {
  const s = o.src = parse(...o.spec), q = alias(s), sep = o.path.endsWith('CSV') ? o.r.pick([';', ',']) : '|', fixed = o.path.endsWith('TXT') && o.r.chance(.5), num = s.C.filter(c => NUM.has(c.d.type));
  const inline = o.a === 6, wa = inline ? '<ls_data>' : 'ls_data', part = c => NUM.has(c.d.type) ? `lv_${c.name.slice(0, 20)}` : `${wa}-${c.name}`;
  return `${top(o)()}TABLES: ${uniq(s.S.map(x => x.for.split('-')[0]).concat(s.main)).join(', ')}.
TYPES: BEGIN OF ty_data,
${s.C.map(c => `         ${c.name} TYPE ${c.t}-${c.f},`).join('\n')}
       END OF ty_data.
DATA: lt_data TYPE STANDARD TABLE OF ty_data${inline ? '' : ', ls_data TYPE ty_data'}, lv_line(400) TYPE c, lv_count TYPE i${num.map(c => `, lv_${c.name.slice(0, 20)}(17) TYPE c`).join('')}.
${inline ? 'FIELD-SYMBOLS <ls_data> TYPE ty_data.\n' : ''}${selects(s)}PARAMETERS p_file(120) TYPE c DEFAULT '/usr/sap/interface/${o.path}' LOWER CASE.

START-OF-SELECTION.
  SELECT ${s.C.map(c => `${q[c.t]}~${c.f}`).join(' ')}
    INTO TABLE lt_data
    FROM ${join(s, q)}${all(joined(s, q), '    ')}.
  OPEN DATASET p_file FOR OUTPUT IN TEXT MODE ENCODING DEFAULT.
  IF sy-subrc <> 0.
    MESSAGE e001(zca) WITH p_file.
  ENDIF.
${dead(o, .3)}  LOOP AT lt_data ${inline ? 'ASSIGNING' : 'INTO'} ${wa}.
    CLEAR lv_line.
${num.map(c => `    WRITE ${wa}-${c.name} TO ${part(c)}.\n    CONDENSE ${part(c)} NO-GAPS.\n`).join('')}${fixed ? (() => { let at = 0; return s.C.map(c => { const l = `    lv_line+${at}(${c.w}) = ${part(c)}.\n`; at += c.w; return l; }).join(''); })() : `    CONCATENATE ${s.C.map(part).join(' ')}\n      INTO lv_line SEPARATED BY '${sep}'.\n`}    TRANSFER lv_line TO p_file.
    lv_count = lv_count + 1.
    "@ROW
  ENDLOOP.
  CLOSE DATASET p_file.
  WRITE: / 'Records written', lv_count.
  "@END
`;
}

// ---- writing straight into SAP's tables ----------------------------------------------------------------------
export const direct = o => grown(o, directText(o)), load = o => grown(o, loadText(o)), inbound = o => grown(o, inboundText(o));
function directText(o) {
  const [t, f, keys, extra] = o.spec, d = fld(t, f), ks = keys.split(' '), s = { S: ks.map(k => ({ t, f: k, for: `${t}-${k}`, must: k === ks[0], name: 's_' + k.slice(0, 6) })), W: [] }, cond = [...ks.map(k => `${k} IN s_${k.slice(0, 6)}`), ...(extra ? [extra] : [])], way = o.r.int(0, 2), key = tables[t.toUpperCase()].keys.filter(k => k !== 'MANDT').map(low), dflt = f === 'elikz' ? " DEFAULT 'X'" : '';
  const head = `${top(o)()}TABLES ${t}.
${selects(s)}PARAMETERS: p_new LIKE ${t}-${f}${dflt}, p_test AS CHECKBOX DEFAULT 'X'.
`;
  if (way === 0) return `${head}DATA: g_rows TYPE i.
START-OF-SELECTION.
${remark(o)}
  SELECT COUNT( * ) FROM ${t} INTO g_rows WHERE ${cond.join(' AND ')}.
  WRITE: / 'Rows to change', g_rows.
  CHECK p_test = space.
  UPDATE ${t} SET ${f} = p_new WHERE ${cond.join(' AND ')}.
  COMMIT WORK.
  WRITE: / 'Changed', sy-dbcnt.
`;
  if (way === 1) return `${head}DATA: i_${t} LIKE ${t} OCCURS 0 WITH HEADER LINE, w_ok TYPE i, w_bad TYPE i.
START-OF-SELECTION.
  SELECT * FROM ${t} INTO TABLE i_${t} WHERE ${cond.join(' AND ')}.
${dead(o)}  LOOP AT i_${t}.
    WRITE: / ${key.map(k => `i_${t}-${k}`).join(', ')}, i_${t}-${f}, p_new.
    IF p_test = space.
${remark(o)}
      UPDATE ${t} SET ${f} = p_new WHERE ${key.map(k => `${k} = i_${t}-${k}`).join(' AND ')}.
      IF sy-subrc = 0.
        w_ok = w_ok + 1.
      ELSE.
        w_bad = w_bad + 1.
      ENDIF.
    ENDIF.
  ENDLOOP.
  WRITE: / 'Changed', w_ok, 'not changed', w_bad.
`;
  return `${head}DATA: wa_${t} LIKE ${t}.
START-OF-SELECTION.
  SELECT * FROM ${t} INTO wa_${t} WHERE ${cond.join(' AND ')}.
    CHECK wa_${t}-${f} <> p_new.
    WRITE: / ${key.map(k => `wa_${t}-${k}`).join(', ')}, 'old', wa_${t}-${f}.
    CHECK p_test = space.
    wa_${t}-${f} = p_new.
    UPDATE ${t} FROM wa_${t}.
  ENDSELECT.
${remark(o)}
  IF p_test = space.
    COMMIT WORK.
  ENDIF.
`;
}

// ---- recorded screens ----------------------------------------------------------------------------------------
function loadText(o) {
  const [tcode, text] = o.spec, screens = text.split(' / ').map(x => { const [prog, dyn, ...f] = x.match(/(?:[^\s']|'[^']*')+/g); return { prog, dyn, f: f.map(y => { const i = y.indexOf('='); return [y.slice(0, i), y.slice(i + 1)]; }) }; });
  const cols = uniq(screens.flatMap(x => x.f.map(f => f[1]).filter(v => v[0] !== "'"))), up = o.a === 5, session = o.r.chance(.45), rec = o.r.pick(['t_file', 'i_rec', 'it_data']), val = v => v[0] === "'" ? v : `${rec}-${v}`, last = screens.length - 1, w = c => /name|text|ktx|txt/.test(c) ? 40 : /datu|dat$|dt$/.test(c) ? 10 : 18;
  // Everybody has an own way to read the file, to fill the screens and to report errors.
  const [scr, fld] = [['dynpro', 'field'], ['bdc_dynpro', 'bdc_field'], ['f_scr', 'f_fld'], ['new_screen', 'put_value'], ['bdc_dynpro', 'bdc_field'], ['dynpro_fuellen', 'feld_fuellen']][o.a] ?? ['dynpro', 'field'], read = o.r.pick(['tab', 'tab', 'split', 'excel']), forms = o.r.chance(.5), late = !session && o.r.chance(.5), flip = o.r.chance(.4), pf = flip ? 'p_new' : 'p_prog', bdc = o.r.pick(['bdcdata', 'bdcdata', 'it_bdc']), n = ['n', 'g', 'w_n', 'cnt', 'v', 'z'][o.a] ?? 'n', body = [], tail = [], ind = t => t.replace(/^(?=[^\n*])/gm, '  ');
  const part = (name, text, note) => { if (!forms) return text; tail.push(`*---------------------------------------------------------------------*\n*       FORM ${name}${note ? `  ${note}` : ''}\n*---------------------------------------------------------------------*\nFORM ${name}.\n${text}ENDFORM.\n`); return `  PERFORM ${name}.\n`; };
  const upload = tab => `  w_file = p_file.\n  CALL FUNCTION 'GUI_UPLOAD'\n    EXPORTING\n      filename            = w_file\n${read === 'tab' ? "      has_field_separator = 'X'\n" : ''}    TABLES\n      data_tab            = ${tab}\n    EXCEPTIONS\n      OTHERS              = 1.\n${o.r.chance(.6) ? "  IF sy-subrc <> 0.\n    WRITE: / 'File cannot be read', p_file.\n    STOP.\n  ENDIF.\n" : ''}`;
  const reading = read === 'tab' ? upload(rec) : read === 'split' ? `${upload('it_line')}  LOOP AT it_line.\n${o.r.chance(.5) ? "    CHECK sy-tabix > 1.         \"heading\n" : ''}    CLEAR ${rec}.\n    SPLIT it_line-text AT ';' INTO ${cols.map(c => `${rec}-${c}`).join(' ')}.\n    APPEND ${rec}.\n  ENDLOOP.\n`
    : `  CALL FUNCTION 'ALSM_EXCEL_TO_INTERNAL_TABLE'\n    EXPORTING\n      filename    = p_file\n      i_begin_col = 1\n      i_begin_row = ${o.r.int(2, 4)}\n      i_end_col   = ${cols.length}\n      i_end_row   = ${o.r.pick([5000, 9999, 20000])}\n    TABLES\n      intern      = it_cell\n    EXCEPTIONS\n      OTHERS      = 1.\n  LOOP AT it_cell.\n    CASE it_cell-col.\n${cols.map((c, i) => `      WHEN ${i + 1}.\n        ${rec}-${c} = it_cell-value.\n`).join('')}    ENDCASE.\n    AT END OF row.\n      APPEND ${rec}.\n      CLEAR ${rec}.\n    ENDAT.\n  ENDLOOP.\n`;
  const fill = screens.map((x, i) => `    PERFORM ${scr} USING '${x.prog}' '${x.dyn}'.\n${x.f.map(([a, v]) => `    PERFORM ${fld} USING '${a}' ${val(v)}.\n`).join('')}    PERFORM ${fld} USING 'BDC_OKCODE' '${i === last ? o.r.pick(['=BU', '=UPDA', '/11']) : '/00'}'.\n`).join('');
  const post = session ? `    CALL FUNCTION 'BDC_INSERT'\n      EXPORTING\n        tcode     = '${tcode}'\n      TABLES\n        dynprotab = ${bdc}.\n    ${n}_ok = ${n}_ok + 1.\n` : `    CALL TRANSACTION '${tcode}' USING ${bdc} MODE p_mode UPDATE '${o.r.pick(['S', 'S', 'A'])}'${late ? ' MESSAGES INTO it_msg' : ''}.\n    IF sy-subrc = 0.\n      ${n}_ok = ${n}_ok + 1.\n    ELSE.\n      ${n}_err = ${n}_err + 1.\n${late ? `      it_err-key = ${rec}-${cols[0]}.\n      it_err-no = sy-tabix.\n      APPEND it_err.\n` : `      WRITE: / 'Error', ${rec}-${cols[0]}, sy-msgid, sy-msgno.\n`}    ENDIF.\n`;
  body.push(part(o.r.pick(['read_file', 'get_data', 'upload']), reading, 'file from the PC'));
  if (session) body.push(`  CALL FUNCTION 'BDC_OPEN_GROUP'\n    EXPORTING\n      client = sy-mandt\n      group  = p_group\n      user   = sy-uname\n      keep   = 'X'.\n`);
  const loop = `  LOOP AT ${rec}.\n    REFRESH ${bdc}.\n`; if (forms) { const f = o.r.pick(['post_line', 'one_record', 'fill_bdc']); tail.push(`FORM ${f}.\n${fill}ENDFORM.\n`); body.push(loop + `    PERFORM ${f}.\n` + post + '  ENDLOOP.\n'); } else body.push(loop + fill + post + '  ENDLOOP.\n');
  if (session) body.push("  CALL FUNCTION 'BDC_CLOSE_GROUP'.\n"); if (late) body.push(part('show_errors', `  LOOP AT it_err.\n    WRITE: / it_err-no, it_err-key, 'not posted'.\n  ENDLOOP.\n`));
  const setter = [`FORM ${scr} USING ${pf} p_dyn.\n  CLEAR ${bdc}.\n  ${bdc}-program = ${pf}.\n  ${bdc}-dynpro = p_dyn.\n  ${bdc}-dynbegin = 'X'.\n  APPEND ${bdc}.\nENDFORM.\n`, `FORM ${fld} USING p_name p_value.\n${flip ? "  CHECK NOT p_value IS INITIAL.\n" : ''}  CLEAR ${bdc}.\n  ${bdc}-fnam = p_name.\n  ${bdc}-fval = p_value.\n  APPEND ${bdc}.\nENDFORM.\n`]; if (flip) setter.reverse();
  const src = `${top(o)()}PARAMETERS: p_file LIKE rlgrap-filename${session ? ", p_group(12) TYPE c DEFAULT '" + o.name.replace(/_/g, '').slice(0, 11) + "'" : ", p_mode TYPE c DEFAULT 'N'"}.
DATA: BEGIN OF ${rec} OCCURS 0,
${cols.map(c => `        ${c}(${w(c)}) TYPE c,`).join('\n')}
      END OF ${rec}.
${read === 'split' ? 'DATA: BEGIN OF it_line OCCURS 0,\n        text(500) TYPE c,\n      END OF it_line.\n' : read === 'excel' ? 'DATA: it_cell LIKE alsmex_tabline OCCURS 0 WITH HEADER LINE.\n' : ''}${late ? 'DATA: it_msg LIKE bdcmsgcoll OCCURS 0 WITH HEADER LINE.\nDATA: BEGIN OF it_err OCCURS 0,\n        no TYPE i,\n        key(40) TYPE c,\n      END OF it_err.\n' : ''}DATA: ${bdc} LIKE bdcdata OCCURS 0 WITH HEADER LINE, ${read === 'excel' ? '' : 'w_file TYPE string, '}${n}_ok TYPE i, ${n}_err TYPE i.
START-OF-SELECTION.
${body.join('')}${remark(o)}
  WRITE: / '${o.r.pick(['Records', 'Posted', 'Lines ok', 'Done'])}', ${n}_ok, '${o.r.pick(['errors', 'wrong', 'not posted'])}', ${n}_err.
${[...tail, ...setter].join('')}`;
  return up ? src.split('\n').map(l => l[0] === '*' ? l : l.replace(/('(?:[^']|'')*')|[^']+/g, (m, x) => x ? m : m.toUpperCase())).join('\n') : src;
}

// ---- files from other systems --------------------------------------------------------------------------------
function inboundText(o) {
  const [path, z, colText, fm] = o.spec, cols = colText.split(' '), sep = path.endsWith('CSV') ? ',' : '|', id = path.split('/').pop().split('.')[0], ty = c => z && tables[z.toUpperCase()].byName[c.toUpperCase()], num = c => ty(c) && NUM.has(ty(c).type);
  return `${top(o)()}PARAMETERS: p_file(120) TYPE c DEFAULT '/usr/sap/interface/${path}' LOWER CASE, p_test AS CHECKBOX.
DATA: lv_line(500) TYPE c, lv_no TYPE i, lv_ok TYPE i, ls_raw LIKE zif_stage_raw, ls_err LIKE zif_errlog${z ? `, ls_row LIKE ${z}` : ''},
      ${cols.map(c => `l_${c}(100) TYPE c`).join(', ')}.
START-OF-SELECTION.
  OPEN DATASET p_file FOR INPUT IN TEXT MODE ENCODING DEFAULT.
  IF sy-subrc <> 0.
    MESSAGE s001(zca) WITH p_file.
    EXIT.
  ENDIF.
  CONCATENATE sy-datum sy-uzeit INTO ls_raw-runid.
  ls_raw-ifid = '${id.slice(0, 8)}'.
  DO.
    READ DATASET p_file INTO lv_line.
    IF sy-subrc <> 0.
      EXIT.
    ENDIF.
    lv_no = lv_no + 1.
    ls_raw-lineno = lv_no.
    ls_raw-erdat = sy-datum.
    ls_raw-rawdata = lv_line.
    INSERT INTO zif_stage_raw VALUES ls_raw.
    SPLIT lv_line AT '${sep}' INTO ${cols.map(c => 'l_' + c).join(' ')}.
${o.r.chance(.5) ? remark(o) + '\n' : ''}    IF l_${cols[0]} IS INITIAL.
      MOVE-CORRESPONDING ls_raw TO ls_err.
      ls_err-msgty = 'E'.
      ls_err-msgtx = '${cols[0].toUpperCase()} is empty'.
      INSERT INTO zif_errlog VALUES ls_err.
      CONTINUE.
    ENDIF.
${z ? `    CLEAR ls_row.\n${cols.map(c => num(c) ? `    ls_row-${c} = l_${c}.\n` : `    MOVE l_${c} TO ls_row-${c}.\n`).join('')}    IF p_test = space.\n      MODIFY ${z} FROM ls_row.\n    ENDIF.\n` : `    PERFORM post.\n`}    lv_ok = lv_ok + 1.
  ENDDO.
  CLOSE DATASET p_file.
  WRITE: / 'Lines', lv_no, 'taken', lv_ok.
${z ? '' : fm.includes('SALESORDER') ? `
FORM post.
  DATA: ls_head LIKE bapisdhd1, lt_item LIKE bapisditm OCCURS 0 WITH HEADER LINE, lt_part LIKE bapiparnr OCCURS 0 WITH HEADER LINE, lt_ret LIKE bapiret2 OCCURS 0 WITH HEADER LINE, l_vbeln LIKE vbak-vbeln.
  ls_head-doc_type = 'ZDLR'.
  ls_head-sales_org = '1000'.
  ls_head-distr_chan = '10'.
  ls_head-division = '00'.
  ls_head-purch_no_c = l_bstnk.
  lt_item-itm_number = '000010'.
  lt_item-material = l_matnr.
  lt_item-target_qty = l_menge.
  APPEND lt_item.
  lt_part-partn_role = 'AG'.
  lt_part-partn_numb = l_kunnr.
  APPEND lt_part.
  CALL FUNCTION '${fm}'
    EXPORTING
      order_header_in = ls_head
    IMPORTING
      salesdocument   = l_vbeln
    TABLES
      return          = lt_ret
      order_items_in  = lt_item
      order_partners  = lt_part.
  IF l_vbeln IS NOT INITIAL.
    CALL FUNCTION 'BAPI_TRANSACTION_COMMIT'.
  ENDIF.
ENDFORM.
` : `
FORM post.
  DATA: ls_head LIKE bapiache09, lt_gl LIKE bapiacgl09 OCCURS 0 WITH HEADER LINE, lt_amt LIKE bapiaccr09 OCCURS 0 WITH HEADER LINE, lt_ret LIKE bapiret2 OCCURS 0 WITH HEADER LINE.
  ls_head-comp_code = '1000'.
  ls_head-doc_date = sy-datum.
  ls_head-pstng_date = sy-datum.
  ls_head-doc_type = 'SA'.
  ls_head-username = sy-uname.
  lt_gl-itemno_acc = lv_no.
  lt_gl-gl_account = l_hkont.
  lt_gl-costcenter = l_kostl.
  lt_gl-item_text = l_sgtxt.
  APPEND lt_gl.
  lt_amt-itemno_acc = lv_no.
  lt_amt-currency = 'INR'.
  lt_amt-amt_doccur = l_wrbtr.
  IF l_shkzg = 'H'.
    lt_amt-amt_doccur = - lt_amt-amt_doccur.
  ENDIF.
  APPEND lt_amt.
  CALL FUNCTION '${fm}'
    EXPORTING
      documentheader = ls_head
    TABLES
      accountgl      = lt_gl
      currencyamount = lt_amt
      return         = lt_ret.
  CALL FUNCTION 'BAPI_TRANSACTION_COMMIT'.
ENDFORM.
`}`;
}
export { day, remark, dead, pick2 };
