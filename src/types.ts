// biome-ignore lint/suspicious/noExplicitAny: preserve the published AnyObject index signature.
export type AnyObject = Record<string | number | symbol, any>;
export type CleanPath = readonly PropertyKey[];

export interface CleanContext {
    readonly key: PropertyKey | undefined;
    readonly path: CleanPath;
    readonly depth: number;
    readonly parent: 'object' | 'array' | 'root';
}

export interface DeepCleanOptions {
    removeNull?: boolean;
    removeUndefined?: boolean;
    cleanEmptyString?: boolean;
    cleanZero?: boolean;
    /** Omit legacy matches even when removeUndefined is false. */
    omitRemovedValues?: boolean;
    removeEmptyObjects?: boolean;
    removeEmptyArrays?: boolean;
    removeNaN?: boolean;
    removeInfinity?: boolean;
    removeWhitespaceOnlyStrings?: boolean;
    trimStrings?: boolean;
    preservePaths?: readonly (string | CleanPath)[];
    shouldRemove?: (value: unknown, context: CleanContext) => boolean;
    maxDepth?: number;
}

export type RemovalReason =
    | 'null'
    | 'undefined'
    | 'empty-string'
    | 'zero'
    | 'empty-object'
    | 'empty-array'
    | 'nan'
    | 'infinity'
    | 'whitespace'
    | 'custom'
    | 'accessor';

export interface Removal {
    path: CleanPath;
    reason: RemovalReason;
}

export interface CleaningReport {
    removedCount: number;
    removed: Removal[];
}

/** Conservative shape for plain data. Compaction loses tuple positions and trimming can change literals. */
export type Cleaned<T> = T extends string
    ? string
    : T extends
            | Date
            | RegExp
            | ReadonlyMap<unknown, unknown>
            | ReadonlySet<unknown>
            | ArrayBuffer
            | ArrayBufferView
            | ((...args: never[]) => unknown)
      ? T
      : T extends (infer U)[]
        ? (Cleaned<U> | undefined)[]
        : T extends readonly (infer U)[]
          ? readonly (Cleaned<U> | undefined)[]
          : T extends object
            ? { [P in keyof T]?: Cleaned<T[P]> | undefined }
            : T;

export interface CleanResult<T> {
    data: Cleaned<T> | undefined;
    report: CleaningReport;
}
