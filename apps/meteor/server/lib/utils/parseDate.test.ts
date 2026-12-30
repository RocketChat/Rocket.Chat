import { describe, it } from 'node:test';

import { expect } from 'chai';
import { isValid } from 'date-fns';

import { parseDate } from './parseDate';

describe('parseDate', () => {
	it('should read a date without a time as local', () => {
		expect(parseDate('2026-01-05')).to.deep.equal(new Date(2026, 0, 5));
	});

	it('should keep the offset of an ISO 8601 date-time', () => {
		expect(parseDate('2026-01-05T10:00:00-03:00').toISOString()).to.equal('2026-01-05T13:00:00.000Z');
	});

	it('should accept other formats that Date understands', () => {
		expect(parseDate('2026-1-5')).to.deep.equal(new Date(2026, 0, 5));
	});

	it('should return an invalid date for anything else', () => {
		expect(isValid(parseDate('bogus'))).to.be.false;
	});
});
