import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { buildSync } from 'esbuild';
import { runInNewContext } from 'node:vm';

const size = (data) => [data.length, gzipSync(data).length];
for (const [label, root] of [
    ['2.1.1', '.local/baseline/node_modules/deep-cleaner-js'],
    ['initial', '.local/before/package'],
    ['final', process.argv[2] ?? '.local/env/node_modules/deep-cleaner-js'],
]) {
    console.log(label, 'raw and gzip bytes');
    for (const file of ['index.mjs', 'index.js'])
        console.log(file, ...size(readFileSync(resolve(root, 'dist', file))));
    const names = ['deepClean'];
    if (label !== '2.1.1') names.push('deepCleanWithReport', 'createCleaner');
    if (label === 'final') names.push('deepCleanTyped');
    for (const name of names) {
        // Use the native ESM file for each release, including 2.1.1 whose main points to CJS.
        const { outputFiles } = buildSync({
            stdin: {
                contents: `import { ${name} } from './dist/index.mjs'; globalThis.run=${name}`,
                resolveDir: resolve(root),
            },
            bundle: true,
            platform: 'browser',
            format: 'iife',
            target: 'es2019',
            write: false,
            minify: true,
        });
        const bundle = outputFiles[0];
        const consumer = {};
        runInNewContext(bundle.text, consumer);
        const result = name === 'createCleaner' ? consumer.run()([null, 1]) : consumer.run([null, 1]);
        assert.equal(JSON.stringify(result.data ?? result), '[1]');
        assert.equal(bundle.text.includes('removedCount'), name === 'deepCleanWithReport');
        if (label === 'final') assert.equal(bundle.text.includes('typed:'), name === 'createCleaner');
        console.log(name, ...size(bundle.contents));
    }
}
