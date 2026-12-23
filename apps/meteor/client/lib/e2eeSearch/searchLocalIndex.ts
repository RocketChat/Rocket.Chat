import type { E2EESearchHit, E2EESearchRecentCursor, E2EESearchRecentQuery, ISearchIndexBackend } from '@rocket.chat/desktop-api';

import { parseLocalSearchQuery } from './parseLocalSearchQuery';

/** The most hits that one index call returns (`MAX_SEARCH_LIMIT` of the index). */
const INDEX_PAGE_LIMIT = 100;
/** The most hits that a local search lists: the result list asks for more as the user scrolls, up to this. */
export const MAX_LOCAL_SEARCH_LIMIT = 1000;
/** The most index pages that a search with a filter on the hits reads: few hits can match, and each page is a bridge call. */
const MAX_FILTERED_PAGES = 20;

type LocalSearchParams = {
	searchText: string;
	rid: string;
	limit: number;
	/** The logged-in user, for `from:me`. */
	self?: { uid: string };
	/** Finds the user id of a username in the data that the client has already loaded. It sends no request. */
	resolveUid?: (username: string) => string | undefined;
	/** The `utcOffset` of the logged-in user, which sets the day boundaries of the date filters. */
	utcOffset?: number;
	/** Stops reading pages when the search is replaced by another one. */
	signal?: AbortSignal;
};

const clampLimit = (limit: number) => Math.min(Math.max(1, limit), MAX_LOCAL_SEARCH_LIMIT);

/** The longest text that the desktop index accepts, in words (its `MAX_QUERY_TOKENS`) and in characters (`MAX_QUERY_TEXT_LENGTH`). */
const MAX_QUERY_WORDS = 16;
const MAX_QUERY_LENGTH = 1024;
/**
 * The word split of the desktop index (`queryWords`), so the cut text has no more words than it counts: marks and
 * private-use characters stay in their word, and emoji variation selectors split words.
 */
const NON_WORD = /[^\p{L}\p{N}\p{M}\p{Co}]+|[\uFE0E\uFE0F]+/u;
/** The desktop index drops a query word with no letter, digit or private-use character. */
const COUNTED_WORD = /[\p{L}\p{N}\p{Co}]/u;

/** A longer text is cut to its first words: the index refuses it, and the hits of its first 16 words still contain the message. */
const toIndexText = (text: string): string => {
	const words = text
		.normalize('NFKC')
		.split(NON_WORD)
		.filter((word) => COUNTED_WORD.test(word));
	if (words.length <= MAX_QUERY_WORDS && text.length <= MAX_QUERY_LENGTH) return text;
	return words.slice(0, MAX_QUERY_WORDS).join(' ').slice(0, MAX_QUERY_LENGTH);
};

/** Reads the index newest first, each page after the last hit of the one before, so hits that share a time are all listed. */
const searchByCursor = async (
	searchRecentPage: NonNullable<ISearchIndexBackend['searchRecentPage']>,
	query: E2EESearchRecentQuery,
	{
		wanted,
		filtersHits,
		isKept,
		signal,
	}: { wanted: number; filtersHits: boolean; isKept: (hit: E2EESearchHit) => boolean; signal?: AbortSignal },
): Promise<E2EESearchHit[]> => {
	const kept: E2EESearchHit[] = [];
	const seen = new Set<string>();
	let cursor: E2EESearchRecentCursor | undefined;
	for (let pagesRead = 1; ; pagesRead++) {
		signal?.throwIfAborted();
		const page = await searchRecentPage({
			...query,
			limit: filtersHits ? INDEX_PAGE_LIMIT : Math.min(INDEX_PAGE_LIMIT, wanted - kept.length),
			...(cursor && { cursor }),
		});
		// A message that the index stored again while the pages are read makes a page repeat hits, also a full page of them.
		for (const hit of page.hits) {
			if (seen.has(hit.id)) continue;
			seen.add(hit.id);
			if (isKept(hit)) kept.push(hit);
		}
		const { nextCursor } = page;
		if (!nextCursor || kept.length >= wanted || (filtersHits && pagesRead >= MAX_FILTERED_PAGES)) break;
		if (nextCursor.ts === cursor?.ts && nextCursor.id === cursor.id) break;
		cursor = nextCursor;
	}
	return kept.slice(0, wanted);
};

