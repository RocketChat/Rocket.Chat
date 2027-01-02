import { describe, it } from 'node:test';

import { expect } from 'chai';

import { parseRetryAfterMs } from './parseRetryAfter';

const now = Date.parse('Wed, 21 Oct 2026 07:00:00 GMT');

describe('parseRetryAfterMs', () => {
	it('defaults to 60 seconds when the header is missing or blank', () => {
		expect(parseRetryAfterMs(null, now)).to.equal(60_000);
		expect(parseRetryAfterMs('', now)).to.equal(60_000);
		expect(parseRetryAfterMs('   ', now)).to.equal(60_000);
		expect(parseRetryAfterMs('Thu, 30 Feb 2023 07:28:00 GMT', now)).to.equal(60_000);
		expect(parseRetryAfterMs('Thu Feb 30 07:28:00 2023', now)).to.equal(60_000);
		expect(parseRetryAfterMs('Thu, 31 Apr 2023 07:28:00 GMT', now)).to.equal(60_000);
	});

	it('converts a number of seconds to milliseconds', () => {
		expect(parseRetryAfterMs('15', now)).to.equal(15_000);
		expect(parseRetryAfterMs('0', now)).to.equal(0);
	});

	it('waits until an HTTP date, and never a negative time', () => {
		expect(parseRetryAfterMs('Wed, 21 Oct 2026 07:28:00 GMT', now)).to.equal(28 * 60 * 1000);
		expect(parseRetryAfterMs('Wed, 21 Oct 2026 06:00:00 GMT', now)).to.equal(0);
		expect(parseRetryAfterMs('Wednesday, 21-Oct-26 07:28:00 GMT', now)).to.equal(28 * 60 * 1000);
		expect(parseRetryAfterMs('Wed Oct 21 07:28:00 2026', now)).to.equal(28 * 60 * 1000);
		expect(parseRetryAfterMs('Tue, 28 Feb 2023 07:28:00 GMT', now)).to.equal(0);
		expect(parseRetryAfterMs('Thu, 29 Feb 2024 07:28:00 GMT', now)).to.equal(0);
	});

	it('falls back to 60 seconds for invalid values', () => {
		expect(parseRetryAfterMs('-5', now)).to.equal(60_000);
		expect(parseRetryAfterMs('1.5', now)).to.equal(60_000);
		expect(parseRetryAfterMs('120abc', now)).to.equal(60_000);
		expect(parseRetryAfterMs('abc', now)).to.equal(60_000);
		expect(parseRetryAfterMs('abc 120', now)).to.equal(60_000);
		expect(parseRetryAfterMs('120 Jan', now)).to.equal(60_000);
		expect(parseRetryAfterMs('2020-01-01T00:00:00Z', now)).to.equal(60_000);
		expect(parseRetryAfterMs('Foo, 99 Xyz 2026 25:00:00 GMT', now)).to.equal(60_000);
	});

	it('caps huge values at the largest timer delay Node supports', () => {
		expect(parseRetryAfterMs('99999999999', now)).to.equal(2 ** 31 - 1);
	});

	it('handles RFC 850 dates with years more than 50 years in the future', () => {
		const testNow = Date.parse('Mon, 01 Jan 2026 00:00:00 GMT');

		expect( 	
			parseRetryAfterMs('Sunday, 06-Nov-50 08:49:37 GMT', testNow),
		).to.equal(2 ** 31 - 1);
	});

	it('parses HTTP dates correctly in positive-offset timezones', () => {
		const { execFileSync } = require('node:child_process');

		const result = execFileSync(
			process.execPath,
			[
				'--import',
				'tsx',
				'-e',
				`const { parseRetryAfterMs } = require('./server/lib/notifications/push/parseRetryAfter.ts');
				const now = Date.parse('Wed, 21 Oct 2026 07:00:00 GMT');
				console.log(parseRetryAfterMs('Wed, 21 Oct 2026 07:28:00 GMT', now));`,
			],
			{ env: { ...process.env, TZ: 'Asia/Kolkata' }, encoding: 'utf8' },
		);

		expect(Number(result.trim())).to.equal(28 * 60 * 1000);
	});
});
