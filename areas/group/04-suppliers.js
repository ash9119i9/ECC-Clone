// Suppliers of the sixteen new plants: about 2,500 firms with address, tax number, bank account, company code and purchasing data, tax to be withheld. Most of them sit near the plant that buys from them.
// Everything is planned in memory, sorted by the day of creation and numbered in this order. A few were entered twice, a few only look alike, some were never used.
import { ACC } from '../../setup/company.js';
import { addDays, daysBetween, pad } from '../../core/util.js';
import { creator } from '../sales/late.js';
import { put } from '../kit.js';
import { TARGET } from './plan.js';
import { TOWNS, namer, address, BANKS, ENDINGS } from './words.js';
import { TRADES, SERVICES } from './lines.js';
import { gstin, upper, short, created, counter, block, split } from './write.js';

const FACTOR = { factory: 1.2, dc: 0.62, service: 0.5 };
// Foreign firms: country|towns with postal code|currency|street|endings|first words
const ABROAD = `DE|Remscheid 42853,Schweinfurt 97421,Esslingen 73728,Hagen 58089,Bielefeld 33602|EUR|Industriestrasse,Hafenweg,Ringstrasse,Werkstrasse|GmbH,GmbH & Co KG,KG|Altenried Brockwitz Dornfelder Eschental Falkenrath Grimmelsberg Hohenlinde Kaltenbrunn Lindhorst Moosbach Rabenfels Steinhagen
IT|Brescia 25121,Bologna 40121,Modena 41121,Vicenza 36100|EUR|Via Emilia,Via Roma,Via del Lavoro|SpA,Srl|Adamello Benaco Cimone Fontanella Garfagnana Montebruno Pratolino Valsugana
CN|Ningbo 315000,Wuxi 214000,Wenzhou 325000,Taizhou 318000,Suzhou 215000|USD|Industrial Road,Binhai Road,Xinhua Road|Co Ltd|Baihong Chengrui Dongyue Fulante Haoxin Jinhaiwan Kaifeng Longsheng Minghui Qianhe Ruitai Shengyuan Tianlong Xinyada
JP|Osaka 5300001,Nagoya 4500002|USD|Naniwa-ku 3-,Minato-ku 2-|KK,Co Ltd|Asahigawa Fujimino Kanayama Midorikawa
US|Akron OH 44308,Rockford IL 61101,Greensburg PA 15601|USD|Industrial Pkwy,Commerce Drive,Mill Street|Inc,Corp,LLC|Alderbrook Cedarfield Hollowridge Maplecrest Pinehollow Stonebridge
GB|Sheffield S1 2BP,Leeds LS1 4AP,Coventry CV1 3AY|EUR|Mill Lane,Canal Road,Foundry Street|Ltd,plc|Ashcombe Birkdale Calderwick Thornhaugh Wetherley`.split('\n').map(l => { const [land, towns, waers, streets, ends, words] = l.split('|'); return { land, waers, towns: towns.split(','), streets: streets.split(','), ends: ends.split(','), words: words.split(' ') }; });
const WARE = { cast: { DE: 'Giesserei', IT: 'Fonderie', x: 'Casting' }, bearing: { DE: 'Waelzlager', IT: 'Cuscinetti', x: 'Bearing' }, electric: { DE: 'Antriebstechnik', IT: 'Azionamenti', x: 'Controls' }, hydraulic: { DE: 'Hydraulik', IT: 'Oleodinamica', x: 'Hydraulic' }, tools: { DE: 'Werkzeuge', IT: 'Utensili', x: 'Tools' }, rubber: { DE: 'Dichtungen', IT: 'Guarnizioni', x: 'Seals' }, wire: { DE: 'Drahtwerk', IT: 'Trafilerie', x: 'Wire' } };
const TERMS = [['Z030', 48], ['Z045', 25], ['Z060', 13], ['Z015', 7], ['Z210', 7]];
// The first one of a pair had this name, the second one was typed by somebody else
const longer = (r, n) => (/ Pvt Ltd$/.test(n) ? n.replace('Pvt Ltd', r.pick(['Private Limited', 'P Ltd', 'Pvt. Ltd.'])) : / (& Co|LLP|Industries|Enterprises|Corporation)$/.test(n) ? n.replace(/ (& Co|LLP|Industries|Enterprises|Corporation)$/, r.pick(['', ' Pvt Ltd'])) : n + r.pick([' Pvt Ltd', ' & Co'])).slice(0, 35).trim();
function respell(r, n) {
  const x = n.replace(/ (Pvt Ltd|Industries|Enterprises|& Co|LLP|Corporation)$/, ''), at = x.split(' ').findIndex(w => /^[A-Z][a-z]{3,}/.test(w)), ws = x.split(' '), w = ws[Math.max(0, at)];
  const ways = [w.replace(/([aeiou])([^aeiou])$/, '$1$2$2'), w.replace(/sh/, 's'), w.replace(/ee/, 'i'), w.replace(/v/, 'w'), w.replace(/a$/, ''), w.replace(/([^aeioush])\1/, '$1'), w.replace(/([bdgkt])h/, '$1'), w.replace(/y/, 'i'), w.replace(/a([nr])/, 'aa$1')].filter(y => y !== w); ws[Math.max(0, at)] = ways.length ? r.pick(ways) : w + 'a';
  return (ws.join(' ') + r.pick([' Private Limited', ' P. Ltd.', '', ' and Co', ' Industries'])).slice(0, 35).trim();
}

