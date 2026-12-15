import { execFileSync } from 'node:child_process';
import { buildSync } from 'esbuild';
import { resolve } from 'node:path';

const outfile = '.local/hermes-benchmark.js';
buildSync({
    stdin: {
        contents: `
        import * as previous from './.local/baseline/node_modules/deep-cleaner-js/dist/index.mjs';
        import * as before from './.local/before/package/dist/index.mjs';
        import * as final from './.local/env/node_modules/deep-cleaner-js/dist/index.mjs';
        import {benchmark} from './scripts/timing.mjs';
        benchmark(previous,before,final,(a,b)=>{
            if(JSON.stringify(a)!==JSON.stringify(b)) throw Error('different outputs');
        });`,
        resolveDir: resolve('.'),
    },
    define: { 'console.log': 'print' },
    format: 'iife',
    target: 'es2015',
    bundle: true,
    outfile,
});
execFileSync(process.argv[2], ['-O', outfile], { stdio: 'inherit' });
