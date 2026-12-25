// How many machines each work centre of the new factories needs, so that production can keep up with the plan of the sales department.
// 02-centres.js sets the number by the size of the plant, before anybody knows the products. Here it is raised where routings and quantities ask for more. Called from 13-selling.js, after need[] is there (11-buying.js).
import { forget } from '../production/structure.js';
import { DAY } from '../production/shop.js';

const FULL = 0.52, DAYS = 24.5; // share of the time that a machine can be planned for, working days in a month
export function machines(sys) {
  const { db } = sys, G = sys.group, need = new Map(), raised = []; // work centre: minutes a month
  for (const m of G.materials) {
    const n = m.need?.[m.home] || 0; if (m.level === undefined || !m.plnnr || !n) continue;
    for (const o of db.select('PLPO', { PLNTY: 'N', PLNNR: m.plnnr }, { fields: ['ARBID', 'VGW01', 'VGW02', 'VGW03'] })) need.set(o.ARBID, (need.get(o.ARBID) || 0) + n * (o.VGW01 / Math.max(1, m.lot || 1) + Math.max(o.VGW02, o.VGW03)));
  }
  for (const p of G.plants) for (const z of p.kind === 'factory' ? p.centres || [] : []) {
    const count = Math.ceil((need.get(z.arbid) || 0) / (DAY * DAYS * FULL)); if (count <= z.count) continue; const KAPID = db.one('CRHD', { OBJTY: 'A', OBJID: z.arbid }).KAPID; raised.push([p.werks, z.arbpl, z.count, count]); z.count = count;
    db.update('KAKO', { KAPID }, { AZNOR: count, AZMAX: count }); db.update('KAZY', { KAPID }, { ANZHL: count }); for (const { TAGNR, SCHNR, EINZT } of db.select('KAPA', { KAPID }, { fields: ['TAGNR', 'SCHNR', 'EINZT'] })) db.update('KAPA', { KAPID, TAGNR, SCHNR }, { ANZHL: count, KAPAZ: EINZT * count });
  }
  const now = new Map(G.plants.flatMap(p => (p.centres || []).map(z => [z.arbid, z.count]))), wide = new Set(raised.map(x => x[0] + x[1])); // a large order runs on up to a third of the machines at once
  for (const p of G.plants) for (const z of p.centres || []) if (wide.has(p.werks + z.arbpl)) db.update('PLPO', { ARBID: z.arbid }, { SPLIM: Math.max(1, Math.ceil(now.get(z.arbid) / 3)) });
  forget(db); return raised;
}
