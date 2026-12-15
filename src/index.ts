import type { Cleaned, CleanPath, CleanResult, DeepCleanOptions, Removal, RemovalReason } from './types';
export type * from './types';

interface Frame {
    input: object;
    output: Record<PropertyKey, unknown> | unknown[];
    key: PropertyKey | undefined;
    keys?: PropertyKey[];
    index: number;
    length: number;
}

const descriptor = Object.getOwnPropertyDescriptor;
const own = Object.prototype.hasOwnProperty;
// Annex B is optional. Fall back to descriptors on engines without this intrinsic.
const lookupGetter = (Object.prototype as { __lookupGetter__?: (key: number) => unknown }).__lookupGetter__;

function isRecord(value: object): boolean {
    const proto = Object.getPrototypeOf(value);
    // Include null prototypes and records from another realm. Never read a user-defined tag.
    if (
        proto &&
        proto !== Object.prototype &&
        descriptor(proto, 'constructor') &&
        Object.getPrototypeOf(proto) !== null
    )
        return false;
    return descriptor(value, 'type')?.value !== 'Buffer' || !Array.isArray(descriptor(value, 'data')?.value);
}

function matches(paths: readonly CleanPath[], path: CleanPath) {
    next: for (const parts of paths) {
        if (parts.length !== path.length) continue;
        for (let i = 0; i < path.length; i++) {
            const key = path[i];
            if (parts[i] !== key && !(typeof key === 'number' && String(key) === parts[i])) continue next;
        }
        return true;
    }
    return false;
}

