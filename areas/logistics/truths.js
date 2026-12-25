// The answer key of logistics, worked out by rule after the history. Every kind is defined in KINDS.md. Then the monthly statistics.
import { addDays, pad, r2, r3 } from '../../core/util.js';
import { WH } from './customizing.js';
import { moreTcodes, roles } from './people.js';
const SG = t => `CASE ${t}.SHKZG WHEN 'S' THEN 1 ELSE -1 END`, NET = (t, v, f = 'MENGE') => `SUM(CASE WHEN ${t}.VGABE='${v}' THEN ${SG(t)}*${t}.${f} ELSE 0 END)`;

export function derive(sys, c) {
  statistics(sys, c);
  const { db } = sys, L = sys.master.logistics, N = L?.notes, end = sys.now || c.end, ago = n => addDays(end, -n), q = (s, ...a) => db.query(s, ...a), T = sys.truth, seen = new Set(T.map(t => t.kind + t.key));
  const add = (kind, key, more = {}, sub = 'transactions') => { if (!seen.has(kind + key)) { seen.add(kind + key); T.push({ kind, sub, key, ...more }); } }, few = (list, n) => list.slice(0, n); if (!L) return;

  // Contracts: more released than agreed, released after the end, orders that go past them
  const contracts = q(`SELECT p.EBELN e, p.EBELP i, p.MATNR m, p.WERKS w, p.KTMNG target, k.BSART art, k.KTWRT worth, k.KDATB von, k.KDATE bis, k.LIFNR v,
      COALESCE((SELECT MAX(h.UDATE) FROM CDHDR h JOIN CDPOS x ON x.MANDANT=h.MANDANT AND x.OBJECTCLAS=h.OBJECTCLAS AND x.OBJECTID=h.OBJECTID AND x.CHANGENR=h.CHANGENR WHERE h.MANDANT=k.MANDT AND h.OBJECTCLAS='EINKBELEG' AND h.OBJECTID=k.EBELN AND x.FNAME='FRGKE'),k.AEDAT) released
    FROM EKPO p JOIN EKKO k ON k.MANDT=p.MANDT AND k.EBELN=p.EBELN WHERE k.BSTYP='K' AND p.LOEKZ='' AND k.FRGKE<>'B' ORDER BY 1,2`);
  const calls = new Map(); for (const a of q(`SELECT KONNR,KTPNR,BEDAT,MENGE,NETWR FROM EKAB WHERE LOEKZ='' ORDER BY BEDAT`)) { const k = a.KONNR + '/' + a.KTPNR; if (!calls.has(k)) calls.set(k, []); calls.get(k).push(a); }
  const total = new Map(), latest = new Map(); for (const x of contracts) for (const a of calls.get(x.e + '/' + x.i) || []) { total.set(x.e, (total.get(x.e) || 0) + a.NETWR); if (a.BEDAT > (latest.get(x.e) || '')) latest.set(x.e, a.BEDAT); }
  for (const x of contracts) if (x.art !== 'WK') { const got = r3((calls.get(x.e + '/' + x.i) || []).reduce((s, a) => s + a.MENGE, 0)), more = { expected: { target: x.target, released: got } }; if (got > x.target) add('CONTRACT_EXCEEDED', `${x.e}/${x.i}`, more); else if (got > x.target * 0.9) add('CONTRACT_EXCEEDED_DECOY', `${x.e}/${x.i}`, more); }
  for (const x of new Map(contracts.map(x => [x.e, x])).values()) {
    const v = r2(total.get(x.e) || 0), d = latest.get(x.e); if (x.art === 'WK' && v > x.worth) add('CONTRACT_EXCEEDED', x.e, { expected: { target: x.worth, released: v } }); else if (x.art === 'WK' && v > x.worth * 0.9) add('CONTRACT_EXCEEDED_DECOY', x.e, { expected: { target: x.worth, released: v } });
    if (d > x.bis) add('CONTRACT_EXPIRED', x.e, { expected: { end: x.bis, lastRelease: d } }); else if (d >= addDays(x.bis, -10)) add('CONTRACT_EXPIRED_DECOY', x.e, { note: 'The last release was made shortly before the end' });
  }
  const by = new Map(); for (const x of contracts) { const k = x.m + x.w; if (x.m) { if (!by.has(k)) by.set(k, []); by.get(k).push(x); } }
  const near = []; for (const o of q(`SELECT p.EBELN e, p.EBELP i, p.MATNR m, p.WERKS w, k.BEDAT d, k.LIFNR v, p.NETWR n FROM EKPO p JOIN EKKO k ON k.MANDT=p.MANDT AND k.EBELN=p.EBELN WHERE k.BSTYP='F' AND k.BSART='NB' AND p.KONNR='' AND p.MATNR<>'' AND p.PSTYP='0' AND p.RETPO='' AND p.REPOS='X' AND p.LOEKZ='' ORDER BY 1,2`)) {
    const list = by.get(o.m + o.w); if (!list) continue; const left = x => x.art === 'WK' ? x.worth - contracts.filter(y => y.e === x.e).flatMap(y => calls.get(y.e + '/' + y.i) || []).filter(a => a.BEDAT <= o.d).reduce((s, a) => s + a.NETWR, 0) : x.target - (calls.get(x.e + '/' + x.i) || []).filter(a => a.BEDAT <= o.d).reduce((s, a) => s + a.MENGE, 0);
    const valid = list.filter(x => x.von <= o.d && o.d <= x.bis && x.released < o.d), hit = valid.find(x => left(x) > 0); if (hit) add('MAVERICK_PO', `${o.e}/${o.i}`, { expected: { contract: `${hit.e}/${hit.i}`, value: o.n } }); else near.push([o, valid.length]);
  }
  for (const [o, used] of few(near.sort((a, b) => b[1] - a[1]), 12)) add('MAVERICK_PO_DECOY', `${o.e}/${o.i}`, { note: used ? 'The contract was used up on that day' : 'No contract was valid on that day' });

  // Delivery costs: billed twice, or never billed
  const fi = x => { const b = q(`SELECT BUKRS,BELNR,GJAHR FROM BKPF WHERE MANDT='800' AND AWTYP='RMRP' AND AWKEY=?`, x.belnr + x.gjahr)[0]; return b && !db.one('RBKP', { BELNR: x.belnr, GJAHR: x.gjahr }).STBLG ? `${b.BUKRS}/${b.BELNR}/${b.GJAHR}` : null; };
  for (const [a, b, xblnr] of N?.freightTwice || []) { const k = [fi(a), fi(b)]; if (k[0] && k[1]) add('FREIGHT_DUPLICATE', k.sort().join('+'), { note: `Consignment note ${xblnr}` }); }
  const bills = q(`SELECT z.EBELN e, z.EBELP i, GROUP_CONCAT(DISTINCT z.BELNR||z.GJAHR) l FROM EKBZ z WHERE z.VGABE='2' AND z.KSCHL IN ('FRA1','FRC1') GROUP BY z.EBELN,z.EBELP,z.STUNR,z.ZAEHK HAVING COUNT(DISTINCT z.BELNR)=2 AND SUM(z.MENGE)<=(SELECT ${NET('y', '1')} FROM EKBZ y WHERE y.MANDT=z.MANDT AND y.EBELN=z.EBELN AND y.EBELP=z.EBELP AND y.STUNR=z.STUNR AND y.ZAEHK=z.ZAEHK)+0.0005 ORDER BY 1,2`);
  for (const x of few(bills, 6)) { const k = x.l.split(',').map(y => fi({ belnr: y.slice(0, 10), gjahr: y.slice(10) })); if (k[0] && k[1]) add('FREIGHT_DUPLICATE_DECOY', k.sort().join('+'), { note: 'Two bills for two part deliveries' }); }
  const duty = q(`SELECT z.EBELN e, z.EBELP i, ${NET('z', '1')} got, ${NET('z', '1', 'DMBTR')} v, MAX(CASE WHEN z.VGABE='1' THEN z.BUDAT ELSE '' END) d, SUM(z.VGABE='2') inv FROM EKBZ z WHERE z.KSCHL='JCDB' GROUP BY 1,2 HAVING inv=0 AND got>0 ORDER BY 1,2`);
  for (const x of duty) if (x.d <= ago(90)) add('CUSTOMS_NOT_INVOICED', `${x.e}/${x.i}`, { expected: { value: r2(x.v) } }); else if (x.d > ago(30)) add('CUSTOMS_NOT_INVOICED_DECOY', `${x.e}/${x.i}`, { note: 'Goods arrived lately, the bill of entry is still to come' });
  for (const x of L.wrong) add('UNIT_WRONG', x.infnr, { expected: { matnr: x.matnr, ...(x.right === x.price ? { conversion: x.umrez, rightConversion: x.umrez * 10 } : { price: x.price, per: x.bprme, rightPrice: x.right }) } }, 'master'); for (const x of L.odd) add('UNIT_WRONG_DECOY', x.infnr, { note: 'Another carton size, the price of a piece is normal' }, 'master');

  // Stock: expired batches, lots without a decision, goods that never arrived, stock nobody touches
  for (const b of q(`SELECT b.MATNR m,b.WERKS w,b.LGORT l,b.CHARG g,h.VFDAT d,b.CLABS+b.CINSM+b.CSPEM n FROM MCHB b JOIN MCH1 h ON h.MANDT=b.MANDT AND h.MATNR=b.MATNR AND h.CHARG=b.CHARG WHERE h.VFDAT>'19000101' ORDER BY 1,2,3,4`)) { const k = [b.m, b.w, b.l, b.g].join('/'); if (b.n > 0 && b.d < end) add('BATCH_EXPIRED', k, { expected: { quantity: r3(b.n), expired: b.d } }); else if (b.n > 0 && b.d < addDays(end, 60)) add('BATCH_EXPIRED_DECOY', k, { note: 'Expires within two months' }); }
  for (const x of few(q(`SELECT b.MATNR||'/'||b.WERKS||'/'||b.LGORT||'/'||b.CHARG k FROM MCHB b JOIN MCH1 h ON h.MANDT=b.MANDT AND h.MATNR=b.MATNR AND h.CHARG=b.CHARG WHERE h.VFDAT>'19000101' AND h.VFDAT<? AND b.CLABS=0 AND b.CINSM=0 AND b.CSPEM=0 ORDER BY 1`, end), 5)) add('BATCH_EXPIRED_DECOY', x.k, { note: 'Expired, but nothing is left of it' });
  for (const x of db.select('QALS', { HERKUNFT: '01', STAT35: '', LMENGEZUB: { op: '>', v: 0 } }, { order: 'PRUEFLOS' })) if (x.ENSTEHDAT <= ago(180)) add('QI_OLD', x.PRUEFLOS, { expected: { quantity: x.LMENGEZUB, since: x.ENSTEHDAT } }); else if (x.ENSTEHDAT > ago(45)) add('QI_OLD_DECOY', x.PRUEFLOS, { note: 'The inspection is still going on' });
  for (const x of db.select('LTAK', { KQUIT: '' }, { order: 'LGNUM, TANUM' })) if (x.BDATU <= ago(60)) add('TO_OPEN_OLD', `${x.LGNUM}/${x.TANUM}`, { expected: { since: x.BDATU } }); else if (x.BDATU >= ago(5) && T.filter(t => t.kind === 'TO_OPEN_OLD_DECOY').length < 5) add('TO_OPEN_OLD_DECOY', `${x.LGNUM}/${x.TANUM}`, { note: 'Made in the last days' });
  for (const x of q(`SELECT h.EBELN e, h.EBELP i, -(${NET('h', '6')})-(${NET('h', '1')}) n, MAX(CASE WHEN h.VGABE='6' THEN h.BUDAT ELSE '' END) d FROM EKBE h JOIN EKKO k ON k.MANDT=h.MANDT AND k.EBELN=h.EBELN WHERE k.BSART='UB' GROUP BY 1,2 HAVING n>0.0005 ORDER BY 1,2`)) if (x.d <= ago(60)) add('TRANSIT_LOST', `${x.e}/${x.i}`, { expected: { quantity: r3(x.n), sent: x.d } }); else if (x.d > ago(14)) add('TRANSIT_LOST_DECOY', `${x.e}/${x.i}`, { note: 'Sent in the last days' });
  const quiet = q(`SELECT m.BWKEY||'/'||m.MATNR k, m.SALK3 v, COUNT(s.MBLNR) n, MAX(k.BUDAT) d FROM MBEW m LEFT JOIN MSEG s ON s.MANDT=m.MANDT AND s.MATNR=m.MATNR AND s.WERKS=m.BWKEY LEFT JOIN MKPF k ON k.MANDT=s.MANDT AND k.MBLNR=s.MBLNR AND k.MJAHR=s.MJAHR WHERE m.BWTAR='' AND m.LBKUM>0 AND m.SALK3>=25000 GROUP BY m.BWKEY,m.MATNR HAVING d IS NULL OR d<=? ORDER BY 1`, ago(365));
  for (const x of quiet) if (!x.d || x.d < c.start) add('STOCK_DEAD', x.k, { expected: { value: x.v } }); else add('STOCK_DEAD_DECOY', x.k, { note: 'It moved after the takeover, though not in the last year' });

  idle(sys, add);

  // Counts: one person who only ever finds less
  for (const x of q(`SELECT USNAZ u, COUNT(*) n, SUM(MENGE<BUCHM) less, SUM(MENGE>BUCHM) more FROM ISEG WHERE XZAEL='X' AND XLOEK='' GROUP BY 1 ORDER BY 1`)) if (x.less + x.more >= 10) { if (x.less >= (x.less + x.more) * 0.9) add('COUNT_USER', x.u, { expected: { counted: x.n, less: x.less, more: x.more } }); else if (x.less >= 10) add('COUNT_USER_DECOY', x.u, { note: 'Many differences, but in both directions' }); }
}

