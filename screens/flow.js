// The chain of a purchase or a sale as boxes in stages. Positions are worked out here, the page only draws.
import { date, bare, short } from './format.js';
// Amounts in the boxes are short, so that they fit: 5.57 lakh, 1,200 EUR
const sum = (n, cur) => short(n, cur) + (cur === 'INR' ? '' : ' ' + cur);
import { url } from './engine.js';
const W = 172, H = 64, GX = 36, GY = 10, CAP = 7, uniq = a => [...new Set(a)];

// stages: [{ title, missing: text when empty, nodes: [{ id, no, what, sub, h, from: [ids] }] }]
function layout(stages, here) {
  const used = stages.filter(s => s.nodes.length || s.missing), place = new Map(), nodes = [], edges = [], heads = [];
  used.forEach((s, i) => {
    const x = i * (W + GX), list = s.nodes.length > CAP ? [...s.nodes].sort((a, b) => (b.id === here) - (a.id === here)).slice(0, CAP) : s.nodes; heads.push({ x, title: s.title, n: s.nodes.length });
    list.forEach((n, j) => { const b = { ...n, x, y: j * (H + GY), here: n.id === here }; place.set(n.id, b); nodes.push(b); }); if (s.nodes.length > CAP) { const b = { id: 'more' + i, what: `and ${s.nodes.length - CAP} more`, x, y: CAP * (H + GY), ghost: true }; nodes.push(b); for (const n of s.nodes) if (!place.has(n.id)) place.set(n.id, b); } if (!s.nodes.length) nodes.push({ id: 'none' + i, what: s.missing, x, y: 0, ghost: true });
  });
  const seen = new Set(); for (const s of used) for (const n of s.nodes) for (const f of n.from ?? []) { const a = place.get(f), b = place.get(n.id), k = a && `${a.id}>${b.id}`; if (!a || seen.has(k) || a.x >= b.x) continue; seen.add(k); edges.push([a.x + W, a.y + H / 2, b.x, b.y + H / 2]); }
  return nodes.some(n => !n.ghost) ? { w: W, h: H, width: used.length * (W + GX) - GX, height: Math.max(...nodes.map(n => n.y)) + H, heads, nodes: nodes.map(({ from, ...n }) => n), edges } : null;
}
const doc = (kind, id, no, what, sub, h, from) => ({ id: kind + id, no: bare(no), what, sub, h, from });
// Accounting documents of a source document, and the documents that cleared their open items.
function finance(e, awtyp, sources, open, cleared) {
  const books = [], pays = new Map(); for (const [src, from] of sources) for (const b of e.rows('BKPF', { AWTYP: awtyp, AWKEY: src }, { limit: 10 })) {
    const id = b.BUKRS + b.BELNR + b.GJAHR; books.push(doc('F', id, b.BELNR, 'Accounting', date(b.BUDAT), url('FB03', b.BUKRS, b.BELNR, b.GJAHR), [from]));
    for (const c of e.rows(cleared, { BUKRS: b.BUKRS, BELNR: b.BELNR, GJAHR: b.GJAHR }, { limit: 20 })) if (c.AUGBL && c.AUGBL !== b.BELNR) { const k = b.BUKRS + c.AUGBL + c.AUGDT, p = e.rows('BKPF', { BUKRS: b.BUKRS, BELNR: c.AUGBL }, { limit: 5 }).sort((x, y) => Math.abs(+x.BUDAT - c.AUGDT) - Math.abs(+y.BUDAT - c.AUGDT))[0]; if (p && !pays.has(k)) pays.set(k, doc('P', k, p.BELNR, ['ZP', 'KZ', 'DZ'].includes(p.BLART) ? 'Payment' : 'Cleared by', date(p.BUDAT), url('FB03', p.BUKRS, p.BELNR, p.GJAHR), [])); pays.get(k)?.from.push('F' + id); }
  }
  return [{ title: 'Accounting', nodes: books }, { title: 'Payment', missing: open, nodes: [...pays.values()] }];
}

