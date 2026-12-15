# deep-cleaner-js

Clean nested records and arrays before submitting a form, building a query or sending a PATCH request. Keep meaningful values such as `false` and `0`, protect individual fields, and optionally see which values were removed. Written in TypeScript with zero runtime dependencies.

## Install

```sh
npm install deep-cleaner-js
```

## Quick start

```js
import { deepClean } from 'deep-cleaner-js';

const payload = deepClean({
  name: 'John',
  email: '',
  meta: { score: 0, address: null, active: true },
  tags: [null, 'dev', undefined],
}, {
  removeNull: true,
  removeUndefined: true,
  cleanEmptyString: true,
  cleanZero: false,
});
// { name: 'John', meta: { score: 0, active: true }, tags: ['dev'] }
```

CommonJS consumers can use `const { deepClean } = require('deep-cleaner-js')`. A callable default import is also available. Use a bundler for browsers. There is no UMD global.

## API

- `deepClean(value, options?)` returns the cleaned value. Root containers survive when empty. A removed root value returns `undefined`.
- `deepCleanTyped(value, options?)` is the same runtime function as `deepClean`, with a conservative TypeScript return type. It does not collect a report.
- `deepCleanWithReport(value, options?)` returns `{ data, report }` using the same traversal.
- `createCleaner(options?)` snapshots options and paths and returns a function for repeated use. Use its `.typed(value)` alias for the conservative return type. Every call starts a new traversal. Predicate closures retain their usual JavaScript behavior.

All options are optional. Boolean flags are independent except for the compatibility rule below.

| Option | Default | Effect |
| --- | --- | --- |
| `removeNull` | `true` | Match `null`. |
| `removeUndefined` | `true` | Omit undefined entries and skip array holes. |
| `cleanEmptyString` | `false` | Match exactly `''`, after any trimming. |
| `cleanZero` | `false` | Match numeric `0` and `-0`. Keep `false`, `'0'` and bigint zero. |
| `omitRemovedValues` | `false` | Omit legacy matches even when preserving undefined entries. |
| `removeEmptyObjects` | `true` | Drop nested records with no enumerable string keys after cleaning. |
| `removeEmptyArrays` | `true` | Drop nested arrays of length zero after cleaning. |
| `removeNaN` | `false` | Drop numeric NaN. |
| `removeInfinity` | `false` | Drop both numeric infinities. |
| `removeWhitespaceOnlyStrings` | `false` | Drop nonempty strings consisting entirely of JS trim whitespace. |
| `trimStrings` | `false` | Trim both ends of strings. |
| `preservePaths` | none | Array of dot strings or arrays of string, number or symbol segments. |
| `shouldRemove` | none | Synchronous `(value, context) => boolean` for additional matches. |
| `maxDepth` | unlimited | Keep the value at this depth unchanged. Root depth is zero. Invalid limits throw `RangeError`. |

**Legacy undefined behavior.** With `removeUndefined: false`, a matching null, empty string or zero becomes an own `undefined` property or array slot, as in 2.1.1. Set `omitRemovedValues: true` to omit those matches while retaining actual undefined values. New removal rules omit matches directly.

```js
deepClean([null, undefined, 0], { removeUndefined: false });
// [undefined, undefined, 0]
deepClean([null, undefined, 0], { removeUndefined: false, omitRemovedValues: true });
// [undefined, 0]
deepClean({ notes: [null], details: {} }, { removeEmptyArrays: false });
// { notes: [] }
```

## Recipes

### PATCH requests and meaningful zeros

```js
const patch = deepClean({
  product: { price: 0, stock: 0, discount: 0 },
  user: { middleName: null },
  items: [null, { quantity: 0 }],
  'a.b': { '[raw]': null },
}, {
  cleanZero: true,
  preservePaths: [
    'product.price', 'product.stock', 'user.middleName',
    ['items', 1, 'quantity'], ['a.b', '[raw]'],
  ],
});
// Only discount and the first array item disappear. The null clears middleName.
```

