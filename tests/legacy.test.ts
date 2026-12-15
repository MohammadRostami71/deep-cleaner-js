import clean, { deepClean } from '../src';
import type { DeepCleanOptions } from '../src/types';

test('named and default aliases, optional external cache and root values', () => {
    expect(clean).toBe(deepClean);
    const input = { n: 1 };
    const seen = new WeakMap();
    expect(clean(input, {}, seen)).toBe(clean(input, {}, seen));
    expect(clean(null)).toBeUndefined();
    expect(clean(undefined, { removeUndefined: false })).toBeUndefined();
    expect(clean('', { cleanEmptyString: true })).toBeUndefined();
    expect(clean(-0, { cleanZero: true })).toBeUndefined();
    expect(clean([{}, [], null])).toStrictEqual([]);
    expect(clean({ n: null })).toStrictEqual({});
});

for (let mask = 0; mask < 16; mask++) {
    const options: DeepCleanOptions = {
        removeNull: !!(mask & 1),
        removeUndefined: !!(mask & 2),
        cleanEmptyString: !!(mask & 4),
        cleanZero: !!(mask & 8),
    };
    test(`2.1.1 property presence and compaction ${JSON.stringify(options)}`, () => {
        const values = [null, undefined, '', 0, -0, false, true, ' ', NaN, Infinity];
        const expected = values.map((value) => {
            if (options.removeNull && value === null) return undefined;
            if (options.cleanEmptyString && value === '') return undefined;
            if (options.cleanZero && value === 0) return undefined;
            return value;
        });
        const keep = (value: unknown) => !options.removeUndefined || value !== undefined;
        expect(clean(values, options)).toStrictEqual(expected.filter(keep));
        expect(clean({ ...values }, options)).toStrictEqual(
            Object.fromEntries(Object.entries(expected).filter(([, value]) => keep(value))),
        );
    });
}

test('sparse arrays, shared objects, null prototypes, symbols and cycles', () => {
    const sparse = Array(3);
    sparse[1] = 'ok';
    expect(clean(sparse)).toStrictEqual(['ok']);
    expect(clean(sparse, { removeUndefined: false })).toStrictEqual([undefined, 'ok', undefined]);
    const key = Symbol();
    const shared = Object.assign(Object.create(null), { a: 1, [key]: 5, n: null });
    shared.self = shared;
    const out = clean([shared, shared]);
    expect(out[0]).toBe(out[1]);
    expect(out[0].self).toBe(out[0]);
    expect(out[0][key]).toBe(5);
    expect(Object.getPrototypeOf(out[0])).toBe(Object.prototype);
    expect(shared.n).toBeNull();
});

test('README quick start and nested payload', () => {
    const options = { removeNull: true, removeUndefined: true, cleanEmptyString: true, cleanZero: false };
    expect(
        clean(
            {
                name: 'John',
                email: '',
                meta: { score: 0, address: null, active: true },
                tags: [null, 'dev', undefined],
            },
            options,
        ),
    ).toStrictEqual({
        name: 'John',
        meta: { score: 0, active: true },
        tags: ['dev'],
    });
    expect(
        clean(
            { user: { name: '', address: { city: null, zip: undefined }, scores: [10, null, 0] } },
            options,
        ),
    ).toStrictEqual({ user: { scores: [10, 0] } });
});
