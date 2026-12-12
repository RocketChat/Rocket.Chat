import { builtinModules } from 'node:module';

const ALLOWED_BUILTINS = ['path', 'url', 'crypto', 'buffer', 'stream', 'zlib', 'util', 'punycode', 'querystring'] as const;

const ALLOWED_PACKAGES = ['uuid', '@rocket.chat/apps-engine'] as const;

const ALLOWED_BUILTIN_SET = new Set<string>(ALLOWED_BUILTINS);

// Built-ins that may only exist under `node:` or in newer Node versions (e.g. `node:sqlite` on Node 22 vs 24).
const BLOCKED_PREFIXED_BUILTINS = new Set<string>(['sqlite', 'sea', 'test']);

function isAllowedSpecifier(specifier: string, allowlist: readonly string[]): boolean {
	if (specifier.includes('..') || specifier.includes('\\')) {
		return false;
	}

	return allowlist.some((mod) => specifier === mod || specifier.startsWith(`${mod}/`));
}

export function isBlockedBuiltinModule(specifier: string): boolean {
	const normalized = specifier.startsWith('node:') ? specifier.slice(5) : specifier;
	const root = normalized.split('/')[0];

	if (
		BLOCKED_PREFIXED_BUILTINS.has(root) ||
		builtinModules.includes(specifier) ||
		builtinModules.includes(normalized) ||
		builtinModules.includes(root) ||
		builtinModules.includes(`node:${root}`)
	) {
		return !ALLOWED_BUILTIN_SET.has(root);
	}

	return false;
}

// As the apps are bundled, the only times they will call require are
// 1. To require safe native modules
// 2. To require external npm packages we may provide
// 3. To require apps-engine files
export const sandboxRequire = (module: string) => {
	if (typeof module !== 'string') {
		throw new Error('Module specifier must be a string');
	}

	const isNodePrefixed = module.startsWith('node:');
	const normalized = isNodePrefixed ? module.slice(5) : module;
	const allowed = isNodePrefixed
		? isAllowedSpecifier(normalized, ALLOWED_BUILTINS)
		: isAllowedSpecifier(normalized, ALLOWED_BUILTINS) || isAllowedSpecifier(normalized, ALLOWED_PACKAGES);

	if (!allowed) {
		throw new Error(`Module ${module} is not allowed`);
	}

	// This is THE purpose of this function, we can't escape a dynamic require call
	// oxlint-disable-next-line @typescript-eslint/no-unsafe-return, import-x/no-dynamic-require, @typescript-eslint/no-require-imports
	return require(isNodePrefixed ? module : normalized);
};