export function purchase(e, { ebeln, banfn, invoice, here }) {
  let orders = [ebeln ?? []].flat(), cur; if (banfn) orders = e.rows('EBAN', { BANFN: banfn }).map(x => x.EBELN); if (invoice) orders = e.rows('RSEG', { BELNR: invoice[0], GJAHR: invoice[1] }).map(x => x.EBELN);
  orders = uniq(orders.filter(Boolean)); const pos = orders.slice(0, 12).map(x => e.one('EKKO', { EBELN: x })).filter(Boolean), req = [], got = new Map(), inv = new Map(), stagePo = [], old = new Map();
  if (banfn) { const b = e.rows('EBAN', { BANFN: banfn })[0]; req.push(doc('R', banfn, banfn, 'Requisition', date(b.BADAT), url('ME53N', banfn), [])); }
  for (const p of pos) {
    cur = p.WAERS; const lines = e.rows('EKPO', { EBELN: p.EBELN }), prs = uniq(lines.map(x => x.BANFN).filter(Boolean)); for (const b of prs) { if (!req.some(x => x.id === 'R' + b)) { const r = e.rows('EBAN', { BANFN: b })[0]; if (r) req.push(doc('R', b, b, 'Requisition', date(r.BADAT), url('ME53N', b), [])); } }
    for (const k of uniq([p.KONNR, ...lines.map(x => x.KONNR)].filter(Boolean))) if (!old.has(k)) old.set(k, doc('K', k, k, 'Contract', '', url('ME23N', k), []));
    stagePo.push(doc('O', p.EBELN, p.EBELN, p.BSTYP === 'K' ? 'Contract' : 'Order', `${date(p.BEDAT)} · ${sum(lines.filter(x => !x.LOEKZ).reduce((a, x) => a + x.NETWR, 0), p.WAERS)}`, url('ME23N', p.EBELN), [...prs.map(b => 'R' + b), ...(banfn && prs.length === 0 ? ['R' + banfn] : []), ...[...old.keys()].map(k => 'K' + k)]));
    for (const h of e.rows('EKBE', { EBELN: p.EBELN }, { order: 'BUDAT,CPUTM', limit: 1000 })) {
      const k = h.BELNR + h.GJAHR; if (h.VGABE === '1') { if (!got.has(k)) got.set(k, doc('G', k, h.BELNR, h.SHKZG === 'H' ? 'Return or reversal' : h.BWART ? 'Receipt' : 'Service entry', date(h.BUDAT), h.BWART ? url('MB03', h.BELNR, h.GJAHR) : undefined, [])); got.get(k).from.push('O' + p.EBELN); }
      else if (h.VGABE === '2' || h.VGABE === '3') { if (!inv.has(k)) inv.set(k, doc('I', k, h.BELNR, h.SHKZG === 'H' ? 'Credit or cancellation' : 'Invoice', date(h.BUDAT), url('MIR4', h.BELNR, h.GJAHR), [])); const n = inv.get(k), src = h.LFBNR && 'G' + h.LFBNR + h.LFGJA; n.from.push('O' + p.EBELN); if (src && got.has(src.slice(1))) n.from.push(src); }
    }
  }
  for (const n of inv.values()) { const g = n.from.filter(x => x[0] === 'G'); if (g.length) n.from = g; }
  if (invoice && !inv.size) { const k = invoice.join(''); inv.set(k, doc('I', k, invoice[0], 'Invoice', '', url('MIR4', ...invoice), [])); }
  const list = [...inv.values()], [books, pays] = finance(e, 'RMRP', list.map(n => [n.id.slice(1), n.id]), 'Not paid yet', 'BSAK'), isContract = pos.length && pos.every(p => p.BSTYP !== 'F'); if (!list.length) pays.missing = null;
  return layout([{ title: 'Contract', nodes: [...old.values()] }, { title: 'Requisition', nodes: req }, { title: 'Order', missing: banfn ? 'Not ordered yet' : null, nodes: stagePo }, { title: 'Receipt', missing: pos.length && !isContract ? 'Nothing received yet' : null, nodes: [...got.values()] }, { title: 'Invoice', missing: pos.length && !isContract ? 'No invoice yet' : null, nodes: list }, books, pays], here ? 'G' + here : invoice ? 'I' + invoice.join('') : banfn ? 'R' + banfn : orders.length === 1 ? 'O' + orders[0] : '');
}