String paths split on dots. `items.1.quantity` uses the original index, before compaction. Brackets and stars are literal. Use segments for keys containing dots, empty keys or symbols. Use numeric segments for arrays and strings for object keys. An empty segment list protects the root. Paths match exactly and never create missing fields.

**PATCH safety.** A protected key wins when the cleaner reaches it. A predicate that removes its parent prevents the cleaner from reaching it. For required updates, restrict the predicate to the values you intend to filter, or protect the whole branch if nothing inside it should change.

```js
const update = { product: { price: 0, label: 'N/A' } };
const preservePaths = ['product.price'];

deepClean(update, { preservePaths, shouldRemove: (_, ctx) => ctx.key === 'product' });
// {} because the whole product was removed first

deepClean(update, { preservePaths, shouldRemove: value => value === 'N/A' });
// { product: { price: 0 } }
```

### React forms and reusable API policies

```js
import { createCleaner } from 'deep-cleaner-js';

const cleanForm = createCleaner({
  trimStrings: true,
  cleanEmptyString: true,
  shouldRemove: (value, { key }) => key === 'status' && value === 'N/A',
});

function handleSubmit(event) {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(event.currentTarget));
  return fetch('/api/profile', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cleanForm(values)),
  });
}
```

Attach the handler to a React form with single-valued text fields. Convert repeated fields separately to retain all values.

### Query parameters, React Native state and backend requests

```js
const query = new URLSearchParams(deepClean(
  { q: '  shoes ', page: '0', category: '' },
  { trimStrings: true, cleanEmptyString: true },
)).toString(); // q=shoes&page=0

// Prepare an offline record before writing to app storage.
const draft = deepClean({ text: '   ', synced: false, files: [] }, {
  removeWhitespaceOnlyStrings: true, removeEmptyArrays: false,
}); // { synced: false, files: [] }

// Apply to a validated request body after selecting allowed fields.
function preferences(body) {
  return deepClean({ theme: body.theme, alerts: body.alerts }, {
    shouldRemove: (value, { key }) => key === 'theme' && value === 'unknown',
    maxDepth: 8,
  });
}
```

## Order of operations

1. Only own data properties are read. Accessor properties are skipped even when their key is protected.
2. A protected value or depth boundary bypasses the remaining rules, including empty removal. Containers at the boundary are returned by reference. `maxDepth: 0` returns the input unchanged.
3. The predicate sees the original value before trimming or recursion. Its context contains `key` (undefined at root), `path` (a snapshot), `depth` and `parent` (`'root'`, `'array'` or `'object'`). Returning true removes the entire branch, including any protected descendant. Returning false continues normal cleaning. Thrown errors propagate.
4. Apply scalar rules. Whitespace-only matching precedes trimming, then empty-string matching runs.
5. Clean children in input order and prune empty nested containers. A retained string-keyed property or array element keeps its parent nonempty.

## Removal reports

```js
import { deepCleanWithReport } from 'deep-cleaner-js';

const result = deepCleanWithReport({ name: 'John', emails: [null] });
// data is { name: 'John' }
// report is { removedCount: 2, removed: [
//   { path: ['emails', 0], reason: 'null' },
//   { path: ['emails'], reason: 'empty-array' },
// ] }
```

Every matched value counts once, including legacy replacements with undefined, skipped accessors and containers removed after their children. A removed root uses `[]`. An early predicate match has no descendant entries. Trimming alone and absent array holes skipped by default generate no entries. Reports store keys and reasons only. Keys themselves can be sensitive. Symbol segments are not JSON-safe.

## TypeScript

```ts
import { createCleaner, deepClean, deepCleanTyped, type DeepCleanOptions } from 'deep-cleaner-js';

const options = { cleanEmptyString: true, preservePaths: ['id'] } as const satisfies DeepCleanOptions;
const input = { id: 0, user: { name: '' } };
const legacy = deepClean(input, options); // typed as typeof input for compatibility
const data = deepCleanTyped(input, options);
const name = data?.user?.name; // string | undefined

const clean = createCleaner(options);
const alsoSafe = clean.typed(input); // same type as data, no report
const alsoLegacy = clean(input); // typed as typeof input
```

