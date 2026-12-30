import { canonicalizeTimezone, getTimezoneNames } from './timezone.js';

describe('canonicalizeTimezone', () => {
	it('returns the same value for a canonical IANA zone', () => {
		expect(canonicalizeTimezone('America/Sao_Paulo')).toBe('America/Sao_Paulo');
	});

	it('resolves plain UTC to UTC', () => {
		expect(canonicalizeTimezone('UTC')).toBe('UTC');
	});

	it('resolves Etc/UTC and Etc/GMT to UTC', () => {
		expect(canonicalizeTimezone('Etc/UTC')).toBe('UTC');
		expect(canonicalizeTimezone('Etc/GMT')).toBe('UTC');
	});

	it('resolves legacy moment aliases to their canonical zone', () => {
		expect(canonicalizeTimezone('GMT')).toBe('UTC');
		expect(canonicalizeTimezone('Zulu')).toBe('UTC');
		expect(canonicalizeTimezone('Universal')).toBe('UTC');
		expect(canonicalizeTimezone('US/Pacific')).toBe('America/Los_Angeles');
		expect(canonicalizeTimezone('Japan')).toBe('Asia/Tokyo');
	});

	it('resolves legacy IANA names to modern canonical names', () => {
		expect(canonicalizeTimezone('Asia/Calcutta')).toBe('Asia/Kolkata');
		expect(canonicalizeTimezone('Asia/Katmandu')).toBe('Asia/Kathmandu');
		expect(canonicalizeTimezone('Asia/Rangoon')).toBe('Asia/Yangon');
		expect(canonicalizeTimezone('Asia/Saigon')).toBe('Asia/Ho_Chi_Minh');
		expect(canonicalizeTimezone('Europe/Kiev')).toBe('Europe/Kyiv');
		expect(canonicalizeTimezone('America/Godthab')).toBe('America/Nuuk');
		expect(canonicalizeTimezone('Pacific/Enderbury')).toBe('Pacific/Kanton');
	});

	it('resolves POSIX timezone aliases to their canonical geographic names', () => {
		expect(canonicalizeTimezone('CST6CDT')).toBe('America/Chicago');
		expect(canonicalizeTimezone('EST5EDT')).toBe('America/New_York');
		expect(canonicalizeTimezone('MST7MDT')).toBe('America/Denver');
		expect(canonicalizeTimezone('PST8PDT')).toBe('America/Los_Angeles');
	});

	it('preserves modern canonical names as-is', () => {
		expect(canonicalizeTimezone('Asia/Kolkata')).toBe('Asia/Kolkata');
		expect(canonicalizeTimezone('Europe/Kyiv')).toBe('Europe/Kyiv');
		expect(canonicalizeTimezone('Asia/Ho_Chi_Minh')).toBe('Asia/Ho_Chi_Minh');
	});

	it('does not treat inherited object properties as timezone aliases', () => {
		expect(canonicalizeTimezone('constructor')).toBe('constructor');
		expect(canonicalizeTimezone('__proto__')).toBe('__proto__');
		expect(canonicalizeTimezone('toString')).toBe('toString');
	});

	it('returns the input unchanged when it is not a recognized zone', () => {
		const input = 'Not/A_Zone';
		expect(canonicalizeTimezone(input)).toBe(input);
	});
});

describe('getTimezoneNames', () => {
	it('returns modern canonical names instead of legacy ones', () => {
		const names = getTimezoneNames();
		expect(names).toContain('Asia/Kolkata');
		expect(names).not.toContain('Asia/Calcutta');
		expect(names).toContain('Europe/Kyiv');
		expect(names).not.toContain('Europe/Kiev');
		expect(names).toContain('Asia/Yangon');
		expect(names).not.toContain('Asia/Rangoon');
	});

	it('includes US/Pacific and Etc/GMT offset zones without duplicates', () => {
		const names = getTimezoneNames();
		expect(names).toContain('US/Pacific');
		expect(names).toContain('Etc/GMT+1');
		expect(names).toContain('Etc/GMT+5');
		expect(names).toContain('Etc/GMT+12');
		expect(names).toContain('Etc/GMT-1');
		expect(names).toContain('Etc/GMT-5');
		expect(names).toContain('Etc/GMT-14');
		expect(new Set(names).size).toBe(names.length);
		expect(names).toEqual([...names].sort());
	});

	it('preserves the POSIX sign convention for Etc/GMT offsets', () => {
		const sampleDate = new Date('2026-06-15T12:00:00Z');
		const hourIn = (timeZone: string) =>
			new Intl.DateTimeFormat('en-US', { timeZone, hour12: false, hour: '2-digit' }).format(sampleDate);

		expect(canonicalizeTimezone('Etc/GMT+5')).toBe('Etc/GMT+5');
		expect(canonicalizeTimezone('Etc/GMT-5')).toBe('Etc/GMT-5');
		// Etc/GMT+5 is UTC-5 (07:00); Etc/GMT-5 is UTC+5 (17:00)
		expect(hourIn('Etc/GMT+5')).toBe('07');
		expect(hourIn('Etc/GMT-5')).toBe('17');
	});
});
