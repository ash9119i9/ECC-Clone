// The calendars (transaction SCAL): public holidays, holiday calendars and factory calendars. The days off are the ones the people of this system really take (simulation/history.js, finance/history.js).
import { addDays, pad, weekday } from '../../../core/util.js';
const FROM = 2014, TO = 2027;
// id|sort|date or floating dates per year|English|short
const IN = `IN1|0126|Republic Day|Republic
IN2|0501|Maharashtra Day|Mah. Day
IN3|0815|Independence Day|Indep. Day
IN4|1002|Gandhi Jayanti|Gandhi J.
IN5|1225|Christmas Day|Christmas
IN6|2026:0303,*:0314|Holi|Holi
IN7|2026:0314,*:0303|Local holiday, spring festival|Local spr.
IN8|2026:1108,*:1020|Diwali|Diwali
IN9|2026:1109,*:1021|Diwali Padwa|Padwa
INA|2026:1020,*:1108|Local holiday, day 1|Local 1
INB|2026:1021,*:1109|Local holiday, day 2|Local 2`;
const DE = `DE1|0101|New Year|New Year
DE2|e-2|Good Friday|Good Fri.
DE3|e+1|Easter Monday|Easter Mon
DE4|0501|Labour Day|Labour Day
DE5|e+39|Ascension Day|Ascension
DE6|e+50|Whit Monday|Whit Mon.
DE7|1003|Day of German Unity|Unity Day
DE8|1031|Reformation Day|Reform.
DE9|1224|Christmas Eve|Xmas Eve
DEA|1225|Christmas Day|Christmas
DEB|1226|Boxing Day|Boxing Day
DEC|1231|New Year's Eve|NY Eve`;
const easter = y => { const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30, e = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - d - c % 4) % 7, m = Math.floor((a + 11 * d + 22 * e) / 451), n = d + e - 7 * m + 114; return `${y}${pad(Math.floor(n / 31), 2)}${pad(n % 31 + 1, 2)}`; };
const dateOf = (rule, y) => rule[0] === 'e' ? addDays(easter(y), +rule.slice(1)) : y + (rule.includes(':') ? Object.fromEntries(rule.split(',').map(x => x.split(':')))[y] ?? rule.split('*:')[1] : rule);
export const holidays = (land, y) => (land === 'DE' ? DE : IN).split('\n').map(l => l.split('|')).map(([id, rule, text]) => ({ id, date: dateOf(rule, y), text }));

// factory calendar|holiday calendar|working weekdays, 1 Monday|text
const PLANTS = [['IN', 'IN', '123456', 'India: plants and stores, Monday to Saturday'], ['I5', 'IN', '12345', 'India: head office, Monday to Friday'], ['DE', 'DE', '12345', 'Germany: Monday to Friday']];
export function calendar(sys, c, by) {
  const { db } = sys, E = { SPRAS: 'E' }, stamp = { CRUSR: by, CRDAT: '20140312', CRTIME: '111500' }; let n = 0; const add = (t, r) => { db.insert(t, r); n++; };
  for (const [land, list, text] of [['IN', IN, 'Public holidays India, Maharashtra'], ['DE', DE, 'Public holidays Germany, Hamburg']]) {
    for (const l of list.split('\n')) { const [id, rule, long, short] = l.split('|'), fix = /^\d{4}$/.test(rule); add('THOL', { FTGID: id, REGEL: fix ? 'A' : rule[0] === 'e' ? 'C' : 'E', ...(fix && { MONAT: rule.slice(0, 2), MOTAG: rule.slice(2) }), ...(rule[0] === 'e' && { ABSTD: +rule.slice(1) }), KLASS: '1', GARANT: 'X', SORT: id }); add('THOLT', { ...E, FTGID: id, LTEXT: long, KTEXT: short }); add('THOCD', { IDENT: land, BISJAHR: TO, FTGID: id, ABJAHR: FROM }); }
    add('THOCI', { IDENT: land, VJAHR: FROM, BJAHR: TO, ABBR: '1', ...stamp, AKTVJAHR: FROM, AKTBJAHR: TO }); add('THOCT', { ...E, IDENT: land, LTEXT: text });
    for (let y = FROM; y <= TO; y++) { const days = new Set(); for (const h of holidays(land, y)) { days.add(h.date); if (!db.count('THOC', { IDENT: land, DATUM: h.date, FTGID: h.id })) add('THOC', { IDENT: land, DATUM: h.date, FTGID: h.id, GARANT: 'X' }); } add('THOCS', { IDENT: land, JAHR: y, ...months(y, d => days.has(d) ? '1' : '0'), FENUM: days.size, SAMFE: [...days].filter(d => weekday(d) === 6).length, SONFE: [...days].filter(d => !weekday(d)).length, LOAD: 'X' }); }
  }
  for (const [id, hol, week, text] of PLANTS) {
    const on = i => week.includes(String(i)) ? 'X' : ''; let basis = 1; add('TFACD', { IDENT: id, VJAHR: FROM, BJAHR: TO, MOTAG: on(1), DITAG: on(2), MIWCH: on(3), DOTAG: on(4), FRTAG: on(5), SATAG: on(6), HOCID: hol, BASIS: 1, ABBR: '1', ...stamp, AKTVJAHR: FROM, AKTBJAHR: TO }); add('TFACT', { ...E, IDENT: id, LTEXT: text });
    for (let y = FROM; y <= TO; y++) { const off = new Set(holidays(hol, y).map(h => h.date)), m = months(y, d => week.includes(String(weekday(d))) && !off.has(d) ? '1' : '0'), all = Object.values(m).join(''), work = [...all].filter(x => x === '1').length; add('TFACS', { IDENT: id, JAHR: y, ...m, BASIS: basis, FENUM: off.size, WENUM: all.length - work, LOAD: 'X' }); basis += work; }
  }
  for (const [WAERS, BANKS, FACID] of [['INR', 'IN', 'I5'], ['EUR', 'DE', 'DE']]) add('TBKFK', { WAERS, BANKS, FACID });
  return n;
}
const months = (y, f) => { const o = {}; for (let m = 1; m <= 12; m++) { let s = ''; for (let d = `${y}${pad(m, 2)}01`; +d.slice(4, 6) === m; d = addDays(d, 1)) s += f(d); o['MON' + pad(m, 2)] = s; } return o; };
// Is it a working day in this factory calendar? As function DATE_CONVERT_TO_FACTORYDATE does it.
export const works = (db, id, d) => db.one('TFACS', { IDENT: id, JAHR: d.slice(0, 4) })['MON' + d.slice(4, 6)][+d.slice(6) - 1] === '1';
