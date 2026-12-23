// A plant that closed in 2019 with stock left in it, items brought from the old system that nobody cleared, and settings that were begun and never used.
import { addDays, pad, r2 } from '../../core/util.js';
import { put } from '../kit.js';

const OLD_PLANT = '1090', PARTS = 'V-BELT B-|BEARING 62|GLAND PACKING |OIL SEAL |PUMP SHAFT TYPE |IMPELLER CI |CONTACTOR 3TF|FUSE LINK |GREASE NIPPLE |COUPLING SPIDER L-|STARTER RELAY |PRESSURE GAUGE '.split('|');
// Before the history: the plant, its material and its stock.
export function oldPlant(sys, c) {
  const { db } = sys, r = sys.rng.fork('legacy/plant'), w = db.one('T001W', { WERKS: '1020' }), by = sys.users.masterData[0], L = sys.legacy ??= { truth: [] };
  put(sys, 'T001W', { ...w, WERKS: OLD_PLANT, NAME1: 'Old spares store - closed', BWKEY: OLD_PLANT, KUNNR: '', LIFNR: '', IWERK: '' }); put(sys, 'T001K', { ...db.one('T001K', { BWKEY: '1020' }), BWKEY: OLD_PLANT }); put(sys, 'T001L', { WERKS: OLD_PLANT, LGORT: '0001', LGOBE: 'Main store' }, { WERKS: OLD_PLANT, LGORT: '0099', LGOBE: 'Scrap yard' });
  const like = db.select('MARA', { MTART: 'ERSA' }, { limit: 1 })[0], bk = db.one('MBEW', { MATNR: like.MATNR })?.BKLAS || '3040', n = r.int(45, 110); L.plantItems = [];
  for (let i = 0; i < n; i++) {
    const MATNR = `SP-${pad(1000 + i * r.int(3, 7) + i, 5)}`; if (db.count('MARA', { MATNR })) continue; const t = r.pick(PARTS) + r.int(10, 990), d = addDays('20140316', r.int(0, 10)), price = r2(r.int(15, 4200) + r.int(0, 99) / 100);
    db.insert('MARA', { MATNR, ERSDA: d, ERNAM: 'BATCHUSER', VPSTA: 'KEDLB', PSTAT: 'KEDLB', MTART: 'ERSA', MBRSH: 'M', MATKL: r.chance(.5) ? '02001' : '02003', MEINS: 'EA', BISMT: MATNR, LVORM: '' }); db.insert('MAKT', { MATNR, SPRAS: 'E', MAKTX: t.slice(0, 40), MAKTG: t.toUpperCase().slice(0, 40) });
    db.insert('MARC', { MATNR, WERKS: OLD_PLANT, PSTAT: 'EDLB', DISMM: 'ND', MMSTA: r.chance(.3) ? '01' : '' }); db.insert('MARD', { MATNR, WERKS: OLD_PLANT, LGORT: '0001', PSTAT: 'L', ERSDA: d }); db.insert('MBEW', { MATNR, BWKEY: OLD_PLANT, BKLAS: bk, VPRSV: 'V', VERPR: price, PEINH: 1, PSTAT: 'B' });
    L.plantItems.push([MATNR, r.weighted([[r.int(1, 12), 6], [r.int(20, 300), 2], [0, 2]])]);
  }
}
export function oldPlantStock(sys, c) {
  const { db } = sys, L = sys.legacy, r = sys.rng.fork('legacy/opening'), eve = addDays(c.start, -1), who = { user: sys.users.batch, date: eve, time: '040000' }, must = x => { if (!x.ok) throw new Error('legacy opening: ' + x.message); return x.result; };
  const items = L.plantItems.filter(x => x[1]).map(([matnr, menge]) => ({ matnr, werks: OLD_PLANT, lgort: '0001', menge })), helper = db.one('T030', { KTOPL: c.ktopl, KTOSL: 'GBB', KOMOK: 'BSA', BKLAS: db.one('MBEW', { MATNR: items[0].matnr, BWKEY: OLD_PLANT }).BKLAS }).KONTS, retained = db.one('T030', { KTOPL: c.ktopl, KTOSL: 'BIL' }).KONTS;
  for (let i = 0; i < items.length; i += 40) must(sys.run('MIGO', who, { bwart: '561', budat: eve, bldat: eve, bktxt: 'Stock old store', items: items.slice(i, i + 40) }));
  const v = r2(db.query('SELECT SUM(SALK3) v FROM MBEW WHERE BWKEY=?', OLD_PLANT)[0].v); L.plantValue = v;
  must(sys.run('FB50', who, { bukrs: '1000', budat: eve, bldat: eve, bktxt: 'Opening old store', items: [{ hkont: helper, shkzg: 'S', wrbtr: v }, { hkont: retained, shkzg: 'H', wrbtr: v }] }));
}

