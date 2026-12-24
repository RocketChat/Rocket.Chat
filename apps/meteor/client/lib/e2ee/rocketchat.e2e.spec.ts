import type { IRoom } from '@rocket.chat/core-typings';
import { Emitter } from '@rocket.chat/emitter';
import { imperativeModal } from '@rocket.chat/ui-client';
import type { SubscriptionWithRoom } from '@rocket.chat/ui-contexts';

import { createFakeSubscription } from '../../../tests/mocks/data';
import { Rooms, Subscriptions } from '../../stores';
import * as banners from '../banners';
import { sdk } from '../SDKClient';
import { dispatchToastMessage } from '../toast';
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

jest.mock('../SDKClient', () => ({
	sdk: { rest: { post: jest.fn() } },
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
		await e2e.stopClient();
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

describe('E2E onE2EEReady', () => {
	afterEach(async () => {
		await e2e.stopClient();
		jest.restoreAllMocks();
	});

	it('follows the subscriptions and keeps distributing keys when the first requests fail', async () => {
		jest.useFakeTimers();
		jest.spyOn(e2e, 'getUserId').mockReturnValue('me');
		jest.spyOn(e2e, 'handleAsyncE2EESuggestedKey').mockRejectedValue(new Error('network'));
		jest.spyOn(e2e, 'getSample').mockResolvedValue(['room-1']);
		jest.spyOn(Rooms.state, 'filter').mockReturnValue([{ _id: 'room-1' }] as IRoom[]);
		const observe = jest.spyOn(e2e, 'observeSubscriptions').mockImplementation();
		(sdk.rest as any).get = jest.fn().mockRejectedValue(new Error('network'));

		await e2e.onE2EEReady();
		expect(observe).toHaveBeenCalledTimes(1);
		expect(sdk.rest.get).toHaveBeenCalledTimes(1);

		await jest.advanceTimersByTimeAsync(10000);
		expect(sdk.rest.get).toHaveBeenCalledTimes(2);
		jest.useRealTimers();
	});

	it('stays stopped when the client stops while a request is failing', async () => {
		jest.spyOn(e2e, 'handleAsyncE2EESuggestedKey').mockImplementation(async () => {
			await e2e.stopClient();
			throw new Error('unauthorized');
		});
		const distribute = jest.spyOn(e2e, 'initiateKeyDistribution');
		const observe = jest.spyOn(e2e, 'observeSubscriptions').mockImplementation();

		await e2e.onE2EEReady();

		expect(distribute).not.toHaveBeenCalled();
		expect(observe).not.toHaveBeenCalled();
	});
});

describe('E2E.onSubscriptionChanged', () => {
	afterEach(() => {
		jest.restoreAllMocks();
	});

	it('imports a suggested key only when the user has no room key', async () => {
		const e2eRoom = {
			importSuggestedKey: jest.fn().mockResolvedValue(true),
			keyReceived: jest.fn(),
			resume: jest.fn(),
			isSupportedRoomType: () => true,
			isWaitingKeys: () => false,
			isReady: () => false,
		};
		jest.spyOn(e2e, 'getInstanceByRoomId').mockResolvedValue(e2eRoom as unknown as E2ERoom);
		jest.spyOn(e2e, 'acceptSuggestedKey').mockResolvedValue(undefined);
		const subscription = {
			...createFakeSubscription({ rid: 'room-1' }),
			encrypted: true,
			E2ESuggestedKey: 'suggested',
		} as SubscriptionWithRoom;

		await e2e.onSubscriptionChanged({ ...subscription, E2EKey: 'room key' });
		expect(e2eRoom.importSuggestedKey).not.toHaveBeenCalled();

		await e2e.onSubscriptionChanged({ ...subscription, E2EKey: undefined });
		expect(e2eRoom.importSuggestedKey).toHaveBeenCalledWith('suggested');
	});
});

describe('E2E with a subscription whose room has not loaded', () => {
	const missing = createFakeSubscription({ rid: 'missing-room' }) as SubscriptionWithRoom;

	beforeEach(() => {
		(e2e as unknown as { userId: string }).userId = 'user-1';
		jest.spyOn(Subscriptions.state, 'filter').mockReturnValue([{ ...missing, encrypted: true }]);
	});

	afterEach(async () => {
		await e2e.stopClient();
		jest.restoreAllMocks();
	});

	it('does not wait for the room to decrypt the last messages', async () => {
		await expect(e2e.decryptSubscriptions()).resolves.toBeUndefined();
	});

	it('stops waiting for the room when the client stops', async () => {
		const instance = e2e.getInstanceByRoomId('missing-room');

		await e2e.stopClient();

		await expect(instance).resolves.toBeNull();
	});

	it('refuses to send when the client stops before it has the room', async () => {
		const instance = e2e.getInstanceToSend('missing-room');

		await e2e.stopClient();

		await expect(instance).rejects.toThrow('session ended');
	});

	it('sends without encryption when there is no session', async () => {
		await e2e.stopClient();

		await expect(e2e.getInstanceToSend('missing-room')).resolves.toBeNull();
	});
});
