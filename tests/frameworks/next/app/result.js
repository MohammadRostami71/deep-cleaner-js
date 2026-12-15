'use client';
import { useEffect, useState } from 'react';
import { createCleaner, deepCleanTyped } from 'deep-cleaner-js';
export default function Result() {
    const [value, setValue] = useState('waiting');
    useEffect(() => {
        const run = createCleaner({ cleanZero: true, preservePaths: ['value'] });
        setValue(JSON.stringify(run.typed(deepCleanTyped({ value: 0, extra: 0, n: null, ok: false }))));
    }, []);
    return <p id="client">{value}</p>;
}
