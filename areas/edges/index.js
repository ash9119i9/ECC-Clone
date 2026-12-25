// The hard cases: what a grown ECC has beyond clean business. One file per row of COVERAGE.md. Each file adds what the row asks to build and hides its edge cases, with look-alikes that are fine.
// ECC_EDGES=03,05 builds only these rows, for a quick test. A row that names an area in `needs` is left out when a test build (ECC_AREAS) does not have that area.
import { existsSync, readdirSync } from 'node:fs';
const only = process.env.ECC_EDGES?.split(','), areas = process.env.ECC_AREAS?.split(','), dir = new URL('./', import.meta.url);
export const ROWS = []; for (const f of readdirSync(dir).filter(f => /^\d\d-[a-z-]+\.js$/.test(f)).sort()) if (!only || only.includes(f.slice(0, 2))) { const row = (await import(new URL(f, dir))).default; if (!areas || (row.needs || []).every(a => areas.includes(a))) ROWS.push({ nr: f.slice(0, 2), ...row }); }
const all = part => (...a) => { for (const r of ROWS) r[part]?.(...a); }, list = part => ROWS.flatMap(r => r[part] || []), map = part => Object.assign({}, ...ROWS.map(r => r[part] || {}));
// Every row draws from its own random stream, so a change in one doesn't move the others.
import { closing } from './trade.js'; // every row alone needs the stock at the end of the last period too
const history = h => { closing(h); for (const r of ROWS) r.history?.({ ...h, rng: h.sys.rng.fork('edges/' + r.nr) }); };
const joined = part => { const out = {}; for (const r of ROWS) for (const [k, v] of Object.entries(r[part] || {})) out[k] = out[k] ? out[k] + ' ' + v : v; return out; };
export default {
  customizing: all('customizing'), master: (sys, c) => { sys.edges = {}; all('master')(sys, c); }, opening: all('opening'), history, landscape: all('landscape'), after: all('after'), derive: all('derive'), damage: all('damage'), verify: all('verify'),
  reconcile: db => ROWS.flatMap(r => r.reconcile?.(db) || []), handlers: map('handlers'), indexes: list('indexes'), tables: [...new Set(list('tables'))], roles: map('roles'), tcodes: map('tcodes'), jobs: list('jobs'), jobTitles: map('jobTitles'), jobClasses: map('jobClasses'), moreTcodes: joined('moreTcodes'),
};
