import { describe, it } from 'node:test';

import { expect } from 'chai';

import { isDuplicateKeyError } from './isDuplicateKeyError';

describe('isDuplicateKeyError', () => {
	it('recognises the error a unique index raises', () => {
		expect(isDuplicateKeyError(Object.assign(new Error('E11000 duplicate key error'), { code: 11000 }))).to.be.true;
	});

	it('rejects any other error or value', () => {
		expect(isDuplicateKeyError(Object.assign(new Error('boom'), { code: 121 }))).to.be.false;
		expect(isDuplicateKeyError(new Error('E11000 duplicate key error'))).to.be.false;
		expect(isDuplicateKeyError(null)).to.be.false;
		expect(isDuplicateKeyError('E11000')).to.be.false;
	});
});