// Settings nobody finished. [table, row, more tables with rows, key for the answer, what it is]
export function leftovers(sys, c) {
  const { db } = sys, r = sys.rng.fork('legacy/settings'), L = sys.legacy, like = (t, w, x) => ({ ...db.select(t, w, { limit: 1 })[0], ...x }), text = (t, row) => [t, row];
  const all = [
    ['T001', like('T001', { BUKRS: '1000' }, { BUKRS: '9000', BUTXT: 'TEST', ORT01: 'TEST', RCOMP: '', ADRNR: '', KKBER: '' }), [], '9000', 'company code'], ['T001W', like('T001W', { WERKS: '1020' }, { WERKS: '1030', NAME1: 'Nashik unit (planned)', ORT01: 'Nashik', BWKEY: '1030', KUNNR: '', ADRNR: '' }), [text('T001L', { WERKS: '1030', LGORT: '0001', LGOBE: 'Stores' })], '1030', 'plant'], ['T001W', like('T001W', { WERKS: '1020' }, { WERKS: '1095', NAME1: 'Sold 2017 foundry', BWKEY: '1095', KUNNR: '', ADRNR: '' }), [], '1095', 'plant'],
    ['T161', { ...like('T161', { BSTYP: 'F', BSART: 'NB' }, { BSART: 'ZOLD' }) }, [text('T161T', { SPRAS: 'E', BSTYP: 'F', BSART: 'ZOLD', BATXT: 'Old order' })], 'F/ZOLD', 'purchase order type'], ['T161', { ...like('T161', { BSTYP: 'F', BSART: 'NB' }, { BSART: 'ZX1' }) }, [text('T161T', { SPRAS: 'E', BSTYP: 'F', BSART: 'ZX1', BATXT: 'xxx' })], 'F/ZX1', 'purchase order type'],
    ['T003', like('T003', { BLART: 'SA' }, { BLART: 'Z1' }), [text('T003T', { SPRAS: 'E', BLART: 'Z1', LTEXT: 'Old system' })], 'Z1', 'FI document type'], ['T003', like('T003', { BLART: 'KR' }, { BLART: 'YT' }), [text('T003T', { SPRAS: 'E', BLART: 'YT', LTEXT: 'test ramesh' })], 'YT', 'FI document type'],
    ['T156', like('T156', { BWART: '201' }, { BWART: '991' }), [text('T156T', { SPRAS: 'E', BWART: '991', BTEXT: 'GI adj' })], '991', 'movement type'], ['T156', like('T156', { BWART: '201' }, { BWART: 'Z01' }), [text('T156T', { SPRAS: 'E', BWART: 'Z01', BTEXT: 'xx' })], 'Z01', 'movement type'], ['T156', like('T156', { BWART: '261' }, { BWART: '961' }), [], '961', 'movement type'],
    ['T024', { EKGRP: '099', EKNAM: 'do not use' }, [], '099', 'purchasing group'], ['T024', { EKGRP: 'ZZZ', EKNAM: 'TEST' }, [], 'ZZZ', 'purchasing group'], ['T052', like('T052', { ZTERM: 'Z060' }, { ZTERM: 'Z999', ZTAG1: 999 }), [text('T052U', { SPRAS: 'E', ZTERM: 'Z999', TEXT1: 'never pay' })], 'Z999', 'payment term'], ['T052', like('T052', { ZTERM: 'Z060' }, { ZTERM: 'YTST', ZTAG1: 7 }), [], 'YTST', 'payment term'],
    ['T023', { MATKL: '009' }, [text('T023T', { SPRAS: 'E', MATKL: '009', WGBEZ: 'MISC' })], '009', 'material group'], ['T023', { MATKL: 'XXX' }, [text('T023T', { SPRAS: 'E', MATKL: 'XXX', WGBEZ: 'to be decided' })], 'XXX', 'material group'], ['T006', like('T006', { MSEHI: 'EA' }, { MSEHI: 'ZNO', ISOCODE: '' }), [text('T006A', { SPRAS: 'E', MSEHI: 'ZNO', MSEH3: 'NO.', MSEH6: 'NO.', MSEHT: 'Nos', MSEHL: 'Numbers' })], 'ZNO', 'unit'],
  ];
  const T001K = db.one('T001K', { BWKEY: '1020' });
  L.settings = r.shuffle(all).slice(0, r.int(9, 13)); if (!L.settings.some(x => x[3] === '9000')) L.settings.push(all[0]);
  for (const [t, row, more, key] of L.settings) { put(sys, t, Object.fromEntries(Object.entries(row).filter(([k]) => k !== 'MANDT'))); for (const [t2, x] of more) put(sys, t2, x); if (t === 'T001W') put(sys, 'T001K', { ...T001K, BWKEY: key }); }
}
