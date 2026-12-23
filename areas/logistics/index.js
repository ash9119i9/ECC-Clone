// Logistics beyond plain buying: delivery costs, contracts, stock transport, batches, inspection, warehouse, stock counts.
import { customizing } from './customizing.js';
import { master } from './master.js';
import * as people from './people.js';
import outline from './outline.js';
import stock from './stock.js';
import quality from './quality.js';
import warehouse from './warehouse.js';
import bins from './bins.js';
import { history, opening } from './history.js';
import { damage, derive } from './truths.js';
import { reconcile, verify } from './audit.js';

// Every table this area fills or changes
const tables = ('EKKO EKPO EKET EKKN EKBE EKBZ EKAB EKEH EKEK EKES EKUB EBAN EBKN EORD EINA EINE KONV KONH KONP A017 LFA1 LFB1 LFM1 LFBK MARA MARC MARD MARM MAKT MBEW MCH1 MCHA MCHB MKPF MSEG MSLB MKOL MVER ' +
  'IKPF ISEG QMAT QALS QAVE QAMB QAMV QAMR QPMK QPGR QPCD QPCT QPAC PLKO PLPO PLMK MAPL MLGN MLGT LAGP LQUA LTAK LTAP LTBK LTBP CABN KLAH KSSK AUSP S012 S031 S032 ' +
  'T006 T006A T030 T156 T156T T159L T160M T161S T163G T16FC T16FD T16FG T16FH T16FK T16FS T16FT T16FV T300 T301 T320 T331 T333 T683S T685 T685A T685T T687 TQ30 LINK LINV ESUH JSTO JEST JCDS T157D T302 T303 T304 T305 T300T T301T T334T T460A T460T T148 T148T T163F TJ02 TJ02T').split(' ');
const indexes = ['EKBZ CPUDT', 'QAMB MBLNR MJAHR', 'LQUA MATNR', 'LTAK KQUIT', 'LTBK STATU', 'ISEG MATNR WERKS', 'EKEH EBELN', 'QALS STAT35'].map(x => { const [t, ...f] = x.split(' '); return [t, t === 'QAMB' || t === 'QALS' ? 'MANDANT' : 'MANDT', ...f]; });
export default { customizing, master, opening, early: true, history, ...people, handlers: { ...outline, ...stock, ...quality, ...warehouse, ...bins }, indexes, reconcile, verify, derive, damage, tables };
