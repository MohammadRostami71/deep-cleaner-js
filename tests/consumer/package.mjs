import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { deepClean as directCommonJS } from 'deep-cleaner-js/dist/index.js';
import clean, { deepCleanTyped, deepClean, createCleaner, deepCleanWithReport } from 'deep-cleaner-js';

assert.equal(clean, deepClean);
assert.equal(deepCleanTyped, deepClean);
assert.equal(directCommonJS, createRequire(import.meta.url)('deep-cleaner-js').deepClean);
for (const api of [
    { createCleaner, deepCleanWithReport },
    createRequire(import.meta.url)('deep-cleaner-js'),
]) {
    const run = api.createCleaner({ cleanZero: true, preservePaths: ['rows.1.quantity'] });
    assert.equal(run.typed, run);
    assert.deepEqual(run({ rows: [0, { quantity: 0, spare: 0 }] }), { rows: [{ quantity: 0 }] });
    assert.deepEqual(api.deepCleanWithReport([null]), {
        data: [],
        report: { removedCount: 1, removed: [{ path: [0], reason: 'null' }] },
    });
}

const { deepCleanTyped: typedCjs } = createRequire(import.meta.url)('deep-cleaner-js');
assert.equal(typedCjs, directCommonJS);
assert.deepEqual(typedCjs([null, false, 0]), [false, 0]);
const require = createRequire(import.meta.url);
assert.equal(require('deep-cleaner-js/dist/types'), require('deep-cleaner-js/dist/types.js'));
