import { Emitter } from '@rocket.chat/emitter';
import { imperativeModal } from '@rocket.chat/ui-client';
import type { SubscriptionWithRoom } from '@rocket.chat/ui-contexts';

import { createFakeRoom, createFakeSubscription } from '../../../tests/mocks/data';
import { Rooms } from '../../stores';
import * as banners from '../banners';
import { setStoredItem, STORAGE_KEYS } from '../sdk/storage';
import { sdk } from '../SDKClient';
import { settings } from '../settings';
import { dispatchToastMessage } from '../toast';
import * as RoomKeyWrap from './crypto/roomKeyWrap';
import { Keychain } from './keychain';
import { e2e } from './rocketchat.e2e';
import type { E2ERoom } from './rocketchat.e2e.room';

jest.mock('@rocket.chat/ui-client', () => ({
	...jest.requireActual('@rocket.chat/ui-client'),
	imperativeModal: {
		open: jest.fn(),
		close: jest.fn(),
	},
}));

jest.mock('../../../client/lib/getUserAvatarURL', () => ({
	getUserAvatarURL: jest.fn(),
}));

jest.mock('../../../lib/i18n', () => ({
	t: (key: string) => key,
}));

jest.mock('../toast', () => ({
	dispatchToastMessage: jest.fn(),
}));

jest.mock('../banners', () => ({
	closeById: jest.fn(),
	open: jest.fn(),
}));

describe('E2E password modal', () => {
	const getModalProps = () => (imperativeModal.open as jest.Mock).mock.calls.at(-1)?.[0].props;

	afterEach(() => {
		jest.restoreAllMocks();
		jest.clearAllMocks();
	});

	it('keeps the E2EE alert open when the modal header close button is used', () => {
		e2e.openEnterE2EEPasswordModal(jest.fn());

		getModalProps().onClose();

		expect(imperativeModal.close).toHaveBeenCalledTimes(1);
		expect(banners.closeById).not.toHaveBeenCalled();
	});

	it('dismisses the E2EE alert when the user explicitly cancels entering the password', () => {
		e2e.openEnterE2EEPasswordModal(jest.fn());

		getModalProps().onCancel();

		expect(dispatchToastMessage).toHaveBeenCalledWith({ type: 'info', message: 'End_To_End_Encryption_Not_Enabled' });
		expect(imperativeModal.close).toHaveBeenCalledTimes(1);
		expect(banners.closeById).toHaveBeenCalledWith('e2e');
	});

	it('dismisses the E2EE alert after the password is entered successfully', async () => {
		const onEnterE2EEPassword = jest.fn().mockResolvedValue(undefined);

		e2e.openEnterE2EEPasswordModal(onEnterE2EEPassword);

		await getModalProps().onConfirm('password');

		expect(onEnterE2EEPassword).toHaveBeenCalledWith('password');
		expect(dispatchToastMessage).toHaveBeenCalledWith({ type: 'success', message: 'E2E_encryption_enabled' });
		expect(imperativeModal.close).toHaveBeenCalledTimes(1);
		expect(banners.closeById).toHaveBeenCalledWith('e2e');
	});
});

describe('E2E.decryptSubscription', () => {
	afterEach(() => {
		jest.restoreAllMocks();
	});

	it('should wait for the room keys before decrypting the last message', async () => {
		const e2eRoom = Object.assign(new Emitter(), { isReady: () => false, decryptSubscription: jest.fn() });
		jest.spyOn(e2e, 'getInstanceByRoomId').mockResolvedValue(e2eRoom as unknown as E2ERoom);

		await e2e.decryptSubscription(createFakeSubscription({ rid: 'room-1' }) as SubscriptionWithRoom);

		expect(e2eRoom.decryptSubscription).not.toHaveBeenCalled();

		e2eRoom.emit('READY');

		expect(e2eRoom.decryptSubscription).toHaveBeenCalled();
	});
});

