// Runs one report away from the server. Write is off, so the database is opened read-only.
import { parentPort, workerData as w } from 'node:worker_threads';
import { runReport } from '../landscape/abap/run.js';
const MAX = 5000;
try { const lines = await runReport(w.db, w.name, w.params, { sources: new Map(w.sources), date: w.today }); parentPort.postMessage({ lines: lines.slice(0, MAX), total: lines.length, messages: lines.messages, files: Object.entries(lines.files ?? {}).map(([name, text]) => ({ name, text: text.slice(0, 20000) })) }); }
catch (e) { parentPort.postMessage({ error: String(e?.message ?? e).replace(/ in SELECT [\s\S]*/i, '').replace(/Pass \{ write: true \}.*$/, 'These screens only read, so it was not allowed.').slice(0, 400) }); }
