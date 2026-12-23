// Compares what the intelligence layer claimed with the answer key. findings: [{ kind, key, value? }]
import { readFileSync } from 'node:fs';
const canon = k => String(k).split('+').map(s => s.trim()).sort().join('+');
export function score(truth, findings) {
  const kinds = new Map(), of = k => { if (!kinds.has(k)) kinds.set(k, { kind: k, sub: '', planted: 0, found: 0, missed: [], falseAlarms: 0, fooled: 0, wrongValue: 0, examples: [] }); return kinds.get(k); };
  const real = new Map(), decoy = new Set();
  for (const t of truth) { if (t.kind.endsWith('_DECOY')) { decoy.add(t.kind.replace('_DECOY', '') + '|' + canon(t.key)); of(t.kind.replace('_DECOY', '')); continue; } const k = of(t.kind); k.sub = t.sub; k.planted++; real.set(t.kind + '|' + canon(t.key), t); }
  const said = new Set();
  for (const f of findings) {
    const id = f.kind + '|' + canon(f.key); if (said.has(id)) continue; said.add(id); const k = of(f.kind), t = real.get(id);
    if (!t) { k.falseAlarms++; if (decoy.has(id)) k.fooled++; if (k.examples.length < 5) k.examples.push(f.key); }
    else if (f.kind === 'RULE_VALUE' && Number(f.value) !== Number(t.expected?.value ?? t.expected)) k.wrongValue++; else k.found++;
  }
  for (const [id, t] of real) if (!said.has(id)) of(t.kind).missed.push(t.key);
  return [...kinds.values()].map(k => ({ ...k, recall: k.planted ? k.found / k.planted : null, precision: k.found + k.falseAlarms + k.wrongValue ? k.found / (k.found + k.falseAlarms + k.wrongValue) : null })).sort((a, b) => (a.sub + a.kind).localeCompare(b.sub + b.kind));
}
export const load = f => JSON.parse(readFileSync(f, 'utf8'));