function clean(
    input: unknown,
    options: DeepCleanOptions,
    seen: WeakMap<object, unknown>,
    removed?: Removal[],
) {
    const {
        removeNull = true,
        removeUndefined = true,
        cleanZero,
        cleanEmptyString,
        removeEmptyArrays = true,
        removeEmptyObjects = true,
        shouldRemove,
        maxDepth,
        preservePaths,
        trimStrings,
        removeWhitespaceOnlyStrings,
        removeInfinity,
        removeNaN,
        omitRemovedValues,
    } = options;
    if (maxDepth !== undefined && (!Number.isSafeInteger(maxDepth) || maxDepth < 0)) {
        throw new RangeError('maxDepth must be a non-negative safe integer');
    }
    const paths = preservePaths?.map((path) => (typeof path === 'string' ? path.split('.') : path));
    const contextual = !!(paths?.length || shouldRemove || maxDepth !== undefined);
    const path: PropertyKey[] | undefined = paths?.length || shouldRemove || removed ? [] : undefined;
    const simple =
        !path &&
        maxDepth === undefined &&
        removeNull &&
        removeUndefined &&
        !cleanZero &&
        !cleanEmptyString &&
        !trimStrings &&
        !removeWhitespaceOnlyStrings &&
        !removeNaN &&
        !removeInfinity;
    const stack: Frame[] = [];
    let result: unknown;

    function finish(key: PropertyKey | undefined, value: unknown, reason?: RemovalReason) {
        const parent = stack[stack.length - 1];
        if (reason) {
            if (removed && path) removed.push({ path: path.slice(), reason });
            // 2.1.1 converted these three matches to undefined before filtering a child.
            if (
                !parent ||
                removeUndefined ||
                omitRemovedValues ||
                (reason !== 'null' && reason !== 'empty-string' && reason !== 'zero')
            ) {
                path?.pop();
                return;
            }
            value = undefined;
        }
        if (!parent || key === undefined) {
            result = value;
        } else if (Array.isArray(parent.output)) {
            parent.output.push(value);
        } else {
            const out = parent.output;
            if (key in out) {
                Object.defineProperty(out, key, {
                    value,
                    writable: true,
                    enumerable: true,
                    configurable: true,
                });
            } else {
                out[key] = value;
            }
        }
        path?.pop();
    }

    function visit(value: unknown, key?: PropertyKey) {
        const depth = stack.length;
        if (key !== undefined) path?.push(key);
        if (depth === maxDepth || (path && paths && matches(paths, path))) {
            return finish(key, value);
        }
        if (
            shouldRemove &&
            path &&
            shouldRemove(value, {
                key,
                path: path.slice(),
                depth,
                parent: !depth ? 'root' : Array.isArray(stack[depth - 1].output) ? 'array' : 'object',
            })
        )
            return finish(key, value, 'custom');

        if (value === null && removeNull) return finish(key, value, 'null');
        if (value === undefined && removeUndefined) return finish(key, value, 'undefined');
        if (typeof value === 'string') {
            if (removeWhitespaceOnlyStrings && value.length && !value.trim())
                return finish(key, value, 'whitespace');
            if (trimStrings) value = value.trim();
            if (cleanEmptyString && value === '') return finish(key, value, 'empty-string');
        }
        if (typeof value === 'number') {
            if (cleanZero && value === 0) return finish(key, value, 'zero');
            if (removeNaN && Number.isNaN(value)) return finish(key, value, 'nan');
            if (removeInfinity && Math.abs(value) === Infinity) return finish(key, value, 'infinity');
        }
        if (!value || typeof value !== 'object') return finish(key, value);
        const array = Array.isArray(value);
        const length = array ? (value as unknown[]).length : 0;
        if (!array && !isRecord(value)) return finish(key, value);
        if (seen.has(value)) {
            const copy = seen.get(value);
            // A back edge can point at an unfinished, currently empty container.
            const reason = emptyReason(copy);
            return finish(
                key,
                copy,
                reason && !stack.some((frame) => frame.input === value) ? reason : undefined,
            );
        }
        const output = array ? [] : {};
        seen.set(value, output);
        let keys: PropertyKey[] | undefined;
        if (!array) {
            keys = Object.keys(value);
            for (const symbol of Object.getOwnPropertySymbols(value)) keys.push(symbol);
        } else if (
            removeUndefined &&
            (length > 65536 ||
                (length >= 1024 && !own.call(value, length - 1) && !own.call(value, length - 2)))
        ) {
            // Two trailing holes hint at a preallocated sparse array. Either strategy
            // keeps the same indices. Always bound scanning for very large lengths.
            // Array indices precede the built-in length key, even for non-enumerable slots.
            // Enumerating them bounds work on huge sparse arrays without reading extra properties.
            const names = Object.getOwnPropertyNames(value);
            names.length = names.indexOf('length');
            keys = names.map(Number);
        }
        stack.push({ input: value, output, key, keys, index: 0, length: keys?.length ?? length });
    }

    function emptyReason(value: unknown): RemovalReason | undefined {
        if (Array.isArray(value)) {
            if (removeEmptyArrays && !value.length) return 'empty-array';
        } else if (removeEmptyObjects && value && typeof value === 'object' && !Object.keys(value).length) {
            return 'empty-object';
        }
    }

    visit(input);
    while (stack.length) {
        const frame = stack[stack.length - 1];
        if (frame.index === frame.length) {
            stack.pop();
            // Location-dependent policies must re-evaluate a shared object at its next path.
            if (contextual) seen.delete(frame.input);
            finish(frame.key, frame.output, stack.length ? emptyReason(frame.output) : undefined);
            continue;
        }
        // Consume contiguous scalar slots in this frame. Stop to visit each child container.
        if (simple && !frame.keys && lookupGetter) {
            const source = frame.input as unknown[];
            const output = frame.output as unknown[];
            while (frame.index < frame.length) {
                const index = frame.index++;
                // Check ownership before getter lookup. Setter-only slots read as
                // undefined, which this policy drops. Never call an input's methods.
                if (!own.call(source, index) || lookupGetter.call(source, index) !== undefined) continue;
                const child = source[index];
                if (child === null || child === undefined) continue;
                if (typeof child === 'object') {
                    visit(child, index);
                    break;
                }
                output.push(child);
            }
            continue;
        }
        const index = frame.index++;
        const key = frame.keys ? frame.keys[index] : index;
        if (simple) {
            const child = descriptor(frame.input, key)?.value;
            if (child === null || child === undefined) continue;
            if (typeof child === 'object') visit(child, key);
            else finish(key, child);
            continue;
        }
        const property = descriptor(frame.input, key);
        if (!property) {
            if (!removeUndefined) visit(undefined, key);
        } else if ('value' in property) {
            visit(property.value, key);
        } else {
            path?.push(key);
            finish(key, undefined, 'accessor');
        }
    }
    return result;
}

export function deepClean<T>(value: T, options: DeepCleanOptions = {}, seen = new WeakMap()): T {
    return clean(value, options, seen) as T;
}

// The same runtime function with a conservative signature for plain payloads.
export const deepCleanTyped = deepClean as <T>(
    value: T,
    options?: DeepCleanOptions,
) => Cleaned<T> | undefined;

export function deepCleanWithReport<T>(value: T, options: DeepCleanOptions = {}): CleanResult<T> {
    const removed: Removal[] = [];
    const data = clean(value, options, new WeakMap(), removed) as CleanResult<T>['data'];
    return { data, report: { removedCount: removed.length, removed } };
}

export function createCleaner(options: DeepCleanOptions = {}) {
    const policy = {
        ...options,
        preservePaths: options.preservePaths?.map((path) =>
            typeof path === 'string' ? path.split('.') : [...path],
        ),
    };
    const run = <T>(value: T): T => deepClean(value, policy);
    return Object.assign(run, { typed: run as <T>(value: T) => Cleaned<T> | undefined });
}

// Native ESM used to receive the CommonJS namespace as its default import.
export default Object.assign(deepClean, { deepClean, default: deepClean });
