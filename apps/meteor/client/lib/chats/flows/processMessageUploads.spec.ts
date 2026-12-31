import type { FileEncryption } from '@rocket.chat/ddp-client/e2ee';

import { createFakeMessage } from '../../../../tests/mocks/data';
import { dispatchToastMessage } from '../../toast';
import type { ChatAPI } from '../ChatAPI';
import type { EncryptedUpload } from '../Upload';
import { processMessageUploads } from './processMessageUploads';

jest.mock('../../toast', () => ({ dispatchToastMessage: jest.fn() }));
jest.mock('../../../../lib/i18n', () => ({ t: (key: string) => key }));

const file = new File(['secret'], 'secret.txt', { type: 'text/plain' });
const upload: EncryptedUpload = {
	id: 'file-1',
	file,
	url: '/file-upload/file-1',
	percentage: 100,
	encryptedFile: { file, key: {}, iv: 'iv', type: file.type, hash: 'hash' },
	metadataForEncryption: { name: file.name },
};
const message = createFakeMessage({ rid: 'room-1', msg: 'secret text', tmid: undefined });
const encrypted = { algorithm: 'rc.v2.aes-sha2', kid: 'kid', iv: 'iv', ciphertext: 'ciphertext' } as const;

const createChat = (encryption: FileEncryption | null) => {
	const confirmFile = jest.fn();
	const chat = {
		composer: { uploads: { get: () => [upload], setProcessingUploads: jest.fn(), removeUpload: jest.fn() } },
		currentEditingMessage: { getMID: () => undefined },
		delivery: { getFileEncryption: async () => encryption, confirmFile },
	} as unknown as ChatAPI;
	return { chat, confirmFile };
};

beforeEach(() => {
	jest.clearAllMocks();
});

it('sends the text and the file details only inside the encrypted content', async () => {
	const encryptMessageContent = jest.fn(async () => encrypted);
	const { chat, confirmFile } = createChat({ isReady: () => true, shouldConvertSentMessages: async () => true, encryptMessageContent });

	await processMessageUploads(chat, message);

	expect(encryptMessageContent).toHaveBeenCalledWith(expect.objectContaining({ msg: 'secret text' }));
	expect(confirmFile).toHaveBeenCalledWith('room-1', 'file-1', {
		tmid: undefined,
		t: 'e2e',
		msg: '',
		content: encrypted,
		fileContent: encrypted,
	});
});

it('sends the text as it is to a room without encryption', async () => {
	const { chat, confirmFile } = createChat(null);

	await processMessageUploads(chat, message);

	expect(confirmFile).toHaveBeenCalledWith('room-1', 'file-1', expect.objectContaining({ msg: 'secret text', fileName: 'secret.txt' }));
});

describe('files picked together', () => {
	const mimeTypes: Record<string, string> = {
		png: 'image/png',
		jpg: 'image/jpeg',
		heic: 'image/heic',
		pdf: 'application/pdf',
		mp4: 'video/mp4',
	};

	const removeUpload = jest.fn();
	const confirmFile = jest.fn();
	const confirmFileGroup = jest.fn();

	const createGroupChat = (names: string[], encryption: FileEncryption | null = null) =>
		({
			composer: {
				uploads: {
					get: () =>
						names.map((name) => ({
							id: name,
							url: `/file-upload/${name}`,
							file: { name, type: mimeTypes[name.split('.')[1]] },
							...(encryption && { encryptedFile: {}, metadataForEncryption: {} }),
						})),
					removeUpload,
					setProcessingUploads: jest.fn(),
				},
			},
			currentEditingMessage: { getMID: () => undefined },
			delivery: { getFileEncryption: async () => encryption, confirmFile, confirmFileGroup },
		}) as unknown as ChatAPI;

	const sent = (names: string[]) => names.map((name) => ({ files: [{ _id: name }] }));

	it('should send files picked together in one request, with the text apart from them', async () => {
		confirmFileGroup.mockResolvedValue(sent(['a.png', 'b.pdf']));

		await processMessageUploads(createGroupChat(['a.png', 'b.pdf']), createFakeMessage({ rid: 'room', msg: 'files' }));

		expect(confirmFileGroup).toHaveBeenCalledTimes(1);
		expect(confirmFileGroup).toHaveBeenCalledWith(
			'room',
			expect.objectContaining({
				msg: 'files',
				mediaGroupType: 'files',
				files: [expect.objectContaining({ _id: 'a.png' }), expect.objectContaining({ _id: 'b.pdf' })],
			}),
		);
		expect(confirmFile).not.toHaveBeenCalled();
		expect(removeUpload.mock.calls).toEqual([['a.png'], ['b.pdf']]);
	});

	it('should send a single file with its text, without a group', async () => {
		await processMessageUploads(createGroupChat(['a.png']), createFakeMessage({ rid: 'room', msg: 'one' }));

		expect(confirmFileGroup).not.toHaveBeenCalled();
		expect(confirmFile.mock.calls).toEqual([['room', 'a.png', expect.objectContaining({ msg: 'one' })]]);
	});

	it('should keep the files that were not sent in the composer', async () => {
		confirmFileGroup.mockResolvedValue(sent(['a.png']));

		await processMessageUploads(createGroupChat(['a.png', 'b.png']), createFakeMessage());

		expect(removeUpload.mock.calls).toEqual([['a.png']]);
		expect(dispatchToastMessage).toHaveBeenCalledWith({ type: 'error', message: 'Files_not_sent' });
	});

	it('should encrypt the text of a group in an encrypted room', async () => {
		const encryptMessageContent = jest.fn(async ({ msg }) => ({ ...encrypted, ciphertext: `encrypted ${msg}` }));
		confirmFileGroup.mockResolvedValue(sent(['a.png', 'b.png']));

		await processMessageUploads(
			createGroupChat(['a.png', 'b.png'], { isReady: () => true, shouldConvertSentMessages: async () => true, encryptMessageContent }),
			createFakeMessage({ msg: 'secret' }),
		);

		const [, body] = confirmFileGroup.mock.calls[0];
		expect(body).toMatchObject({ t: 'e2e', msg: '', content: { ciphertext: 'encrypted secret' } });
		expect(JSON.stringify(body)).not.toContain('"secret"');
	});

	it.each([
		['an album when every file is an image', ['a.png', 'b.jpg'], 'album'],
		['a list of files when images are sent with documents', ['a.png', 'b.pdf'], 'files'],
		['a list of files when an image cannot be previewed', ['a.png', 'b.heic'], 'files'],
		['a list of files when images are sent with a video', ['a.png', 'b.mp4'], 'files'],
		['a list of files when there is no image', ['a.pdf', 'b.pdf'], 'files'],
	])('should send %s', async (_case, names, mediaGroupType) => {
		confirmFileGroup.mockResolvedValue(sent(names));

		await processMessageUploads(createGroupChat(names), createFakeMessage());

		expect(confirmFileGroup.mock.calls[0][1]).toEqual(expect.objectContaining({ mediaGroupType }));
	});
});
