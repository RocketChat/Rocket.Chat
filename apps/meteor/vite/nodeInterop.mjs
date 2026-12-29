// What the server's modules need, once transpiled, to run on Node the way they ran on Meteor's module system.
import { readFileSync } from 'node:fs';
import { findPackageJSON, isBuiltin } from 'node:module';
import { fileURLToPath } from 'node:url';

/**
 * Whether Node runs the file at `url` as CommonJS.
 */
export const isCommonJsUrl = (url) => {
	if (!url.startsWith('file:') || /\.(mjs|ts|tsx|mts)$/.test(url)) return false;
	if (url.endsWith('.cjs') || url.endsWith('.cts')) return true;
	try {
		const packageJson = findPackageJSON(url);
		const type = packageJson && JSON.parse(readFileSync(packageJson, 'utf8')).type;
		if (type) return type !== 'module';
		// Node runs a file of a package without `type` as ESM when it has ESM syntax
		return !/^\s*(import|export)\s/m.test(readFileSync(fileURLToPath(url), 'utf8'));
	} catch {
		return false;
	}
};

// Node gives an ESM importer of a CommonJS package only the names its lexer finds, and `module.exports` as the default;
// this gives the importer the interop of TypeScript's `esModuleInterop` instead.
const rewriteCommonJsImport = (clause, specifier, local) => {
	const lines = [`import ${local} from ${JSON.stringify(specifier)};`];
	const named = clause.match(/\{([^}]*)\}/);
	const namespace = clause.match(/\*\s+as\s+([\w$]+)/);
	const defaultName = clause
		.replace(/\{[^}]*\}/, '')
		.replace(/\*\s+as\s+[\w$]+/, '')
		.replace(/,/g, '')
		.trim();
	if (defaultName) {
		lines.push(`const ${defaultName} = ${local}?.__esModule ? ${local}.default : ${local};`);
	}
	if (namespace) {
		lines.push(`const ${namespace[1]} = ${local}?.__esModule ? ${local} : { ...${local}, default: ${local} };`);
	}
	if (named) {
		const bindings = named[1]
			.split(',')
			.map((part) => part.trim())
			.filter(Boolean)
			.map((part) => {
				const [imported, alias = imported] = part.split(/\s+as\s+/);
				return imported === 'default' ? `${alias} = ${local}?.__esModule ? ${local}.default : ${local}` : `${alias} = ${local}.${imported}`;
			});
		lines.push(`const ${bindings.join(', ')};`);
	}
	return lines.join('\n');
};

// Meteor gave every module CommonJS's `require`, `__dirname` and `__filename`
const commonJsGlobals = (code) =>
	[
		/\brequire\s*[(.]/.test(code) &&
			"import { createRequire as __createRequire } from 'node:module';\nconst require = __createRequire(import.meta.url);",
		/\b__filename\b/.test(code) && 'const __filename = import.meta.filename;',
		/\b__dirname\b/.test(code) && 'const __dirname = import.meta.dirname;',
	]
		.filter(Boolean)
		.join('\n');

/**
 * Rewrites a transpiled module for Node; `isCommonJs` tells whether a package specifier it imports is CommonJS.
 */
export const rewriteForNode = (code, isCommonJs) => {
	let interopCount = 0;
	return (
		[commonJsGlobals(code), code]
			.filter(Boolean)
			.join('\n')
			.replace(/^(import|export)\s+([^'";]+?)\s+from\s+"([^"]+)";$/gm, (statement, keyword, clause, specifier) => {
				if (keyword === 'export' && !clause.startsWith('{')) return statement;
				if (specifier.startsWith('.') || isBuiltin(specifier) || !isCommonJs(specifier)) return statement;
				const local = `__cjs${interopCount++}`;
				if (keyword === 'import') return rewriteCommonJsImport(clause, specifier, local);
				const names = clause
					.slice(1, -1)
					.split(',')
					.map((part) => part.trim())
					.filter(Boolean)
					.map((part) => part.split(/\s+as\s+/));
				return [
					rewriteCommonJsImport(`{ ${names.map(([imported], i) => `${imported} as ${local}_${i}`).join(', ')} }`, specifier, local),
					`export { ${names.map(([imported, alias = imported], i) => `${local}_${i} as ${alias}`).join(', ')} };`,
				].join('\n');
			})
			// Node imports JSON into ESM only with an import attribute
			.replace(/(from\s+"[^"]+\.json")(\s*;)/g, '$1 with { type: "json" }$2')
	);
};
