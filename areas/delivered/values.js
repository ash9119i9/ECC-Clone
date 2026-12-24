// Every field whose domain has fixed values, against the values that are really there. One pass over each table, so nothing is a sample.
import { tables } from '../../core/dictionary.js';
import { isView } from '../../core/views.js';
import { pages } from './dictionary.js';
// Values that a real system has too although the domain doesn't list them. The reason stands with each.
export const KNOWN = {
  'EKKO-STATU': [['9'], 'orders entered with ME21N, SAP KBA 2472662'],
  'DD03L-ADMINFIELD': [[...'0123456789'], 'how deep the include lies that brought the field; the domain is a flag'],
  'DD08L-FRKART': [['KEY', 'REF'], 'kind of the foreign key fields as the ABAP dictionary writes it (key fields, no key fields); from memory'],
  ...Object.fromEntries(['BKPF', 'BSEG_ADD', 'FAGLFLEXA'].map(t => [`${t}-BSTAT`, [['L'], 'posted in a ledger beside the leading one only; newer than the list of the domain']])),
  'RBKP-RBSTAT': [['A', 'B', 'C', 'D', 'E'], 'invoices that are parked or held; newer than the list of the domain. SAP support articles name A as parked'],
  'EKBE-VGABE': [['P'], 'parked invoice in the history of the order; from memory'],
  'SOOD-EXTCT': [['K'], 'the content lies in the Knowledge Provider'],
  'SWW_CONTOB-TYPE': [['O'], 'object reference in a container of the workflow; from memory'],
  'RKPF-KZVER': [['F', 'K', 'U'], 'origin of the reservation: order, cost center, transfer; from memory'],
};
const quote = v => `'${v.replaceAll("'", "''")}'`;
export function wrongValues(db) {
  const D = pages().domains, out = []; let fields = 0;
  for (const t of Object.values(tables)) {
    if (isView(t.name) || t.category === 'INTTAB') continue;
    const list = t.fields.filter(f => (f.type === 'CHAR' || f.type === 'NUMC') && D[f.domain]?.[6].length).map(f => {
      const one = [], range = []; for (const [low, high] of D[f.domain][6]) { const x = v => f.type === 'NUMC' ? v.padStart(f.len, '0') : v; if (high) range.push(`"${f.name}" BETWEEN ${quote(x(low))} AND ${quote(x(high))}`); else one.push(quote(x(low))); }
      for (const v of KNOWN[`${t.name}-${f.name}`]?.[0] ?? []) one.push(quote(v)); one.push("''"); if (f.type === 'NUMC') one.push(quote('0'.repeat(f.len))); return { f, bad: `NOT ("${f.name}" IN (${one})${range.map(r => ' OR ' + r).join('')})` };
    });
    fields += list.length; if (!list.length) continue; const found = db.query(`SELECT ${list.map((x, i) => `MAX(${x.bad}) c${i}`)} FROM "${t.name}"`)[0];
    list.forEach((x, i) => { if (found['c' + i]) out.push(`${t.name}-${x.f.name} (${x.f.domain}): ${db.query(`SELECT "${x.f.name}" v,COUNT(*) n FROM "${t.name}" WHERE ${x.bad} GROUP BY 1 ORDER BY 2 DESC LIMIT 12`).map(r => `${r.v} ${r.n}`).join(', ')}`); });
  }
  return { fields, wrong: out };
}
