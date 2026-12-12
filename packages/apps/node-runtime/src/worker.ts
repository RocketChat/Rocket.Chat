import './lib/loader-hook';

import { registerHooks } from 'node:module';
import { parentPort } from 'node:worker_threads';

import { setSandboxGlobals, setSandboxRequire } from '@rocket.chat/apps/base-runtime/dist/handlers/app/construct';
import { startMainLoop } from '@rocket.chat/apps/base-runtime/dist/mainLoop';

import registerErrorListeners from './error-handlers';
import { isBlockedBuiltinModule, sandboxRequire } from './lib/require';

if (!parentPort) {
	throw new Error('Node runtime worker must be started inside a worker thread');
}

setSandboxRequire(sandboxRequire);
setSandboxGlobals({});

registerErrorListeners();

registerHooks({
	resolve(specifier, context, nextResolve) {
		if (isBlockedBuiltinModule(specifier)) {
			throw new Error(`Module ${specifier} is not allowed`);
		}

		return nextResolve(specifier, context);
	},
});

for (const key of ['getBuiltinModule', 'binding', '_linkedBinding', 'dlopen'] as const) {
	if (key in process) {
		Object.defineProperty(process, key, { value: undefined, writable: false, configurable: false });
	}
}

const workerGlobals = globalThis as Record<string, unknown>;
for (const key of ['process', 'global', 'fetch', 'WebSocket', 'EventSource'] as const) {
	if (key in workerGlobals) {
		Object.defineProperty(workerGlobals, key, { value: undefined, writable: false, configurable: false });
	}
}

const port = parentPort;

startMainLoop({
	send: (message) => port.postMessage(message),
	onMessage: (listener) => port.on('message', listener),
});
