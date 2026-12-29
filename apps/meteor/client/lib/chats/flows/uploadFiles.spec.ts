import { dispatchToastMessage } from '../../toast';
import type { ChatAPI, MessageDelivery } from '../ChatAPI';
import { uploadFiles } from './uploadFiles';

jest.mock('../../toast', () => ({ dispatchToastMessage: jest.fn() }));
jest.mock('../../settings', () => ({ settings: { peek: () => true } }));

const createChat = (getFileEncryption: MessageDelivery['getFileEncryption']) => {
	const send = jest.fn();
	const chat = {
		composer: { uploads: { get: () => [], send }, focus: jest.fn() },
		data: { getRoom: async () => ({ _id: 'room-1', encrypted: true }) },
		delivery: { getFileEncryption },
		action: { performContinuously: jest.fn() },
	} as unknown as ChatAPI;
	return { chat, send };
};

const file = new File(['secret'], 'secret.txt', { type: 'text/plain' });

describe('uploadFiles', () => {
	beforeEach(() => jest.clearAllMocks());

	it('does not send the file when the encryption session ends before the room is known', async () => {
		const { chat, send } = createChat(async () => {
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