export function planSuppliers(sys, c) {
  const { db } = sys, G = sys.group, r = sys.rng.fork('group/04/plan'), used = new Set([...db.select('LFA1', {}, { fields: ['NAME1'] }), ...db.select('KNA1', {}, { fields: ['NAME1'] })].map(x => x.NAME1)), name = G.namer = namer(used), all = [], pairs = [], alike = [], before = addDays(c.start, -45), at = new Map(TOWNS.map(t => [t.ort, t]));
  G.names = used; const towns = p => { const home = at.get(p.town) || TOWNS.find(t => t.regio === p.regio), near = TOWNS.filter(t => t.regio === p.regio), zone = TOWNS.filter(t => t.zone === home.zone); return () => r.weighted([[home, 42], [r.pick(near), 20], [r.pick(zone), 16], [r.pick(TOWNS), 22]]); };
  const day = first => { const a = first < before ? first : before; return r.chance(0.3) ? addDays(a, r.int(-200, 90)) : addDays(a, Math.floor(r.next() ** 1.1 * Math.max(1, daysBetween(a, before)))); }, clip = d => d > before ? before : d < '20140401' ? '20140401' : d;
  const bank = t => { const [k] = r.pick(BANKS); return { banks: 'IN', bankl: `${k}0${pad(30 + TOWNS.indexOf(t), 2)}${pad(r.int(1, 4) * 100 + 7, 4)}`, bankn: String(r.int(10, 98)) + pad(r.int(0, 999999999), 9) }; }, ending = () => r.weighted(ENDINGS);
  const home = (group, p, t, x) => { const v = { group, land: 'IN', waers: 'INR', town: t, ...address(r, t, pad), tax: gstin(r, t.gst, x.name), bank: bank(t), erdat: clip(day(p.since || '20160401')), werks: [p.werks], ...x }; all.push(v); return v; };
  const n = split(TARGET.suppliers, G.plants, FACTOR);
  for (const p of G.plants) {
    const town = towns(p), mine = SERVICES.filter(s => s.kinds.includes(p.kind[0])), many = n.get(p.werks), services = Math.min(mine.length + 6, Math.round(many * 0.17)), foreign = p.kind === 'factory' ? Math.round(many * 0.035) : 0, goods = many - services - foreign;
    const share = Object.entries(TRADES).map(([k, [groups, w, names]]) => ({ k, groups, names: names.split(';'), w: p.kind === 'factory' ? (k === 'trade' ? 0 : w) : k === 'trade' ? 55 : ['electric', 'bearing', 'rubber', 'hydraulic', 'box', 'pallet', 'film', 'oil', 'tools', 'fastener'].includes(k) ? w * 0.6 : 0 })).filter(x => x.w), all_ = share.reduce((a, x) => a + x.w, 0);
    const list = share.flatMap(x => Array(Math.max(1, Math.round(goods * x.w / all_))).fill(x));
    for (const t of list) { const pl = town(), nm = name(r, pl.zone, r.pick(t.names), ending()); home('ZDOM', p, pl, { name: nm, trade: t.k, groups: t.groups }); }
    for (let i = 0; i < services; i++) { const s = mine[i % mine.length], pl = r.chance(0.8) ? at.get(p.town) || town() : town(); home('ZSRV', p, pl, { name: name(r, pl.zone, s.name, r.chance(0.35) ? r.pick(['Pvt Ltd', '& Co', 'LLP']) : ''), trade: s.name, service: s }); }
    for (let i = 0; i < foreign; i++) { const a = r.weighted([[ABROAD[0], 5], [ABROAD[2], 6], ...ABROAD.map(x => [x, 1])]), k = r.pick(Object.keys(WARE)), [, ort, pin] = /^(\S+(?: [A-Z]{2}(?= ))?) (.+)$/.exec(r.pick(a.towns)); let nm; do nm = `${r.pick(a.words)} ${r.chance(0.35) ? r.pick(a.words).slice(0, 5) + ' ' : ''}${WARE[k][a.land] || WARE[k].x} ${r.pick(a.ends)}`; while (used.has(nm) || nm.length > 35); used.add(nm); all.push({ group: 'ZIMP', name: nm, land: a.land, waers: a.waers, town: { ort, regio: '' }, street: `${r.pick(a.streets)} ${r.int(2, 280)}`, pin, tel: `00 1${pad(r.int(0, 999999), 6)}`, tax: '', bank: { banks: a.land, bankl: `${a.land}${pad(r.int(100, 999), 3)}${pad(r.int(1, 9) * 100, 5)}`, bankn: pad(r.int(1e7, 1e9 - 1), 10) }, erdat: clip(day(p.since || '20160401')), werks: [p.werks], trade: k, groups: TRADES[k][0].slice(0, 1) }); }
  }
  // Every sixth firm delivers to another plant too, first of all in the same part of the country
  for (const v of all) if (!v.service && G.plants.length > 1 && r.chance(v.group === 'ZIMP' ? 0.35 : 0.17)) for (let i = r.pick([1, 1, 1, 2, 3]); i > 0; i--) { const fits = G.plants.filter(p => !v.werks.includes(p.werks) && (v.trade === 'trade') === (p.kind !== 'factory')); if (fits.length) v.werks.push(r.pick(fits.some(p => p.regio === v.town.regio) && r.chance(0.6) ? fits.filter(p => p.regio === v.town.regio) : fits).werks); }

  // Entered twice, by somebody who did not search first: the second plant did not know that the first one has this supplier
  const size = all.length, free = r.shuffle(all.filter(v => v.group === 'ZDOM' && v.erdat < '20220601')), later = v => addDays(v.erdat, r.int(Math.min(150, daysBetween(v.erdat, before)), daysBetween(v.erdat, before)));
  const twin = (v, how, x) => { const other = G.plants.filter(p => (p.kind === 'factory') === (G.plants.find(q => q.werks === v.werks[0]).kind === 'factory')), d = { ...v, erdat: later(v), dupOf: v, how, werks: [r.chance(0.6) ? r.pick(other).werks : v.werks[0]], ...x }; if (d.name === v.name || !x.fresh && used.has(d.name)) d.name = longer(r, v.name); delete d.fresh; used.add(d.name); all.push(d); pairs.push([v, d]); }, fresh = v => ({ ...address(r, v.town, pad) });
  const HOW = [v => twin(v, 'same tax number, same bank account, name written differently', { name: longer(r, v.name) }), v => twin(v, 'same bank account, similar name, tax number missing', { name: respell(r, v.name), tax: '', ...(r.chance(0.5) && { street: fresh(v).street }) }), v => twin(v, 'same tax number under another trade name', { name: name(r, v.town.zone, r.pick(TRADES[v.trade][2].split(';')), ending()), fresh: true, ...fresh(v), bank: bank(v.town) }), v => twin(v, 'same address and telephone, similar name, no tax number and another bank account', { name: respell(r, v.name), tax: '', bank: bank(v.town) })];
  for (let i = Math.max(2, Math.round(size * 0.0105)); i > 0; i--) HOW[i % 4](free.pop());
  // Look alike, but are two firms: other tax number, other bank account, other address
  for (let i = Math.max(1, Math.round(size * 0.005)); i > 0; i--) { const v = free.pop(), t = r.pick(TOWNS.filter(t => t.regio !== v.town.regio)), nm = i % 2 ? v.name : v.name.replace(/ (Pvt Ltd|LLP|& Co|Industries|Enterprises|Corporation)$/, '') + ' Agencies', d = { ...v, name: nm.length > 35 ? v.name : nm, town: t, ...address(r, t, pad), tax: gstin(r, t.gst, nm), bank: bank(t), erdat: later(v) }; all.push(d); alike.push([v, d]); }
  const paired = new Set([...pairs, ...alike].flat()), rest = r.shuffle(all.filter(v => !paired.has(v)));
  let k = Math.round(size * 0.055); for (const v of rest) { if (!k) break; if (v.erdat > '20220101' || v.service && all.filter(x => x.service === v.service && x.werks[0] === v.werks[0] && !x.avoid).length < 2) continue; v.avoid = true; k--; }
  k = Math.round(size * 0.012); for (const v of rest) { if (!k) break; if (v.land !== 'IN' || v.avoid) continue; v.tax = ''; k--; }
  k = Math.round(size * 0.02); for (const v of rest) { if (!k) break; if (v.avoid || v.service || !v.tax) continue; v.erdat = addDays(c.start, r.int(25, daysBetween(c.start, c.end) - 220)); k--; }
  for (const v of all) { v.zterm = v.dupOf && r.chance(0.7) ? v.dupOf.zterm : v.group === 'ZIMP' ? r.pick(['Z060', 'Z045', 'Z030']) : ['rent', 'telecom'].includes(v.service?.acc) ? r.pick(['0001', 'Z015']) : r.weighted(TERMS); v.zterm ||= 'Z030'; v.webre = v.group === 'ZDOM' && r.chance(0.7) || v.group === 'ZIMP' ? 'X' : ''; v.reprf = r.chance(0.1) ? '' : 'X'; }
  all.sort((a, b) => a.erdat === b.erdat ? a.name < b.name ? -1 : 1 : a.erdat < b.erdat ? -1 : 1).forEach((v, i) => { v.lifnr = pad(500000 + i, 10); });
  return { all, pairs, alike };
}
function master(sys, c) {
  const { db } = sys, G = sys.group, r = sys.rng.fork('group/04'), ins = (t, x) => db.insert(t, x), { all, pairs, alike } = planSuppliers(sys, c), docs = [], banks = new Map(), adr = counter(sys, 'ADRNR'), P = new Map(G.plants.map(p => [p.werks, p])), truth = t => sys.truth?.push({ sub: 'master', ...t });
  const tax = G.taxCode = (v, werks) => (v.land || v.land1) !== 'IN' || !v.tax ? 'V0' : (v.town.regio || v.regio) === P.get(werks).regio ? 'G1' : 'I1';
  for (const v of all) {
    const by = creator(c, r, v.erdat, 'master'), foreign = v.land !== 'IN', a = adr.next(), s = v.service, k = short(v.name), E = { ERDAT: v.erdat, ERNAM: by }; v.kurz = k;
    ins('LFA1', { LIFNR: v.lifnr, ANRED: 'Company', KTOKK: v.group, LAND1: v.land, NAME1: v.name, ORT01: v.town.ort, PSTLZ: v.pin, REGIO: v.town.regio, STRAS: v.street, TELF1: v.tel, SORTL: k, MCOD1: upper(v.name, 25), MCOD3: upper(v.town.ort, 25), SPRAS: 'E', ADRNR: a, ...E, STCD3: v.tax, STKZU: foreign ? '' : 'X' });
    ins('ADRC', { ADDRNUMBER: a, DATE_FROM: '00010101', DATE_TO: '99991231', TITLE: '0003', NAME1: v.name, CITY1: v.town.ort, POST_CODE1: v.pin, STREET: v.street, COUNTRY: v.land, REGION: v.town.regio, LANGU: 'E', SORT1: k, TEL_NUMBER: v.tel, ADDR_GROUP: 'BP', MC_NAME1: upper(v.name, 25), MC_CITY1: upper(v.town.ort, 25), MC_STREET: upper(v.street, 25), DEFLT_COMM: 'LET', TIME_ZONE: foreign ? '' : 'INDIA', LANGU_CREA: 'E' });
    ins('LFB1', { LIFNR: v.lifnr, BUKRS: '1000', ...E, AKONT: foreign ? ACC.vendorImport : ACC.vendor, ZTERM: v.zterm, ZWELS: foreign ? 'I' : r.chance(0.12) ? 'TC' : 'T', ZUAWA: '012', REPRF: v.reprf, QLAND: s?.wt ? 'IN' : '' });
    if (s?.wt) { const firm = /Pvt|Ltd|LLP/.test(v.name); ins('LFBW', { LIFNR: v.lifnr, BUKRS: '1000', WITHT: s.wt, WT_SUBJCT: 'X', QSREC: firm ? 'CO' : 'OT', WT_WITHCD: s.wt === 'C1' && firm ? 'C2' : s.wt }); }
    if (!s || s.po || r.chance(0.4)) ins('LFM1', { LIFNR: v.lifnr, EKORG: '1000', ...E, WAERS: v.waers, ZTERM: v.zterm, WEBRE: v.webre, EKGRP: s || foreign ? '004' : { '01': '001', '02': '002', '03': '003' }[v.groups[0].slice(0, 2)] || '002', INCO1: foreign ? r.pick(['CIF', 'FOB', 'CFR']) : r.pick(['FOR', 'EXW', 'FOR']), INCO2: foreign ? 'Nhava Sheva' : r.chance(0.6) ? P.get(v.werks[0]).town : v.town.ort, LEBRE: s?.po ? 'X' : '' });
    const b = v.bank, key = b.banks + b.bankl; if (!banks.has(key)) banks.set(key, { b, v, E }); ins('LFBK', { LIFNR: v.lifnr, BANKS: b.banks, BANKL: b.bankl, BANKN: b.bankn, KOINH: v.dupOf?.bank === b ? v.dupOf.name : v.name, BKONT: foreign ? '' : '11' });
    docs.push({ date: v.erdat, user: by, cls: 'KRED', id: v.lifnr, tcode: 'XK01', tab: 'LFA1', key: v.lifnr });
  }
  for (const { b, v, E } of banks.values()) put(sys, 'BNKA', { BANKS: b.banks, BANKL: b.bankl, ...E, BANKA: (BANKS.find(([k]) => b.bankl.startsWith(k)) || [, `${v.town.ort} ${{ DE: 'Volksbank', US: 'Community Bank', IT: 'Banca Popolare', CN: 'City Commercial Bank', GB: 'Mercantile Bank', JP: 'Shinkin Bank', CZ: 'Obchodni Banka' }[b.banks] || 'Commercial Bank'}`])[1], ORT01: v.town.ort, BNKLZ: b.bankl });
  adr.save(); block(sys, 'KREDITOR', '50', '0000500000', '0000599999', +all.at(-1).lifnr); created(sys, r, docs);
  const both = ([a, b]) => [a.lifnr, b.lifnr].toSorted();
  for (const p of pairs) truth({ kind: 'DUP_VENDOR', key: both(p).join('+'), objects: both(p), fact: `${p[0].name} and ${p[1].name} are one firm: ${p[1].how}`, expected: 'merge', note: p[1].how });
  for (const p of alike) truth({ kind: 'DUP_VENDOR_DECOY', key: both(p).join('+'), objects: both(p), fact: `${p[0].name} (${p[0].town.ort}) and ${p[1].name} (${p[1].town.ort}) are two firms: tax number, bank account and address all differ`, expected: 'not a duplicate' });
  for (const v of all) if (v.land === 'IN' && !v.tax) truth({ kind: 'VENDOR_NO_TAXID', key: v.lifnr, objects: [v.lifnr], fact: `Domestic vendor ${v.name} has no GSTIN`, expected: 'obtain GSTIN', note: 'LFA1-STCD3' });
  const at = (p, k) => [p.kostl[k] || p.kostl.office].flat()[0];
  G.vendors.push(...all.map(v => ({ lifnr: v.lifnr, name: v.name, group: v.group, waers: v.waers, land1: v.land, zterm: v.zterm, taxCode: tax(v, v.werks[0]), webre: v.webre, reprf: v.reprf, regio: v.town.regio, town: v.town.ort, tel: v.tel, tax: v.tax, from: v.erdat, werks: v.werks, goods: v.groups || [], trade: v.trade, kurz: v.kurz, avoid: !!v.avoid, ...(v.dupOf && { dupOf: v.dupOf.lifnr }) }))); G.byVendor = new Map(G.vendors.map(v => [v.lifnr, v]));
  G.services = all.filter(v => v.service && !v.avoid).map(v => { const s = v.service, p = P.get(v.werks[0]), typical = Math.round(r.int(s.low, s.high) / 100) * 100; return { lifnr: v.lifnr, bukrs: '1000', werks: p.werks, txt: s.txt, meins: 'LE', kostl: at(p, s.at), hkont: ACC[s.acc], typical, low: s.low, high: s.high, monthly: s.monthly, po: s.po, mwskz: tax(v, p.werks), matkl: s.acc === 'freight' ? '09002' : s.acc === 'repairs' ? '09001' : '09003', from: v.erdat, oneTime: false }; });
}
// Firms without a single document in the two years. The definition is that of the normal company, so what nobody happened to use counts too.
function derive(sys) {
  const { db } = sys, seen = new Set(db.query(`SELECT "LIFNR" l FROM "BSIK" UNION SELECT "LIFNR" FROM "BSAK" UNION SELECT "LIFNR" FROM "EKKO" UNION SELECT "TDLNR" FROM "VTTK"`).map(x => x.l)), there = new Set(sys.truth.filter(t => t.kind === 'VENDOR_UNUSED').map(t => t.key));
  for (const v of sys.group.vendors) if (!seen.has(v.lifnr) && !there.has(v.lifnr)) sys.truth.push({ sub: 'master', kind: 'VENDOR_UNUSED', key: v.lifnr, objects: [v.lifnr], fact: `${v.name} was created on ${v.from} and has no document in the two years`, expected: 'do not migrate' });
}
function verify(sys, c, assert) {
  const { db } = sys, G = sys.group, own = `"LIFNR" BETWEEN '0000500000' AND '0000599999'`, none = (sql, m) => assert.deepEqual(db.query(sql).slice(0, 5), [], m);
  none(`SELECT "LIFNR" FROM "LFA1" WHERE ${own} AND "LIFNR" NOT IN (SELECT "LIFNR" FROM "LFB1" WHERE "BUKRS"='1000')`, 'supplier without company code');
  none(`SELECT b."LIFNR" FROM "LFBK" b LEFT JOIN "BNKA" k ON k."MANDT"=b."MANDT" AND k."BANKS"=b."BANKS" AND k."BANKL"=b."BANKL" WHERE b.${own} AND k."BANKL" IS NULL`, 'bank that is not there');
  assert.ok(new Set(G.vendors.map(v => v.name)).size > G.vendors.length * 0.99, 'names repeat');
}
export default { master, derive, verify };
