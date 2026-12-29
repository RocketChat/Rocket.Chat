/**
 * @jest-environment <rootDir>/tests/environments/timezone.ts
 * @jest-environment-options {"timezone": "America/Argentina/Buenos_Aires"}
 */
import { formatDate, toDate } from './dateFormat.js';

describe('formatDate', () => {
	const sample = new Date('2026-04-24T20:30:45');

	it('formats literal blocks with locale tokens without throwing', () => {
		expect(() => formatDate(sample, '[Today at] LT')).not.toThrow();
		expect(formatDate(sample, '[Today at] LT')).toMatch(/^Today at /);
	});

	it('keeps the ISO 8601 T as a literal instead of inserting a ms timestamp', () => {
		expect(formatDate(sample, 'YYYY-MM-DDTHH:mm:ss')).toBe('2026-04-24T20:30:45');
	});

	it('does not throw on Moment timezone tokens', () => {
		expect(() => formatDate(sample, 'LT Z')).not.toThrow();
		expect(() => formatDate(sample, 'Z ZZ')).not.toThrow();
		expect(() => formatDate(sample, 'YYYY-MM-DDTHH:mm:ssZ')).not.toThrow();
	});

	it('falls back instead of crashing on a malformed format', () => {
		// Unterminated bracket — translator buffers but date-fns may still refuse.
		expect(() => formatDate(sample, '[unterminated')).not.toThrow();
	});

	it('formats week-year tokens without throwing on date-fns Y warning', () => {
		// date-fns refuses Y/YY/YYYY without useAdditionalWeekYearTokens — verify the
		// option is wired through.
		expect(() => formatDate(sample, 'gggg')).not.toThrow();
		expect(formatDate(sample, 'gggg')).toMatch(/^\d{4}$/);
	});
});

describe('toDate', () => {
	it('parses a bare yyyy-MM-dd string at LOCAL midnight (not UTC midnight)', () => {
		const d = toDate('2026-07-02');
		// Pre-fix `new Date('2026-07-02')` (UTC midnight) is the previous day / 21:00 here.
		expect(d.getFullYear()).toBe(2026);
		expect(d.getMonth()).toBe(6); // July (0-indexed)
		expect(d.getDate()).toBe(2);
		expect(d.getHours()).toBe(0);
	});

	it('keeps full ISO datetimes as instants (UTC preserved)', () => {
		expect(toDate('2026-07-02T15:30:00.000Z').toISOString()).toBe('2026-07-02T15:30:00.000Z');
	});

	it('returns Date objects unchanged', () => {
		const d = new Date();
		expect(toDate(d)).toBe(d);
	});

	it('accepts epoch milliseconds', () => {
		const ms = Date.UTC(2026, 6, 2, 12);
		expect(toDate(ms).getTime()).toBe(ms);
	});
});
