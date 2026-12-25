// Small helpers for the master data of the new plants: tax numbers, change documents of what was created, blocks of numbers, shares.
import { pad, sum } from '../../core/util.js';
import { gstCheck } from '../sales/late.js';
import { put } from '../kit.js';

const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', D = '0123456789' + A;
export const upper = (s, n) => (s || '').toUpperCase().slice(0, n).trim(), short = s => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
// Right shape, wrong check character, so it can't be the number of a real firm.
export function gstin(r, state, name) { const L = () => A[r.int(0, 25)], s = `${state}${L()}${L()}${L()}${/Pvt|Ltd/.test(name) ? 'C' : 'F'}${name[0].toUpperCase()}${pad(r.int(1, 9999), 4)}${L()}1Z`; return s + D[(D.indexOf(gstCheck(s)) + r.int(1, 35)) % 36]; }
// One change document for each new record, numbered in the order of the days. list: [{ date, user, cls, id, tcode, tab, key }]
export function created(sys, r, list) {
  const { db } = sys, w = { OBJECT: 'AENDBELEG', SUBOBJECT: '', NRRANGENR: '01', TOYEAR: '0000' }; let n = Number(db.one('NRIV', w).NRLEVEL);
  for (const x of list.toSorted((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0)) {
    const nr = pad(++n, 10); db.insert('CDHDR', { OBJECTCLAS: x.cls, OBJECTID: x.id, CHANGENR: nr, USERNAME: x.user, UDATE: x.date, UTIME: pad(r.int(9, 17), 2) + pad(r.int(0, 59), 2) + pad(r.int(0, 59), 2), TCODE: x.tcode, CHANGE_IND: 'I', LANGU: 'E' });
    db.insert('CDPOS', { OBJECTCLAS: x.cls, OBJECTID: x.id, CHANGENR: nr, TABNAME: x.tab, TABKEY: db.mandt + x.key, FNAME: 'KEY', CHNGIND: 'I' });
  }
  db.update('NRIV', w, { NRLEVEL: pad(n, 20) });
}
// Counts up a range that is there already and writes the level at the end.
export function counter(sys, object, nr = '01', len = 10) { const { db } = sys, w = { OBJECT: object, SUBOBJECT: '', NRRANGENR: nr, TOYEAR: '0000' }, x = db.one('NRIV', w); let n = Math.max(Number(x.NRLEVEL), Number(x.FROMNUMBER) - 1); return { next: () => pad(++n, len), save: () => db.update('NRIV', w, { NRLEVEL: pad(n, 20) }) }; }
// The new plants have intervals of their own: their numbers came with the lists of the roll-out, so they are given from outside.
export const block = (sys, object, nr, from, to, level) => put(sys, 'NRIV', { OBJECT: object, SUBOBJECT: '', NRRANGENR: nr, TOYEAR: '0000', FROMNUMBER: from, TONUMBER: to, NRLEVEL: pad(level, 20), EXTERNIND: 'X' });
// Shares a number for all sixteen plants out to the plants that are built. factor: how much a factory, a distribution centre and a service plant need in comparison
export function split(total, plants, factor) { const f = p => (0.45 + 0.55 * p.weight) * factor[p.kind], all = Math.round(total * sum(plants, p => factor[p.kind]) / (11 * factor.factory + 3 * factor.dc + 2 * factor.service)), s = sum(plants, f); return new Map(plants.map(p => [p.werks, Math.round(all * f(p) / s)])); }
