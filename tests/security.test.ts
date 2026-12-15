import { deepClean, deepCleanWithReport } from '../src';

test('JSON keys remain own data and cannot change the output prototype', () => {
    const input = JSON.parse(
        '{"__proto__":{"polluted":true,"x":null},"constructor":{"prototype":{"z":1}},"prototype":2,"hasOwnProperty":false}',
    );
    const output = deepClean(input);
    expect(Object.getPrototypeOf(output)).toBe(Object.prototype);
    expect(Object.getOwnPropertyDescriptor(output, '__proto__')?.value).toStrictEqual({ polluted: true });
    expect(output.polluted).toBeUndefined();
    expect(Reflect.has({}, 'polluted')).toBe(false);
    expect(output.constructor.prototype).toStrictEqual({ z: 1 });
    expect(output.prototype).toBe(2);
    expect(output.hasOwnProperty).toBe(false);
    expect(Object.getOwnPropertyDescriptor(input, '__proto__')?.value.x).toBeNull();
});

test('ordinary and null-prototype records ignore inherited data and setters', () => {
    const inherited = {
        get secret() {
            throw Error('read');
        },
        inherited: true,
    };
    for (const input of [Object.create(inherited), Object.create(null), {}]) {
        Object.defineProperty(input, '__proto__', { value: 4, enumerable: true });
        Object.defineProperty(input, 'ignored', { value: 1 });
        input.prototype = { key: 1 };
        const output = deepClean(input);
        expect(output).toStrictEqual({ ['__proto__']: 4, prototype: { key: 1 } });
    }
});

test('no property reads for accessors, including tag, Buffer markers and array indices', () => {
    const fail = () => {
        throw new Error('accessor executed');
    };
    const input = {
        get type() {
            return fail();
        },
        set a(_value: number) {
            fail();
        },
        get [Symbol.toStringTag]() {
            return fail();
        },
    };
    const array = Array(3);
    array[2] = 3;
    Object.defineProperty(array, '0', { get: fail });
    Object.setPrototypeOf(array, {
        get 1() {
            return fail();
        },
    });
    const result = deepCleanWithReport(
        [
            input,
            array,
            {
                type: 'Buffer',
                get data() {
                    return fail();
                },
            },
        ],
        { preservePaths: ['0.type'] },
    );
    expect(result.data).toStrictEqual([[3], { type: 'Buffer' }]);
    expect(
        result.report.removed.filter((item) => item.reason === 'accessor').map((item) => item.path),
    ).toStrictEqual([
        [0, 'type'],
        [0, 'a'],
        [0, Symbol.toStringTag],
        [1, 0],
        [2, 'data'],
    ]);
});

test('specialized values retain identity without reading their content', () => {
    class Example {
        field = null;
        get danger() {
            throw Error('read');
        }
    }
    const values = [
        new Example(),
        new Date(),
        new Map(),
        new Set(),
        /x/,
        new Uint8Array(2),
        new ArrayBuffer(4),
        new DataView(new ArrayBuffer(2)),
        BigInt(0),
        Symbol(),
        () => 1,
        { type: 'Buffer', data: [null] },
    ];
    const output = deepClean(values, { cleanZero: true });
    for (const [i, value] of values.entries()) expect(output[i]).toBe(value);
});

test('cycles survive even if the reference is the first or only property', () => {
    const root: { self?: unknown; list: unknown[] } = { list: [] };
    root.list.push(root.list, root);
    root.self = root;
    const out = deepClean(root);
    expect(out.list[0]).toBe(out.list);
    expect(out.list[1]).toBe(out);
    expect(out.self).toBe(out);
    const cycle: { self?: unknown } = {};
    cycle.self = cycle;
    const copy = deepClean(cycle, { shouldRemove: () => false });
    expect(copy.self).toBe(copy);
    const empty = { a: null };
    const arr: unknown[] = [];
    expect(deepClean([empty, empty, arr, arr])).toStrictEqual([]);
});

test('traversal does not depend on the JS call stack', () => {
    let value: unknown = 1;
    for (let i = 0; i < 30000; i++) value = [value];
    let output = deepClean(value);
    for (let i = 0; i < 30000; i++) output = (output as unknown[])[0];
    expect(output).toBe(1);
});