describe('E2E.startClient', () => {
	afterEach(() => {
		Reflect.deleteProperty(window, 'isSecureContext');
		jest.restoreAllMocks();
	});

	it('should refuse to start on a page that is not served over HTTPS', async () => {
		Object.defineProperty(window, 'isSecureContext', { value: false, configurable: true });

		await expect(e2e.startClient('user-1')).rejects.toThrow('secure contexts');
	});

	it('loads existing account keys without looking up the enrollment suite', async () => {
		Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
		jest.replaceProperty(e2e as unknown as { userId: string | false }, 'userId', false);
		const get = jest.spyOn(sdk.rest, 'get').mockResolvedValueOnce({ public_key: 'public', private_key: 'backup' });
		jest.spyOn(e2e, 'getKeysFromLocalStorage').mockReturnValue({ public_key: 'public', private_key: 'local-private' });
		const loadKeys = jest.spyOn(e2e, 'loadKeys').mockResolvedValue(undefined);
		jest.spyOn(e2e, 'setState').mockImplementation(() => undefined);

		await e2e.startClient('existing-user');

		expect(loadKeys).toHaveBeenCalledWith({ public_key: 'public', private_key: 'local-private' });
		expect(get.mock.calls).toEqual([['/v1/e2e.fetchMyKeys']]);
	});

	it('recovers a malformed cached private key from the server backup without enrolling again', async () => {
		const userId = 'recover-user';
		const password = 'test recovery password';
		Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
		jest.replaceProperty(e2e as unknown as { userId: string | false }, 'userId', false);
		const { publicKey, privateKey } = await RoomKeyWrap.generate('hpke-p521');
		const backup = await new Keychain(userId).encryptKey(privateKey, password);
		const get = jest.spyOn(sdk.rest, 'get').mockResolvedValueOnce({ public_key: publicKey, private_key: JSON.stringify(backup) });
		const post = jest.spyOn(sdk.rest, 'post');
		const prompt = jest.spyOn(e2e, 'requestPasswordAlert').mockImplementation((validate) => validate(password));
		jest.spyOn(e2e, 'onE2EEReady').mockResolvedValue(undefined);
		setStoredItem(STORAGE_KEYS.E2EE_PUBLIC_KEY, 'stale public key');
		setStoredItem(STORAGE_KEYS.E2EE_PRIVATE_KEY, '{broken');

		try {
			await e2e.startClient(userId);

			expect(prompt).toHaveBeenCalledTimes(1);
			expect(e2e.getKeysFromLocalStorage()).toEqual({ public_key: publicKey, private_key: privateKey });
			expect(e2e.getState()).toBe('READY');
			expect(get.mock.calls).toEqual([['/v1/e2e.fetchMyKeys']]);
			expect(post).not.toHaveBeenCalled();
		} finally {
			await e2e.stopClient();
		}
	});

	it('offers a retry that uses a fresh suite lookup after enrollment fails', async () => {
		Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
		jest.replaceProperty(e2e as unknown as { userId: string | false }, 'userId', false);
		const get = jest
			.spyOn(sdk.rest, 'get')
			.mockResolvedValueOnce({})
			.mockRejectedValueOnce(new Error('offline'))
			.mockResolvedValueOnce({})
			.mockResolvedValueOnce({ settings: [{ _id: 'E2E_New_Account_Key_Suite', value: 'hpke-p521' }] });
		const post = jest.spyOn(sdk.rest, 'post').mockResolvedValue({ success: true });
		const openAlert = jest.spyOn(e2e, 'openAlert');
		jest.spyOn(e2e, 'createRandomPassword').mockResolvedValue('test password');
		jest.spyOn(e2e, 'onE2EEReady').mockResolvedValue(undefined);

		try {
			await e2e.startClient('retry-user');

			expect(e2e.getState()).toBe('ERROR');
			expect(post).not.toHaveBeenCalled();
			await openAlert.mock.lastCall?.[0].action?.();

			expect(get.mock.calls.map(([endpoint]) => endpoint)).toEqual([
				'/v1/e2e.fetchMyKeys',
				'/v1/settings.public',
				'/v1/e2e.fetchMyKeys',
				'/v1/settings.public',
			]);
			expect(e2e.getState()).toBe('READY');
			expect(post).toHaveBeenCalledWith(
				'/v1/e2e.setUserPublicAndPrivateKeys',
				expect.objectContaining({ public_key: expect.stringContaining('"suite":"hpke-p521"') }),
			);
		} finally {
			await e2e.stopClient();
		}
	});
});

describe('E2E account key enrollment', () => {
	const settingId = 'E2E_New_Account_Key_Suite';

	afterEach(() => jest.restoreAllMocks());

	it('uses the suite returned by the server when the browser still has an older cached suite', async () => {
		jest.spyOn(settings, 'peek').mockReturnValue('rsa-2048');
		const get = jest.spyOn(sdk.rest, 'get').mockResolvedValueOnce({ settings: [{ _id: settingId, value: 'hpke-xwing' }] });
		const loadKeys = jest.spyOn(e2e, 'loadKeys').mockResolvedValue(undefined);
		const requestSubscriptionKeys = jest.spyOn(e2e, 'requestSubscriptionKeys').mockResolvedValue(undefined);

		await e2e.createAndLoadKeys();

		expect(get).toHaveBeenCalledWith('/v1/settings.public', { _id: settingId }, { cache: 'no-store' });
		expect(loadKeys).toHaveBeenCalledWith({
			public_key: expect.stringContaining('"suite":"hpke-xwing"'),
			private_key: expect.stringContaining('"suite":"hpke-xwing"'),
		});
		expect(requestSubscriptionKeys).toHaveBeenCalledTimes(1);
	});

	it('does not enroll an account if the server response omits the suite', async () => {
		jest.spyOn(sdk.rest, 'get').mockResolvedValueOnce({ settings: [] });
		const loadKeys = jest.spyOn(e2e, 'loadKeys').mockResolvedValue(undefined);
		const requestSubscriptionKeys = jest.spyOn(e2e, 'requestSubscriptionKeys').mockResolvedValue(undefined);

		await expect(e2e.createAndLoadKeys()).rejects.toThrow('E2EE account key suite is unavailable');

		expect(loadKeys).not.toHaveBeenCalled();
		expect(requestSubscriptionKeys).not.toHaveBeenCalled();
	});
});

describe('E2E room key synchronization', () => {
	const rid = 'room-key-sync';

	afterEach(() => {
		e2e.removeInstanceByRoomId(rid);
		Rooms.state.remove((room) => room._id === rid);
		jest.restoreAllMocks();
	});

	it('preserves a local reset until the room store reports a different key ID', async () => {
		jest.replaceProperty(e2e as unknown as { userId: string }, 'userId', 'user-1');
		const room = createFakeRoom({ _id: rid, t: 'p', encrypted: true, e2eKeyId: 'original-key' });
		Rooms.state.store(room);
		const instance = await e2e.getInstanceByRoomId(rid);
		expect(instance).not.toBeNull();
		if (!instance) {
			throw new Error('Expected an E2EE room instance');
		}

		instance.keyID = 'local-reset-key';
		instance.setState('ESTABLISHING');
		instance.setState('READY');
		await expect(e2e.getInstanceByRoomId(rid)).resolves.toMatchObject({ keyID: 'local-reset-key' });

		Rooms.state.store({ ...room, e2eKeyId: 'other-reset-key' });
		await expect(e2e.getInstanceByRoomId(rid)).resolves.toMatchObject({ keyID: 'other-reset-key', state: 'WAITING_KEYS' });
	});
});
