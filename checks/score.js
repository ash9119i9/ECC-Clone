import assert from 'node:assert/strict';
import { score } from '../truth/score.js';
const truth = [{ kind: 'DUP_VENDOR', sub: 'master', key: '1+2' }, { kind: 'DUP_VENDOR', sub: 'master', key: '5+6' }, { kind: 'DUP_VENDOR_DECOY', sub: 'master', key: '3+4' }, { kind: 'RULE_VALUE', sub: 'settings', key: 'RELEASE_LIMIT_PH', expected: 500000 }, { kind: 'RULE_VALUE', sub: 'settings', key: 'SMALL_DIFF', expected: { value: 10 } }];
const [m, s] = score(truth, [{ kind: 'DUP_VENDOR', key: '2+1' }, { kind: 'DUP_VENDOR', key: '1 + 2' }, { kind: 'DUP_VENDOR', key: '4+3' }, { kind: 'DUP_VENDOR', key: '8+9' }, { kind: 'RULE_VALUE', key: 'RELEASE_LIMIT_PH', value: 5 }, { kind: 'RULE_VALUE', key: 'SMALL_DIFF', value: 10 }]);
assert.deepEqual([m.planted, m.found, m.falseAlarms, m.fooled, m.missed], [2, 1, 2, 1, ['5+6']]);
assert.deepEqual([s.planted, s.found, s.wrongValue, s.precision], [2, 1, 1, 0.5]);
assert.equal(score(truth, []).every(k => k.found === 0 && k.precision === null), true);
console.log('scorer ok');