test('sparse arrays skip inherited indices and unrelated properties even at maximum length', () => {
    const sparse = Array(0xffffffff);
    sparse[42] = 'keep';
    Object.defineProperty(sparse, 40, { value: 'hidden' });
    sparse[4294967294] = 3;
    Object.assign(sparse, { '01': true, extra: 1 });
    expect(deepClean(sparse)).toStrictEqual(['hidden', 'keep', 3]);
    expect(deepCleanWithReport(sparse, { shouldRemove: (v) => v === 3 }).report.removed).toEqual([
        { path: [4294967294], reason: 'custom' },
    ]);
});

test('getter-only inputs are omitted without a report, including Buffer lookalikes', () => {
    const read = jest.fn();
    const record = Object.defineProperty({ type: 'Buffer' }, 'data', { get: read, enumerable: true });
    expect(deepClean(record)).toStrictEqual({ type: 'Buffer' });
    expect(deepClean({ type: 'Buffer' })).toStrictEqual({ type: 'Buffer' });
    expect(read).not.toHaveBeenCalled();
});

test('ordinary array cleaning checks ownership before getters, including non-enumerable slots', () => {
    const fail = jest.fn(() => {
        throw Error('unexpected access');
    });
    const data = Object.create(null);
    const input = [0, 1, 2, 3, 4, 5, 6, 7];
    input.length = 10;
    Object.setPrototypeOf(input, Object.defineProperty(data, '8', { get: fail }));
    data[9] = 'inherited';
    Object.defineProperties(input, {
        0: { get: fail },
        3: { get: fail, enumerable: false },
        4: { set: fail },
        5: { get: undefined, set: undefined },
        7: { value: 'own', enumerable: false },
        hasOwnProperty: { get: fail },
        __lookupGetter__: { get: fail },
    });
    expect(deepClean(input)).toStrictEqual([1, 2, 6, 'own']);
    expect(deepClean(input, { removeUndefined: false })).toStrictEqual([
        1,
        2,
        6,
        'own',
        undefined,
        undefined,
    ]);
    expect(fail).not.toHaveBeenCalled();
});

test('default scalar shortcuts agree with report traversal on mixed frozen arrays', () => {
    const value = Object.freeze([
        Object.freeze({ a: null, b: 1 }),
        null,
        undefined,
        '',
        0,
        false,
        NaN,
        Infinity,
        -0,
        BigInt(1),
        Symbol(),
        () => 1,
    ]);
    expect(deepClean(value)).toStrictEqual(deepCleanWithReport(value).data);
    expect(deepClean([0, '  ', ''], { cleanZero: true, trimStrings: true })).toStrictEqual(['', '']);
});

test('a key removed during traversal cannot expose an inherited value', () => {
    const inherited = {
        get later() {
            throw new Error('inherited getter');
        },
    };
    const input = Object.create(inherited);
    input.first = new Proxy(
        { keep: 1 },
        {
            ownKeys(target) {
                Reflect.deleteProperty(input, 'later');
                return Reflect.ownKeys(target);
            },
        },
    );
    Object.defineProperty(input, 'later', { value: 1, configurable: true, enumerable: true });
    expect(deepClean(input)).toStrictEqual({ first: { keep: 1 } });
});

test('indexed traversal stops for nested containers and resumes at the next original index', () => {
    const shared = { skip: null, ok: true };
    const values: unknown[] = [1, null, shared, 2, [0, false, null], shared, 3];
    Object.defineProperty(values, 7, {
        get() {
            throw Error('getter after a nested value');
        },
    });
    const result = deepClean(values);
    expect(result).toStrictEqual([1, { ok: true }, 2, [0, false], { ok: true }, 3]);
    expect(result[1]).toBe(result[4]);
    expect(deepCleanWithReport(Array(4)).report.removed).toStrictEqual([]);
});

test('long sparse and dense inputs keep numeric order and never read inherited tail slots', () => {
    const data = Array(50000);
    data[10] = 'ten';
    data[2] = 'two';
    Object.defineProperty(data, 20, {
        get() {
            throw Error('own accessor');
        },
    });
    Object.setPrototypeOf(data, {
        get 49999() {
            throw Error('inherited tail');
        },
    });
    expect(deepClean(data)).toStrictEqual(['two', 'ten']);
    expect(deepCleanWithReport(data).report.removed).toStrictEqual([{ path: [20], reason: 'accessor' }]);
    data[49998] = 'tail';
    expect(deepClean(data)).toStrictEqual(['two', 'ten', 'tail']);
    expect(deepClean(Array(1024).fill(false))).toStrictEqual(Array(1024).fill(false));
});
