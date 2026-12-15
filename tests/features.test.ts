import { createCleaner, deepCleanTyped, deepClean, deepCleanWithReport, type CleanContext } from '../src';

test('paths use original indices, protect whole subtrees and support literal segments', () => {
    const symbol = Symbol('id');
    const keep = Object.freeze({ n: null });
    const data = Object.freeze({
        rows: Object.freeze([null, { price: 0, stock: 0, spare: 0 }]),
        'a.b': { '[0]': '' },
        a: { b: null },
        [symbol]: undefined,
        '': null,
        keep,
        empty: [],
    });
    const result = deepCleanWithReport(data, {
        preservePaths: ['rows.1.price', ['rows', 1, 'stock'], ['a.b', '[0]'], [symbol], '', 'keep', 'empty'],
        cleanZero: true,
        cleanEmptyString: true,
    });
    expect(result.data).toStrictEqual({
        rows: [{ price: 0, stock: 0 }],
        'a.b': { '[0]': '' },
        [symbol]: undefined,
        '': null,
        keep,
        empty: [],
    });
    expect(result.data?.keep).toBe(keep);
    expect(result.report.removed.map((item) => item.path)).toEqual([
        ['rows', 0],
        ['rows', 1, 'spare'],
        ['a', 'b'],
        ['a'],
    ]);
    expect(data.rows).toHaveLength(2);
    expect(deepClean(data, { preservePaths: [[]] })).toBe(data);
});

test('predicate sees original values and stable contexts, except protected and pruned branches', () => {
    const contexts: CleanContext[] = [];
    const result = deepCleanWithReport(
        { items: ['  N/A ', null, ' ok '], secret: { a: 1 }, prune: { x: null } },
        {
            trimStrings: true,
            preservePaths: ['items.1', 'secret', 'prune.x'],
            shouldRemove(value, context) {
                contexts.push(context);
                return value === '  N/A ' || context.key === 'prune';
            },
        },
    );
    expect(contexts).toEqual([
        { key: undefined, path: [], depth: 0, parent: 'root' },
        { key: 'items', path: ['items'], depth: 1, parent: 'object' },
        { key: 0, path: ['items', 0], depth: 2, parent: 'array' },
        { key: 2, path: ['items', 2], depth: 2, parent: 'array' },
        { key: 'prune', path: ['prune'], depth: 1, parent: 'object' },
    ]);
    expect(result).toStrictEqual({
        data: { items: [null, 'ok'], secret: { a: 1 } },
        report: {
            removedCount: 2,
            removed: [
                { path: ['items', 0], reason: 'custom' },
                { path: ['prune'], reason: 'custom' },
            ],
        },
    });
    const error = new Error('test');
    expect(() =>
        deepClean(1, {
            shouldRemove: () => {
                throw error;
            },
        }),
    ).toThrow(error);
});

test('root removal is explicit and has an empty path', () => {
    expect(deepCleanWithReport(null)).toStrictEqual({
        data: undefined,
        report: { removedCount: 1, removed: [{ path: [], reason: 'null' }] },
    });
    expect(deepCleanWithReport({}, { shouldRemove: () => true }).data).toBeUndefined();
    expect(deepCleanWithReport(undefined, { removeUndefined: false }).report.removedCount).toBe(0);
});

test('reports include children before containers and never copy removed values', () => {
    const input = {
        a: [{ b: null }],
        list: [undefined, '', -0, NaN, -Infinity, Infinity, '  ', false, 1, ' hi '],
    };
    const result = deepCleanWithReport(input, {
        cleanEmptyString: true,
        cleanZero: true,
        removeNaN: true,
        removeInfinity: true,
        removeWhitespaceOnlyStrings: true,
        trimStrings: true,
    });
    expect(result).toStrictEqual({
        data: { list: [false, 1, 'hi'] },
        report: {
            removedCount: 10,
            removed: [
                { path: ['a', 0, 'b'], reason: 'null' },
                { path: ['a', 0], reason: 'empty-object' },
                { path: ['a'], reason: 'empty-array' },
                ...['undefined', 'empty-string', 'zero', 'nan', 'infinity', 'infinity', 'whitespace'].map(
                    (reason, index) => ({ path: ['list', index], reason }),
                ),
            ],
        },
    });
    expect(deepClean(['  ', '', ' a '], { removeWhitespaceOnlyStrings: true })).toStrictEqual(['', ' a ']);
    expect(deepClean(['  ', ' hi '], { trimStrings: true, cleanEmptyString: true })).toStrictEqual(['hi']);
    expect(deepClean(['  '], { trimStrings: true })).toStrictEqual(['']);
    expect(deepClean([NaN, Infinity, -Infinity, 4], { removeInfinity: true })).toStrictEqual([NaN, 4]);
});

