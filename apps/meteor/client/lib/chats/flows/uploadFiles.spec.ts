import '../../e2ee/matrixHost';
import { createFakeRoom } from '../../../../tests/mocks/data';
import { sdk } from '../../SDKClient';
import { settings } from '../../settings';
import { dispatchToastMessage } from '../../toast';
import type { ChatAPI, MessageDelivery } from '../ChatAPI';
import { stageMatrixFiles } from './stageMatrixFiles';
import { uploadFiles } from './uploadFiles';

jest.mock('../../../../lib/i18n', () => ({ t: (key: string) => key }));
jest.mock('../../SDKClient', () => ({ sdk: { rest: { post: jest.fn() } } }));
jest.mock('../../getUserAvatarURL', () => ({ getUserAvatarURL: jest.fn() }));
jest.mock('../../settings', () => ({ settings: { peek: jest.fn() } }));
jest.mock('../../toast', () => ({ dispatchToastMessage: jest.fn() }));

it('does not upload a clear file when the thread root is encrypted but room state is stale', async () => {
	const room = createFakeRoom({ _id: 'dm', t: 'd', federated: true, federation: { version: 1, mrid: '!dm:hs1', origin: 'hs1' } });
	const send = jest.fn();
	const chat = {
		tmid: 'root',
		data: {
			getRoom: async () => room,
			findMessageByID: async () => ({ _id: 'root', rid: room._id, t: 'e2e', content: { algorithm: 'm.megolm.v1.aes-sha2' } }),
		},
		composer: { uploads: { get: () => [], send }, focus: jest.fn() },
		delivery: { stageFiles: stageMatrixFiles },
		action: { performContinuously: jest.fn(), stop: jest.fn() },
	} as unknown as ChatAPI;
	const result = { roomId: '!dm:hs1', userId: '@me:hs1', peers: ['@me:hs1', '@peer:hs1'], encryption: null };
	jest.mocked(sdk.rest.post).mockResolvedValueOnce({ success: true, result } as never);
	localStorage.setItem('Meteor.loginToken', 'disposable-test-session');
	try {
		await uploadFiles(chat, { files: [new File(['private'], 'private.txt')] });
		expect(send).not.toHaveBeenCalled();
		expect(dispatchToastMessage).toHaveBeenCalledWith({ type: 'error', message: 'Federation_Matrix_Media_check_failed' });
	} finally {
		localStorage.removeItem('Meteor.loginToken');
		jest.clearAllMocks();
	}
});

