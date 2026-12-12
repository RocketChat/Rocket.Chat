import type { IUser } from '@rocket.chat/core-typings';

import { afterSendMessageCallback } from './afterSendMessageCallback';
import { processMessageUploads } from './processMessageUploads';
import { sendMessage } from './sendMessage';
import { createFakeMessage } from '../../../../tests/mocks/data';
import { sdk } from '../../SDKClient';
import { e2e } from '../../e2ee/rocketchat.e2e';
import { dispatchToastMessage } from '../../toast';
import { getUser, getUserId } from '../../user';
import type { ChatAPI } from '../ChatAPI';
import type { EncryptedUpload, Upload } from '../Upload';

jest.mock('@rocket.chat/ui-client', () => ({
	imperativeModal: { open: jest.fn(), close: jest.fn() },
	GenericModal: () => null,
}));
jest.mock('../../SDKClient', () => ({ sdk: { rest: { post: jest.fn() } } }));
jest.mock('../../e2ee/rocketchat.e2e', () => ({ e2e: { getInstanceByRoomId: jest.fn() } }));
jest.mock('../../onClientBeforeSendMessage', () => ({ onClientBeforeSendMessage: jest.fn(async (m) => m) }));
jest.mock('../../onClientMessageReceived', () => ({ onClientMessageReceived: jest.fn(async (m) => m) }));
jest.mock('../../toast', () => ({ dispatchToastMessage: jest.fn() }));
jest.mock('../../user', () => ({ getUser: jest.fn(), getUserId: jest.fn() }));
jest.mock('../../settings', () => ({ settings: { peek: jest.fn() } }));
jest.mock('../../utils/threadMessageUtils', () => ({ upsertThreadMessageInCache: jest.fn() }));
jest.mock('../../../stores', () => ({
	Messages: { state: { get: jest.fn(), store: jest.fn(), update: jest.fn() } },
	Rooms: { state: { get: jest.fn() } },
}));
jest.mock('./afterSendMessageCallback', () => ({ afterSendMessageCallback: jest.fn() }));
jest.mock('./processMessageEditing', () => ({ processMessageEditing: jest.fn().mockResolvedValue(false) }));
jest.mock('./processSetReaction', () => ({ processSetReaction: jest.fn().mockResolvedValue(false) }));
jest.mock('./processSlashCommand', () => ({ processSlashCommand: jest.fn().mockResolvedValue(false) }));
jest.mock('./processTooLongMessage', () => ({ processTooLongMessage: jest.fn().mockResolvedValue(false) }));

const mockedPost = jest.mocked(sdk.rest.post);
const mockedDispatchToastMessage = jest.mocked(dispatchToastMessage);
const mockedGetInstanceByRoomId = jest.mocked(e2e.getInstanceByRoomId);
const mockedAfterSendMessageCallback = jest.mocked(afterSendMessageCallback);

const createUpload = (id: string, name: string): Upload => ({
	id,
	file: new File(['content'], name, { type: 'image/png' }),
	url: `/file-upload/${id}/${name}`,
	percentage: 100,
});

const createChatWithUploads = (initialUploads: Upload[]) => {
	let uploads = [...initialUploads];
	const clear = jest.fn();
	const removeUpload = jest.fn((id: string) => {
		uploads = uploads.filter((u) => u.id !== id);
	});
	const setProcessingUploads = jest.fn();

	const chat = {
		composer: {
			clear,
			dismissAllQuotedMessages: jest.fn(),
			uploads: {
				get: () => uploads,
				removeUpload,
				setProcessingUploads,
			},
			quotedMessages: { get: () => [] },
		},
		currentEditingMessage: { getMID: () => undefined },
		readStateManager: { clearUnreadMark: jest.fn() },
		data: {
			isSubscribedToRoom: jest.fn().mockResolvedValue(true),
			joinRoom: jest.fn(),
			composeMessage: jest.fn(async (msg: string) => createFakeMessage({ rid: 'room-1', msg })),
			findMessageByID: jest.fn(),
		},
	} as unknown as ChatAPI;

	return { chat, clear, removeUpload, setProcessingUploads, getUploads: () => uploads };
};

