// Some dependencies (path.js via mime-type, util) read `process` at module load, as Node code does.
// Installed before any other module, so the browser shim is in place when a dependency reads `process`.
import process from 'process/browser.js';

globalThis.process ??= process;
