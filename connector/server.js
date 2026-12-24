// The RFC stand-in over HTTP, for this computer only. POST /rfc { function, importing }. GET /file/NAME for files that basis would hand over.
// Usage: node connector/server.js DATABASE [PORT] [USAGE.json] [SOURCES: folder or JSON file] [odp]
// IDocs that are open and ODP pointers belong to this one process, so all its callers share them, as if they were one RFC session.
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { createRfc, RfcError } from './rfc-server.js';

const LIMIT = 1 << 20;
export function serve(rfc, port = 4700) {
  const server = createServer(async (req, res) => {
    const send = (status, body) => { if (res.headersSent) return; const s = JSON.stringify(body); res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(s), 'x-content-type-options': 'nosniff', ...(status === 413 ? { connection: 'close' } : {}) }); res.end(s); };
    const bad = (status, key, message) => send(status, { error: { key, message } });
    try {
      // Only programs on this computer: a web page can neither use another host name nor send JSON here without a check that we never answer.
      if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host ?? '') || req.headers.origin) return bad(403, 'FORBIDDEN', 'Only for programs on this computer');
      if (req.method === 'GET' && req.url.startsWith('/file/')) return send(200, rfc.file(decodeURIComponent(req.url.slice(6))));
      if (req.method !== 'POST' || req.url !== '/rfc') return bad(404, 'NOT_FOUND', 'Use POST /rfc');
      if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) return bad(415, 'BAD_REQUEST', 'Send JSON');
      const parts = []; let size = 0;
      for await (const c of req) { if ((size += c.length) > LIMIT) return bad(413, 'TOO_LARGE', 'The request is larger than 1 MB'); parts.push(c); }
      let b; try { b = JSON.parse(Buffer.concat(parts)); } catch { return bad(400, 'BAD_REQUEST', 'This is not JSON'); }
      if (typeof b?.function !== 'string') return bad(400, 'BAD_REQUEST', 'Say which function to call');
      send(200, rfc.call(b.function, b.importing ?? {}));
    } catch (e) { if (e instanceof RfcError) bad(422, e.key, e.message); else bad(500, 'SYSTEM_FAILURE', 'The call failed'); }
  });
  return new Promise((ok, no) => { server.once('error', no); server.listen(port, '127.0.0.1', () => ok(server)); });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [db, port = '4700', usage, sources, odp] = process.argv.slice(2);
  if (!db) { console.error('Usage: node connector/server.js DATABASE [PORT] [USAGE.json] [SOURCES] [odp]'); process.exit(1); }
  const s = await serve(createRfc(db, { usage, sources, odp: odp === 'odp' }), Number(port)); console.log(`Read-only RFC stand-in on http://127.0.0.1:${s.address().port}/rfc`);
}
