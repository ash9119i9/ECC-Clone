// The year from April 2025 as shares of net sales, and which cost centre carries which cost. past.js makes the years before December 2024 with these numbers, so that both parts of the books follow the same rules.
// After a change of the two years: node simulation/ratios.js systems/ravi/ecc.db   (reads the system, writes ratios.json)
import { DatabaseSync } from 'node:sqlite';
import { writeFileSync } from 'node:fs';
const YEAR = '2025', db = new DatabaseSync(process.argv[2], { readOnly: true }), all = (s, ...a) => db.prepare(s).all(...a), months = f => Array.from({ length: 12 }, (_, i) => f(String(i + 1).padStart(2, '0'))).join('+'), round = v => Math.round(v * 1e5) / 1e5, out = {};
for (const b of ['1000', '2000']) {
  const pl = all(`SELECT RACCT a, SUM(${months(m => 'HSL' + m)}) v FROM GLT0 WHERE BUKRS=? AND RYEAR=? AND RACCT IN (SELECT SAKNR FROM SKA1 WHERE GVTYP<>'') GROUP BY 1 ORDER BY 1`, b, YEAR), net = -pl.filter(x => /^00008(00|04|08|88)/.test(x.a)).reduce((s, x) => s + x.v, 0), share = {}, centres = {};
  for (const x of pl) if (Math.abs(x.v / net) > 1e-4) share[+x.a] = round(x.v / net);
  // The part of a cost that stands on cost centres. The rest went to orders.
  for (const x of all(`SELECT KSTAR a, substr(OBJNR,7) k, SUM(${months(m => 'WKG0' + m)}) v FROM COSP WHERE WRTTP='04' AND OBJNR LIKE ? AND GJAHR=? GROUP BY 1,2 ORDER BY 1,2`, `KS1000000${b === '1000' ? '01' : '02'}%`, YEAR)) { const t = pl.find(p => p.a === x.a)?.v; if (share[+x.a] && x.v / t > 0.002) (centres[+x.a] ||= {})[x.k] = round(x.v / t); }
  out[b] = { share, centres };
}
writeFileSync(new URL('./ratios.json', import.meta.url), JSON.stringify(out).replace(/"(\d+)":\{"0/g, '\n"$1":{"0') + '\n'); console.log(Object.keys(out['1000'].share).length, 'accounts');