// Sales: walk the document flow table VBFA in both directions from any document.
const KIND = { A: ['Inquiry', 0], B: ['Quotation', 0], G: ['Contract', 0], E: ['Agreement', 0], C: ['Order', 1], I: ['Free order', 1], H: ['Return order', 1], K: ['Credit request', 1], L: ['Debit request', 1], J: ['Delivery', 2], T: ['Returns delivery', 2], 7: ['Inbound delivery', 2], R: ['Goods issue', 3], h: ['Issue reversed', 3], M: ['Invoice', 4], N: ['Cancellation', 4], O: ['Credit memo', 4], P: ['Debit memo', 4], S: ['Cancellation', 4], U: ['Pro forma', 4], 5: ['Intercompany invoice', 4], 6: ['Intercompany credit', 4] };
export function sale(e, start) {
  if (!e.has('VBAK')) return null; const nodes = new Map(), links = [], todo = [start], kindOf = v => e.one('VBAK', { VBELN: v })?.VBTYP ?? e.one('LIKP', { VBELN: v })?.VBTYP ?? e.one('VBRK', { VBELN: v })?.VBTYP;
  const add = (v, t, mj = '') => { const [what, stage] = KIND[t] ?? []; if (!what || nodes.has(v)) return; const row = stage < 2 ? e.one('VBAK', { VBELN: v }) : stage === 2 ? e.one('LIKP', { VBELN: v }) : stage === 4 ? e.one('VBRK', { VBELN: v }) : e.one('MKPF', { MBLNR: v, MJAHR: mj }), h = !row ? undefined : stage < 2 ? url('VA03', v) : stage === 2 ? url('VL03N', v) : stage === 4 ? url('VF03', v) : url('MB03', v, mj); nodes.set(v, { ...doc('', v, v, what, row ? `${date(row.AUDAT ?? row.FKDAT ?? row.BUDAT ?? row.WADAT_IST ?? '') || date(row.ERDAT ?? '')}${row.NETWR && stage !== 2 ? ' · ' + sum(row.NETWR, row.WAERK) : ''}` : 'not in this system', h, []), stage }); if (stage !== 3) todo.push(v); };
  add(start, kindOf(start) || 'C'); todo.length = 0; todo.push(start); const done = new Set();
  while (todo.length && nodes.size < 80) { const v = todo.shift(); if (done.has(v)) continue; done.add(v);
    for (const [near, far, tn] of [['VBELV', 'VBELN', 'VBTYP_N'], ['VBELN', 'VBELV', 'VBTYP_V']]) for (const x of e.all(`SELECT DISTINCT VBELV, VBELN, VBTYP_V, VBTYP_N, MJAHR FROM VBFA WHERE MANDT='800' AND ${near}=? LIMIT 200`, v)) { add(x[far], x[tn], x.MJAHR); links.push([x.VBELV, x.VBELN]); } }
  // A direct link is left out when there is a way through another document.
  const next = new Map(); for (const [a, b] of links) { if (!next.has(a)) next.set(a, new Set()); next.get(a).add(b); } for (const [a, b] of links) if (![...next.get(a)].some(c => c !== b && next.get(c)?.has(b))) nodes.get(b)?.from.push(a);
  const all = [...nodes.values()], stage = n => all.filter(x => x.stage === n).sort((a, b) => a.id.localeCompare(b.id)), [books, pays] = finance(e, 'VBRK', stage(4).map(n => [n.id, n.id]), 'Not paid yet', 'BSAD'), orders = stage(1).length; if (!books.nodes.length) pays.missing = null;
  return layout([{ title: 'Before', nodes: stage(0) }, { title: 'Order', nodes: stage(1) }, { title: 'Delivery', missing: orders && !stage(4).length ? 'Not delivered yet' : null, nodes: stage(2) }, { title: 'Goods issue', nodes: stage(3) }, { title: 'Billing', missing: orders ? 'Not billed yet' : null, nodes: stage(4) }, books, pays], start);
}
