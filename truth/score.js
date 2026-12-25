// Compares what the intelligence layer claimed with the answer key. findings: [{ kind, key, value?, chain? }]. chain: the objects the problem went through, as TABLE:KEY/KEY
import { readFileSync } from 'node:fs';
const canon = k => String(k).split('+').map(s => s.trim()).sort().join('+');
// Here the finding has to say the right cause as its value, not only that something is wrong
const NAMED = new Set(['GRIR_OPEN_CAUSE']);
export function score(truth, findings) {
  const kinds = new Map(), of = k => { if (!kinds.has(k)) kinds.set(k, { kind: k, sub: '', planted: 0, found: 0, missed: [], falseAlarms: 0, fooled: 0, wrongValue: 0, examples: [], steps: 0, named: 0, wrongSteps: 0 }); return kinds.get(k); };
  const real = new Map(), decoy = new Set();
  for (const t of truth) { if (t.kind.endsWith('_DECOY')) { decoy.add(t.kind.replace('_DECOY', '') + '|' + canon(t.key)); of(t.kind.replace('_DECOY', '')); continue; } const k = of(t.kind); k.sub = t.sub; k.planted++; k.steps += Math.max(0, (t.chain?.length || 0) - 1); real.set(t.kind + '|' + canon(t.key), t); }
  const said = new Set();
  for (const f of findings) {
    const id = f.kind + '|' + canon(f.key); if (said.has(id)) continue; said.add(id); const k = of(f.kind), t = real.get(id);
    if (!t) { k.falseAlarms++; if (decoy.has(id)) k.fooled++; if (k.examples.length < 5) k.examples.push(f.key); }
    else if (f.kind === 'RULE_VALUE' ? Number(f.value) !== Number(t.expected?.value ?? t.expected) : NAMED.has(f.kind) && String(f.value ?? '').trim().toLowerCase() !== t.expected) k.wrongValue++; else k.found++;
    // The cause alone is not the whole story: how many of the other steps were named, and how many that have nothing to do with it
    if (t?.chain) { const want = new Set(t.chain.slice(1)), got = new Set((f.chain || []).filter(s => s !== t.chain[0])); for (const s of got) want.has(s) ? k.named++ : k.wrongSteps++; }
  }
  for (const [id, t] of real) if (!said.has(id)) of(t.kind).missed.push(t.key);
  return [...kinds.values()].map(k => ({ ...k, recall: k.planted ? k.found / k.planted : null, chain: k.steps ? k.named / k.steps : null, precision: k.found + k.falseAlarms + k.wrongValue ? k.found / (k.found + k.falseAlarms + k.wrongValue) : null })).sort((a, b) => (a.sub + a.kind).localeCompare(b.sub + b.kind));
}
export const load = f => JSON.parse(readFileSync(f, 'utf8'));
