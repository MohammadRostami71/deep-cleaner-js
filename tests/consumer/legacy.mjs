import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import root, { deepClean } from 'deep-cleaner-js';
import direct from 'deep-cleaner-js/dist/index.mjs';

const require = createRequire(import.meta.url);
const cjs = require('deep-cleaner-js');
assert.equal(cjs.default, cjs.deepClean);
assert.equal(require('deep-cleaner-js/dist/index').deepClean, cjs.deepClean);
assert.equal(require('deep-cleaner-js/dist/index.js').default, cjs.default);
assert.equal(require('deep-cleaner-js/package.json').name, 'deep-cleaner-js');
assert.match(require.resolve('deep-cleaner-js/README.md'), /README\.md$/);
assert.equal(require.resolve('deep-cleaner-js/dist/types'), require.resolve('deep-cleaner-js/dist/types.js'));
for (const clean of [deepClean, root.deepClean, root.default, cjs.default, direct]) {
    assert.deepEqual(clean({ a: null, b: [0, false, '', 1] }, { cleanEmptyString: true }), {
        b: [0, false, 1],
    });
    assert.deepEqual(clean([null, undefined, 0], { removeUndefined: false }), [undefined, undefined, 0]);
    const item = { name: 'A' };
    item.self = item;
    const [a, b] = clean([item, item]);
    assert.equal(a.self, a);
    assert.equal(a, b);
    const buffer = Buffer.from('123');
    assert.equal(clean({ buffer }).buffer, buffer);
}
