import { describe, it } from 'node:test';

import { expect } from 'chai';
import { isValid } from 'date-fns';

import { dayIterator, parseDayRange } from './utils';

describe('parseDayRange', () => {
	it('should return the limits of the days in the given time zone', () => {
		const { from, to } = parseDayRange('2026-01-10', '2026-01-11', 'America/Sao_Paulo');
		expect(from.toISOString()).to.equal('2026-01-10T03:00:00.000Z');
		expect(to.toISOString()).to.equal('2026-01-12T02:59:59.999Z');
	});

	it('should follow a daylight saving time change inside the range', () => {
		const { from, to } = parseDayRange('2026-03-08', '2026-03-08', 'America/New_York');
		expect(from.toISOString()).to.equal('2026-03-08T05:00:00.000Z');
		expect(to.toISOString()).to.equal('2026-03-09T03:59:59.999Z');
	});

	it('should ignore the time part of the inputs', () => {
		const { from } = parseDayRange('2026-01-10T23:00:00.000Z', '2026-01-10', 'Asia/Kolkata');
		expect(from.toISOString()).to.equal('2026-01-09T18:30:00.000Z');
	});

	for (const day of ['2026/01/10', '20260110', '2026-1-10']) {
		it(`should accept ${day}`, () => {
			expect(parseDayRange(day, day, 'UTC').from.toISOString()).to.equal('2026-01-10T00:00:00.000Z');
		});
	}

	it('should return invalid dates for missing or malformed inputs', () => {
		const { from, to } = parseDayRange(undefined, '2026-13-40', 'UTC');
		expect(isValid(from)).to.be.false;
		expect(isValid(to)).to.be.false;
	});
});

describe('dayIterator', () => {
	it('should yield every UTC day that the range touches', () => {
		const days = [...dayIterator(new Date('2026-01-10T03:00:00.000Z'), new Date('2026-01-12T02:59:59.999Z'))];
		expect(days.map((day) => day.toISOString().slice(0, 10))).to.deep.equal(['2026-01-10', '2026-01-11', '2026-01-12']);
	});
});
