// The screens over HTTP, for this computer only and only to read. Pages are static, data comes from /api/<same path as the page>.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { Engine, Clean, PAY } from './engine.js';
import { Programs } from './programs.js';
import { SCREENS, DEFS, AREAS } from './index.js';
import { command, search } from './search.js';
import { tableList, tableData, tableDef, record, structure } from './tables.js';
import { home } from './home.js';
import { date } from './format.js';

const FILES = Object.fromEntries([['/app.js', 'text/javascript'], ['/style.css', 'text/css'], ['/icon.svg', 'image/svg+xml'], ['/index.html', 'text/html']].map(([p, t]) => [p, { type: t + '; charset=utf-8', body: readFileSync(new URL('./web' + p, import.meta.url)) }]));
const SAFE = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cross-origin-resource-policy': 'same-origin', 'x-frame-options': 'DENY', 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'" };

export function serve(dir, port = 4701, opts = {}) {
  const e = new Engine(dir + 'ecc.db', SCREENS); e.programs = new Programs(dir + 'sources.json', dir + 'ecc.db', opts);
  const meta = () => { const c = e.rows('T001', {}, { order: 'BUKRS' })[0]; return { company: c?.BUTXT ?? 'Company', today: date(e.today), areas: AREAS.map(a => ({ name: a, screens: [...DEFS.filter(d => d.area === a && !d.key && !d.hidden).map(d => ({ code: d.code, title: d.title, empty: !e.has(d.table) || !!d.check && !e.get(`SELECT 1 x FROM "${d.table}" WHERE ${d.check} LIMIT 1`) })), ...(a === 'System' ? [{ code: 'SE16', title: 'Tables' }] : [])] })) }; };
  const page = (seg, query) => {
    if (!seg.length) return { code: 'Home', ...home(e) }; const [first, ...args] = seg, W = first.toUpperCase();
    if (first === 'search') { const q = (query.q ?? '').trim().slice(0, 100), rows = q ? search(e, q) : []; return { code: 'Search', title: 'Search', name: q, key: '', blocks: [rows.length ? { type: 'table', cols: [{ label: 'What' }, { label: 'Number' }, { label: 'Name' }], rows, total: rows.length, page: 1, size: 200, main: true } : { type: 'note', text: `Nothing found for "${q}".` }] }; }
    if (W === 'SE16') return { code: W, area: 'System', list: args.length ? ['SE16', 'Tables'] : null, ...(!args.length ? tableList(e, query) : args.length === 1 ? tableData(e, args[0], query) : record(e, args[0], args.slice(1))) }; if (W === 'SE11') return args.length ? { code: W, area: 'System', list: ['SE16', 'Tables'], ...structure(e, args[0]) } : { go: '/SE16' };
    const d = SCREENS.get(W); if (!d) throw new Clean(`There is no screen for ${first.slice(0, 40)}.`, 404); const about = { code: d.code === W || !d.key ? d.code : W, area: d.area };
    if (!d.key) return { ...about, title: d.title, name: '', key: args.join(' '), ...e.list(d, query) }; if (!args.length) return { go: '/' + (d.list ?? '') };
    const m = e.detail(d, args, query), l = SCREENS.get(d.listOf?.(e.find(d.code, args)[0] ?? {}) ?? d.list); return { ...about, ...m, title: m.title || d.title, list: l && [l.code, l.title], area: l?.area ?? d.area };
  };
  const server = createServer(async (req, res) => {
    const send = (status, body, type = 'application/json; charset=utf-8', extra = {}) => { if (res.headersSent) return res.end(); const b = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body); res.writeHead(status, { ...SAFE, 'content-type': type, 'content-length': Buffer.byteLength(b), ...extra }); res.end(req.method === 'HEAD' ? undefined : b); }, no = (s, m) => send(s, { error: m }, undefined, s === 413 ? { connection: 'close' } : {});
    try {
      const own = server.address().port, host = req.headers.host ?? ''; if (host !== `127.0.0.1:${own}` && host !== `localhost:${own}`) return no(403, 'Only for this computer.'); if (req.headers.origin && req.headers.origin !== `http://${host}`) return no(403, 'Not from another page.');
      if ((req.url ?? '').length > 4000) return no(414, 'The address is too long.'); const u = new URL(req.url, 'http://' + host), api = u.pathname.startsWith('/api/') || u.pathname === '/api'; if (api && ['cross-site', 'same-site'].includes(req.headers['sec-fetch-site'])) return no(403, 'Not from another page.');
      let seg; try { seg = u.pathname.split('/').slice(1).filter(Boolean).map(decodeURIComponent); } catch { return no(400, 'The address is not valid.'); } const query = Object.fromEntries(u.searchParams);
      if (req.method === 'POST' && seg[0] === 'api' && seg[1] === 'run' && seg.length === 3) {
        if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) return no(415, 'Send JSON.'); let size = 0; const parts = []; for await (const c of req) { if ((size += c.length) > 65536) return no(413, 'The request is too large.'); parts.push(c); } let b; try { b = JSON.parse(Buffer.concat(parts)); } catch { return no(400, 'This is not JSON.'); }
        e.request(); const name = seg[2].toUpperCase(); if (!e.programs.get(name)) return no(404, `There is no program ${name.slice(0, 40)} here.`); return send(200, await e.programs.run(name, b, e.today));
      }
      if (!['GET', 'HEAD'].includes(req.method)) return no(405, 'These screens only read.'); if (!api) { const f = FILES[u.pathname]; return f ? send(200, f.body, f.type) : /\.(js|css|html|ico|png|svg|map|txt|xml|json)$/.test(u.pathname) && seg.length === 1 ? no(404, 'Not found.') : send(200, FILES['/index.html'].body, FILES['/index.html'].type); }
      e.request(); if (seg[1] === 'meta') return send(200, meta()); if (seg[1] === 'command') return send(200, command(e, query.q ?? ''));
      if (seg[1] === 'csv') {
        const W = (seg[2] ?? '').toUpperCase(), t = W === 'SE16' && seg[3]?.toUpperCase(); if (t && PAY.has(t)) return no(403, 'Pay data is not shown.'); const d = t ? tableDef(e, t, { ...query, all: '1' }) : SCREENS.get(W); if (!d || d.key) return no(404, 'There is no list to export here.');
        const out = []; e.csv(t ? { ...d, cols: d.cols.filter(c => typeof c === 'string') } : d, query, s => out.push(s)); return send(200, out.join(''), 'text/csv; charset=utf-8', { 'content-disposition': `attachment; filename="${d.code}${t ? '-' + t.replace(/\W/g, '_') : ''}.csv"` });
      }
      send(200, page(seg.slice(1), query));
    } catch (x) { if (x instanceof Clean) no(x.status, x.message); else { if (opts.debug) console.error(req.url, x); no(500, 'This screen could not be shown. The error was on our side.'); } }
  });
  server.on('close', () => e.programs.stop?.()); return new Promise((ok, fail) => { server.once('error', fail); server.listen(port, '127.0.0.1', () => ok(server)); });
}
