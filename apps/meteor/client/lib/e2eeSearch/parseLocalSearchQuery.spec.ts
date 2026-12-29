import { parseLocalSearchQuery, withoutSearchOrder } from './parseLocalSearchQuery';

const HOUR = 60 * 60 * 1000;
const utcMidnight = (year: number, month: number, day: number) => Date.UTC(year, month - 1, day);

describe('parseLocalSearchQuery', () => {
	it('reads day-month-year dates, with the day boundaries at UTC midnight for a user with no utcOffset', () => {
		expect(parseLocalSearchQuery('needle after:26/10/2026 before:28-10-2026')).toEqual({
			text: 'needle',
			usernames: [],
			from: utcMidnight(2026, 10, 27),
			to: utcMidnight(2026, 10, 28),
		});
	});

	it('starts the day at midnight in the time zone of the user', () => {
		expect(parseLocalSearchQuery('on:26.10.2026', { utcOffset: -3 })).toEqual({
			text: '',
			usernames: [],
			from: utcMidnight(2026, 10, 26) + 3 * HOUR,
			to: utcMidnight(2026, 10, 27) + 3 * HOUR - 1,
		});
		expect(parseLocalSearchQuery('on:26.10.2026', { utcOffset: 5.5 })).toEqual({
			text: '',
			usernames: [],
			from: utcMidnight(2026, 10, 26) - 5.5 * HOUR,
			to: utcMidnight(2026, 10, 27) - 5.5 * HOUR - 1,
		});
	});

	it('does not read ISO dates, like the server message search: they stay in the text', () => {
		expect(parseLocalSearchQuery('from:me after:2026-10-26')).toEqual({ text: 'after:2026-10-26', usernames: [], fromSelf: true });
	});

	it('reads only a lowercase from:me as the logged-in user, like the server, and another spelling as a username', () => {
		expect(parseLocalSearchQuery('from:Me from:ME')).toEqual({ text: '', usernames: ['me'] });
		expect(parseLocalSearchQuery('from:me from:Bob')).toEqual({ text: '', usernames: ['bob'], fromSelf: true });
	});

	it('keeps the last before: and the last after:, and on: replaces both, like the server message search', () => {
		expect(parseLocalSearchQuery('before:10-03-2025 before:01-03-2025 after:01-01-2025 after:05-01-2025')).toMatchObject({
			from: utcMidnight(2025, 1, 6),
			to: utcMidnight(2025, 3, 1),
		});
		expect(parseLocalSearchQuery('before:10-03-2025 on:5.6.2024')).toMatchObject({
			from: utcMidnight(2024, 6, 5),
			to: utcMidnight(2024, 6, 6) - 1,
		});
	});

	it('marks a filter that only the server can apply, so the local index lists no hit for it', () => {
		expect(parseLocalSearchQuery('is:pinned budget')).toMatchObject({ serverOnly: true });
		expect(parseLocalSearchQuery('mention:alice')).toMatchObject({ serverOnly: true });
		expect(parseLocalSearchQuery('file-title:report')).toMatchObject({ serverOnly: true });
		expect(parseLocalSearchQuery('label:"to do"')).toMatchObject({ serverOnly: true });
		expect(parseLocalSearchQuery('file-title:" report"')).toMatchObject({ serverOnly: true });
		// The server trims a quoted value, and an empty one is no filter.
		expect(parseLocalSearchQuery('budget file-desc:"  "')).not.toHaveProperty('serverOnly');
		expect(parseLocalSearchQuery('pinned budget')).not.toHaveProperty('serverOnly');
		// The server reads these as words: its filters are in lowercase, except mention:, and need a value.
		expect(parseLocalSearchQuery('IS:PINNED budget')).not.toHaveProperty('serverOnly');
		expect(parseLocalSearchQuery('shipping label: fragile')).not.toHaveProperty('serverOnly');
	});

	it('drops the order filter: the list of an encrypted room is newest first', () => {
		expect(parseLocalSearchQuery('budget order:asc')).toEqual({ text: 'budget', usernames: [] });
		expect(withoutSearchOrder('sort:descending budget  from:me')).toBe('budget from:me');
	});

	it.each(['ORDER:ASCENDING', 'SORT:DESCENDING', 'OrDeR:AsCeNd'])('drops the case-insensitive %s filter', (filter) => {
		expect(withoutSearchOrder(`budget ${filter}`)).toBe('budget');
		expect(parseLocalSearchQuery(`budget ${filter}`)).toEqual({ text: 'budget', usernames: [] });
	});

	it.each([
		'"foo order:asc bar"',
		'"foo ORDER:ASCENDING bar"',
		'/foo order:asc bar/i',
		'budget disorder:asc',
		'budget resort:desc',
		'budget order:ascendingfoo',
	])('preserves literal sorting keywords in %s', (text) => {
		expect(withoutSearchOrder(text)).toBe(text);
		expect(parseLocalSearchQuery(text)).toEqual({ text, usernames: [] });
	});

	it.each([
		['sort:asc "foo order:desc bar"', '"foo order:desc bar"'],
		['"foo order:desc bar" SORT:ASCENDING', '"foo order:desc bar"'],
		['sort:asc /foo order:desc bar/i', '/foo order:desc bar/i'],
		['/foo order:desc bar/i SORT:ASCENDING', '/foo order:desc bar/i'],
		['/"foo/ order:asc', '/"foo/'],
		['5" pipe ORDER:ASCENDING', '5" pipe'],
	])('removes only the external sorting filter in %s', (text, expected) => {
		expect(withoutSearchOrder(text)).toBe(expected);
		expect(parseLocalSearchQuery(text)).toEqual({ text: expected, usernames: [] });
	});
});
