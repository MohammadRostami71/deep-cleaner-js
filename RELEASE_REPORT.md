# deep-cleaner-js 2.2.0 release report

15 December 2026 · [ISC License](./LICENSE) · Copyright (c) 2024-2026 Mohammad Rostami

## Summary

Version 2.2.0 adds configurable cleaning policies, reports and typed calls while retaining the documented plain-data API and defaults. The security and data-fidelity changes below matter for specialized inputs. The measured array gains vary by runtime and workload.

| Package | Result |
| --- | --- |
| Archive | `deep-cleaner-js-2.2.0.tgz` |
| SHA-256 | `30b59ec4afa62d744226799bff40741d2846899aa52fb0d771731cbca8d3bb89` |
| Size | 19,248 bytes packed, 70,841 unpacked |
| Contents | 16 files covering the ISC license, README, changelog, manifest, ESM and CommonJS builds, maps and declarations |

## Compatibility and migration

The 2.1.1 npm source and build matched Git `570b5a4`. Its tarball SHA-1 was `d96f1597eb077eb93b454c4c05f9c9da715dc02f`. The timing tables compare it with a preserved pre-optimization build and the final implementation.

| Area | Finding and action |
| --- | --- |
| Supported API | Named/default `deepClean<T>`, optional WeakMap, return type T and all four switches retained. Null and undefined removal default to true, empty-string and zero rules to false. Empty roots survive. Arrays compact. The old README inverted two defaults. |
| Mixed flags | Removing null, empty string or zero with `removeUndefined: false` still leaves undefined slots. Opt into `omitRemovedValues` for omission. Symbol-only nested records still count as empty by default. |
| Security changes | 2.1.1 evaluated getters, read inherited array slots and allowed own JSON `__proto__` to change the output prototype. Global pollution was not observed. The final implementation ignores accessor keys and inherited slots and writes prototype collisions as own data. Materialize intentional computed fields before cleaning. |
| Data fidelity fixes | The old tag check flattened class instances and could lose their contents. Ordinary instances now pass through by reference. Convert to records for field cleaning. A sole self-reference previously disappeared. Cycles now survive and may prevent JSON serialization. Shared branches normally retain identity. Location-dependent policies can produce separate copies. |
| Imports | CJS main, native ESM, direct dist/index, .js and .mjs, dist/types and package.json remain available. Native ESM default is callable with the prior .default and .deepClean properties. Namespace shape, cross-loader identity and function names can differ. The old dist/types.js resolved but Node 18 rejected its ESM syntax under require. Type imports worked. The new stub loads under require. |
| Incidental subpaths | README resolution is retained. Old source .ts files, tests, IDE and coverage paths were accessible package internals. Those and stale .d.ts.map files are excluded. Consumers importing unpublished internals should switch to the root or dist declarations. |
| Typed API | `deepCleanTyped` aliases `deepClean`, and `createCleaner(options).typed` aliases the configured function. Neither allocates reports or adds another engine. `Cleaned<T> &#124; undefined` conservatively models optional fields, readonly arrays, tuple compaction and widened strings. It cannot predict arbitrary predicates or exact surviving keys. |

**PATCH precedence stays unchanged.** Accessor omission comes first. Exact protection or a depth boundary bypasses the predicate at that value. A predicate can discard an ancestor before a protected descendant is visited. This permits explicit branch exclusion. Automatically vetoing ancestor removal would change the evaluation order, require prefix checks and could retain unrelated fields. Limit predicates to intended leaves or protect the whole branch. Regression tests cover the root, arrays, same-key conflicts and removal reports. See the [usage guide](README.md) and [upgrade notes](CHANGELOG.md).

## Profiling and optimizations

On Node 18/22, reading 50,000 dense slots via individual descriptors took 3.33/3.00 ms, Reflect descriptors 3.70/2.98 ms, bulk descriptors 7.84/7.56 ms and own-name enumeration plus descriptor reads 6.01/5.77 ms. On 1% occupied arrays own-name enumeration took about 0.09 ms on both. For 3,000 records, separate keys and symbols took 0.16/0.14 ms versus 0.43/0.39 ms for Reflect.ownKeys. Standalone frame allocation took about 0.03 ms and WeakMap checks/inserts about 0.17 ms. These isolated costs are diagnostic and cannot be summed to predict end-to-end time.

