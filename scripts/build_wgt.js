#!/usr/bin/env node
// Kept for compatibility: `npm run build` -> signed Tizen package (see scripts/build.js)
process.argv.push('--platform', 'tizen');
require('./build.js');
