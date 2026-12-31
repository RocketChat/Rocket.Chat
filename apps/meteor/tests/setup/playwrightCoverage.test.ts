import assert from 'node:assert/strict';
import { it } from 'node:test';
import { runInNewContext } from 'node:vm';

import type { FileCoverage } from '../e2e/utils/coverage';
import { installCoverage, restoreCoverage } from '../e2e/utils/coverage';

it('reuses only matching Istanbul maps and preserves each page’s own counters', () => {
	const files = new Map<string, FileCoverage>();
	const file = {
		path: 'app.ts',
		hash: 'original',
		statementMap: { 0: { start: { line: 1, column: 0 }, end: { line: 1, column: 3 } } },
		fnMap: {},
		branchMap: {},
		inputSourceMap: { sources: ['app.ts'] },
		s: { 0: 1 },
		f: {},
		b: {},
	};
	const snapshot = (data: FileCoverage) => {
		let payload = '';
		const window = {
			__coverage__: { 'app.ts': data },
			addEventListener: () => undefined,
			collectIstanbulCoverage: (value: string) => {
				payload = value;
			},
		};
		runInNewContext(`(${installCoverage.toString()})(known); window.flushIstanbulCoverage()`, { window, known: [...files.keys()] });
		assert.deepEqual(JSON.parse(restoreCoverage(payload, files)), window.__coverage__);
		return payload;
	};

	snapshot(file);
	const next = { ...file, s: { 0: 7 }, b: { 0: [1, 2] } };
	assert.doesNotMatch(snapshot(next), /statementMap|inputSourceMap/);
	assert.match(snapshot({ ...next, hash: 'new', statementMap: {} }), /statementMap/);
	assert.throws(() => restoreCoverage(snapshot(file), new Map()), /Missing Istanbul metadata/);
});
