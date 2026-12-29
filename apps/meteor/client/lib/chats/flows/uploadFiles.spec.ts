import type { ChatAPI, MessageDelivery } from '../ChatAPI';
import { uploadFiles } from './uploadFiles';

const createChat = (getFileEncryption: MessageDelivery['getFileEncryption']) => {
	const send = jest.fn();
	const dispatchToastMessage = jest.fn();
	const chat = {
		services: { dispatchToastMessage, getSetting: () => true, t: (key: string) => key },
		composer: { focus: jest.fn() },
		uploads: { get: () => [], send },
		data: { getRoom: async () => ({ _id: 'room-1', encrypted: true }) },
		delivery: { getFileEncryption },
		action: { performContinuously: jest.fn() },
	} as unknown as ChatAPI;
	return { chat, send, dispatchToastMessage };
};

const file = new File(['secret'], 'secret.txt', { type: 'text/plain' });

describe('uploadFiles', () => {
	beforeEach(() => jest.clearAllMocks());

	it('does not send the file when the encryption session ends before the room is known', async () => {
		const { chat, send, dispatchToastMessage } = createChat(async () => {
			throw new Error('ended');
		});

		await uploadFiles(chat, { files: [file] });

		expect(send).not.toHaveBeenCalled();
		expect(dispatchToastMessage).toHaveBeenCalledWith(expect.objectContaining({ type: 'error' }));
	});

	it('sends the file as it is to a room without encryption', async () => {
		const { chat, send } = createChat(async () => null);

		await uploadFiles(chat, { files: [file] });

		expect(send).toHaveBeenCalledWith(file);
	});
});