beforeEach(() => {
	jest.clearAllMocks();
	mockedGetInstanceByRoomId.mockResolvedValue(undefined);
	jest.mocked(getUserId).mockReturnValue('john.doe');
	jest.mocked(getUser).mockReturnValue({ _id: 'john.doe', username: 'john.doe', name: 'John Doe' } as IUser);
});

describe('processMessageUploads', () => {
	it('preserves composer text and upload when first file confirmation fails', async () => {
		const { chat, clear, removeUpload, setProcessingUploads, getUploads } = createChatWithUploads([createUpload('file-1', 'one.png')]);
		mockedPost.mockRejectedValueOnce(new Error('network error'));

		await sendMessage(chat, { text: 'hello caption' });

		expect(mockedPost).toHaveBeenCalledTimes(1);
		expect(mockedPost).not.toHaveBeenCalledWith('/v1/chat.sendMessage', expect.anything());
		expect(removeUpload).not.toHaveBeenCalled();
		expect(getUploads().map((u) => u.id)).toEqual(['file-1']);
		expect(clear).not.toHaveBeenCalled();
		expect(mockedAfterSendMessageCallback).not.toHaveBeenCalled();
		expect(mockedDispatchToastMessage).toHaveBeenCalledTimes(1);
		expect(mockedDispatchToastMessage).toHaveBeenCalledWith({ type: 'error', message: expect.any(Error) });
		expect(setProcessingUploads).toHaveBeenNthCalledWith(1, true);
		expect(setProcessingUploads).toHaveBeenNthCalledWith(2, false);
	});

	it('commits message, removes upload, and clears composer when first file confirmation succeeds', async () => {
		const { chat, clear, removeUpload, getUploads } = createChatWithUploads([createUpload('file-1', 'one.png')]);
		mockedPost.mockResolvedValueOnce({} as never);

		await sendMessage(chat, { text: 'hello caption' });

		expect(mockedPost).toHaveBeenCalledWith('/v1/rooms.mediaConfirm/room-1/file-1', {
			tmid: undefined,
			msg: 'hello caption',
			fileName: 'one.png',
			description: undefined,
		});
		expect(removeUpload).toHaveBeenCalledWith('file-1');
		expect(getUploads()).toHaveLength(0);
		expect(clear).toHaveBeenCalledTimes(1);
		expect(mockedAfterSendMessageCallback).toHaveBeenCalledTimes(1);
	});

	it('clears composer when first file succeeds and retains remaining unconfirmed file if second fails', async () => {
		const { chat, clear, removeUpload, getUploads } = createChatWithUploads([
			createUpload('file-1', 'one.png'),
			createUpload('file-2', 'two.png'),
		]);
		mockedPost.mockResolvedValueOnce({} as never).mockRejectedValueOnce(new Error('second failed'));

		await sendMessage(chat, { text: 'hello caption' });

		expect(mockedPost).toHaveBeenCalledTimes(2);
		expect(removeUpload).toHaveBeenCalledTimes(1);
		expect(removeUpload).toHaveBeenCalledWith('file-1');
		expect(getUploads().map((u) => u.id)).toEqual(['file-2']);
		expect(clear).toHaveBeenCalledTimes(1);
		expect(mockedAfterSendMessageCallback).toHaveBeenCalledTimes(1);
		expect(mockedDispatchToastMessage).toHaveBeenCalledTimes(1);
		expect(mockedDispatchToastMessage).toHaveBeenCalledWith({ type: 'error', message: expect.any(Error) });
	});

	it('preserves composer text and all uploads when first confirmation fails in a multi-file batch', async () => {
		const { chat, clear, removeUpload, getUploads } = createChatWithUploads([
			createUpload('file-1', 'one.png'),
			createUpload('file-2', 'two.png'),
		]);
		mockedPost.mockRejectedValueOnce(new Error('first failed'));

		await sendMessage(chat, { text: 'hello caption' });

		expect(mockedPost).toHaveBeenCalledTimes(1);
		expect(mockedPost).not.toHaveBeenCalledWith('/v1/chat.sendMessage', expect.anything());
		expect(removeUpload).not.toHaveBeenCalled();
		expect(getUploads().map((u) => u.id)).toEqual(['file-1', 'file-2']);
		expect(clear).not.toHaveBeenCalled();
		expect(mockedAfterSendMessageCallback).not.toHaveBeenCalled();
		expect(mockedDispatchToastMessage).toHaveBeenCalledTimes(1);
	});

	it('preserves composer text and encrypted upload when E2EE file confirmation fails', async () => {
		const encryptedUpload: EncryptedUpload = {
			...createUpload('e2e-file-1', 'secret.png'),
			encryptedFile: {
				file: new File(['cipher'], 'secret.png', { type: 'application/octet-stream' }),
				key: { kty: 'oct', k: 'abc' },
				iv: 'iv-1',
				type: 'image/png',
				hash: 'hash-1',
			},
			metadataForEncryption: { name: 'secret.png', type: 'image/png' },
		};
		mockedGetInstanceByRoomId.mockResolvedValue({
			shouldConvertSentMessages: jest.fn(async () => true),
			encryptMessageContent: jest.fn(async (payload) => ({
				algorithm: 'rc.v1.aes-sha2',
				ciphertext: JSON.stringify(payload),
			})),
		} as unknown as Awaited<ReturnType<typeof e2e.getInstanceByRoomId>>);

		const { chat, clear, removeUpload, setProcessingUploads, getUploads } = createChatWithUploads([encryptedUpload]);
		mockedPost.mockRejectedValueOnce(new Error('e2e confirm failed'));

		await sendMessage(chat, { text: 'secret caption' });

		expect(mockedPost).toHaveBeenCalledTimes(1);
		expect(removeUpload).not.toHaveBeenCalled();
		expect(getUploads().map((u) => u.id)).toEqual(['e2e-file-1']);
		expect(clear).not.toHaveBeenCalled();
		expect(mockedAfterSendMessageCallback).not.toHaveBeenCalled();
		expect(mockedDispatchToastMessage).toHaveBeenCalledTimes(1);
		expect(setProcessingUploads).toHaveBeenNthCalledWith(1, true);
		expect(setProcessingUploads).toHaveBeenNthCalledWith(2, false);
	});

	it('treats local upload-store removal failure after server confirmation as post-confirmation failure', async () => {
		const { chat, clear, removeUpload, setProcessingUploads } = createChatWithUploads([createUpload('file-1', 'one.png')]);
		mockedPost.mockResolvedValueOnce({} as never);
		removeUpload.mockImplementationOnce(() => {
			throw new Error('storage error');
		});

		await sendMessage(chat, { text: 'hello caption' });

		expect(mockedPost).toHaveBeenCalledTimes(1);
		expect(removeUpload).toHaveBeenCalledWith('file-1');
		expect(clear).toHaveBeenCalledTimes(1);
		expect(mockedAfterSendMessageCallback).toHaveBeenCalledTimes(1);
		expect(mockedDispatchToastMessage).toHaveBeenCalledTimes(1);
		expect(mockedDispatchToastMessage).toHaveBeenCalledWith({ type: 'error', message: expect.any(Error) });
		expect(setProcessingUploads).toHaveBeenNthCalledWith(1, true);
		expect(setProcessingUploads).toHaveBeenNthCalledWith(2, false);
	});

	it('rejects directly from processMessageUploads when first confirmation fails so sendMessage does not fall through', async () => {
		const { chat } = createChatWithUploads([createUpload('file-1', 'one.png')]);
		mockedPost.mockRejectedValueOnce(new Error('confirm failed'));
		const message = createFakeMessage({ rid: 'room-1', msg: 'hello caption' });

		await expect(processMessageUploads(chat, message)).rejects.toThrow('confirm failed');
	});
});
