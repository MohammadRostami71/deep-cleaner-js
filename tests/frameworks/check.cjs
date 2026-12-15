const assert = require('node:assert/strict');
const path = require('node:path');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { deepClean } = require('deep-cleaner-js');
const Metro = require('metro');
const { getDefaultConfig } = require('metro-config');
function View({ data }) {
    return React.createElement('span', null, JSON.stringify(deepClean(data)));
}
assert.equal(
    renderToStaticMarkup(React.createElement(View, { data: { count: 0, no: null } })),
    '<span>{&quot;count&quot;:0}</span>',
);
console.log('React server render passed');
(async () => {
    const config = await getDefaultConfig(__dirname);
    config.maxWorkers = 1;
    config.resolver.useWatchman = false;
    config.watchFolders = [__dirname];
    config.fileMapCacheDirectory = path.join(__dirname, 'cache');
    config.cacheStores = [];
    const result = await Metro.runBuild(config, {
        entry: path.join(__dirname, 'entry.js'),
        platform: 'android',
        dev: false,
        minify: false,
    });
    assert.match(result.code, /removeWhitespaceOnlyStrings/);
    console.log('Android Metro build passed', result.code.length);
})();
