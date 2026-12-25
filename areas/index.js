// The business areas next to buying. Each lives in areas/NAME/index.js and plugs into the build through the same named parts (see CONTRACT.md, "Areas").
import { existsSync } from 'node:fs';
export const ORDER = ['finance', 'logistics', 'production', 'sales', 'projects', 'controlling', 'maintenance', 'approvals', 'edges', 'chains', 'group', 'office', 'legacy', 'habits', 'delivered'];
const all = []; for (const n of ORDER) if (existsSync(new URL(`./${n}/index.js`, import.meta.url)) && !(process.env.ECC_AREAS && !process.env.ECC_AREAS.split(',').includes(n))) all.push({ name: n, ...(await import(`./${n}/index.js`)).default });
// ECC_AREAS=sales,production builds only these. ECC_AREAS=none builds buying alone.
export const AREAS = all;
export const has = name => AREAS.some(a => a.name === name);
export const merged = part => Object.assign({}, ...AREAS.map(a => a[part] || {}));
export const each = (part, ...args) => { for (const a of AREAS) a[part]?.(...args); };
