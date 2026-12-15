import clean, { deepClean } from 'deep-cleaner-js';
import type { DeepCleanOptions, AnyObject } from 'deep-cleaner-js/dist/types';

const options: DeepCleanOptions = {
    removeNull: true,
    removeUndefined: true,
    cleanEmptyString: true,
    cleanZero: false,
};
function roundTrip<T>(value: T): T {
    return deepClean(value, options, new WeakMap());
}
const payload = { id: 0, user: '', list: [null, 1] } as const;
const _unchanged: typeof payload = clean(roundTrip(payload));
const _record: AnyObject = deepClean({ a: null });
