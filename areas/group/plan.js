// The sixteen plants that the large company has on top of the normal one. Only the plan: which plants there are, what they do and how much of the work each one has. The tables are filled by the topics of this folder.
// kind: 'factory' makes its own products, 'dc' is a distribution centre that sells what the factories make and what is traded, 'service' repairs and sells spare parts.
// weight: share of the work. 1 is a plant with about 210 ledger lines a day.
import { Rng } from '../../core/util.js';
// town, SAP's region code, state code at the start of a GSTIN
const TOWNS = 'Nashik 13 27|Aurangabad 13 27|Kolhapur 13 27|Rajkot 06 24|Vadodara 06 24|Coimbatore 22 33|Hosur 22 33|Belgaum 10 29|Hubballi 10 29|Indore 12 23|Faridabad 07 06|Ludhiana 19 03|Jamshedpur 34 20|Howrah 25 19|Visakhapatnam 01 37|Bhiwandi 13 27|Kundli 07 06|Sriperumbudur 22 33|Dankuni 25 19|Jaipur 20 08'.split('|').map(x => x.split(' '));
const KINDS = ['factory', 'factory', 'factory', 'factory', 'factory', 'factory', 'factory', 'factory', 'factory', 'factory', 'factory', 'dc', 'dc', 'dc', 'service', 'service'];
const NUMBERS = ['1110', '1120', '1130', '1140', '1150', '1160', '1170', '1180', '1210', '1220', '1230', '1310', '1320', '1330', '1410', '1420'];
/* [{ werks, bukrs: '1000', town, regio, gst, kind, weight, nr }]. nr counts from 1 and stays the same, however many plants are built, so number blocks can hang on it.
   ECC_GROUP=2 builds only the first two factories, one distribution centre and one service plant, for a quick test. ECC_GROUP=1110,1310 builds exactly these. */
export function plants(c) {
  if (c.scale !== 'large') return [];
  const r = new Rng(c.seed).fork('group/plan'), towns = r.shuffle(TOWNS.filter(([t]) => t !== c.town && !/^(Kolhapur|Nashik)$/.test(t))), all = NUMBERS.map((werks, i) => ({ nr: i + 1, werks, bukrs: '1000', town: towns[i][0], regio: towns[i][1], gst: towns[i][2], kind: KINDS[i], weight: KINDS[i] === 'factory' ? r.pick([0.6, 0.8, 1, 1, 1.2, 1.5]) : r.pick([0.4, 0.6, 0.8]) }));
  const only = process.env.ECC_GROUP; if (!only) return all; if (only.length > 3) return all.filter(p => only.split(',').includes(p.werks));
  return [...all.filter(p => p.kind === 'factory').slice(0, +only), all.find(p => p.kind === 'dc'), all.find(p => p.kind === 'service')];
}
// How many of each, for all sixteen plants. A smaller test takes its share.
export const TARGET = { suppliers: 2500, customers: 2500, materials: 8700, ledgerLines: 2400000 };
export const part = (n, list, p) => Math.round(n * p.weight / list.reduce((a, x) => a + x.weight, 0) * list.length / NUMBERS.length);
