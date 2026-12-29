import { describe, it } from 'node:test';

import { canonicalizeTimezone } from '@rocket.chat/tools';
import { expect } from 'chai';

import { formatSmarshTimestamp, getSmarshTimezones } from './timezone';

describe('getSmarshTimezones', () => {
	for (const name of [
		'US/Pacific',
		'PST8PDT',
		'EST',
		'GMT',
		'Etc/UTC',
		'Asia/Calcutta',
		'Etc/GMT+5',
		'Etc/GMT-14',
		'America/Los_Angeles',
	]) {
		it(`should offer the canonical name of ${name}`, () => {
			expect(getSmarshTimezones()).to.include(canonicalizeTimezone(name));
		});
	}

	it('should not repeat a time zone', () => {
		const names = getSmarshTimezones();
		expect(new Set(names).size).to.equal(names.length);
	});
});

describe('formatSmarshTimestamp', () => {
	it('should follow daylight saving time', () => {
		expect(formatSmarshTimestamp(new Date('2026-01-15T17:30:05Z'), 'America/Los_Angeles')).to.equal('2026-01-15 09-30-05 PST');
		expect(formatSmarshTimestamp(new Date('2026-07-15T17:30:05Z'), 'America/Los_Angeles')).to.equal('2026-07-15 10-30-05 PDT');
	});

	it('should show the offset of time zones without an English abbreviation', () => {
		expect(formatSmarshTimestamp(new Date('2026-01-15T17:30:05Z'), 'Asia/Tokyo')).to.equal('2026-01-16 02-30-05 GMT+9');
	});

	it('should show UTC by name', () => {
		expect(formatSmarshTimestamp(new Date('2026-01-15T17:30:05Z'), 'UTC')).to.equal('2026-01-15 17-30-05 UTC');
	});
});
