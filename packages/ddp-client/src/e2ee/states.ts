export type E2EEState = 'NOT_STARTED' | 'DISABLED' | 'LOADING_KEYS' | 'READY' | 'SAVE_PASSWORD' | 'ENTER_PASSWORD' | 'ERROR';

export const isE2EEReady = (state: E2EEState): boolean => state === 'READY' || state === 'SAVE_PASSWORD';

export type E2ERoomState =
	| 'NOT_STARTED'
	| 'DISABLED'
	| 'ESTABLISHING'
	| 'CREATING_KEYS'
	| 'WAITING_KEYS'
	| 'KEYS_RECEIVED'
	| 'READY'
	| 'ERROR';
