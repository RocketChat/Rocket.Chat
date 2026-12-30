import type { IRoom } from '@rocket.chat/core-typings';

import { createFakeMessage, createFakeRoom } from '../../../tests/mocks/data';
import { Rooms } from '../../stores';
import { onClientBeforeSendMessage } from '../onClientBeforeSendMessage';
import { sdk } from '../SDKClient';
import { messageDelivery } from './delivery';

jest.mock('../getUserAvatarURL', () => ({ getUserAvatarURL: jest.fn() }));
jest.mock('../SDKClient', () => ({ sdk: { rest: { post: jest.fn() } } }));

const message = createFakeMessage({ rid: 'room-1', msg: 'hello', e2e: 'pending' });

const storeRoom = (encryption?: { algorithm: string }) =>
	Rooms.state.store({
		...createFakeRoom({ _id: 'room-1', t: 'p', encrypted: undefined }),
		federated: true,
		federation: { version: 1, mrid: '!room:matrix.org', origin: 'matrix.org', ...(encryption && { encryption }) },
	} as IRoom);

afterEach(() => Rooms.state.replaceAll([]));

it('prepares the message with what the client registered, without the state that only the client knows', async () => {
	const off = onClientBeforeSendMessage.use(async (message) => ({ ...message, msg: 'encrypted' }));

	const prepared = await messageDelivery.prepare(message);
	off();

	expect(prepared).toMatchObject({ _id: message._id, msg: 'encrypted' });
	expect(prepared).not.toHaveProperty('e2e');
});

it('returns the message that the server stored', async () => {
	jest.mocked(sdk.rest.post).mockResolvedValue({ message: { _id: 'stored' } } as never);

	await expect(messageDelivery.send(message, ['url'])).resolves.toEqual({ _id: 'stored' });
	expect(sdk.rest.post).toHaveBeenCalledWith('/v1/chat.sendMessage', { message, previewUrls: ['url'] });
});

it('sends to a federated room without encryption', async () => {
	storeRoom();

	expect(() => messageDelivery.assertCanSend('room-1')).not.toThrow();
	await expect(messageDelivery.prepare(message)).resolves.toMatchObject({ msg: 'hello' });
	await expect(messageDelivery.getFileEncryption('room-1')).resolves.toBeNull();
});

it('refuses texts and files for a room whose encryption the client does not have, also with E2EE off', async () => {
	storeRoom({ algorithm: 'm.megolm.v1.aes-sha2' });

	expect(() => messageDelivery.assertCanSend('room-1')).toThrow();
	await expect(messageDelivery.prepare(message)).rejects.toThrow();
	await expect(messageDelivery.getFileEncryption('room-1')).rejects.toThrow();
});
