const { getDefaultConfig } = require('expo/metro-config');
const Metro = require('metro');
const path = require('node:path');
const fs = require('node:fs');
const config = getDefaultConfig(__dirname, { isCSSEnabled: false });
config.maxWorkers = 1;
config.resolver.useWatchman = false;
config.watchFolders = [__dirname, path.dirname(fs.realpathSync('node_modules/expo'))];
config.fileMapCacheDirectory = path.join(__dirname, 'cache');
config.cacheStores = [];
// Isolate the package from app startup. Run the Metro JS output in the Hermes CLI.
config.serializer.customSerializer = undefined;
config.serializer.getModulesRunBeforeMainModule = () => [];
config.serializer.getPolyfills = () => [];
(async () => {
    const result = await Metro.runBuild(config, {
        entry: path.join(__dirname, 'index.js'),
        platform: 'android',
        dev: false,
        minify: false,
    });
    fs.writeFileSync('android.js', result.code);
    console.log('Expo Android JS bundle', result.code.length);
})();