- One iterative stack and WeakMap remain. A per-call flag identifies policies that only discard nullish scalar values. Ordinary scalars avoid path, callback, report and redundant rule work. Record reads still use own descriptors. Counting output keys during every write and guarded direct reads on records did not consistently improve the trials, so both were discarded.
- Ordinary arrays consume scalar runs until a child needs traversal. Check own membership first, then use the captured getter-lookup intrinsic. Read an index only after both guards pass. Setter-only slots yield undefined and are dropped here. Engines without that optional intrinsic, policies keeping undefined, reporting and contextual rules use descriptors. Tests cover shadowed methods, non-enumerable getters, holes, inherited slots, resumption after children and a separate JS realm without getter lookup.
- When holes are discarded, arrays above 65,536 slots always enumerate own indices. At 1,024 or more slots two trailing holes also suggest sparse allocation. The hint affects cost only. Dense arrays with trailing holes can pay for an index list. The hint resolved a Hermes regression observed during trials. An exact path loop avoids per-visit matching callbacks. Predicate snapshots and report entries remain opt-in.
- No changes to traversal depth, cycle detection or root handling for speed. Proxies and exotic objects remain outside the contract. Proxy traps can run, including indexed reads. Bound input size separately, especially with retained holes, repeated references under path-specific policies and very deep reports. Full paths cost memory proportional to their combined lengths.

## Three-way benchmark

Apple M1 Max, macOS arm64. The same ES modules, default settings and prebuilt inputs were used per runtime. The Hermes CLI ran all three together in an esbuild IIFE with optimization enabled. Each workload checks result equality first. The harness doubles a shared batch until the fastest implementation takes at least 20 ms, then rotates order over 12 timed batches. Times below are medians in microseconds per clean. Brackets give interquartile range width. Ratios divide earlier time by final time, so higher is faster. Hermes uses a millisecond clock and small IQRs can round to zero. GC and scheduling affect results. No per-call heap estimates are claimed.

The sparse input has 500 present indices in 50,000 slots. The dense input has 50,000 entries, one third null. The retained rows have no removable values. Optional features use 100 rows. There is no 2.1.1 equivalent for those features.

### Node 18.20.8

| Workload | 2.1.1 | Initial | Final | vs 2.1.1 | vs initial |
| --- | ---: | ---: | ---: | ---: | ---: |
| Small record | 0.243 [0.010] | 0.447 [0.018] | 0.375 [0.018] | 0.65× | 1.19× |
| 100 rows | 63.094 [1.398] | 101.764 [1.712] | 78.858 [1.432] | 0.80× | 1.29× |
| 3,000 rows | 2151.750 [59.587] | 3401.501 [121.835] | 2687.816 [120.030] | 0.80× | 1.27× |
| Dense array | 1270.217 [23.686] | 4214.223 [18.079] | 1616.583 [23.418] | 0.79× | 2.61× |
| Sparse array | 1256.005 [14.914] | 2085.547 [19.814] | 104.591 [2.399] | 12.01× | 19.94× |
| 300 levels | 44.863 [0.574] | 56.938 [1.189] | 58.978 [0.817] | 0.76× | 0.97× |
| Mixed | 20.200 [0.315] | 31.982 [0.387] | 25.868 [0.642] | 0.78× | 1.24× |
| 1,000 removable | 454.086 [11.378] | 654.234 [15.103] | 574.656 [16.666] | 0.79× | 1.14× |
| 1,000 retained | 243.331 [6.329] | 383.741 [4.661] | 333.111 [7.197] | 0.73× | 1.15× |
| Two paths | — | 157.718 [4.020] | 145.298 [2.219] | — | 1.09× |
| Predicate | — | 133.073 [3.547] | 134.836 [2.982] | — | 0.99× |
| Report | — | 110.143 [2.127] | 112.443 [2.016] | — | 0.98× |

### Node 22.23.1

