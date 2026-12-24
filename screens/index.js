// All screens by transaction code. Adding a screen is one entry in a file of defs/.
const files = await Promise.all(['buying', 'stock', 'finance', 'sales', 'production', 'projects', 'controlling', 'people', 'requests', 'approvals', 'system'].map(f => import(`./defs/${f}.js`)));
export const DEFS = files.flatMap(f => f.default), AREAS = ['Buying', 'Stock', 'Sales', 'Production', 'Projects', 'Finance', 'Controlling', 'Maintenance', 'People', 'System'];
export const SCREENS = new Map(DEFS.map(d => [d.code, d])); for (const d of DEFS) for (const a of d.alias?.split(' ') ?? []) if (!SCREENS.has(a)) SCREENS.set(a, d);
