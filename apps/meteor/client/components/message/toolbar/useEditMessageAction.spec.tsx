import type { IMessage, IRoom } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { renderHook } from '@testing-library/react';

import { createFakeMessage, createFakeRoom, createFakeSubscription, createFakeUser } from '../../../../tests/mocks/data';
import { createDataAPI } from '../../../lib/chats/data';
import { Messages, Rooms } from '../../../stores';
import { useEditMessageAction } from './useEditMessageAction';

jest.mock('../../../views/room/contexts/ChatContext', () => ({ useChat: () => undefined }));
jest.mock('../../../stores', () => ({ Messages: { state: { findFirst: jest.fn() } }, Rooms: { state: { get: jest.fn() } } }));
jest.mock('../../../lib/user', () => ({ getUserId: () => 'me' }));
jest.mock('../../../lib/authorization', () => ({ hasAtLeastOnePermission: () => true, hasPermission: () => false }));
jest.mock('../../../lib/settings', () => ({ settings: { peek: (key: string) => key === 'Message_AllowEditing' } }));
jest.mock('../../../lib/SDKClient', () => ({ sdk: {} }));
jest.mock('../../../lib/utils/mapMessageFromApi', () => ({}));
jest.mock('../../../lib/utils/prependReplies', () => ({}));
jest.mock('../../../lib/utils/threadMessageUtils', () => ({}));

const user = createFakeUser({ _id: 'me' });
const subscription = createFakeSubscription();
const room = createFakeRoom({
	_id: 'dm',
	t: 'd',
	federated: true,
	federation: { version: 1, mrid: '!dm:example.org', origin: 'example.org', encryption: { algorithm: 'm.megolm.v1.aes-sha2' } },
} as Partial<IRoom>);
const content = { algorithm: 'm.megolm.v1.aes-sha2', ciphertext: 'encrypted', session_id: 'session' } as const;
const message = {
	...createFakeMessage({
		rid: room._id,
		u: { _id: user._id, username: 'me' },
		msg: 'edited text',
		t: 'e2e',
		e2e: 'done',
		content,
		federation: { eventId: '$original', sender: '@me:example.org' },
	}),
	matrixText: true,
};
const data = createDataAPI({ rid: room._id, tmid: undefined });
const wrapper = mockAppRoot().withUser(user).withPermission('edit-message').build();
const action = (candidate: IMessage, context = room) =>
	renderHook(() => useEditMessageAction(candidate, { room: context, subscription }), { wrapper }).result.current;

beforeEach(() => {
	jest.mocked(Rooms.state.get).mockReturnValue(room);
});

it('offers the same decrypted original in the toolbar and with arrow keys', async () => {
	expect(action(message)?.id).toBe('edit-message');
	const media = { ...message, matrixMedia: {}, matrixText: false };
	jest.mocked(Messages.state.findFirst).mockReturnValueOnce(media).mockReturnValueOnce(message);
	expect(await data.findPreviousOwnMessage()).toBe(message);
	jest.mocked(Messages.state.findFirst).mockReturnValueOnce(media).mockReturnValueOnce(message);
	expect(await data.findNextOwnMessage(createFakeMessage())).toBe(message);
});

it.each([
	{ e2e: 'pending' },
	{ matrixText: false },
	{ matrixMedia: {} },
	{ attachments: [{ description: 'caption' }] },
	{ u: { _id: 'someone-else', username: 'other' } },
	{ federation: undefined },
	{ federation: { eventId: 'rc-id', sender: '@me:example.org' } },
	{ federation: { eventId: '$event' } },
	{ content: { ...content, 'm.relates_to': { rel_type: 'm.replace', event_id: '$other' } } },
	{ t: 'rm' },
	{ tmid: 'thread' },
	{ content: undefined },
] satisfies Partial<typeof message>[])('does not offer an ineligible Matrix edit %# even to moderators', async (changes) => {
	const candidate = { ...message, ...changes };
	expect(action(candidate)).toBeNull();
	expect(await data.canUpdateMessage(candidate)).toBe(false);
});

it('keeps native encrypted editing independent of Matrix metadata', async () => {
	const nativeRoom = createFakeRoom({ _id: room._id, encrypted: true });
	jest.mocked(Rooms.state.get).mockReturnValue(nativeRoom);
	const native = createFakeMessage({
		rid: nativeRoom._id,
		t: 'e2e',
		e2e: 'done',
		content: { algorithm: 'rc.v1.aes-sha2', ciphertext: 'sealed' },
	});
	expect(action(native, nativeRoom)?.id).toBe('edit-message');
	expect(await data.canUpdateMessage(native)).toBe(true);
});
