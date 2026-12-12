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
	'URL',
	'URLSearchParams',
	'TextEncoder',
	'TextDecoder',
	'AbortController',
	'AbortSignal',
	'crypto',
] as const;

const WRAPPED_FN_NAMES = [
	'setTimeout',
	'clearTimeout',
	'setInterval',
	'clearInterval',
	'setImmediate',
	'clearImmediate',
	'queueMicrotask',
	'atob',
	'btoa',
	'structuredClone',
] as const;

const VM_BOOTSTRAP = `(host) => {
	const exports = {};
	const module = { exports };
	const defaultHasInstance = Function.prototype[Symbol.hasInstance];

	Object.defineProperty(Error, Symbol.hasInstance, {
		value(v) {
			if (this === Error) {
				return typeof Error.isError === 'function' ? Error.isError(v) : defaultHasInstance.call(this, v);
			}
			return defaultHasInstance.call(this, v);
		},
	});

	const wrapFn = (fn) => (...args) => fn(...args);

	const require = (id) => {
		try {
			return host.require(id);
		} catch (e) {
			throw new Error(e && typeof e.message === 'string' ? e.message : String(e));
		}
	};

	const consoleFacade = {};
	if (host.console && typeof host.console === 'object') {
		for (const method of Object.keys(host.console)) {
			if (typeof host.console[method] === 'function') {
				consoleFacade[method] = (...args) => host.console[method](...args);
			}
		}
	}
	globalThis.console = consoleFacade;

	for (const [name, fn] of Object.entries(host.fns)) {
		if (typeof fn === 'function') {
			globalThis[name] = wrapFn(fn);
		}
	}

	globalThis.exports = exports;
	globalThis.module = module;
	globalThis.require = require;

	return { exports, module, require };
}`;

function wrapAppCode(code: string): (require: SandboxRequire) => Promise<Record<string, unknown>> {
	const globals = sandboxGlobals;

	return async (require: SandboxRequire) => {
		const contextGlobals: Record<string, unknown> = {};
		const hostGlobals = globalThis as Record<string, unknown>;

		for (const name of SAFE_GLOBAL_NAMES) {
			if (name in hostGlobals) {
				contextGlobals[name] = hostGlobals[name];
			}
		}

		for (const [key, value] of Object.entries(globals)) {
			if (key !== 'process' && key !== 'global' && key !== 'module' && key !== 'exports' && key !== 'require') {
				contextGlobals[key] = value;
			}
		}

		const wrappedFns: Record<string, unknown> = {};
		for (const name of WRAPPED_FN_NAMES) {
			if (typeof hostGlobals[name] === 'function') {
				wrappedFns[name] = hostGlobals[name];
			}
		}

		const context = vm.createContext(contextGlobals, {
			codeGeneration: { strings: true, wasm: false },
		});

		const bootstrap = vm.runInContext(VM_BOOTSTRAP, context) as (host: {
			require: SandboxRequire;
			console: Console;
			fns: Record<string, unknown>;
		}) => { exports: Record<string, unknown>; module: { exports: Record<string, unknown> }; require: SandboxRequire };

		const vmBindings = bootstrap({ require, console, fns: wrappedFns });
		await vm.runInContext(`(async (exports, module, require) => {\n${code}\n})`, context)(
			vmBindings.exports,
			vmBindings.module,
			vmBindings.require,
		);

		return vmBindings.module.exports;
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
