import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, cpSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildSync } from 'esbuild';
import { runInNewContext } from 'node:vm';

const run = (command, ...args) =>
    execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
mkdirSync('.local', { recursive: true });
const [pack] = JSON.parse(
    run('npm', 'pack', '--json', '--ignore-scripts', '--pack-destination=.local', '--cache=.local/npm'),
);
const tarball = resolve('.local', pack.filename);
const dir = mkdtempSync('.local/consumer-');
const dest = resolve(dir, 'node_modules/deep-cleaner-js');
mkdirSync(dest, { recursive: true });
run('tar', '-xzf', tarball, '--strip-components=1', '-C', dest);
console.log(pack.filename, pack.size, 'bytes packed,', pack.unpackedSize, 'unpacked');
for (const file of [
    'README.md',
    'CHANGELOG.md',
    'dist/index.d.ts',
    'dist/index.d.mts',
    'dist/types.d.ts',
    'dist/types.d.mts',
    'dist/index.js',
    'dist/index.mjs',
]) {
    assert.ok(
        pack.files.some((entry) => entry.path === file),
        file,
    );
}
for (const { path } of pack.files) {
    assert.match(
        path,
        /^(README\.md|CHANGELOG\.md|LICENSE|package\.json|dist\/(index|types)\.(d\.m?ts|m?js(\.map)?))$/,
    );
    if (path.endsWith('.map')) {
        const map = JSON.parse(readFileSync(resolve(dest, path), 'utf8'));
        assert.equal(map.sources.length, map.sourcesContent.length);
        for (const [index, source] of map.sources.entries()) {
            assert.match(source, /^\.\.\/src\/(index|types)\.ts$/);
            assert.equal(map.sourcesContent[index], readFileSync(source.slice(3), 'utf8'));
        }
    }
}
for (const file of ['README.md', 'CHANGELOG.md', 'LICENSE']) {
    if (existsSync(file)) assert.deepEqual(readFileSync(resolve(dest, file)), readFileSync(file));
}
const manifest = JSON.parse(readFileSync(resolve(dest, 'package.json'), 'utf8'));
assert.deepEqual(Object.keys(manifest.dependencies ?? {}), []);
cpSync('tests/consumer', dir, { recursive: true });
for (const file of ['legacy.mjs', 'package.mjs']) run(process.execPath, resolve(dir, file));
const tsc = resolve('node_modules/typescript/bin/tsc');
const args = ['--strict', '--noEmit', '--target', 'ES2019', '--types', 'node', '--esModuleInterop'];
for (const files of [
    ['--module', 'commonjs', `${dir}/legacy.ts`],
    ['--module', 'NodeNext', `${dir}/public.mts`, `${dir}/legacy.ts`],
]) {
    execFileSync(process.execPath, [tsc, ...args, ...files], { stdio: 'inherit' });
}
const bundle = buildSync({
    stdin: {
        contents: "import { deepClean } from 'deep-cleaner-js'; globalThis.out=deepClean([null,0,false])",
        resolveDir: resolve(dir),
    },
    bundle: true,
    platform: 'browser',
    format: 'iife',
    target: 'es2019',
    write: false,
    metafile: true,
});
assert.ok(
    Object.keys(bundle.metafile.inputs).some((path) =>
        path.endsWith('/node_modules/deep-cleaner-js/dist/index.mjs'),
    ),
);
assert.doesNotMatch(bundle.outputFiles[0].text, /function (deepCleanWithReport|createCleaner)\(/);
assert.doesNotMatch(bundle.outputFiles[0].text, /removedCount|typed:/);
const browser = {};
runInNewContext(bundle.outputFiles[0].text, browser);
assert.deepEqual(Array.from(browser.out), [0, false]);
// Exercise the fallback in a separate realm with the optional Annex B method absent.
const fallback = runInNewContext(
    `delete Object.prototype.__lookupGetter__;
${bundle.outputFiles[0].text}
globalThis.out`,
    {},
);
assert.deepEqual(Array.from(fallback), [0, false]);
console.log('CJS, ESM, TS (classic + NodeNext), browser bundle and isolated JS execution passed:', dir);
