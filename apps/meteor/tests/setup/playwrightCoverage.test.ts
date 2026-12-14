import assert from 'node:assert/strict';
import { it } from 'node:test';

import { WorkerCoverage } from '../e2e/utils/coverage';

it('keeps source locations and sums hits across full and compact Playwright snapshots', () => {
	const coverage = new WorkerCoverage();
	const loc = { start: { line: 1, column: 0 }, end: { line: 1, column: 10 } };
	const original = {
		path: 'room.js',
		hash: 'first',
		statementMap: { 0: loc },
		fnMap: { 0: { name: 'open', loc, decl: loc, line: 1 } },
		branchMap: { 0: { type: 'if', loc, locations: [loc, loc], line: 1 } },
		s: { 0: 1 },
		f: { 0: 1 },
		b: { 0: [1, 0] },
	};
	coverage.collect(JSON.stringify([original]));
	coverage.collect(
		JSON.stringify([
			{ hash: 'first', s: { 0: 2 }, f: { 0: 2 }, b: { 0: [0, 2] } },
			{ ...original, path: 'lazy.js', hash: 'second' },
		]),
	);

	const room = coverage.map.fileCoverageFor('room.js');
	assert.deepEqual(room.s, { 0: 3 });
	assert.deepEqual(room.f, { 0: 3 });
	assert.deepEqual(room.b, { 0: [1, 2] });
	assert.deepEqual(room.statementMap[0], loc);
	assert.deepEqual(coverage.map.fileCoverageFor('lazy.js').s, { 0: 1 });
	assert.throws(() => coverage.collect('[{"hash":"unknown"}]'), /Missing Istanbul coverage metadata/);
});
