import type { ISearchIndexBackend } from '@rocket.chat/desktop-api';

/** The index members that the web client needs. A desktop version without one of them offers no usable index. */
export const searchIndexMethods = [
	'open',
	'upsert',
	'remove',
	'removeRoom',
	'listRooms',
	'search',
	'getRoomState',
	'setRoomState',
] as const satisfies readonly (keyof ISearchIndexBackend)[];

const isSearchIndexBackend = (bridge: unknown): bridge is ISearchIndexBackend =>
	typeof bridge === 'object' &&
	bridge !== null &&
	searchIndexMethods.every((method) => typeof (bridge as Record<string, unknown>)[method] === 'function');

/** Returns the desktop app's local search index, or `undefined` when this desktop version offers no complete one. */
export const getSearchIndexBackend = (): ISearchIndexBackend | undefined => {
	const bridge = typeof window === 'undefined' ? undefined : window.RocketChatDesktop?.e2eeSearch;
	return isSearchIndexBackend(bridge) ? bridge : undefined;
};
