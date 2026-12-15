import assert from 'node:assert/strict';
import { cpus } from 'node:os';
import * as previous from '../.local/baseline/node_modules/deep-cleaner-js/dist/index.mjs';
import * as before from '../.local/before/package/dist/index.mjs';
import * as final from '../dist/index.mjs';
import { benchmark } from './timing.mjs';
console.log(process.version, process.platform, process.arch, cpus()[0].model);
let seed = 42;
function random(n) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed % n;
}
function sample(depth) {
    const leaves = [0, -0, NaN, Infinity, '', ' ', 'ok', null, undefined, true, false, 42];
    if (!depth || random(3) === 0) return leaves[random(leaves.length)];
    const entries = Array.from({ length: random(6) }, () => sample(depth - 1));
    return random(2) ? entries : { ...entries };
}
for (let mask = 0; mask < 16; mask++) {
    const options = {
        removeNull: !!(mask & 1),
        removeUndefined: !!(mask & 2),
        cleanEmptyString: !!(mask & 4),
        cleanZero: !!(mask & 8),
    };
    for (let i = 0; i < 100; i++) {
        const input = sample(5);
        const expected = previous.deepClean(input, options);
        assert.deepEqual(before.deepClean(input, options), expected);
        assert.deepEqual(final.deepClean(input, options), expected);
    }
}
console.log('1,600 seeded differential checks passed');

benchmark(previous, before, final, assert.deepStrictEqual);
