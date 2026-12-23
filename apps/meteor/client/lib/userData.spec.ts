import { absoluteUrl } from './absoluteUrl';
import { createSearchIndexSyncTimeStore } from './e2eeSearch/searchIndexSyncTime';
import { clearStoredCredentials } from './sdk/ddpSdk';
import { STORAGE_KEYS } from './sdk/storage';
import { removeLocalUserData, synchronizeUserData } from './userData';

type StreamHandler = (data: { type: string; id: string }) => void;

let mockStreamHandler: StreamHandler | undefined;

jest.mock('./SDKClient', () => ({
	sdk: {
		stream: (_name: string, _args: unknown[], handler: StreamHandler) => {
			mockStreamHandler = handler;
			return { stop: jest.fn(), ready: () => Promise.resolve() };
		},
		rest: { get: jest.fn().mockResolvedValue({ success: true }) },
	},
}));

jest.mock('./sdk/ddpSdk', () => ({
	clearStoredCredentials: jest.fn(),
}));

describe('synchronizeUserData', () => {
	beforeEach(() => {
		mockStreamHandler = undefined;
		jest.mocked(clearStoredCredentials).mockClear();
		localStorage.clear();
	});

	it('clears native user data without losing pending Matrix cleanup or a separate session’s trust', () => {
		const pending = 'rc-matrix:retiring:["@one:rc","DEVICE"]';
		const pin = 'rc-matrix:["@two:rc","SECOND"]:trust:@peer:rc';
		localStorage.setItem(pending, '1');
		localStorage.setItem(pin, 'pinned');
		localStorage.setItem(STORAGE_KEYS.E2EE_PRIVATE_KEY, 'native-key');
		localStorage.setItem('composer_uploads_one_room', 'private draft');
		removeLocalUserData();
		expect(localStorage.getItem(STORAGE_KEYS.E2EE_PRIVATE_KEY)).toBeNull();
		expect(localStorage.getItem('composer_uploads_one_room')).toBeNull();
		expect(localStorage.getItem(pending)).toBe('1');
		expect(localStorage.getItem(pin)).toBe('pinned');
	});

	it('does not erase another tab’s new credentials when the old logout callback fires late', () => {
		localStorage.setItem(STORAGE_KEYS.USER_ID, 'uid-1');
		localStorage.setItem(STORAGE_KEYS.LOGIN_TOKEN, 'new');
		localStorage.setItem(STORAGE_KEYS.MATRIX_DEVICE, '["@one:rc","DEVICE"]');
		removeLocalUserData();
		expect(localStorage.getItem(STORAGE_KEYS.LOGIN_TOKEN)).toBe('new');
		expect(localStorage.getItem(STORAGE_KEYS.USER_ID)).toBe('uid-1');
		expect(localStorage.getItem(STORAGE_KEYS.MATRIX_DEVICE)).toBe('["@one:rc","DEVICE"]');
	});

	it('drops the session when the logged-in user is deleted, so nothing stale is left to log back in with', async () => {
		localStorage.setItem(STORAGE_KEYS.USER_ID, 'uid-1');

		await synchronizeUserData('uid-1');

		expect(mockStreamHandler).toBeDefined();
		mockStreamHandler?.({ type: 'removed', id: 'uid-1' });

		expect(clearStoredCredentials).toHaveBeenCalled();
	});

	it('ignores removal on the old stream after the same account has signed back in', async () => {
		localStorage.setItem(STORAGE_KEYS.USER_ID, 'uid-1');
		localStorage.setItem(STORAGE_KEYS.LOGIN_TOKEN, 'old');
		await synchronizeUserData('uid-1');
		localStorage.setItem(STORAGE_KEYS.LOGIN_TOKEN, 'new');
		mockStreamHandler?.({ type: 'removed', id: 'uid-1' });
		expect(clearStoredCredentials).not.toHaveBeenCalled();
	});

	it('leaves the session alone when the event belongs to a user that is no longer the one logged in', async () => {
		await synchronizeUserData('uid-1');
		// Another user logged in on this page in the meantime.
		localStorage.setItem(STORAGE_KEYS.USER_ID, 'uid-2');

		expect(mockStreamHandler).toBeDefined();
		mockStreamHandler?.({ type: 'removed', id: 'uid-1' });

		expect(clearStoredCredentials).not.toHaveBeenCalled();
	});
});

describe('removeLocalUserData', () => {
	beforeEach(() => {
		localStorage.clear();
	});

	it('clears the local data of the session but keeps the local search catch-up time of each user on this device', () => {
		localStorage.setItem(STORAGE_KEYS.USER_ID, 'uid-1');
		localStorage.setItem('private_key', 'secret');
		createSearchIndexSyncTimeStore(absoluteUrl(''), () => 'uid-1').write(1000);

		removeLocalUserData();

		expect(localStorage.getItem(STORAGE_KEYS.USER_ID)).toBeNull();
		expect(localStorage.getItem('private_key')).toBeNull();
		// The sealed index stays on the device after a logout, so its catch-up time stays with it.
		expect(createSearchIndexSyncTimeStore(absoluteUrl(''), () => 'uid-1').read()).toBe(1000);
	});
});
