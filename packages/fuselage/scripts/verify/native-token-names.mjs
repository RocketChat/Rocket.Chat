// Usage: node scripts/verify/native-token-names.mjs [dir (src)]
// Tamagui 3 names a token or a theme key without the `$` of Tamagui 2 (`'x20'`, not `'$x20'`). The token types reject
// the old form, but the package's typecheck leaves the `*.native.tsx` modules out, so this check covers the native ones.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { sourceFiles, withoutComments } from './frame-platform.mjs';

const DOLLAR_NAME = /\$-?[A-Za-z][\w.-]*/g;

/** The `$` names in a module, each once. */
export const dollarNames = (source) => [...new Set(withoutComments(source).match(DOLLAR_NAME) ?? [])];

const bareName = (name) => name.slice(1).replace(/^[a-z]+\./i, '');

export const checkNativeModules = (directory) =>
	sourceFiles(directory)
		.filter((file) => /\.native\.tsx?$/.test(file))
		.flatMap((file) => dollarNames(readFileSync(file, 'utf8')).map((name) => `${file}: names ${name}, write ${bareName(name)}`));

if (import.meta.filename === process.argv[1]) {
	const problems = checkNativeModules(process.argv[2] ?? join(import.meta.dirname, '../../src'));
	if (problems.length) {
		console.error(problems.join('\n'));
		process.exit(1);
	}
	console.log('No native module names a token with `$`.');
}
