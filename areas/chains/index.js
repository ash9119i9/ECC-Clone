// Problems that cross areas: one cause, and what follows from it in other areas; several problems on one document; fraud that somebody hides. One file per topic, picked up by itself.
// Every answer has a chain: the cause first, then each document or object that carries it on (CONTRACT.md, "Round 8"). ECC_CHAINS=11,31 builds only these topics, for a quick test.
import { readdirSync } from 'node:fs';
const only = process.env.ECC_CHAINS?.split(','), areas = process.env.ECC_AREAS?.split(','), dir = new URL('./', import.meta.url);
export const TOPICS = []; for (const f of readdirSync(dir).filter(f => /^\d\d-[a-z-]+\.js$/.test(f)).sort()) if (!only || only.includes(f.slice(0, 2))) { const t = (await import(new URL(f, dir))).default; if (!areas || (t.needs || []).every(a => areas.includes(a))) TOPICS.push({ nr: f.slice(0, 2), ...t }); }
const all = part => (...a) => { for (const t of TOPICS) t[part]?.(...a); }, list = part => TOPICS.flatMap(t => t[part] || []), map = part => Object.assign({}, ...TOPICS.map(t => t[part] || {}));
// Every topic draws from its own random stream, so a change in one doesn't move the others.
const history = h => { for (const t of TOPICS) t.history?.({ ...h, rng: h.sys.rng.fork('chains/' + t.nr) }); };
const joined = part => { const out = {}; for (const t of TOPICS) for (const [k, v] of Object.entries(t[part] || {})) out[k] = out[k] ? out[k] + ' ' + v : v; return out; };
export default {
  customizing: all('customizing'), master: (sys, c) => { sys.chains = {}; all('master')(sys, c); }, opening: all('opening'), history, landscape: all('landscape'), after: all('after'), derive: all('derive'), damage: all('damage'), verify: all('verify'),
  reconcile: db => TOPICS.flatMap(t => t.reconcile?.(db) || []), handlers: map('handlers'), indexes: list('indexes'), tables: [...new Set(list('tables'))], roles: map('roles'), tcodes: map('tcodes'), jobs: list('jobs'), jobTitles: map('jobTitles'), jobClasses: map('jobClasses'), moreTcodes: joined('moreTcodes'),
};
