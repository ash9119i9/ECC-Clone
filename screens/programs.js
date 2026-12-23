// The company's own ABAP programs: source, selection fields, and running one with write off, in a worker so a slow one can be stopped.
import { readFileSync, statSync } from 'node:fs';
import { Worker } from 'node:worker_threads';
import { statements, references } from '../landscape/abap/parse.js';
import { tables as DICT } from '../core/dictionary.js';
import { LABELS } from './fields.js';
import { store, date } from './format.js';
import { Clean, PAY } from './engine.js';

export class Programs {
  constructor(file, dbFile, { seconds = 60 } = {}) { this.file = file; this.dbFile = dbFile; this.seconds = seconds; this.busy = false; this.stop = null; }
  get all() { try { const m = statSync(this.file).mtimeMs; if (m !== this.mark) { this.map = new Map(Object.entries(JSON.parse(readFileSync(this.file)))); this.mark = m; } return this.map; } catch { return this.map ?? new Map(); } }
  get(name) { return this.all.get(name); }
  isReport(name) { return /^\s*(REPORT|PROGRAM)\s/im.test(this.get(name) ?? ''); }
  // Everything a program can reach in the company's own code.
  reach(name, seen = new Set()) { if (seen.has(name) || !this.get(name)) return seen; seen.add(name); const r = references(this.get(name), t => !!DICT[t]); for (const x of [...r.programs, ...r.includes, ...r.functions]) this.reach(x, seen); return seen; }
  // Why a program can't be run here, or null.
  refuse(name) {
    if (!this.isReport(name)) return 'This is not a report, so it cannot be run by itself.'; const text = [...this.reach(name)].map(n => this.get(n)).join('\n'), pay = [...PAY].filter(t => new RegExp(`\\b${t}\\b`, 'i').test(text));
    if (pay.length) return `This program reads pay data (${pay.join(', ')}), which these screens do not show.`; if (/\b(BCODE|PASSCODE|PWDSALTEDHASH|OCOD\d)\b/i.test(text)) return 'This program reads password fields, which these screens do not show.'; return null;
  }
  fields(name, today) {
    const out = []; for (const { text } of statements(this.get(name) ?? '')) {
      const m = /^(PARAMETERS?|SELECT-OPTIONS)\s+(\w+)(?:\((\d+)\))?\s*(.*)$/is.exec(text); if (!m || /NO-DISPLAY/i.test(m[4])) continue; const rest = m[4], ref = /\b(?:FOR|TYPE|LIKE)\s+(\w+)-(\w+)/i.exec(rest), f = ref && DICT[ref[1].toUpperCase()]?.byName[ref[2].toUpperCase()], d = /\bDEFAULT\s+('(?:[^']|'')*'|\S+)/i.exec(rest)?.[1];
      const day = f?.type === 'DATS' || /sy-datum/i.test(ref?.[0] ?? '') || /TYPE\s+d\b/i.test(rest), box = /AS CHECKBOX|RADIOBUTTON/i.test(rest); let value = d === undefined ? '' : /^sy-datum$/i.test(d) ? today : d.replace(/^'|'$/g, '').replace(/''/g, "'"); if (day && /^\d{8}$/.test(value)) value = `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6)}`;
      out.push({ name: m[2].toLowerCase(), range: /^SELECT/i.test(m[1]), kind: box ? 'box' : day ? 'date' : 'text', label: f ? LABELS[f.name] ?? f.text : day ? 'Date' : { file: 'File', days: 'Days', all: 'Show all', test: 'Test run', min: 'At least', zero: 'With zero stock' }[m[2].toLowerCase().replace(/^[ps]_/, '')] ?? LABELS[m[2].toUpperCase().replace(/^[PS]_/, '')] ?? m[2], hint: f?.name ?? '', must: /OBLIGATORY/i.test(rest), value, f });
    } return out;
  }
  async run(name, given, today) {
    const no = this.refuse(name); if (no) throw new Clean(no, 422); if (this.busy) throw new Clean('Another report is running. Try again in a moment.', 409); if (!given || typeof given !== 'object' || Array.isArray(given)) throw new Clean('Send the selection fields.');
    const fields = this.fields(name, today), params = {}; for (const k of Object.keys(given)) if (!fields.some(f => f.name === k)) throw new Clean(`${name} has no field ${k.slice(0, 40)}.`);
    const conv = (f, v) => { v = String(v).trim(); if (v.length > 200) throw new Clean(`${f.label} is too long.`); if (f.kind === 'date' && v) { const d = v.replace(/-/g, ''); if (!/^\d{8}$/.test(d) || !date(d)) throw new Clean(`"${v}" is not a date (${f.label}).`); return d; } if (f.f?.type === 'NUMC' && v && !/^\d+$/.test(v)) throw new Clean(`"${v}" is not a number (${f.label}).`); return f.f && v && !v.includes('*') ? store(f.f, v) : v; };
    for (const f of fields) {
      const v = given[f.name]; if (f.kind === 'box') { params[f.name] = v ? 'X' : ''; continue; }
      if (f.range) { const { from = '', to = '' } = v && typeof v === 'object' ? v : { from: v ?? '' }, list = String(from).split(',').map(x => conv(f, x)).filter(Boolean); if (to && list.length > 1) throw new Clean(`${f.label}: give a list or a range, not both.`); if (to) params[f.name] = { from: list[0] ?? '', to: conv(f, to) }; else if (list.length) params[f.name] = list; if (f.must && !params[f.name]) throw new Clean(`Fill in ${f.label}.`); }
      else { const x = conv(f, v ?? ''); if (f.must && !x) throw new Clean(`Fill in ${f.label}.`); if (x || v === '') params[f.name] = x; }
    }
    this.busy = true; const t = performance.now();
    try {
      const r = await new Promise((ok, fail) => {
        const w = new Worker(new URL('./run-worker.js', import.meta.url), { workerData: { db: this.dbFile, name, params, sources: [...this.all], today }, stdout: true, stderr: true, resourceLimits: { maxOldGenerationSizeMb: 1500 } }), timer = setTimeout(() => { w.terminate(); fail(new Clean(`The report took longer than ${this.seconds} seconds and was stopped. Choose fewer items.`, 422)); }, this.seconds * 1000); this.stop = () => w.terminate();
        w.once('message', m => { clearTimeout(timer); w.terminate(); ok(m); }); w.once('error', e => { clearTimeout(timer); fail(new Clean('The report stopped: ' + e.message.slice(0, 300), 422)); }); w.once('exit', () => { clearTimeout(timer); fail(new Clean('The report stopped without a result.', 422)); });
      }); if (r.error) throw new Clean('The report stopped with an error: ' + r.error, 422); return { ...r, ms: Math.round(performance.now() - t) };
    } finally { this.busy = false; this.stop = null; }
  }
}
