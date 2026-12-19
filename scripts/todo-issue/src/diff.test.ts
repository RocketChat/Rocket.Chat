import { describe, expect, test } from 'bun:test';

import { extractTodos } from './diff';

function addedLine(path: string, line: string): string {
	return [`diff --git a/${path} b/${path}`, `--- a/${path}`, `+++ b/${path}`, `@@ -0,0 +1,1 @@`, `+${line}`, ''].join('\n');
}

describe('extractTodos', () => {
	test('reads a TODO from project source', () => {
		const todos = extractTodos(addedLine('apps/meteor/server/main.ts', '// TODO: Fix the race condition in token refresh'));

		expect(todos).toHaveLength(1);
		expect(todos[0]?.title).toBe('Fix the race condition in token refresh');
		expect(todos[0]?.filename).toBe('apps/meteor/server/main.ts');
	});

	test('ignores a TODO inside a Yarn patch', () => {
		const todos = extractTodos(
			addedLine(
				'.yarn/patches/@bundled-es-modules-glob-npm-13.0.6-secure-glob.patch',
				'-  // TODO: instead of injecting the start/end at this point, just return',
			),
		);

		expect(todos).toHaveLength(0);
	});

	test('ignores a TODO inside node_modules', () => {
		const todos = extractTodos(addedLine('node_modules/minimatch/dist/ast.js', '// TODO: return the regexp body'));

		expect(todos).toHaveLength(0);
	});
});
