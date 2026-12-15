/** @type {import('jest').Config} */
module.exports = {
    preset: 'ts-jest',
    testEnvironment: 'node',
    roots: ['<rootDir>/tests'],
    cacheDirectory: '<rootDir>/.local/jest',
    collectCoverageFrom: ['src/index.ts'],
    coverageThreshold: {
        global: { branches: 95, functions: 100, lines: 100, statements: 95 },
    },
};
