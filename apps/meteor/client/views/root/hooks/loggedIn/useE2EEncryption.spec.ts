import type { IRoom } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, renderHook, waitFor } from '@testing-library/react';

import { createFakeMessage, createFakeSubscription, createFakeUser } from '../../../../../tests/mocks/data';
import type { ChatAPI } from '../../../../lib/chats/ChatAPI';
import { sendMessage } from '../../../../lib/chats/flows/sendMessage';
import { e2e } from '../../../../lib/e2ee';
import { sdk } from '../../../../lib/SDKClient';
import { Rooms, Subscriptions } from '../../../../stores';
import { useE2EEncryption } from './useE2EEncryption';

const mockUser = createFakeUser({ _id: 'alice', username: 'alice' });
let mockEnabled = true;

jest.mock('@rocket.chat/ui-contexts', () => ({
	...jest.requireActual('@rocket.chat/ui-contexts'),
	useSetting: (id: string, fallback: unknown) => (id === 'E2E_Enable' ? mockEnabled : fallback),
}));
jest.mock('../../../../../rocketchat.info', () => ({ Info: { version: '9.3.0' } }));
jest.mock('../../../../lib/SDKClient', () => ({ sdk: { rest: { get: jest.fn(), post: jest.fn() } } }));
jest.mock('../../../../lib/user', () => ({
	...jest.requireActual('../../../../lib/user'),
	getUserId: () => mockUser._id,
	getUser: () => mockUser,
}));
jest.mock('../../../../lib/sdk/ddpSdk', () => ({
	getDdpSdk: () => ({ connection: { status: 'connected', on: jest.fn() }, account: { onLogout: jest.fn() } }),
}));
jest.mock('../../../../lib/chats/flows/processTooLongMessage', () => ({ processTooLongMessage: async () => false }));
jest.mock('../../../../lib/chats/flows/afterSendMessageCallback', () => ({ afterSendMessageCallback: jest.fn() }));

const mockedGet = jest.mocked(sdk.rest.get) as jest.Mock;
const mockedPost = jest.mocked(sdk.rest.post) as jest.Mock;

/** Writes a message in the encrypted room, and returns what the client sends to the server. */
const trySending = async (msg: string): Promise<string> => {
	const chat = {
		composer: { clear: jest.fn(), uploads: { get: () => [] }, quotedMessages: { get: () => [] }, dismissAllQuotedMessages: jest.fn() },
		currentEditingMessage: { getMID: () => undefined },
		readStateManager: { clearUnreadMark: jest.fn() },
		data: {
			isSubscribedToRoom: async () => true,
			composeMessage: async () => createFakeMessage({ rid: 'room', msg }),
		},
	} as unknown as ChatAPI;
	await sendMessage(chat, { text: msg });
	return JSON.stringify(mockedPost.mock.calls.filter(([path]) => path === '/v1/chat.sendMessage'));
};

const renderEncryption = () => renderHook(() => useE2EEncryption(), { wrapper: mockAppRoot().withUser(mockUser).build() });

describe('useE2EEncryption', () => {
	beforeEach(() => {
		mockEnabled = true;
		Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
		const userKeys = {};
		mockedGet.mockImplementation(async (path: string) => (path === '/v1/e2e.fetchMyKeys' ? userKeys : { users: [] }));
		mockedPost.mockImplementation(async (path: string, params) => {
			if (path === '/v1/e2e.setUserPublicAndPrivateKeys') Object.assign(userKeys, params);
			return path === '/v1/chat.sendMessage' ? params : {};
		});
		Rooms.state.store({ _id: 'room', t: 'p', encrypted: true } as IRoom);
		Subscriptions.state.store(createFakeSubscription({ rid: 'room', t: 'p', encrypted: true, lastMessage: undefined }));
	});

	afterEach(async () => {
		await act(() => e2e.stopClient());
		Rooms.state.replaceAll([]);
		Subscriptions.state.replaceAll([]);
		jest.clearAllMocks();
		Reflect.deleteProperty(window, 'isSecureContext');
	});

	const encryptionReady = () =>
		waitFor(async () => {
			const room = await e2e.getInstanceByRoomId('room');
			if (!e2e.isReady() || !room?.isReady()) throw new Error('Encryption is not ready');
		});

	it('sends the text of an encrypted room encrypted', async () => {
		renderEncryption();
		await encryptionReady();
		(await e2e.getInstanceByRoomId('room'))?.resume();

		const sent = await trySending('my secret');

		expect(sent).toContain('ciphertext');
		expect(sent).not.toContain('my secret');
	});

	// This problem (ARCH-2938) is older than #44802. Whoever fixes it removes the `failing` mark.
	it.failing('does not send the text of an encrypted room in clear when encryption failed to start', async () => {
		jest.spyOn(console, 'error').mockImplementation();
		mockedGet.mockRejectedValue(new Error('network'));
		renderEncryption();
		await waitFor(() => expect(e2e.getState()).toBe('ERROR'));

		expect(await trySending('my secret')).not.toContain('my secret');
	});

	// This problem is older than #44802. Whoever fixes it removes the `failing` mark.
	it.failing('does not send the text in clear while a new encrypted room has no key yet', async () => {
		const keyStored = Promise.withResolvers<object>();
		mockedPost.mockImplementation((path: string, params) =>
			path === '/v1/e2e.setRoomKeyID' ? keyStored.promise : Promise.resolve(path === '/v1/chat.sendMessage' ? params : {}),
		);
		renderEncryption();
		await waitFor(() => expect(e2e.isReady()).toBe(true));
		await e2e.getInstanceByRoomId('room');
		await waitFor(() => expect(mockedPost).toHaveBeenCalledWith('/v1/e2e.setRoomKeyID', expect.anything()));

		// A client that waits for the key sends nothing meanwhile.
		const sent = await Promise.race([trySending('my secret'), new Promise((resolve) => setTimeout(() => resolve(''), 500))]);
		keyStored.resolve({});

		expect(sent).not.toContain('my secret');
	});

	// This problem is older than #44802. Whoever fixes it removes the `failing` mark.
	it.failing('encrypts messages again after the setting is turned off and on', async () => {
		const { rerender } = renderEncryption();
		await encryptionReady();
		mockEnabled = false;
		rerender();
		await waitFor(() => expect(e2e.getState()).toBe('DISABLED'));
		mockEnabled = true;
		rerender();
		await encryptionReady().catch(() => undefined);

		expect(await trySending('my secret')).not.toContain('my secret');
	});
});
