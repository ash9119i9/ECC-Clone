// Movement types beyond the ones in setup/customizing.js: T156 and T156T. Safe to call more than once.
import { lines, put } from '../kit.js';
const LIST = lines(`303|H||TF rem.fm stor.to pl
304|S|X|TR rem.fm stor.to pl
305|S||TF pl.in stor.in pla
306|H|X|TR pl.in stor.in pla
313|H||TF rem.fm stor.to sl
314|S|X|TR rem.fm stor.to sl
315|S||TF pl.in stor.in sl.
316|H|X|TR pl.in stor.in sl.
323|H||TF quality in plant
324|S|X|TR quality in plant
325|H||TF blocked in plant
326|S|X|TR blocked in plant
349|H||TF blocked to qual.
350|H|X|TR blocked to qual.
453|H||TF returns to own
454|S|X|TR returns to own
457|H||TF returns to QI
458|S|X|TR returns to QI
459|H||TF returns to block.
460|S|X|TR returns to block.
531|S||Receipt by-product
532|H|X|RE receipt by-prod.
553|H||GI scrapping QI
554|S|X|RE scrapping QI
556|S|X|RE scrapping blocked
563|S||Receipt per init. QI
564|H|X|RE stock entry QI
565|S||Rcpt per init.block.
566|H|X|RE entry init.block.
643|H||TF to cross company
644|S|X|TR to cross company
645|H||TF cross-comp. 1step
646|S|X|TR cross-comp. 1step
651|S||GD ret.del. returns
652|H|X|RE ret.del. returns
653|S||GD returns unrestr.
654|H|X|GD returns unr. rev.
655|S||GD returns QI
656|H|X|GD returns QI rev.
657|S||GD returns blocked
658|H|X|GD returns blk. rev.
703|S||GR phys.inv: QI
704|H||GI phys.inv: QI
707|S||GR phys.inv: blocked
708|H||GI phys.inv: blocked`);
export const TYPES = LIST.map(l => l[0]);
export function movementTypes(sys) {
  for (const [b, shkzg, rev, text] of LIST) { put(sys, 'T156', { BWART: b, SHKZG: shkzg, XSTBW: rev, KZGRU: ['553', '555'].includes(b) ? '+' : '.', BUSTR: b, RSTYP: b === '531' ? 'F' : ['303', '313'].includes(b) ? 'U' : '' }); put(sys, 'T156T', { SPRAS: 'E', BWART: b, KZBEW: b >= '643' && b <= '658' ? 'L' : '', BTEXT: text }); }
}
