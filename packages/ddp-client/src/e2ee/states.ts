export type E2EEState = 'NOT_STARTED' | 'DISABLED' | 'LOADING_KEYS' | 'READY' | 'SAVE_PASSWORD' | 'ENTER_PASSWORD' | 'ERROR';

export const isE2EEReady = (state: E2EEState): boolean => state === 'READY' || state === 'SAVE_PASSWORD';

export type E2ERoomState =
	| 'NOT_STARTED'
	| 'DISABLED'
	| 'ESTABLISHING'
	| 'CREATING_KEYS'
	| 'WAITING_KEYS'
	| 'WAITING_USER_KEY'
	| 'UNSUPPORTED_KEY'
	| 'KEYS_RECEIVED'
	| 'READY'
	| 'ERROR';

export type E2EEUserAction = 'save-password' | 'enter-password';

export type E2EEBlockReason = E2EEUserAction | 'waiting-keys' | 'update-app';

/** `undefined` when the room can be shown, even if its key failed to load. */
export const getE2EEBlockReason = (state: E2EEState, roomState: E2ERoomState | undefined): E2EEBlockReason | undefined => {
	if (state === 'SAVE_PASSWORD') {
		return 'save-password';
	}

	if (state === 'ENTER_PASSWORD' || roomState === 'WAITING_USER_KEY') {
		return 'enter-password';
	}

	if (roomState === 'UNSUPPORTED_KEY') {
		return 'update-app';
	}

	return roomState === 'WAITING_KEYS' ? 'waiting-keys' : undefined;
};

/** Whether what is sent to an encrypted room goes unencrypted for now, because its key is not ready. */
export const isE2ERoomKeyPending = (roomState: E2ERoomState | undefined): boolean =>
	roomState !== undefined && roomState !== 'READY' && roomState !== 'DISABLED';

const STATES_WITHOUT_ROOM_KEY: readonly (E2ERoomState | undefined)[] = [
	'NOT_STARTED',
	'DISABLED',
	'ERROR',
	'WAITING_KEYS',
	'WAITING_USER_KEY',
];

export const canResetE2ERoomKey = (state: E2EEState, roomState: E2ERoomState | undefined): boolean =>
	isE2EEReady(state) && STATES_WITHOUT_ROOM_KEY.includes(roomState);