/**
 * Searches the local index of decrypted messages in one room, newest first, with no request to the server. The text can
 * carry the filters of the server search, also with no words.
 */
export const searchLocalIndex = async (
	backend: ISearchIndexBackend,
	{ searchText, rid, limit, self, resolveUid, utcOffset, signal }: LocalSearchParams,
): Promise<E2EESearchHit[]> => {
	const parsed = parseLocalSearchQuery(searchText, { utcOffset });
	const { usernames, fromSelf, from, to } = parsed;
	if (parsed.serverOnly) return [];
	const text = toIndexText(parsed.text);
	// A text with only filters goes to the index with an empty text, and the index lists the newest messages of the filters.
	if (!text && usernames.length === 0 && !fromSelf && from === undefined && to === undefined) return [];

	const uids = new Set<string>();
	const unresolved = new Set<string>();
	if (fromSelf) {
		if (self) uids.add(self.uid);
		else unresolved.add('me');
	}
	for (const username of usernames) {
		const uid = resolveUid?.(username);
		if (uid) uids.add(uid);
		else unresolved.add(username);
	}

	const byAuthor = uids.size > 0 || unresolved.size > 0;
	// One author goes to the index as a filter. More authors need a filter on the hits.
	const singleUid = byAuthor && uids.size === 1 && unresolved.size === 0 ? [...uids][0] : undefined;
	const singleUsername = byAuthor && uids.size === 0 && unresolved.size === 1 ? [...unresolved][0] : undefined;
	const filtersHits = byAuthor && !singleUid && !singleUsername;
	const wanted = clampLimit(limit);

	const isKept = (hit: E2EESearchHit) =>
		hit.rid === rid &&
		(!filtersHits ||
			(hit.uid !== undefined && uids.has(hit.uid)) ||
			(hit.username !== undefined && unresolved.has(hit.username.toLowerCase())));

	const query = {
		text,
		rid,
		...(singleUid && { uid: singleUid }),
		...(singleUsername && { username: singleUsername }),
		...(from !== undefined && { from }),
		...(to !== undefined && { to }),
	};

	if (backend.searchRecentPage) {
		return searchByCursor(backend.searchRecentPage.bind(backend), query, { wanted, filtersHits, isKept, signal });
	}

	// Desktop versions without cursor paging page by time only, so a millisecond with more than one page of hits is cut.
	const kept: E2EESearchHit[] = [];
	const seen = new Set<string>();
	let pageTo = to;
	for (let first = true, pagesRead = 1; ; first = false, pagesRead++) {
		signal?.throwIfAborted();
		// After the first page, a full index page: the inclusive time bound reads some hits of the last page again.
		const pageLimit = filtersHits || !first ? INDEX_PAGE_LIMIT : Math.min(INDEX_PAGE_LIMIT, wanted);
		const page = await backend.search({
			...query,
			order: 'recent',
			limit: pageLimit,
			...(pageTo !== undefined && { to: pageTo }),
		});

		let oldest = Number.POSITIVE_INFINITY;
		let fresh = 0;
		for (const hit of page) {
			oldest = Math.min(oldest, hit.ts);
			if (seen.has(hit.id)) continue;
			seen.add(hit.id);
			fresh++;
			if (isKept(hit)) kept.push(hit);
		}

		if (kept.length >= wanted || page.length < pageLimit || (filtersHits && pagesRead >= MAX_FILTERED_PAGES)) break;

		// The time bound is inclusive, so the next page starts at the oldest time again, unless that page brought nothing new.
		pageTo = fresh > 0 ? oldest : oldest - 1;
		if (from !== undefined && pageTo < from) break;
	}

	return kept.slice(0, wanted);
};
