import type { FileEncryption } from '@rocket.chat/ddp-client/e2ee';

import { createFakeMessage } from '../../../../tests/mocks/data';
import type { ChatAPI } from '../ChatAPI';
import type { EncryptedUpload } from '../Upload';
import { processMessageUploads } from './processMessageUploads';

jest.mock('../../toast', () => ({ dispatchToastMessage: jest.fn() }));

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

const createChat = (encryption: FileEncryption | null, uploads = [upload]) => {
	const confirmFile = jest.fn();
	const chat = {
		composer: { uploads: { get: () => uploads, setProcessingUploads: jest.fn(), removeUpload: jest.fn() } },
		currentEditingMessage: { getMID: () => undefined },
		delivery: { getFileEncryption: async () => encryption, confirmFile },
	} as unknown as ChatAPI;
	return { chat, confirmFile };
};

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

describe('image dimensions in an encrypted room', () => {
	const sendImage = async (image: Partial<EncryptedUpload>) => {
		const encryptMessageContent = jest.fn(async () => encrypted);
		const { chat, confirmFile } = createChat({ isReady: () => true, shouldConvertSentMessages: async () => true, encryptMessageContent }, [
			{ ...upload, ...image },
		]);

		await processMessageUploads(chat, message);

		expect(confirmFile).toHaveBeenCalledTimes(1);
		return encryptMessageContent;
	};

	it('sends the dimensions when they were measured', async () => {
		const encryptMessageContent = await sendImage({
			file: new File(['png'], 'photo.png', { type: 'image/png' }),
			imageDimensions: { height: 480, width: 640 },
		});

		expect(encryptMessageContent).toHaveBeenCalledWith(
			expect.objectContaining({ attachments: [expect.objectContaining({ image_dimensions: { height: 480, width: 640 } })] }),
		);
	});

	// HEIC photos from phones are image/* but most browsers can't decode them; the send must not be aborted.
	it('leaves the dimensions out when the browser could not decode the image', async () => {
		const encryptMessageContent = await sendImage({ file: new File(['heic'], 'photo.heic', { type: 'image/heic' }) });

		expect(encryptMessageContent).toHaveBeenCalledWith(
			expect.objectContaining({ attachments: [expect.not.objectContaining({ image_dimensions: undefined })] }),
		);
	});
});
