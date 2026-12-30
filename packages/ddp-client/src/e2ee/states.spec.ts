import { canResetE2ERoomKey, getE2EEBlockReason, isE2ERoomKeyPending, type E2EEState, type E2ERoomState } from './states';

const states: E2EEState[] = ['NOT_STARTED', 'DISABLED', 'LOADING_KEYS', 'READY', 'SAVE_PASSWORD', 'ENTER_PASSWORD', 'ERROR'];
const roomStates: (E2ERoomState | undefined)[] = [
	undefined,
	'NOT_STARTED',
	'DISABLED',
	'ESTABLISHING',
	'CREATING_KEYS',
	'WAITING_KEYS',
	'KEYS_RECEIVED',
	'READY',
	'ERROR',
];

describe('getE2EEBlockReason', () => {
	it.each(roomStates)('puts the password of the user before the key of a room that is %s', (roomState) => {
		expect(getE2EEBlockReason('SAVE_PASSWORD', roomState)).toBe('save-password');
		expect(getE2EEBlockReason('ENTER_PASSWORD', roomState)).toBe('enter-password');
	});

	it.each(states.filter((state) => state !== 'SAVE_PASSWORD' && state !== 'ENTER_PASSWORD'))(
		'blocks only the rooms that wait for their key when the session is %s',
		(state) => {
			expect(roomStates.filter((roomState) => getE2EEBlockReason(state, roomState))).toEqual(['WAITING_KEYS']);
			expect(getE2EEBlockReason(state, 'WAITING_KEYS')).toBe('waiting-keys');
		},
	);

	it('asks to update the app when it does not know the type of the room key', () => {
		expect(getE2EEBlockReason('READY', 'UNSUPPORTED_KEY')).toBe('update-app');
		expect(canResetE2ERoomKey('READY', 'UNSUPPORTED_KEY')).toBe(false);
	});

	it('asks for the password, or lets the user reset the room key, when the user misses the key that opens it', () => {
		expect(getE2EEBlockReason('READY', 'WAITING_USER_KEY')).toBe('enter-password');
		expect(canResetE2ERoomKey('READY', 'WAITING_USER_KEY')).toBe(true);
	});
});

it('waits for the key in every state before the room is ready, unless its encryption is off', () => {
	expect(roomStates.filter(isE2ERoomKeyPending)).toEqual([
		'NOT_STARTED',
		'ESTABLISHING',
		'CREATING_KEYS',
		'WAITING_KEYS',
		'KEYS_RECEIVED',
		'ERROR',
	]);
});

describe('canResetE2ERoomKey', () => {
	it.each(['READY', 'SAVE_PASSWORD'] as const)('needs a room without a usable key when the session is %s', (state) => {
		expect(roomStates.filter((roomState) => canResetE2ERoomKey(state, roomState))).toEqual([
			'NOT_STARTED',
			'DISABLED',
			'WAITING_KEYS',
			'ERROR',
		]);
	});

	it.each(states.filter((state) => state !== 'READY' && state !== 'SAVE_PASSWORD'))(
		'needs the keys of the user, which are missing when the session is %s',
		(state) => {
			expect(roomStates.some((roomState) => canResetE2ERoomKey(state, roomState))).toBe(false);
		},
	);
});
