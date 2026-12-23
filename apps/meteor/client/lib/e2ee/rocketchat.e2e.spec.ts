import { Emitter } from '@rocket.chat/emitter';
import { imperativeModal } from '@rocket.chat/ui-client';
import type { SubscriptionWithRoom } from '@rocket.chat/ui-contexts';

import { createFakeSubscription } from '../../../tests/mocks/data';
import * as banners from '../banners';
import { getStoredItem, STORAGE_KEYS } from '../sdk/storage';
import { sdk } from '../SDKClient';
import { dispatchToastMessage } from '../toast';
import { Keychain } from './keychain';
import { e2e } from './rocketchat.e2e';
import type { E2ERoom } from './rocketchat.e2e.room';

jest.mock('@rocket.chat/ui-client', () => ({
	...jest.requireActual('@rocket.chat/ui-client'),
	imperativeModal: {
		open: jest.fn(() => ({ close: jest.fn() })),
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

jest.mock('../SDKClient', () => ({
	sdk: { rest: { get: jest.fn(), post: jest.fn() } },
}));

jest.mock('../banners', () => ({
	open: jest.fn(),
}));

describe('Native encryption recovery', () => {
	const getModal = () => {
		const { calls, results } = (imperativeModal.open as jest.Mock).mock;
		return { ...calls.at(-1)[0].props, close: results.at(-1)?.value.close };
	};
	const fetchKeys = sdk.rest.get as jest.Mock;
	const post = sdk.rest.post as jest.Mock;
	const keys = { public_key: 'public', private_key: 'encrypted' };

	beforeEach(() => {
		Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
		jest.spyOn(e2e, 'onE2EEReady').mockResolvedValue(undefined);
		post.mockResolvedValue(undefined);
		fetchKeys.mockResolvedValue(keys);
	});

	afterEach(() => {
		e2e.stopClient();
		Reflect.deleteProperty(window, 'isSecureContext');
		jest.restoreAllMocks();
		jest.clearAllMocks();
	});

	it('keeps entry available to room and security actions after a dismissal or failed import', async () => {
		const requested = Promise.withResolvers<void>();
		e2e.once('ENTER_PASSWORD', () => requested.resolve());
		void e2e.startClient('user-1');
		await requested.promise;
		expect(banners.open).not.toHaveBeenCalled();
		e2e.decodePrivateKeyFlow();
		const first = getModal();
		first.onCancel();
		expect(first.close).toHaveBeenCalledTimes(1);
		expect(dispatchToastMessage).toHaveBeenCalledWith({ type: 'info', message: 'End_To_End_Encryption_Not_Enabled' });
		expect(e2e.getState()).toBe('ENTER_PASSWORD');

		e2e.decodePrivateKeyFlow();
		const retry = getModal();
		jest.spyOn(Keychain.prototype, 'decryptKey').mockResolvedValue('{}');
		await expect(retry.onConfirm('test input', new AbortController().signal)).rejects.toThrow();
		expect(e2e.getState()).toBe('ENTER_PASSWORD');
		expect(e2e.privateKey).toBeUndefined();
		expect(getStoredItem(STORAGE_KEYS.E2EE_PRIVATE_KEY)).toBeNull();
		expect(dispatchToastMessage).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'success' }));
		expect(post).not.toHaveBeenCalled();
	});

	it('does not resume an old login when its pending key lookup returns', async () => {
		const lookup = Promise.withResolvers<typeof keys>();
		fetchKeys.mockReturnValueOnce(lookup.promise);
		const starting = e2e.startClient('user-1');
		e2e.stopClient();
		lookup.resolve(keys);
		await starting;
		expect(e2e.getState()).toBe('DISABLED');
		expect(post).not.toHaveBeenCalled();
	});

	it('does not restart a signed-out client during an account switch', async () => {
		await e2e.startClient('user-1');
		const switching = e2e.startClient('user-2');
		e2e.stopClient();
		await switching;
		expect(e2e.getState()).toBe('DISABLED');
		expect(e2e.privateKey).toBeUndefined();
	});

	it('does not advertise a new password until the server has accepted the keys', async () => {
		fetchKeys.mockResolvedValueOnce({});
		const saving = Promise.withResolvers<void>();
		const stored = Promise.withResolvers<void>();
		post.mockResolvedValueOnce(undefined).mockImplementationOnce(() => {
			saving.resolve();
			return stored.promise;
		});
		const starting = e2e.startClient('user-1');
		await saving.promise;
		expect(e2e.getState()).toBe('LOADING_KEYS');
		expect(e2e.isReady()).toBe(false);
		stored.reject(new Error('offline'));
		await expect(starting).rejects.toThrow('offline');
		expect(e2e.getState()).toBe('ERROR');
		await e2e.startClient('user-1');
		expect(e2e.getState()).toBe('SAVE_PASSWORD');
	});

	it('preserves pending save on disable and makes the same password available to the room on re-enable', async () => {
		fetchKeys.mockResolvedValueOnce({});
		await e2e.startClient('user-1');
		const password = getStoredItem(STORAGE_KEYS.E2EE_RANDOM_PASSWORD);
		if (!password) throw new Error('Expected a pending encryption password');
		expect(e2e.getState()).toBe('SAVE_PASSWORD');
		expect(banners.open).not.toHaveBeenCalled();
		e2e.openSaveE2EEPasswordModal(password);
		const oldDialog = getModal();
		e2e.disableClient();
		expect(oldDialog.close).toHaveBeenCalled();
		expect(e2e.getState()).toBe('DISABLED');

		await e2e.startClient('user-1');
		expect(e2e.getState()).toBe('SAVE_PASSWORD');
		oldDialog.onConfirm();
		expect(getStoredItem(STORAGE_KEYS.E2EE_RANDOM_PASSWORD)).toBe(password);
		e2e.openSaveE2EEPasswordModal(password);
		const dialog = getModal();
		expect(dialog.randomPassword).toBe(password);
		dialog.onConfirm();
		expect(e2e.getState()).toBe('READY');
		expect(getStoredItem(STORAGE_KEYS.E2EE_RANDOM_PASSWORD)).toBeNull();
		expect(dialog.close).toHaveBeenCalledTimes(1);
	});
});

describe('E2E requestSubscriptionKeys', () => {
	afterEach(() => {
		jest.clearAllMocks();
	});

	it('should share one request between concurrent callers', async () => {
		let resolve!: () => void;
		(sdk.rest.post as jest.Mock).mockReturnValueOnce(
			new Promise<void>((r) => {
				resolve = r;
			}),
		);

		const first = e2e.requestSubscriptionKeys();
		const second = e2e.requestSubscriptionKeys();
		resolve();
		await Promise.all([first, second]);

		expect(sdk.rest.post).toHaveBeenCalledTimes(1);
		expect(sdk.rest.post).toHaveBeenCalledWith('/v1/e2e.requestSubscriptionKeys');
	});

	it('should send a new request after the previous one settles', async () => {
		(sdk.rest.post as jest.Mock).mockResolvedValue({});

		await e2e.requestSubscriptionKeys();
		await e2e.requestSubscriptionKeys();

		expect(sdk.rest.post).toHaveBeenCalledTimes(2);
	});

	it('should send a new request after the previous one fails', async () => {
		(sdk.rest.post as jest.Mock).mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce({});

		await expect(e2e.requestSubscriptionKeys()).rejects.toThrow('network');
		await e2e.requestSubscriptionKeys();

		expect(sdk.rest.post).toHaveBeenCalledTimes(2);
	});

	it('should not share the request of the previous user after stopClient', async () => {
		let resolvePrevious!: () => void;
		let resolveNext!: () => void;
		(sdk.rest.post as jest.Mock)
			.mockReturnValueOnce(
				new Promise<void>((r) => {
					resolvePrevious = r;
				}),
			)
			.mockReturnValueOnce(
				new Promise<void>((r) => {
					resolveNext = r;
				}),
			);

		const previousUser = e2e.requestSubscriptionKeys();
		e2e.stopClient();
		const nextUser = e2e.requestSubscriptionKeys();
		expect(sdk.rest.post).toHaveBeenCalledTimes(2);

		// The request of the previous user settles first. The next user still shares its own request.
		resolvePrevious();
		await previousUser;
		const sameUser = e2e.requestSubscriptionKeys();
		expect(sdk.rest.post).toHaveBeenCalledTimes(2);

		resolveNext();
		await Promise.all([nextUser, sameUser]);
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
	});

	it('should refuse to start on a page that is not served over HTTPS', async () => {
		Object.defineProperty(window, 'isSecureContext', { value: false, configurable: true });

		await expect(e2e.startClient('user-1')).rejects.toThrow('secure contexts');
	});
});