| Workload | 2.1.1 | Initial | Final | vs 2.1.1 | vs initial |
| --- | ---: | ---: | ---: | ---: | ---: |
| Small record | 0.224 [0.002] | 0.437 [0.006] | 0.386 [0.005] | 0.58× | 1.13× |
| 100 rows | 57.838 [1.293] | 101.963 [1.300] | 76.624 [1.269] | 0.75× | 1.33× |
| 3,000 rows | 1994.672 [63.595] | 3497.932 [119.411] | 2669.181 [94.523] | 0.75× | 1.31× |
| Dense array | 1112.263 [28.526] | 4185.899 [87.697] | 1519.029 [36.059] | 0.73× | 2.76× |
| Sparse array | 950.506 [21.543] | 2246.146 [22.577] | 105.576 [4.379] | 9.00× | 21.28× |
| 300 levels | 42.358 [0.763] | 55.423 [1.454] | 56.840 [0.960] | 0.75× | 0.98× |
| Mixed | 19.098 [0.226] | 33.167 [0.542] | 26.003 [0.508] | 0.73× | 1.28× |
| 1,000 removable | 444.771 [7.114] | 671.512 [14.861] | 574.394 [16.763] | 0.77× | 1.17× |
| 1,000 retained | 234.864 [7.696] | 387.966 [12.340] | 337.950 [10.877] | 0.69× | 1.15× |
| Two paths | — | 155.242 [2.495] | 139.657 [1.239] | — | 1.11× |
| Predicate | — | 133.924 [2.704] | 135.540 [1.317] | — | 0.99× |
| Report | — | 109.871 [3.074] | 110.383 [2.001] | — | 1.00× |

### Hermes for React Native 0.81.5

| Workload | 2.1.1 | Initial | Final | vs 2.1.1 | vs initial |
| --- | ---: | ---: | ---: | ---: | ---: |
| Small record | 2.563 [0.000] | 4.272 [0.183] | 3.906 [0.122] | 0.66× | 1.09× |
| 100 rows | 640.625 [31.250] | 937.500 [31.250] | 781.250 [31.250] | 0.82× | 1.20× |
| 3,000 rows | 20000.000 [500.000] | 29500.000 [750.000] | 25250.000 [1000.000] | 0.79× | 1.17× |
| Dense array | 17000.000 [0.000] | 24750.000 [750.000] | 13000.000 [1500.000] | 1.31× | 1.90× |
| Sparse array | 10203.125 [101.563] | 4820.313 [46.875] | 437.500 [7.813] | 23.32× | 11.02× |
| 300 levels | 320.313 [11.719] | 476.563 [15.625] | 476.563 [7.813] | 0.67× | 1.00× |
| Mixed | 203.125 [7.813] | 289.063 [7.813] | 257.813 [7.813] | 0.79× | 1.12× |
| 1,000 removable | 3375.000 [187.500] | 5937.500 [250.000] | 5750.000 [125.000] | 0.59× | 1.03× |
| 1,000 retained | 2500.000 [62.500] | 3500.000 [125.000] | 3250.000 [187.500] | 0.77× | 1.08× |
| Two paths | — | 1687.500 [62.500] | 1375.000 [31.250] | — | 1.23× |
| Predicate | — | 1500.000 [31.250] | 1500.000 [31.250] | — | 1.00× |
| Report | — | 1250.000 [31.250] | 1250.000 [62.500] | — | 1.00× |

**Remaining costs.** Dense throughput improved 2.61×, 2.76× and 1.90× over the initial build on Node 18, Node 22 and Hermes. The 80% target versus 2.1.1 was reached on some workloads. Small objects reached 58–66%, and Node 22 dense arrays reached 73%. Explicit traversal, own-property safety and setup still cost time. Deep chains were up to 3% slower than the initial build. Predicate and report results changed little. No unconditional speedup is claimed.

## Package and consumer size

Raw / gzip bytes, measured with Node gzip and esbuild 0.25.12. Consumer builds expose one imported function to a browser IIFE, minified for ES2019. All three inputs use native ESM for a like-for-like comparison, even though 2.1.1 routed package-root imports through CJS. The smoke test separately verifies the final root resolves to the packed ESM entry, runs it in isolation and checks unused report and factory code is absent.

