import clean, { deepClean, createCleaner, deepCleanTyped, deepCleanWithReport } from 'deep-cleaner-js';
import type {
    CleanContext,
    Cleaned,
    CleaningReport,
    CleanPath,
    CleanResult,
    DeepCleanOptions,
    Removal,
    RemovalReason,
} from 'deep-cleaner-js';

type Payload = {
    readonly id: number;
    phone?: string | null;
    nested: { count: number };
    rows: readonly [0, 'x'];
};
declare const payload: Payload;
const options = {
    preservePaths: [['rows', 0], 'id'],
    maxDepth: 3,
    shouldRemove(value, context) {
        const path: CleanPath = context.path;
        const key: PropertyKey | undefined = context.key;
        const parent: CleanContext['parent'] = context.parent;
        // @ts-expect-error callbacks receive unknown data
        value.trim();
        // @ts-expect-error paths are immutable to consumers
        path.push('oops');
        return key === 'x' && parent === 'object';
    },
} as const satisfies DeepCleanOptions;
const _reusable: Payload = createCleaner(options)(payload);
const _original: Payload = clean(payload);
const _named: Payload = deepClean(payload, options);
const result: CleanResult<Payload> = deepCleanWithReport(payload, options);
const report: CleaningReport = result.report;
const entry: Removal = report.removed[0];
const _reason: RemovalReason = entry.reason;
const _phone: string | null | undefined = result.data?.phone;
const _count: number | undefined = result.data?.nested?.count;
const _item: string | 0 | undefined = result.data?.rows?.[0];
// @ts-expect-error removal can invalidate required fields
const _required: number = result.data.nested.count;
// @ts-expect-error readonly properties stay readonly
if (result.data) result.data.id = 1;
// @ts-expect-error tuple indices are unstable after compaction
const _first: 0 = result.data?.rows?.[0];
// @ts-expect-error invalid option
deepClean(payload, { removeNaN: 'yes' });
// @ts-expect-error invalid path segment
createCleaner({ preservePaths: [[false]] });
// @ts-expect-error predicates must return booleans
deepClean(payload, { shouldRemove: () => 'no' });
declare const union: Cleaned<{ a: Date } | { b: { v: boolean } }>;
if ('a' in union) union.a?.getTime();
if ('b' in union) {
    const _maybe: boolean | undefined = union.b?.v;
}
const _trimmed: string | undefined = deepCleanWithReport(' a ' as const, { trimStrings: true }).data;

const checked = deepCleanTyped(payload, options);
const _field: number | undefined = checked?.nested?.count;
const runner = createCleaner(options);
const _legacyRun: Payload = runner(payload);
const _checkedRun: Cleaned<Payload> | undefined = runner.typed(payload);
// @ts-expect-error a cleaned payload may have lost required fields
const _requiredInput: Payload = checked;
// @ts-expect-error a configured typed call also allows omissions
const _requiredRun: Payload = runner.typed(payload);
// @ts-expect-error typed cleaning does not return a report
checked?.report;
const _nullable: null | undefined = deepCleanTyped(null);
