// The large company: sixteen more plants with their own suppliers, customers, materials, people and two years of work. Only with `--scale large`. A normal build doesn't change: every part returns at once.
// One file per topic, picked up by itself: NN-name.js with the same parts as an area (CONTRACT.md, "Round 9"). 01-09 settings, people and master data, 11-19 daily work, 21-29 problems to find. ECC_GROUP_TOPICS=01,03 builds only these.
import { readdirSync } from 'node:fs';
import { plants } from './plan.js';
const only = process.env.ECC_GROUP_TOPICS?.split(','), dir = new URL('./', import.meta.url), large = sys => sys.scale === 'large';
export const TOPICS = []; for (const f of readdirSync(dir).filter(f => /^\d\d-[a-z-]+\.js$/.test(f)).sort()) if (!only || only.includes(f.slice(0, 2))) TOPICS.push({ nr: f.slice(0, 2), ...(await import(new URL(f, dir))).default });
const all = part => (sys, ...a) => { if (large(sys)) for (const t of TOPICS) t[part]?.(sys, ...a); }, list = part => TOPICS.flatMap(t => t[part] || []);
// What the topics share. Shapes: CONTRACT.md, "Round 9"
const group = (sys, c) => sys.group ??= { plants: plants(c), vendors: [], customers: [], materials: [], sources: [], goods: [], seen: {} };
// People [job, count, bukrs, werks] depend on the plants, so this part is a function. Roles and transactions would show in the normal company too: they are written in customizing or master.
const jobs = c => c.scale === 'large' ? TOPICS.flatMap(t => t.jobs?.(c, plants(c)) || []) : [];
export default {
  jobs, customizing: (sys, c) => { if (large(sys)) { group(sys, c); all('customizing')(sys, c); } }, master: all('master'), opening: all('opening'), landscape: all('landscape'), after: all('after'), derive: all('derive'), damage: all('damage'), verify: all('verify'),
  history: h => { if (large(h.sys)) for (const t of TOPICS) t.history?.({ ...h, group: h.sys.group, rng: h.sys.rng.fork('group/' + t.nr) }); },
  reconcile: db => TOPICS.flatMap(t => t.reconcile?.(db) || []), indexes: list('indexes'),
};
