import { e2e } from '../../e2ee';
import { dispatchToastMessage } from '../../toast';
import type { ChatAPI } from '../ChatAPI';
import { uploadFiles } from './uploadFiles';

jest.mock('../../e2ee', () => ({ e2e: { getInstanceToSend: jest.fn() } }));
jest.mock('../../toast', () => ({ dispatchToastMessage: jest.fn() }));
jest.mock('../../settings', () => ({ settings: { peek: () => true } }));

const createChat = () => {
	const send = jest.fn();
	const chat = {
		composer: { uploads: { get: () => [], send }, focus: jest.fn() },
		data: { getRoom: async () => ({ _id: 'room-1', encrypted: true }) },
		action: { performContinuously: jest.fn() },
	} as unknown as ChatAPI;
	return { chat, send };
};

const file = new File(['secret'], 'secret.txt', { type: 'text/plain' });

describe('uploadFiles', () => {
	beforeEach(() => jest.clearAllMocks());

	it('does not send the file when the encryption session ends before the room is known', async () => {
		jest.mocked(e2e.getInstanceToSend).mockRejectedValue(new Error('ended'));
		const { chat, send } = createChat();

		await uploadFiles(chat, { files: [file] });

		expect(send).not.toHaveBeenCalled();
		expect(dispatchToastMessage).toHaveBeenCalledWith(expect.objectContaining({ type: 'error' }));
	});

	it('sends the file as it is to a room without encryption', async () => {
		jest.mocked(e2e.getInstanceToSend).mockResolvedValue(null);
		const { chat, send } = createChat();

		await uploadFiles(chat, { files: [file] });

		expect(send).toHaveBeenCalledWith(file);
	});
});
