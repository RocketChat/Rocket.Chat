import { describe, it } from 'node:test';

import { expect } from 'chai';

import { isJSON } from './isJSON';

describe('isJSON', () => {
	it('returns true for any successfully parsed JSON', () => {
		expect(isJSON('{"a":1}')).to.equal(true);
		expect(isJSON('{}')).to.equal(true);
		expect(isJSON('[1,2]')).to.equal(true);
		expect(isJSON('"hello"')).to.equal(true);
		expect(isJSON('true')).to.equal(true);
		expect(isJSON('42')).to.equal(true);
	});

	it('returns true for valid but falsy JSON values', () => {
		expect(isJSON('false')).to.equal(true);
		expect(isJSON('null')).to.equal(true);
		expect(isJSON('0')).to.equal(true);
		expect(isJSON('""')).to.equal(true);
	});

	it('returns false for malformed JSON', () => {
		expect(isJSON('{ not json }')).to.equal(false);
		expect(isJSON('{"a":')).to.equal(false);
		expect(isJSON('')).to.equal(false);
	});
});
