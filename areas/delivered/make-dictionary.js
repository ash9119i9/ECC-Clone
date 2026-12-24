// Prints the names make-dictionary.py asks for: every domain, table and data element of SAP's in our tables. The ones used most come first.
import { raw } from '../../core/dictionary.js';
const count = part => { const s = new Map(); for (const t of Object.values(raw)) if (!t.by) for (const f of t.fields) if (/^[A-XZ0-9/][A-Z0-9_/]*$/.test(f[part] || '') && !/^[ZY]/.test(f[part])) s.set(f[part], (s.get(f[part]) || 0) + 1); return [...s].sort((a, b) => b[1] - a[1]).map(x => x[0]); };
console.log([...count('domain').map(x => 'doma ' + x), ...Object.keys(raw).filter(t => !raw[t].by && !/^CE[1-4]\d/.test(t)).map(x => 'tabl ' + x), ...count('elem').map(x => 'dtel ' + x)].join('\n'));
