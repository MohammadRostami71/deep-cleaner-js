// Shared by Node and the local Hermes CLI. Build the inputs outside the timer.
const rows = (size) =>
    Array.from({ length: size }, (_, i) => ({
        id: i,
        active: i % 2 === 0,
        notes: i % 3 ? null : 'ok',
        meta: { count: 0, extra: undefined },
        tags: [null, 'a', i],
    }));
const medium = { rows: rows(100) };
let nested = 'leaf';
for (let i = 0; i < 300; i++) nested = { nested };
const sparse = Array(50000);
for (let i = 0; i < sparse.length; i += 100) sparse[i] = i;
const workloads = {
    small: { name: 'John', email: null, age: 0, ok: false },
    medium,
    large: { rows: rows(3000) },
    array: Array.from({ length: 50000 }, (_, i) => (i % 3 ? i : null)),
    sparse,
    deep: nested,
    mixed: [rows(10), { data: [null, [1, {}, false], rows(20)] }, ['x', 0]],
    removable: Array.from({ length: 1000 }, () => ({ a: null, b: undefined, c: [null], d: {} })),
    retained: Array.from({ length: 1000 }, (_, i) => ({ id: i, ok: true, score: 0 })),
};

const now = typeof performance === 'undefined' ? Date.now : () => performance.now();
function duration(fn, count) {
    const start = now();
    for (let i = 0; i < count; i++) fn();
    return now() - start;
}

function compare(name, functions) {
    let count = 1;
    while (Math.min(...functions.map((fn) => duration(fn, count))) < 20) count *= 2;
    const times = functions.map(() => []);
    for (let r = 0; r < 12; r++) {
        for (let j = 0; j < functions.length; j++) {
            const i = (j + r) % functions.length;
            times[i].push((duration(functions[i], count) * 1000) / count);
        }
    }
    const stats = times.map((values) => {
        values.sort((a, b) => a - b);
        const median = (values[5] + values[6]) / 2;
        const iqr = (values[8] + values[9] - values[2] - values[3]) / 2;
        return { median, iqr };
    });
    const final = stats[stats.length - 1].median;
    console.log(
        name,
        stats.map((s) => `${s.median.toFixed(3)}±${s.iqr.toFixed(3)}`).join(' '),
        stats
            .slice(0, -1)
            .map((s) => `${(s.median / final).toFixed(2)}x`)
            .join(' '),
    );
}

export function benchmark(previous, before, final, check) {
    console.log('Microseconds/op (median ± IQR width), then final throughput vs each earlier build');
    console.log('Defaults: 2.1.1 | initial | final');
    for (const name of Object.keys(workloads)) {
        const input = workloads[name];
        const runs = [previous, before, final].map((api) => () => api.deepClean(input));
        check(runs[0](), runs[1]());
        check(runs[1](), runs[2]());
        compare(name, runs);
    }
    console.log('Optional features on 100 rows: initial | final');
    const paths = { preservePaths: ['rows.2.notes', 'rows.3.meta'] };
    const predicate = { shouldRemove: (value) => value === 'ok' };
    const features = {
        paths: (api) => api.deepClean(medium, paths),
        predicate: (api) => api.deepClean(medium, predicate),
        report: (api) => api.deepCleanWithReport(medium),
    };
    for (const name of Object.keys(features)) {
        const run = features[name];
        check(run(before), run(final));
        compare(name, [() => run(before), () => run(final)]);
    }
}