it.each(['d', 'p'] as const)('stages Matrix %s files in memory even before encryption is projected', async (type) => {
	const roomId = `!${type}:hs1`;
	const encryption = { algorithm: 'm.megolm.v1.aes-sha2' };
	const room = createFakeRoom({ _id: type, t: type, federated: true, federation: { version: 1, mrid: roomId, origin: 'hs1' } });
	const send = jest.fn();
	const stageMatrix = jest.fn();
	const resetFileInput = jest.fn();
	const chat = {
		data: { getRoom: async () => room },
		delivery: { stageFiles: stageMatrixFiles },
		composer: { uploads: { get: () => [], send, stageMatrix }, focus: jest.fn() },
		action: { performContinuously: jest.fn() },
	} as unknown as ChatAPI;
	const userId = '@admin:rc1';
	const result = {
		userId,
		roomId,
		peers: [userId, '@alice:hs1'],
		encryption,
		deviceRevision: 'd'.repeat(64),
		audience: '1'.repeat(64),
		...(type === 'p' && { membership: 'a'.repeat(64) }),
	};
	jest.mocked(sdk.rest.post).mockResolvedValueOnce({ success: true, result } as never);
	localStorage.setItem('Meteor.loginToken', 'disposable-test-session');
	try {
		const file = new File(['private'], 'private.txt');
		const audio = new File(['private audio'], 'interview.mp4', { type: 'audio/mp4' });
		jest.mocked(settings.peek).mockReturnValueOnce(audio.size);
		await uploadFiles(chat, { files: [file, audio], resetFileInput });
		expect(stageMatrix).toHaveBeenCalledWith(file, false);
		expect(stageMatrix).toHaveBeenCalledWith(audio, false);
		expect(send).not.toHaveBeenCalled();
		expect(resetFileInput).toHaveBeenCalled();
		expect(dispatchToastMessage).not.toHaveBeenCalled();

		stageMatrix.mockClear();
		for (const limit of [audio.size - 1, 0]) {
			resetFileInput.mockClear();
			jest.mocked(settings.peek).mockReturnValueOnce(limit);
			jest.mocked(sdk.rest.post).mockResolvedValueOnce({ success: true, result } as never);
			await uploadFiles(chat, { files: [file, audio], resetFileInput });
			expect(stageMatrix).not.toHaveBeenCalled();
			expect(send).not.toHaveBeenCalled();
			expect(resetFileInput).toHaveBeenCalled();
			expect(dispatchToastMessage).toHaveBeenLastCalledWith({ type: 'error', message: 'Federation_Matrix_Media_unsupported' });
		}

		resetFileInput.mockClear();
		jest.mocked(dispatchToastMessage).mockClear();
		jest.mocked(settings.peek).mockReturnValueOnce(-1);
		jest.mocked(sdk.rest.post).mockResolvedValueOnce({ success: true, result } as never);
		await uploadFiles(chat, { files: [file, new File(['secret'], 'recording.mp4', { type: 'video/mp4' })], resetFileInput });
		expect(stageMatrix).not.toHaveBeenCalled();
		expect(send).not.toHaveBeenCalled();
		expect(resetFileInput).toHaveBeenCalled();
		expect(dispatchToastMessage).toHaveBeenCalledWith({ type: 'error', message: 'Federation_Matrix_Media_unsupported' });

		jest.mocked(settings.peek).mockReturnValueOnce(-1);
		jest.mocked(sdk.rest.post).mockResolvedValueOnce({ success: true, result } as never);
		const stageElsewhere = jest.fn();
		const switching = {
			...chat,
			data: {
				getRoom: async () => {
					Object.assign(switching, { composer: { uploads: { get: () => [], send, stageMatrix: stageElsewhere }, focus: jest.fn() } });
					return room;
				},
			},
		} as unknown as ChatAPI;
		await uploadFiles(switching, { files: [file] });
		expect(stageMatrix).not.toHaveBeenCalled();
		expect(stageElsewhere).not.toHaveBeenCalled();
		expect(send).not.toHaveBeenCalled();

		jest.mocked(sdk.rest.post).mockRejectedValueOnce(new Error('private server detail'));
		await uploadFiles(chat, { files: [file], resetFileInput });
		expect(stageMatrix).not.toHaveBeenCalled();
		expect(send).not.toHaveBeenCalled();
		expect(dispatchToastMessage).toHaveBeenLastCalledWith({ type: 'error', message: 'Federation_Matrix_Media_check_failed' });
	} finally {
		localStorage.removeItem('Meteor.loginToken');
		jest.clearAllMocks();
	}
});

const createChat = (getFileEncryption: MessageDelivery['getFileEncryption']) => {
	const send = jest.fn();
	const chat = {
		composer: { uploads: { get: () => [], send }, focus: jest.fn() },
		data: { getRoom: async () => ({ _id: 'room-1', encrypted: true }) },
		delivery: { getFileEncryption, stageFiles: async () => false },
		action: { performContinuously: jest.fn() },
	} as unknown as ChatAPI;
	return { chat, send };
};

const file = new File(['secret'], 'secret.txt', { type: 'text/plain' });

describe('uploadFiles', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		jest.mocked(settings.peek).mockReturnValue(true);
	});

	afterEach(() => jest.mocked(settings.peek).mockReset());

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
