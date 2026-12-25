// The invented company for one seed. Only setup/ and simulation/ may read this. Modules must read the tables, as SAP does.
import { Rng } from '../core/util.js';

// scale 'large': the same company with sixteen more plants (areas/group)
export function company(seed = 'ravi', { scale = '' } = {}) {
  const r = new Rng(seed).fork('company'), ravi = seed === 'ravi';
  const [name, town, product, metal] = ravi ? ['Ravi Pumps', 'Pune', 'pump', 'steel'] : r.pick([
    ['Anand Valves', 'Rajkot', 'valve', 'brass'], ['Kaveri Motors', 'Coimbatore', 'motor', 'copper'], ['Sahyadri Gears', 'Nashik', 'gear', 'alloy steel'],
    ['Ganga Compressors', 'Kanpur', 'compressor', 'cast iron'], ['Malabar Fans', 'Kochi', 'fan', 'aluminium'], ['Deccan Boilers', 'Hyderabad', 'boiler', 'boiler plate']]);
  return {
    scale, seed, name, town, product, metal, mandt: '800', land1: 'IN', waers: 'INR', ktopl: 'RPCA', kokrs: '1000', periv: 'V3', kalsm: 'TAXINN',
    // The general ledger: classic (GLT0) or new (FAGLFLEXT). since: first day of the new ledger. 2014 means that the system started with it, a later day that it was switched over at the start of that fiscal year.
    ...ledger(seed),
    start: '20241201', end: '20261130', // two years of history. The system copy was taken at the end of this day.
    companies: [{ bukrs: '1000', butxt: name, ort01: town }, { bukrs: '2000', butxt: name + ' Exports', ort01: 'Mumbai' }],
    plants: [{ werks: '1010', bukrs: '1000', name1: town + ' factory' }, { werks: '1020', bukrs: '1000', name1: 'Spares depot' }, { werks: '2010', bukrs: '2000', name1: 'Export warehouse' }],
    // Storage locations: 0001 raw material, 0002 finished goods, 0003 maintenance stores. Every plant has all three.
    ekorg: '1000', ekgrp: ['001', '002', '003', '004'],
    // Business rules that differ per company. The intelligence layer has to find them in the tables and in history.
    rules: {
      releaseLimit: ravi ? 500000 : r.pick([200000, 300000, 750000, 1000000]),   // PO net value ABOVE this needs the plant head. Exactly the limit does not.
      releaseLimit2: ravi ? 5000000 : r.pick([2500000, 4000000, 7500000]),       // ABOVE this also needs the finance director
      priceTolPct: ravi ? 5 : r.pick([2, 3, 7]),                                 // T169G key PP, upper, percent
      priceTolAbs: ravi ? 2000 : r.pick([1000, 3000, 5000]),                     // T169G key PP, upper, INR
      qtyTolAbs: ravi ? 5000 : r.pick([2500, 10000]),                            // T169G key DQ, upper, INR value
      smallDiff: 10,                                                             // T169G key BD, INR
      overDelivery: ravi ? 5 : r.pick([0, 10]),                                  // EKPO-UEBTO default, percent
    },
  };
}

function ledger(seed) {
  const set = { ravi: ['classic'], 'check-b': ['classic'], nova: ['new', '20230401'], zed: ['new', '20140401'] }[seed] || new Rng(seed).fork('ledger').pick([['classic'], ['new', '20230401'], ['new', '20140401']]);
  // cofi: postings inside controlling that cross profit centres go to the new ledger at once
  return { ledger: set[0], ledgerSince: set[1] || '', cofi: set[1] === '20140401' };
}

// General ledger accounts. saknr is stored with 10 digits.
export const ACC = Object.fromEntries(Object.entries({
  bank: 113100, bankOut: 113105, vendor: 160000, vendorImport: 161000, customer: 140000, grir: 191100, freightClearing: 192100,
  rawStock: 300000, spareStock: 303000, packStock: 304000, finishedStock: 792000, openingStock: 399999, cgst: 154010, sgst: 154011, igst: 154012, tds: 175000,
  rawUse: 400000, spareUse: 403000, packUse: 404000, services: 417000, office: 476000, repairs: 451000, freight: 474000, telecom: 473000, rent: 470000,
  priceDiff: 281000, smallDiff: 283000, cashDiscount: 276000, scrap: 890000, invDiff: 231000, equity: 70000, retained: 900000, revenue: 800000, exchange: 230000,
}).map(([k, v]) => [k, String(v).padStart(10, '0')]));