`deepClean<T>` and configured cleaners retain the legacy `T` signature, which can overstate what survives. For plain payloads, `deepCleanTyped`, `clean.typed` and the report's `data` return `Cleaned<T> | undefined`. It makes properties optional, keeps readonly modifiers, widens strings and treats tuples as arrays of possible elements. It cannot infer arbitrary predicate results or exact surviving keys. The root also exports `DeepCleanOptions`, `CleanPath`, `CleanContext`, `CleanResult<T>`, `CleaningReport`, `Removal`, `RemovalReason` and `AnyObject`.

## Data and security

- Use plain records, null-prototype records and arrays. The cleaner builds ordinary objects and compact arrays without writing to input. It copies enumerable own string keys and all own symbols on records. As in 2.1.1, a nested symbol-only record counts as empty. Protect it or disable empty-object removal to retain it. Arrays process indices only. Holes become explicit undefined entries when `removeUndefined` is false.
- Dates, regular expressions, maps, sets, typed arrays, buffers, ArrayBuffers, class instances and functions normally pass through by reference. JSON Buffer records with own `type: 'Buffer'` and array `data` are opaque. Bigints and symbols survive. The cleaner does not make these values serializable. Exotic prototypes and proxies are outside the data contract.
- Shared inputs normally share one cleaned output. Reports traverse shared children on their first visit. Paths, predicates or a depth limit can make results location-dependent, so separate visits can have distinct outputs. Active cycles point back to the corresponding copy. Preserved branches can still point into the original graph.
- Own `__proto__`, `constructor` and `prototype` keys are retained safely. Avoid merging untrusted keys into other objects with unsafe assignment. Validate schemas and limit payload size separately. Getters on traversed input are skipped. Options and callbacks must be trusted, and proxy traps can execute or throw.
- The traversal uses an explicit stack. Bound width and depth for untrusted input. Preserving holes can expand sparse arrays, repeated paths can expand shared graphs, and full report or predicate paths can be expensive at great depth. Depth limits leave deeper data untouched.

## Migrating from 2.1.1

Keep existing imports, function calls and boolean options for ordinary plain data. The previous README listed incorrect defaults. Null and undefined removal already defaulted to true. Use `omitRemovedValues` only if you want to change the [legacy undefined behavior](#api).

Review inputs that depend on getters, inherited array elements, class flattening, or a discarded cycle. Materialize needed computed fields into plain data first. Own prototype-related names are now preserved as data. A cycle that previously disappeared may now prevent JSON serialization. Native ESM default imports are callable and still expose `.deepClean` and `.default`. Use the package root or the existing dist entry points. Package internals such as source and tests are excluded.

The package ships ES2019 CommonJS and ESM with declarations. Own-property checks and graph tracking cost time, especially on small records. Profile representative payloads if throughput matters. See the [upgrade notes](./CHANGELOG.md) for a summary.

## Tested environments

The packed package was tested with Node.js 16, 18, 20, 22 and 24, TypeScript, React server rendering, and Next.js server rendering and client hydration. Expo Metro produced an Android JavaScript bundle that ran in the Hermes CLI. Native devices, Expo Go and Bun were not tested.

On the measured 50,000-slot sparse array with 500 entries, Hermes throughput reached about 23 times that of 2.1.1. Small records and some Node.js workloads were slower. See the [benchmark results and methodology](https://github.com/MohammadRostami71/deep-cleaner-js/blob/v2.2.0/RELEASE_REPORT.md#three-way-benchmark).

## Contributing

Run `npm ci` and `npm run check` from the repository. This runs linting, formatting checks, TypeScript, Jest with coverage, the production build and packed-consumer checks. Add a regression test with a behavior change. See the [changelog and upgrade guide](./CHANGELOG.md) before changing defaults.

## License

[ISC License](./LICENSE) · Copyright (c) 2024-2026 Mohammad Rostami
