import type { ISearchIndexBackend } from '@rocket.chat/desktop-api';

const backendMethods = [
	'open',
	'upsert',
	'remove',
	'removeRoom',
	'listRooms',
	'search',
	'getRoomState',
	'setRoomState',
	'stats',
	'wipe',
] as const satisfies readonly (keyof ISearchIndexBackend)[];

const isSearchIndexBackend = (bridge: unknown): bridge is ISearchIndexBackend =>
	typeof bridge === 'object' &&
	bridge !== null &&
	backendMethods.every((method) => typeof (bridge as Record<string, unknown>)[method] === 'function');

/** Returns the desktop app's local search index, or `undefined` when this desktop version offers no complete one. */
export const getDesktopSearchIndexBackend = (): ISearchIndexBackend | undefined => {
	const bridge = typeof window === 'undefined' ? undefined : window.RocketChatDesktop?.e2eeSearch;
	if (!isSearchIndexBackend(bridge)) return undefined;
	const { getSettings, onSettingsChange, indexRoom, setRoomNames, openSettings } = bridge;

	return {
		open: (scope) => bridge.open(scope),
		upsert: (docs) => bridge.upsert(docs),
		remove: (ids) => bridge.remove(ids),
		removeRoom: (rid) => bridge.removeRoom(rid),
		listRooms: () => bridge.listRooms(),
		search: (query) => bridge.search(query),
		getRoomState: (rid) => bridge.getRoomState(rid),
		setRoomState: (rid, state) => bridge.setRoomState(rid, state),
		stats: () => bridge.stats(),
		wipe: (scope) => (scope ? bridge.wipe(scope) : bridge.wipe()),
		...(typeof bridge.close === 'function' && { close: () => bridge.close?.() ?? Promise.resolve() }),
		...(typeof bridge.onIndexEvent === 'function' && {
			onIndexEvent: (listener: Parameters<NonNullable<ISearchIndexBackend['onIndexEvent']>>[0]) =>
				bridge.onIndexEvent?.(listener) ?? (() => undefined),
		}),
		...(getSettings && { getSettings: (userId: string) => getSettings.call(bridge, userId) }),
		...(onSettingsChange && {
			onSettingsChange: (listener: Parameters<typeof onSettingsChange>[0]) => onSettingsChange.call(bridge, listener),
		}),
		...(indexRoom && { indexRoom: (rid: string) => indexRoom.call(bridge, rid) }),
		...(setRoomNames && { setRoomNames: (rooms: Parameters<typeof setRoomNames>[0]) => setRoomNames.call(bridge, rooms) }),
		...(openSettings && { openSettings: () => openSettings.call(bridge) }),
	};
};
