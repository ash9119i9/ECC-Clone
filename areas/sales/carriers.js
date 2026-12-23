// The firms that drive our goods to the customers: suppliers with a yearly framework order.
import { ACC } from '../../setup/company.js';
import { addDays, pad } from '../../core/util.js';
import { creator, gstCheck, REGION } from './late.js';

// role|name|town|terms of payment|companies
const FIRMS = [['west', 'Malwa Goods Carriers', '', 'Z030', '1000 2000'], ['south', 'Dakshin Path Roadlines', '', 'Z045', '1000'], ['north', 'Uttar Vahan Freight Movers Pvt Ltd', '', 'Z045', '1000'], ['courier', 'Shighra Parcel Services', '', 'Z015', '1000'], ['sea', 'Samudra Setu Shipping Agency P Ltd', 'Mumbai', 'Z030', '2000']];
export function carriers(sys, c, next) {
  const { db } = sys, r = sys.rng.fork('area/sales/carriers'), out = {}, A36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ', banks = db.select('BNKA', { BANKS: 'IN' }, { order: 'BANKL', fields: ['BANKL'] });
  for (const [role, name, place, zterm, companies] of FIRMS) {
    const lifnr = next('KREDITOR'), a = next('ADRNR'), town = place || c.town, regio = REGION[town], on = addDays(c.start, -r.int(35, 60)), by = creator(c, r, on, 'master'), short = name.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 10), up = name.toUpperCase().slice(0, 25).trim(), L = () => 'ABCDEFGHKLMNPRST'[r.int(0, 15)], s = `${{ '06': '24', 22: '33', 24: '09', 11: '32', 36: '36' }[regio] || '27'}${L()}${L()}${L()}${/Ltd/.test(name) ? 'C' : 'F'}${name[0]}${pad(r.int(1, 9999), 4)}${L()}1Z`, street = `${r.pick(['Transport Nagar', 'Truck Terminal', 'Dock Road'])} ${r.int(1, 90)}`;
    db.insert('LFA1', { LIFNR: lifnr, ANRED: 'Company', KTOKK: 'ZSRV', LAND1: 'IN', NAME1: name, ORT01: town, PSTLZ: '', REGIO: regio, STRAS: street, SORTL: short, MCOD1: up, MCOD3: town.toUpperCase(), SPRAS: 'E', ADRNR: a, ERDAT: on, ERNAM: by, STCD3: s + A36[(A36.indexOf(gstCheck(s)) + r.int(1, 35)) % 36], STKZU: 'X', SPERM: '' });
    db.insert('ADRC', { ADDRNUMBER: a, DATE_FROM: '00010101', DATE_TO: '99991231', TITLE: '0003', NAME1: name, CITY1: town, STREET: street, COUNTRY: 'IN', REGION: regio, LANGU: 'E', SORT1: short, ADDR_GROUP: 'BP', MC_NAME1: up, MC_CITY1: town.toUpperCase(), DEFLT_COMM: 'LET', TIME_ZONE: 'INDIA', LANGU_CREA: 'E' });
    for (const b of companies.split(' ')) db.insert('LFB1', { LIFNR: lifnr, BUKRS: b, ERDAT: on, ERNAM: by, AKONT: ACC.vendor, ZTERM: zterm, ZWELS: 'T', ZUAWA: '012', REPRF: 'X' });
    db.insert('LFM1', { LIFNR: lifnr, EKORG: '1000', ERDAT: on, ERNAM: by, WAERS: 'INR', ZTERM: zterm, EKGRP: '004', WEBRE: 'X', LEBRE: '' }); db.insert('LFBK', { LIFNR: lifnr, BANKS: 'IN', BANKL: r.pick(banks).BANKL, BANKN: String(r.int(10, 98)) + pad(r.int(0, 999999999), 9), KOINH: name, BKONT: '11' });
    out[role] = lifnr;
  }
  return out;
}
