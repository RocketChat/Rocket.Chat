export type LocalSearchQuery = {
	/** The words to find, without the filters. */
	text: string;
	/** Lowercase usernames of `from:` filters, without the `from:me` alias. */
	usernames: string[];
	/** The text has `from:me` (in lowercase only, as the server reads it): the logged-in user, which the caller resolves. */
	fromSelf?: true;
	/** Earliest message time in ms, inclusive. */
	from?: number;
	/** Latest message time in ms, inclusive. */
	to?: number;
	/** The text has a filter of the server search that the index cannot apply, such as `is:pinned`: no local hit matches it. */
	serverOnly?: true;
};

// The server search filters that the index has no data for (`parseMessageSearchQuery` of the server).
const SERVER_ONLY_FILTERS = [
	/mention:[a-z0-9.\-_]+/i,
	/has:star|has:url|has:link|is:pinned|has:pin|has:location|has:map|label:*"[^"]*[^\s"][^"]*"|(?:file-desc|file-title):"[^"]*[^\s"][^"]*"|(?:label|file-desc|file-title):"?[^\s"]/,
];
// The order of the server search. The list of an encrypted room is always newest first.
const ORDER_FILTER = /(?:order|sort):(?:ascending|ascend|asc|descending|descend|desc)/g;

/** The search text without the order filter, so the server search returns the newest hits as the local search does. */
export const withoutSearchOrder = (searchText: string): string => searchText.replace(ORDER_FILTER, ' ').replace(/\s+/g, ' ').trim();

// Day-month-year, the only date format of the server message search.
const DATE = String.raw`(\d{1,2})[\/\.-](\d{1,2})[\/\.-](\d{4})`;

type DateParts = [string, string, string];

type LocalSearchQueryOptions = {
	/** The `utcOffset` of the user, in hours, as the server message search reads it from the user. */
	utcOffset?: number;
};

/** The start of a day in the user's time zone. `utcOffset` is in hours, positive east of UTC. */
const startOfDay = ([day, month, year]: DateParts, utcOffset: number, addDays = 0) =>
	Date.UTC(parseInt(year, 10), parseInt(month, 10) - 1, parseInt(day, 10) + addDays) - utcOffset * 60 * 60 * 1000;

/**
 * Reads the filters of the server message search (`from:`, `before:`, `after:`, `on:`) from a local search text, in the
 * user's time zone. The last `before:` and the last `after:` win, and an `on:` replaces both. The order filter is dropped.
 */
export const parseLocalSearchQuery = (searchText: string, { utcOffset = 0 }: LocalSearchQueryOptions = {}): LocalSearchQuery => {
	const usernames: string[] = [];
	let fromSelf = false;
	let from: number | undefined;
	let to: number | undefined;

	const serverOnly = SERVER_ONLY_FILTERS.some((filter) => filter.test(searchText));
	const text = withoutSearchOrder(searchText)
		.replace(/from:([a-z0-9.\-_]+)/gi, (_, username: string) => {
			// The server resolves only a lowercase `me` to the user. `from:Me` is a filter on a user named so.
			if (username === 'me') {
				fromSelf = true;
				return '';
			}
			const name = username.toLowerCase();
			if (!usernames.includes(name)) usernames.push(name);
			return '';
		})
		.replace(new RegExp(`before:${DATE}`, 'g'), (_, ...parts: DateParts) => {
			to = startOfDay(parts, utcOffset);
			return '';
		})
		.replace(new RegExp(`after:${DATE}`, 'g'), (_, ...parts: DateParts) => {
			from = startOfDay(parts, utcOffset, 1);
			return '';
		})
		.replace(new RegExp(`on:${DATE}`, 'g'), (_, ...parts: DateParts) => {
			from = startOfDay(parts, utcOffset);
			to = startOfDay(parts, utcOffset, 1) - 1;
			return '';
		})
		.replace(/\s+/g, ' ')
		.trim();

	return {
		text,
		usernames,
		...(fromSelf ? { fromSelf: true as const } : {}),
		...(from !== undefined && { from }),
		...(to !== undefined && { to }),
		...(serverOnly ? { serverOnly: true as const } : {}),
	};
};
