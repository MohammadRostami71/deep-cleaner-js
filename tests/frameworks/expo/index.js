import clean, { deepCleanTyped, deepCleanWithReport, createCleaner } from 'deep-cleaner-js';
const fail = () => {
    throw Error('unsafe getter');
};
const x = [1, 2, 3, 4, null, false, 0];
Object.defineProperty(x, '0', { get: fail });
Object.defineProperty(x, '1', { get: fail, enumerable: false });
delete x[2];
Object.setPrototypeOf(x, {
    get 2() {
        return fail();
    },
});
const row = { n: null, id: 1 };
row.self = row;
const y = clean([row, row]);
if (y[0] !== y[1] || y[0].self !== y[0]) throw Error('cycle');
if (JSON.stringify(deepCleanTyped(x)) !== '[4,false,0]') throw Error('unexpected array');
if (deepCleanWithReport(x).report.removedCount !== 3) throw Error('bad report');
const policy = createCleaner({ cleanZero: true, preservePaths: ['price'] });
if (JSON.stringify(policy.typed({ a: 0, price: 0 })) !== '{"price":0}') throw Error('policy');
print('Expo + Hermes checks passed');
