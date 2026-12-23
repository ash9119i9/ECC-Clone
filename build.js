// Builds one complete simulated ECC system from a seed.
import { mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { Ecc } from './core/system.js';
import { company } from './setup/company.js';
import { customizing } from './setup/customizing.js';
import { master } from './setup/master.js';
import { users } from './setup/users.js';
import { landscape, postHistory } from './landscape/landscape.js';
import { history } from './simulation/history.js';
import { usage } from './simulation/usage.js';
import { derive, damage } from './truth/derive.js';
import { AREAS, each } from './areas/index.js';
const modules = await Promise.all(['mm-purchasing', 'mm-inventory', 'mm-invoice', 'fi'].map(m => import(`./modules/${m}.js`)));

export const home = seed => new URL(`./systems/${seed}/`, import.meta.url).pathname;
export function build(seed = 'ravi', { days, memory = false, plain = false, log = () => {} } = {}) {
  const c = company(seed), dir = home(seed), file = memory ? ':memory:' : dir + 'ecc.db', clock = [], step = (n, f) => { const t = performance.now(), r = f(); clock.push([n, Math.round(performance.now() - t)]); log(`${n}: ${clock.at(-1)[1]} ms`); return r; };
  if (!memory) { mkdirSync(dir, { recursive: true }); if (existsSync(file)) rmSync(file); }
  const sys = new Ecc(file, { create: true, seed, truth: [] }); sys.register(...modules.map(m => m.default), ...AREAS.map(a => a.handlers || {}));
  for (const m of modules) for (const [t, ...f] of m.indexes || []) sys.db.index(t, ...f);
  for (const a of AREAS) for (const [t, ...f] of a.indexes || []) sys.db.index(t, ...f);
  sys.db.index('COEP', 'OBJNR');
  // All inside one database transaction, so a stopped build leaves nothing half done.
  const h = sys.batch(() => {
    step('settings', () => { customizing(sys, c); each('customizing', sys, c); }); step('users', () => users(sys, c)); step('master data', () => { master(sys, c); each('master', sys, c); }); if (!plain) step('landscape', () => { landscape(sys, c); each('landscape', sys, c); });
    const x = step('history', () => history(sys, c, { days, log }));
    step('usage', () => usage(sys, c)); if (!plain) step('jobs and messages', () => { postHistory(sys, c); each('after', sys, c); }); step('answer key', () => { derive(sys, c, x.seen); each('derive', sys, c); });
    return x;
  });
  const summary = { seed, steps: h.steps, refused: h.refused, clock };
  // Checked before the planned damage, so a mistake in the simulator can't hide behind it.
  sys.beforeDamage?.(sys);
  return { sys, c, summary, finish() {
    sys.batch(() => { damage(sys); each('damage', sys, c); });
    if (memory) return; mkdirSync(new URL('./truth/answers/', import.meta.url), { recursive: true });
    writeFileSync(dir + 'usage.json', JSON.stringify({ rows: [...sys.usage].map(([k, n]) => { const [kind, obj, user, m, caller] = k.split('|'); return [kind, obj, user, m, caller, n]; }) }));
    writeFileSync(dir + 'sources.json', JSON.stringify(Object.fromEntries(sys.sources || [])));
    writeFileSync(new URL(`./truth/answers/${seed}.json`, import.meta.url), JSON.stringify(sys.truth, null, 1));
  } };
}
