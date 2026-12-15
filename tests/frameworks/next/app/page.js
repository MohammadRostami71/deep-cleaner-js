import { deepCleanWithReport } from 'deep-cleaner-js';
import Result from './result';
export default function Page() {
    const { data, report } = deepCleanWithReport({ server: 0, redacted: null });
    if (report.removedCount !== 1 || 'redacted' in data || data.server !== 0) throw Error('server failed');
    return (
        <>
            <p id="server">{JSON.stringify(data)}</p>
            <Result />
        </>
    );
}
