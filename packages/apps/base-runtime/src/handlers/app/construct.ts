import * as vm from 'node:vm';

import type { IParseAppPackageResult } from '@rocket.chat/apps/dist/server/compiler/IParseAppPackageResult';
import type { App } from '@rocket.chat/apps-engine/definition/App';

import { AppObjectRegistry } from '../../AppObjectRegistry';
import { AppAccessorsInstance } from '../../lib/accessors/mod';
import type { RequestContext } from '../../lib/requestContext';
import { sanitizeDeprecatedUsage } from '../../lib/sanitizeDeprecatedUsage';

/**
 * A platform-dependent `require` used to resolve the modules an app is allowed
 * to load (native `node:` modules, a small allow-list of npm packages, and
 * apps-engine files). Each runtime injects its own via {@link setSandboxRequire}.
 */
type SandboxRequire = (module: string) => unknown;

function defaultSandboxRequire(): never {
	throw new Error('No sandbox require has been injected; the runtime adapter must call setSandboxRequire() during bootstrap');
}

let sandboxRequire: SandboxRequire = defaultSandboxRequire;

export function setSandboxRequire(newRequire: SandboxRequire): void {
	sandboxRequire = newRequire;
}

/**
 * Extra globals bound into the app's VM context on top of the safe defaults.
 */
type SandboxGlobals = Record<string, unknown>;

let sandboxGlobals: SandboxGlobals = {};

export function setSandboxGlobals(globals: SandboxGlobals): void {
	sandboxGlobals = globals;
}

const SAFE_GLOBAL_NAMES = [
	'Buffer',
	'console',
	'setTimeout',
	'clearTimeout',
	'setInterval',
	'clearInterval',
	'setImmediate',
	'clearImmediate',
	'queueMicrotask',
	'URL',
	'URLSearchParams',
	'TextEncoder',
	'TextDecoder',
	'AbortController',
	'AbortSignal',
	'atob',
	'btoa',
	'structuredClone',
	'crypto',
] as const;

const PATCH_CROSS_REALM_ERROR = `(() => {
	const defaultHasInstance = Function.prototype[Symbol.hasInstance];
	Object.defineProperty(Error, Symbol.hasInstance, {
		value(v) {
			if (this === Error) {
				return typeof Error.isError === 'function' ? Error.isError(v) : defaultHasInstance.call(this, v);
			}
			return defaultHasInstance.call(this, v);
		},
	});
})();`;

function wrapAppCode(code: string): (require: SandboxRequire) => Promise<Record<string, unknown>> {
	const globals = sandboxGlobals;
	const exports: Record<string, unknown> = {};
	const module = { exports };

	return async (require: SandboxRequire) => {
		const contextGlobals: Record<string, unknown> = { exports, module, require };
		const hostGlobals = globalThis as Record<string, unknown>;

		for (const name of SAFE_GLOBAL_NAMES) {
			if (name in hostGlobals) {
				contextGlobals[name] = hostGlobals[name];
			}
		}

		for (const [key, value] of Object.entries(globals)) {
			if (key !== 'process' && key !== 'global') {
				contextGlobals[key] = value;
			}
		}

		const context = vm.createContext(contextGlobals, {
			codeGeneration: { strings: true, wasm: false },
		});

		vm.runInContext(PATCH_CROSS_REALM_ERROR, context);
		await vm.runInContext(`(async () => {\n${code}\n})()`, context);

		return module.exports;
	};
}

type AppConstructor = new (...args: unknown[]) => App;

export default async function handleConstructApp(request: RequestContext): Promise<boolean> {
	const { params } = request;

	if (!Array.isArray(params)) {
		throw new Error('Invalid params', { cause: 'invalid_param_type' });
	}

	const [appPackage] = params as [IParseAppPackageResult];

	if (!appPackage?.info?.id || !appPackage?.info?.classFile || !appPackage?.files) {
		throw new Error('Invalid params', { cause: 'invalid_param_type' });
	}

	AppObjectRegistry.set('id', appPackage.info.id);
	const source = sanitizeDeprecatedUsage(appPackage.files[appPackage.info.classFile]);

	const exports = await wrapAppCode(source)(sandboxRequire);

	// This is the same naive logic we've been using in the App Compiler
	// Applying the correct type here is quite difficult because of the dynamic nature of the code
	const appClass = Object.values(exports)[0] as AppConstructor;

	const app = new appClass(appPackage.info, request.context.logger, AppAccessorsInstance.getDefaultAppAccessors());

	if (typeof app.getName !== 'function') {
		throw new Error('App must contain a getName function');
	}

	if (typeof app.getNameSlug !== 'function') {
		throw new Error('App must contain a getNameSlug function');
	}

	if (typeof app.getVersion !== 'function') {
		throw new Error('App must contain a getVersion function');
	}

	if (typeof app.getID !== 'function') {
		throw new Error('App must contain a getID function');
	}

	if (typeof app.getDescription !== 'function') {
		throw new Error('App must contain a getDescription function');
	}

	if (typeof app.getRequiredApiVersion !== 'function') {
		throw new Error('App must contain a getRequiredApiVersion function');
	}

	AppObjectRegistry.set('app', app);

	return true;
}
