# Changelog

## 2.2.0 — 2026-12-15

### Release notes

Protect PATCH fields with exact paths, remove application-specific placeholders with a predicate and inspect removals with `deepCleanWithReport`. Reuse policies with `createCleaner`. Configure empty arrays and objects separately, trim strings, filter whitespace and non-finite numbers, and set a depth boundary. All new rules are optional.

Use `deepCleanTyped(value, options)` or `createCleaner(options).typed(value)` for a conservative TypeScript result without generating a report. Both reuse their ordinary runtime functions.

Ordinary cleaning skips unnecessary scalar checks and processes runs of array elements in the current traversal frame. Long sparse arrays can enumerate present keys. An ancestor removed by a predicate still takes its whole subtree with it, including protected descendants. Scope predicates narrowly for PATCH requests.

The cleaner now uses an explicit stack, retains cycles even when the first property points back to its parent, avoids inherited array elements and skips accessors. Own prototype-related keys remain data. Class instances are preserved as opaque values. CommonJS, ESM and TypeScript consumers get dedicated entry points. The package still has zero runtime dependencies.

The package includes the [ISC license](./LICENSE), matching the existing npm metadata.

### Upgrade from 2.1.1

Install with `npm install deep-cleaner-js@2.2.0`. Keep existing function calls, imports and boolean options. The tested plain-data cases require no code changes. Null and undefined removal already defaulted to true despite the old documentation. With `removeUndefined: false`, legacy null, zero and empty-string matches still become undefined. Add `omitRemovedValues: true` only if you want to omit those matches.

Review code that relied on getters, inherited array elements, class flattening, dropped circular edges, or the accidental output prototype. Convert needed computed values and class fields to explicit plain data first. Use documented package or dist entry points. IDE files, source, tests and coverage are no longer shipped. Native ESM default imports are callable and retain the previous `.default` and `.deepClean` access patterns. Safe traversal can take longer than 2.1.1. Cross-module function identity and minified function names are not guaranteed.
