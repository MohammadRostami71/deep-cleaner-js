const { chromium } = require('playwright');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, 'out');
(async () => {
    const browser = await chromium.launch({
        channel: 'chrome',
        headless: true,
        args: ['--disable-background-networking'],
    });
    try {
        const page = await browser.newPage();
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.route('**/*', (route) => {
            const url = new URL(route.request().url());
            const file = path.resolve(root, `.${url.pathname === '/' ? '/index.html' : url.pathname}`);
            if (url.origin !== 'https://consumer.test' || !file.startsWith(root + path.sep))
                return route.abort();
            return route.fulfill({ path: file }).catch(() => route.abort());
        });
        await page.goto('https://consumer.test/');
        await page.waitForFunction(
            () => document.querySelector('#client')?.textContent !== 'waiting',
            undefined,
            { timeout: 7500 },
        );
        assert.equal(await page.textContent('#server'), '{"server":0}');
        assert.equal(await page.textContent('#client'), '{"value":0,"ok":false}');
        assert.deepEqual(errors, []);
        console.log('Next static server output and hydrated client passed in Chrome', browser.version());
    } finally {
        await browser.close();
    }
})();