// Transactions in the roles of logistics that nobody ran (ROLE_UNUSED_TCODE, as defined in truth/KINDS.md), from the use that was recorded
function idle(sys, add) {
  const { db } = sys, ran = new Set([...sys.usage.keys()].map(k => k.split('|')).filter(k => k[0] === 'T').map(k => k[1] + '|' + k[2])), used = (role, t) => db.select('AGR_USERS', { AGR_NAME: role }, { fields: ['UNAME'] }).some(u => ran.has(t + '|' + u.UNAME)), mine = [...Object.keys(roles).flatMap(role => db.select('AGR_1251', { AGR_NAME: role, OBJECT: 'S_TCODE' }, { order: 'LOW' }).map(x => [role, x.LOW])), ...Object.entries(moreTcodes).flatMap(([role, l]) => l.split(' ').map(t => [role, t]))], T = sys.truth;
  for (let i = T.length - 1; i >= 0; i--) if (T[i].kind === 'ROLE_UNUSED_TCODE') { const [role, t] = T[i].key.split('/'); if (mine.some(x => x[0] === role && x[1] === t) && used(role, t)) T.splice(i, 1); }
  for (const [role, t] of mine) if (db.count('AGR_USERS', { AGR_NAME: role }) && !used(role, t)) add('ROLE_UNUSED_TCODE', `${role}/${t}`, {}, 'access');
}

