import './lib/loader-hook';

import { registerHooks } from 'node:module';

import { setSandboxGlobals, setSandboxRequire } from '@rocket.chat/apps/base-runtime/dist/handlers/app/construct';
import { startMainLoop } from '@rocket.chat/apps/base-runtime/dist/mainLoop';

import registerErrorListeners from './error-handlers';
import { isBlockedBuiltinModule, sandboxRequire } from './lib/require';

if (!process.argv.includes('--subprocess') || typeof process.send !== 'function') {
	console.error(`
            This is the Node wrapper for the Rocket.Chat Apps runtime. It is not meant to be executed stand-alone;
            It is instead meant to be executed as a subprocess by the Apps-Engine framework, connected to the host
            process via an IPC channel.
       `);

	process.exit(1);
}

// The sandbox `require` handed to the app is the filtered allowlist wrapper; it
// needs no extra globals beyond the safe defaults bound inside the VM context.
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

startMainLoop();

const hostGlobals = globalThis as Record<string, unknown>;
for (const key of ['process', 'global', 'fetch', 'WebSocket', 'EventSource'] as const) {
	if (key in hostGlobals) {
		Object.defineProperty(hostGlobals, key, { value: undefined, writable: false, configurable: false });
	}
}