| Measurement | 2.1.1 | Initial 2.2.0 | Final 2.2.0 |
| --- | ---: | ---: | ---: |
| ESM entry | 2,241 / 678 | 6,562 / 2,074 | 3,920 / 1,834 |
| CJS entry | 3,253 / 1,035 | 7,661 / 2,414 | 4,467 / 2,032 |
| deepClean only | 938 / 456 | 2,996 / 1,440 | 3,525 / 1,671 |
| deepCleanTyped only | — | — | 3,533 / 1,677 |
| deepCleanWithReport only | — | 3,099 / 1,482 | 3,628 / 1,715 |
| createCleaner only | — | 3,145 / 1,492 | 3,703 / 1,740 |
| npm archive | 31,652 | 13,841 | 19,248 |

Minification reduced the complete gzip ESM entry by 240 bytes versus the initial build. A consumer already minifying deepClean pays **231 additional gzip bytes** for the expanded traversal. Optional exports shake out, while runtime-selectable rules stay in the shared engine. Embedded-source maps, docs and declarations account for much of the archive and are excluded from consumer measurements.

## Verification

- Original suite 56/56. Pre-optimization suite 96/96. Final **103/103** across four suites, including 13 security and traversal cases. Statements, branches, functions and lines all 100% for `src/index.ts`. Strict TS 5.9.3, legacy and NodeNext declarations, negative type assertions, lint, formatting, production build, package smoke, npm dry run and staged/unstaged diff checks passed. The original fixture remains excluded from formatting and lint, and runs in Jest and TypeScript.
- 1,600 seeded differential cases across all 16 legacy option combinations passed against npm 2.1.1 for both 2.2.0 builds on each Node benchmark runtime. Depth 30,000, maximum-length sparse input, cyclic and repeated references, frozen data and security cases passed.
- Final packed CJS and ESM runtime fixtures passed on Node 16.20.2, 18.20.8, 20.20.2, 22.23.1 and 24.20.0. React 19.2.3 server render and Metro 0.84.4 Android bundling passed.
- Expo 54.0.23 Metro configuration with Metro 0.83.2 resolved the package for Android. The isolated JS bundle ran in the React Native 0.81.5 Hermes CLI, exercising getter and inherited-slot guards, cycles, reports and typed cleaners. The fixture omitted app startup, the Expo serializer and native modules. No device, Expo Go or native UI was run.
- Next.js 16.4.6 App Router production webpack build and static server rendering passed. Chrome 158.0.8127.108 executed the hydrated client effect and checked both outputs through Playwright with only local assets. No live server deployment was tested. Bun was unavailable and remains unverified.
- **Production audit** found zero runtime dependencies and zero vulnerabilities. The development audit reported 19 moderate dependency findings, all from [one glob advisory](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g). No high or critical findings. A brace-containing root or working directory can bypass absolute ignore patterns. The package does not use glob at runtime. Run development tests under paths without braces and avoid relying on ignore patterns for isolation.
- Jest 29.7.0 → @jest/core → @jest/reporters, jest-config or jest-runtime → glob 7.2.3 (^7.1.3). The other path is ts-jest 29.4.15 → @jest/transform → babel-plugin-istanbul 6.1.1 → test-exclude 6.0.0 → glob 7.2.3 (^7.1.4). npm lists 7.2.3 as the last 7.x and 29.7.0 as the last Jest 29. The advisory covers versions through 14.0.5. A cross-major override is outside both ranges. npm proposed a breaking downgrade to Jest 25. Neither was applied. Track a compatible upstream fix.
- Repository cleanup removed generated dependencies, coverage, build output and IDE settings from version control. The build regenerates the packaged files. A clean dependency install and the full check pipeline passed.

## Local validation

Run `npm ci` followed by `npm run check`. The pipeline checks formatting, lint, types, test coverage, production builds and isolated consumers of a packed archive. Use `npm audit --omit=dev` for the production audit and `npm pack --dry-run` to inspect the publication file list.

The historical three-way timing scripts require the separately archived 2.1.1 and pre-optimization 2.2.0 builds. Those fixtures and the framework toolchains are excluded from the runtime package.