// Bins that no longer agree with the stock. It runs with the other old damage, after the books were checked.
export function damage(sys) {
  const { db } = sys, r = sys.rng.fork('logistics damage'), list = r.shuffle(db.select('LQUA', { LGNUM: WH, LGTYP: { op: '<', v: '900' }, AUSME: 0, EINME: 0, BESTQ: '', GESME: { op: '>', v: 4 } }, { order: 'LQNUM' })), done = new Set(), many = r.int(6, 8);
  for (const x of list) { if (done.size >= many) break; if (done.has(x.MATNR)) continue; const d = Math.max(1, Math.floor(x.GESME * r.int(10, 60) / 100)) * (r.chance(0.5) ? 1 : -1), n = r3(x.GESME + d); done.add(x.MATNR); db.update('LQUA', { LGNUM: x.LGNUM, LQNUM: x.LQNUM }, { GESME: n, VERME: n });
    sys.truth.push({ kind: 'QUANT_MISMATCH', sub: 'transactions', key: `${WH}/${x.MATNR}`, expected: { difference: d }, note: 'The bins and the storage location show different quantities' }); }
}

// Logistics information system by month (S012 purchasing, S031 movements, S032 current stock) and consumption per material (MVER).
function statistics(sys, c) {
  const { db } = sys, q = (s, ...a) => db.query(s, ...a), cur = new Map(q('SELECT k.BWKEY w, t.WAERS c FROM T001K k JOIN T001 t ON t.MANDT=k.MANDT AND t.BUKRS=k.BUKRS').map(x => [x.w, x.c])), base = { SSOUR: '', VRSIO: '000', SPTAG: '00000000', SPWOC: '000000', SPBUP: '000000' };
  const none = db.table('S012').keys.length; if (!none || db.count('S031') || db.count('MVER')) return;
  const S12 = new Map(), key = x => [x.m, x.EKORG, x.LIFNR, x.MATNR, x.WERKS, x.PSTYP === '3' ? '3' : x.PSTYP === '2' ? '2' : '0', x.MATKL, x.INFNR, x.LAND1], row = x => { const k = key(x).join('|'); let y = S12.get(k); if (!y) S12.set(k, y = { SPMON: x.m, EKORG: x.EKORG, LIFNR: x.LIFNR, MATNR: x.MATNR, WERKS: x.WERKS, ESOKZ: key(x)[5], MATKL: x.MATKL, INFNR: x.INFNR, LAND1: x.LAND1, BASME: x.LMEIN || x.MEINS, HWAER: cur.get(x.WERKS) || c.waers, MENGE: 0, WEMNG: 0, REMNG: 0, NETWR: 0 }); return y; };
  const P = `p.EKORG,p.LIFNR,p.MATNR,p.WERKS,p.PSTYP,p.MATKL,p.INFNR,p.LAND1,p.LMEIN,p.MEINS`, items = `(SELECT p.EBELN,p.EBELP,k.EKORG,k.LIFNR,p.MATNR,p.WERKS,p.PSTYP,p.MATKL,p.INFNR,v.LAND1,p.LMEIN,p.MEINS,k.BEDAT,p.MENGE*p.UMREZ/p.UMREN*1.0 n,p.NETWR*k.WKURS w,p.UMREZ*1.0/p.UMREN f FROM EKPO p JOIN EKKO k ON k.MANDT=p.MANDT AND k.EBELN=p.EBELN JOIN LFA1 v ON v.MANDT=k.MANDT AND v.LIFNR=k.LIFNR WHERE k.BSTYP='F' AND p.LOEKZ='' AND p.MATNR<>'' AND p.UMREN<>0)`;
  for (const x of q(`SELECT substr(p.BEDAT,1,6) m,${P},SUM(p.n) n,SUM(p.w) w FROM ${items} p GROUP BY 1,2,3,4,5,6,7,8,9,10,11`)) { const y = row(x); y.MENGE += x.n; y.NETWR += x.w; }
  for (const x of q(`SELECT substr(h.BUDAT,1,6) m,${P},SUM(CASE WHEN h.VGABE='1' THEN ${SG('h')}*h.MENGE*p.f ELSE 0 END) g,SUM(CASE WHEN h.VGABE='2' THEN ${SG('h')}*h.MENGE*p.f ELSE 0 END) i FROM EKBE h JOIN ${items} p ON p.EBELN=h.EBELN AND p.EBELP=h.EBELP WHERE h.VGABE IN ('1','2') GROUP BY 1,2,3,4,5,6,7,8,9,10,11`)) { const y = row(x); y.WEMNG += x.g; y.REMNG += x.i; }
  for (const y of S12.values()) db.insert('S012', { ...base, ...y, MENGE: r3(y.MENGE), WEMNG: r3(y.WEMNG), REMNG: r3(y.REMNG), NETWR: r2(y.NETWR) });
  const move = `FROM MSEG s JOIN MKPF k ON k.MANDT=s.MANDT AND k.MBLNR=s.MBLNR AND k.MJAHR=s.MJAHR WHERE s.MATNR<>'' AND s.LGORT<>''`, inOut = (S, f) => `SUM(CASE WHEN s.SHKZG='${S}' AND s.SOBKZ='' THEN ${f} ELSE 0 END)`, kons = (S, f) => `SUM(CASE WHEN s.SHKZG='${S}' AND s.SOBKZ='K' THEN ${f} ELSE 0 END)`;
  for (const x of q(`SELECT substr(k.BUDAT,1,6) SPMON,s.WERKS,s.MATNR,s.LGORT,MAX(s.MEINS) BASME,${inOut('S', 's.MENGE')} MZUBB,${inOut('S', 's.DMBTR')} WZUBB,${inOut('S', '1')} AZUBB,${inOut('H', 's.MENGE')} MAGBB,${inOut('H', 's.DMBTR')} WAGBB,${inOut('H', '1')} AAGBB,${kons('S', 's.MENGE')} MZUKB,${kons('S', '1')} AZUKB,${kons('H', 's.MENGE')} MAGKB,${kons('H', '1')} AAGKB ${move} AND k.BUDAT>='${c.start}' GROUP BY 1,2,3,4`)) db.insert('S031', { ...base, ...x, PERIV: '', HWAER: cur.get(x.WERKS) || '', MZUBB: r3(x.MZUBB), WZUBB: r2(x.WZUBB), MAGBB: r3(x.MAGBB), WAGBB: r2(x.WAGBB), MZUKB: r3(x.MZUKB), MAGKB: r3(x.MAGKB) });
  const last = new Map(q(`SELECT s.WERKS||s.LGORT||s.MATNR k,MAX(CASE WHEN s.SHKZG='S' THEN k.BUDAT ELSE '' END) z,MAX(CASE WHEN s.SHKZG='H' THEN k.BUDAT ELSE '' END) a,MAX(CASE WHEN s.BWART IN ('201','261') THEN k.BUDAT ELSE '' END) v,MAX(k.BUDAT) b ${move} GROUP BY 1`).map(x => [x.k, x]));
  for (const x of q(`SELECT d.WERKS,d.LGORT,d.MATNR,a.MEINS BASME,t.DISPO,a.MTART,a.MATKL,t.DISMM,a.SPART,t.EISBE,m.BKLAS,d.LABST+d.INSME+d.SPEME MBWBEST,CASE WHEN m.LBKUM<>0 THEN (d.LABST+d.INSME+d.SPEME)*m.SALK3/m.LBKUM ELSE 0 END WBWBEST FROM MARD d JOIN MARA a ON a.MANDT=d.MANDT AND a.MATNR=d.MATNR JOIN MARC t ON t.MANDT=d.MANDT AND t.MATNR=d.MATNR AND t.WERKS=d.WERKS JOIN MBEW m ON m.MANDT=d.MANDT AND m.MATNR=d.MATNR AND m.BWKEY=d.WERKS AND m.BWTAR='' ORDER BY 1,2,3`)) { const z = last.get(x.WERKS + x.LGORT + x.MATNR); if (!z) continue; db.insert('S032', { ...x, SSOUR: '', VRSIO: '000', HWAER: cur.get(x.WERKS) || '', MBWBEST: r3(x.MBWBEST), WBWBEST: r2(x.WBWBEST), LETZTZUG: z.z || '00000000', LETZTABG: z.a || '00000000', LETZTVER: z.v || '00000000', LETZTBEW: z.b }); }
  const use = new Map(); for (const x of q(`SELECT s.MATNR,s.WERKS,substr(k.BUDAT,1,4) y,substr(k.BUDAT,5,2) m,SUM(CASE WHEN s.SHKZG='H' THEN s.MENGE ELSE -s.MENGE END) n ${move} AND s.BWART IN ('201','202','261','262','601','602') GROUP BY 1,2,3,4`)) { const k = x.MATNR + x.WERKS + x.y; if (!use.has(k)) use.set(k, { MATNR: x.MATNR, WERKS: x.WERKS, GJAHR: x.y, PERKZ: 'M', ZAHLR: '00' }); if (x.n > 0) use.get(k)['GSV' + x.m] = r3(x.n); }
  for (const x of use.values()) db.insert('MVER', x);
}
