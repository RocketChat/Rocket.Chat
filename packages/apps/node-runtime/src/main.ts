import './lib/loader-hook';

import * as path from 'node:path';
import { Worker } from 'node:worker_threads';

import { sanitizeForIpc } from '@rocket.chat/apps/dist/lib/IpcSanitizer';
import * as jsonrpc from '@rocket.chat/apps/dist/lib/jsonrpc';

if (!process.argv.includes('--subprocess') || typeof process.send !== 'function') {
	console.error(`
            This is the Node wrapper for the Rocket.Chat Apps runtime. It is not meant to be executed stand-alone;
            It is instead meant to be executed as a subprocess by the Apps-Engine framework, connected to the host
            process via an IPC channel.
       `);

	process.exit(1);
}

if (!process.connected) {
	process.exit(0);
}

const worker = new Worker(path.resolve(__dirname, 'worker.js'), {
	env: {},
});

process.on('message', (message) => worker.postMessage(message));
process.on('disconnect', () => void worker.terminate().finally(() => process.exit(0)));

worker.on('message', (message) => {
	process.send?.(sanitizeForIpc(message));
});

worker.on('error', (error) => {
	process.send?.(sanitizeForIpc(jsonrpc.notification('uncaughtException', [error.stack || error])));
	process.exit(1);
});

worker.on('exit', (code) => {
	process.exit(code);
});
