import type { IMessage } from '@rocket.chat/core-typings';

import { processMessageUploads } from './processMessageUploads';
import { createFakeMessage } from '../../../../tests/mocks/data';
import { sdk } from '../../SDKClient';
import { e2e } from '../../e2ee/rocketchat.e2e';
import { dispatchToastMessage } from '../../toast';
import type { ChatAPI } from '../ChatAPI';
import type { Upload } from '../Upload';

jest.mock('../../SDKClient', () => ({ sdk: { rest: { post: jest.fn() } } }));
jest.mock('../../e2ee/rocketchat.e2e', () => ({ e2e: { getInstanceByRoomId: jest.fn() } }));
jest.mock('../../toast', () => ({ dispatchToastMessage: jest.fn() }));
jest.mock('../../../../lib/i18n', () => ({ t: jest.fn((key: string) => key) }));
jest.mock('@rocket.chat/ui-client', () => ({
	imperativeModal: { open: jest.fn(), close: jest.fn() },
	GenericModal: () => null,
}));

const mockedPost = jest.mocked(sdk.rest.post);
const mockedGetE2ERoom = jest.mocked(e2e.getInstanceByRoomId);
const mockedDispatchToastMessage = jest.mocked(dispatchToastMessage);

const createUpload = (id: string, name: string): Upload =>
	({
		id,
		url: `/file-upload/${id}/${name}`,
		file: new File(['content'], name, { type: 'text/plain' }),
		percentage: 100,
	}) as Upload;

const createChat = (uploads: Upload[]) => {
	const clear = jest.fn();
	const removeUpload = jest.fn();
	const setProcessingUploads = jest.fn();

	const chat = {
		composer: {
			clear,
			uploads: {
				get: () => uploads,
				removeUpload,
				setProcessingUploads,
			},
		},
		currentEditingMessage: { getMID: () => undefined },
	} as unknown as ChatAPI;

	return { chat, clear, removeUpload, setProcessingUploads };
};

beforeEach(() => {
	mockedGetE2ERoom.mockResolvedValue(null);
});

afterEach(() => {
	jest.clearAllMocks();
});

describe('processMessageUploads', () => {
	it('should not clear the composer when the first file media confirmation fails', async () => {
		const uploads = [createUpload('file-1', 'first.txt'), createUpload('file-2', 'second.txt')];
		const { chat, clear, removeUpload, setProcessingUploads } = createChat(uploads);
		const message: IMessage = createFakeMessage({ msg: 'hello world' });

		mockedPost.mockRejectedValueOnce(new Error('mediaConfirm failed'));

		const result = await processMessageUploads(chat, message);

		expect(result).toBe(true);
		expect(clear).not.toHaveBeenCalled();
		expect(removeUpload).not.toHaveBeenCalled();
		expect(mockedDispatchToastMessage).toHaveBeenCalledWith({ type: 'error', message: expect.any(Error) });
		expect(setProcessingUploads).toHaveBeenNthCalledWith(1, true);
		expect(setProcessingUploads).toHaveBeenNthCalledWith(2, false);
	});

	it('should clear the composer once the first file confirms even if a subsequent file fails', async () => {
		const uploads = [createUpload('file-1', 'first.txt'), createUpload('file-2', 'second.txt')];
		const { chat, clear, removeUpload } = createChat(uploads);
		const message: IMessage = createFakeMessage({ msg: 'hello world' });

		mockedPost.mockResolvedValueOnce({} as never).mockRejectedValueOnce(new Error('second failed'));

		const result = await processMessageUploads(chat, message);

		expect(result).toBe(true);
		expect(clear).toHaveBeenCalledTimes(1);
		expect(removeUpload).toHaveBeenCalledTimes(1);
		expect(removeUpload).toHaveBeenCalledWith('file-1');
		expect(mockedDispatchToastMessage).toHaveBeenCalledWith({ type: 'error', message: expect.any(Error) });
	});

	it('should clear the composer once and remove all uploads when all confirmations succeed', async () => {
		const uploads = [createUpload('file-1', 'first.txt'), createUpload('file-2', 'second.txt')];
		const { chat, clear, removeUpload } = createChat(uploads);
		const message: IMessage = createFakeMessage({ msg: 'hello world' });

		mockedPost.mockResolvedValue({} as never);

		const result = await processMessageUploads(chat, message);

		expect(result).toBe(true);
		expect(clear).toHaveBeenCalledTimes(1);
		expect(removeUpload).toHaveBeenNthCalledWith(1, 'file-1');
		expect(removeUpload).toHaveBeenNthCalledWith(2, 'file-2');
	});

	it('should attach message text to the first queued upload even if an earlier upload lacks url', async () => {
		const skippedUpload = { id: 'file-0', file: new File(['x'], 'pending.txt', { type: 'text/plain' }), percentage: 0 } as Upload;
		const readyUpload = createUpload('file-1', 'ready.txt');
		const { chat, clear } = createChat([skippedUpload, readyUpload]);
		const message: IMessage = createFakeMessage({ msg: 'hello world' });

		mockedPost.mockResolvedValueOnce({} as never);

		await processMessageUploads(chat, message);

		expect(mockedPost).toHaveBeenCalledWith(
			expect.stringContaining('/file-1'),
			expect.objectContaining({ msg: 'hello world' }),
		);
		expect(clear).toHaveBeenCalledTimes(1);
	});
});
