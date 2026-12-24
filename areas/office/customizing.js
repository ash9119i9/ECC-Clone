// Settings the new transactions need: the types of quality notifications.
import { put } from '../kit.js';
const E = { SPRAS: 'E' };
export function customizing(sys) {
  const { db } = sys; if (!db.count('TQ80', { QMART: 'F3' })) return;
  for (const [q, text] of [['Q2', 'Vendor complaint'], ['Q3', 'Internal problem']]) { put(sys, 'TQ80', { QMART: q, QMTYP: '02', HERKZ: q, FEKAT: '9', MAKAT: '2', ARTPR: '' }); put(sys, 'TQ80_T', { ...E, QMART: q, QMARTX: text }); }
}
