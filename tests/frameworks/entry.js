const { deepClean } = require('deep-cleaner-js');
globalThis.result = deepClean({ a: null, b: 0 });
