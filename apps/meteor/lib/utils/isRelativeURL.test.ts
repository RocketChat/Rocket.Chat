import { describe, it } from 'node:test';

import { expect } from 'chai';

import { isRelativeURL } from './isRelativeURL';

describe('isRelativeURL', () => {
	const testCases = [
		['/', false],
		['test', false], // TODO: should be true?
		['test/test', true],
		['.', false], // TODO: should be true?
		['./test', true],
		['https://rocket.chat', false],
		['data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==', true], // TODO: should be false?
		['test/test\n', false],
		['https://rocket.chat\n/test', false],
	] as const;

	testCases.forEach(([parameter, expectedResult]) => {
		it(`should return ${JSON.stringify(expectedResult)} for ${JSON.stringify(parameter)}`, () => {
			const result = isRelativeURL(parameter);
			expect(result).to.be.equal(expectedResult);
		});
	});

	// TODO: migrate to a proper benchmark test
	(
		[
			['line feeds', '\n'],
			['carriage returns', '\r'],
			['line separators', '\u2028'],
			['paragraph separators', '\u2029'],
		] as const
	).forEach(([name, lineTerminator]) => {
		it(`should reject 100k ${name} quickly`, () => {
			const startedAt = performance.now();
			const result = isRelativeURL(lineTerminator.repeat(100_000));
			const elapsedMs = performance.now() - startedAt;

			expect(result).to.be.equal(false);
			expect(elapsedMs).to.be.lessThan(500);
		});
	});
});