test('empty arrays and objects can be retained independently, before and after pruning', () => {
    const input = [[], {}, [null], { n: null }];
    expect(deepClean(input, { removeEmptyArrays: false })).toStrictEqual([[], []]);
    expect(deepClean(input, { removeEmptyObjects: false })).toStrictEqual([{}, {}]);
    expect(deepClean(input, { removeEmptyArrays: false, removeEmptyObjects: false })).toStrictEqual([
        [],
        {},
        [],
        {},
    ]);
    expect(deepClean({ a: { b: [] } }, { preservePaths: ['a.b'] })).toStrictEqual({ a: { b: [] } });
    const sym = Symbol();
    expect(deepClean({ a: { [sym]: 1 } })).toStrictEqual({});
    expect(deepClean({ a: { [sym]: 1 } }, { removeEmptyObjects: false }).a[sym]).toBe(1);
});

test('independent omission distinguishes an actual undefined from a legacy match', () => {
    const options = { removeUndefined: false, cleanZero: true, cleanEmptyString: true };
    const input = { a: null, b: '', c: 0, d: undefined, arr: [undefined, 0, null, '', false] };
    const legacy = deepCleanWithReport(input, options);
    expect(legacy.report.removedCount).toBe(6);
    expect(legacy.data?.arr).toStrictEqual([undefined, undefined, undefined, undefined, false]);
    expect(deepClean(input, { ...options, omitRemovedValues: true })).toStrictEqual({
        d: undefined,
        arr: [undefined, false],
    });
    expect(
        deepClean([NaN, 'x', undefined], { ...options, removeNaN: true, shouldRemove: (v) => v === 'x' }),
    ).toStrictEqual([undefined]);
});

test('configuration is snapshotted without changing frozen inputs or sharing output', () => {
    const parts = ['a', 'b'];
    const options = { preservePaths: [parts], cleanZero: true };
    const cleaner = createCleaner(options);
    options.cleanZero = false;
    parts[1] = 'other';
    const input = Object.freeze({ a: Object.freeze({ b: null }), list: Object.freeze([0, 2]) });
    const out = cleaner(input);
    expect(out).toStrictEqual({ a: { b: null }, list: [2] });
    expect(out.list).not.toBe(cleaner(input).list);
    expect(input.list).toStrictEqual([0, 2]);
    expect(createCleaner()({ a: null })).toStrictEqual({});
    expect(createCleaner(Object.freeze({ preservePaths: Object.freeze(['a']) }))({ a: null })).toStrictEqual({
        a: null,
    });
});

test('shared values use the policy for each path, including depth boundaries', () => {
    const shared = { n: null, ok: true };
    const input = { a: shared, b: shared, inner: { c: shared } };
    expect(deepClean(input, { preservePaths: ['a.n'] })).toStrictEqual({
        a: shared,
        b: { ok: true },
        inner: { c: { ok: true } },
    });
    const limited = deepClean(input, { maxDepth: 2 });
    expect(limited.inner.c).toBe(shared);
    expect(limited.a).toStrictEqual(shared);
    expect(limited.a).not.toBe(shared);
    expect(deepClean(input, { maxDepth: 0 })).toBe(input);
    expect(deepClean({ n: null }, { maxDepth: 1 })).toStrictEqual({ n: null });
    expect(deepCleanWithReport(input).report.removed).toEqual([{ path: ['a', 'n'], reason: 'null' }]);
});

test.each([-1, 0.1, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])(
    'invalid depth %s fails before traversal',
    (maxDepth) => {
        expect(() => deepClean({}, { maxDepth })).toThrow(RangeError);
    },
);

test('PATCH fields are protected only after their ancestors survive', () => {
    const input = { items: [{ price: 0, memo: null }] };
    const preservePaths = [['items', 0, 'price']] as const;
    expect(
        deepCleanWithReport(input, { preservePaths, shouldRemove: (_, ctx) => ctx.key === 0 }),
    ).toStrictEqual({
        data: {},
        report: {
            removedCount: 2,
            removed: [
                { path: ['items', 0], reason: 'custom' },
                { path: ['items'], reason: 'empty-array' },
            ],
        },
    });
    expect(deepClean(input, { preservePaths, shouldRemove: (value) => value === 0 })).toStrictEqual({
        items: [{ price: 0 }],
    });
    expect(
        deepClean(input, { preservePaths: ['items'], shouldRemove: (_, ctx) => ctx.key === 'items' }),
    ).toStrictEqual(input);
    expect(
        deepClean(input, { preservePaths, shouldRemove: (_, ctx) => ctx.parent === 'root' }),
    ).toBeUndefined();
});

test('typed cleaners share their ordinary runtime implementation and rules', () => {
    expect(deepCleanTyped).toBe(deepClean);
    const policy = { cleanZero: true, preservePaths: ['items.0.price'] };
    const run = createCleaner(policy);
    expect(run.typed).toBe(run);
    const payload = { items: [{ price: 0, stock: 0 }] };
    expect(run.typed(payload)).toStrictEqual({ items: [{ price: 0 }] });
    expect(run.typed(payload)).toStrictEqual(deepCleanTyped(payload, policy));
    expect(deepCleanTyped(null)).toBeUndefined();
});
