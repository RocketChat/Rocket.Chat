import type { IMessage } from '@rocket.chat/core-typings';

import { processMessageUploads } from './processMessageUploads';
import { createFakeMessage } from '../../../../tests/mocks/data';
import { sdk } from '../../SDKClient';
import { e2e } from '../../e2ee/rocketchat.e2e';
import type { ChatAPI, UploadsAPI } from '../ChatAPI';
import type { Upload } from '../Upload';

jest.mock('../../SDKClient', () => ({ sdk: { rest: { post: jest.fn() } } }));
jest.mock('../../toast', () => ({ dispatchToastMessage: jest.fn() }));
jest.mock('../../e2ee/rocketchat.e2e', () => ({
	e2e: {
		getInstanceByRoomId: jest.fn(),
	},
}));

const mockedPost = jest.mocked(sdk.rest.post);
const mockedGetE2ERoom = jest.mocked(e2e.getInstanceByRoomId);

const createUploadsStore = (uploads: Upload[]): UploadsAPI => ({
	get: () => uploads,
	subscribe: jest.fn(),
	wipeFailedOnes: jest.fn(),
	attach: jest.fn(),
	detach: jest.fn(),
	getProcessingUploads: jest.fn(),
	setProcessingUploads: jest.fn(),
	cancel: jest.fn(),
	removeUpload: jest.fn(),
	editUploadFileName: jest.fn(),
	editUploadAltText: jest.fn(),
	send: jest.fn(),
});

const createChat = (uploads: Upload[]) => {
	const store = createUploadsStore(uploads);
	const chat = {
		composer: {
			uploads: store,
		},
		currentEditingMessage: {
			getMID: () => undefined,
		},
	} as unknown as ChatAPI;

	return { chat, store };
};

const createUpload = (id: string, name: string, extra: Partial<Upload> = {}): Upload => ({
	id,
	file: new File(['content'], name, { type: 'text/plain' }),
	url: `/file-upload/${id}/${name}`,
	percentage: 100,
	...extra,
});

beforeEach(() => {
	mockedGetE2ERoom.mockResolvedValue(null);
	mockedPost.mockResolvedValue({ message: null });
});

afterEach(() => {
	jest.clearAllMocks();
});

describe('processMessageUploads', () => {
	it('should forward tshow when confirming unencrypted thread attachment uploads', async () => {
		const upload1 = createUpload('upload-1', 'first.txt', { altText: 'first alt' });
		const upload2 = createUpload('upload-2', 'second.txt');
		const { chat, store } = createChat([upload1, upload2]);

		const message = createFakeMessage({
			rid: 'room-1',
			tmid: 'thread-1',
			tshow: true,
			msg: 'thread reply with files',
		});

		const result = await processMessageUploads(chat, message);

		expect(result).toBe(true);
		expect(mockedPost).toHaveBeenCalledTimes(2);
		expect(mockedPost).toHaveBeenNthCalledWith(1, '/v1/rooms.mediaConfirm/room-1/upload-1', {
			tmid: 'thread-1',
			tshow: true,
			msg: 'thread reply with files',
			fileName: 'first.txt',
			description: 'first alt',
		});
		expect(mockedPost).toHaveBeenNthCalledWith(2, '/v1/rooms.mediaConfirm/room-1/upload-2', {
			tmid: 'thread-1',
			tshow: true,
			msg: '',
			fileName: 'second.txt',
			description: undefined,
		});
		expect(store.removeUpload).toHaveBeenCalledTimes(2);
	});

	it('should omit tshow when it is not enabled on the thread message', async () => {
		const upload = createUpload('upload-1', 'file.txt');
		const { chat } = createChat([upload]);

		const message = createFakeMessage({
			rid: 'room-1',
			tmid: 'thread-1',
			msg: 'reply without broadcast',
		});

		await processMessageUploads(chat, message);

		expect(mockedPost).toHaveBeenCalledWith('/v1/rooms.mediaConfirm/room-1/upload-1', {
			tmid: 'thread-1',
			msg: 'reply without broadcast',
			fileName: 'file.txt',
			description: undefined,
		});
		expect(mockedPost.mock.calls[0]?.[1]).not.toHaveProperty('tshow');
	});

	it('should omit tshow when tmid is missing even if tshow is truthy', async () => {
		const upload = createUpload('upload-1', 'file.txt');
		const { chat } = createChat([upload]);

		const message = {
			...createFakeMessage({ rid: 'room-1', msg: 'main channel file' }),
			tshow: true,
		} as IMessage;

		await processMessageUploads(chat, message);

		expect(mockedPost.mock.calls[0]?.[1]).not.toHaveProperty('tshow');
	});

	it('should forward tshow when confirming encrypted thread attachment uploads', async () => {
		const encryptedContent = { algorithm: 'rc.v1.aes-sha2', ciphertext: 'encrypted-msg' } as const;
		const encryptedFileContent = { algorithm: 'rc.v1.aes-sha2', ciphertext: 'encrypted-file' } as const;
		mockedGetE2ERoom.mockResolvedValue({
			shouldConvertSentMessages: jest.fn().mockResolvedValue(true),
			encryptMessageContent: jest.fn().mockResolvedValueOnce(encryptedFileContent).mockResolvedValueOnce(encryptedContent),
		} as any);

		const upload = createUpload('upload-e2e', 'secret.txt', {
			encryptedFile: {
				file: new File(['enc'], 'secret.txt'),
				key: { kty: 'oct' },
				iv: 'iv',
				type: 'text/plain',
				hash: 'hash',
			},
			metadataForEncryption: { name: 'secret.txt' },
		});
		const { chat } = createChat([upload]);

		const message = createFakeMessage({
			rid: 'room-1',
			tmid: 'thread-1',
			tshow: true,
			msg: 'encrypted thread reply',
		});

		await processMessageUploads(chat, message);

		expect(mockedPost).toHaveBeenCalledWith('/v1/rooms.mediaConfirm/room-1/upload-e2e', {
			tmid: 'thread-1',
			tshow: true,
			content: encryptedContent,
			t: 'e2e',
			msg: '',
			fileContent: encryptedFileContent,
		});
	});
});
