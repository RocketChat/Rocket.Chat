const { createRequire } = require('node:module');

const fromParser = createRequire(require.resolve('../../message-parser/package.json'));
fromParser('tsx');
fromParser('./loaders/pegjs-register.mjs');

void import('./compare.mts');
