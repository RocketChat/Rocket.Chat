import { createFakeMessage } from '../../../../tests/mocks/data';
import { e2e } from '../../e2ee/rocketchat.e2e';
import { sdk } from '../../SDKClient';
import { dispatchToastMessage } from '../../toast';
import type { ChatAPI } from '../ChatAPI';
import { processMessageUploads } from './processMessageUploads';

jest.mock('../../SDKClient', () => ({ sdk: { rest: { post: jest.fn() } } }));
jest.mock('../../e2ee/rocketchat.e2e', () => ({ e2e: { getInstanceByRoomId: jest.fn().mockResolvedValue(undefined) } }));
jest.mock('../../toast', () => ({ dispatchToastMessage: jest.fn() }));
jest.mock('../../../../lib/i18n', () => ({ t: (key: string) => key }));

const mockedPost = jest.mocked(sdk.rest.post);

const mimeTypes: Record<string, string> = {
	png: 'image/png',
	jpg: 'image/jpeg',
	heic: 'image/heic',
	pdf: 'application/pdf',
	mp4: 'video/mp4',
};

const removeUpload = jest.fn();

const createChat = (names: string[]) =>
	({
		composer: {
			uploads: {
				get: () => names.map((name) => ({ id: name, url: `/file-upload/${name}`, file: { name, type: mimeTypes[name.split('.')[1]] } })),
				removeUpload,
				setProcessingUploads: jest.fn(),
			},
		},
		currentEditingMessage: { getMID: () => undefined },
	}) as unknown as ChatAPI;

const sent = (names: string[]) => ({ files: names.map((name) => ({ files: [{ _id: name }] })) }) as never;

beforeEach(() => {
	mockedPost.mockReset();
	jest.clearAllMocks();
});

it('should send files picked together in one request, with the text apart from them', async () => {
	mockedPost.mockResolvedValue(sent(['a.png', 'b.pdf']));

	await processMessageUploads(createChat(['a.png', 'b.pdf']), createFakeMessage({ rid: 'room', msg: 'files' }));

	expect(mockedPost).toHaveBeenCalledTimes(1);
	expect(mockedPost).toHaveBeenCalledWith(
		'/v1/rooms.mediaConfirmGroup/room',
		expect.objectContaining({
			msg: 'files',
			mediaGroupType: 'files',
			files: [expect.objectContaining({ _id: 'a.png' }), expect.objectContaining({ _id: 'b.pdf' })],
		}),
	);
	expect(removeUpload.mock.calls).toEqual([['a.png'], ['b.pdf']]);
});

it('should send a single file with its text, without a group', async () => {
	await processMessageUploads(createChat(['a.png']), createFakeMessage({ rid: 'room', msg: 'one' }));

	expect(mockedPost.mock.calls).toEqual([['/v1/rooms.mediaConfirm/room/a.png', expect.objectContaining({ msg: 'one' })]]);
});

it('should keep the files that were not sent in the composer', async () => {
	mockedPost.mockResolvedValue(sent(['a.png']));

	await processMessageUploads(createChat(['a.png', 'b.png']), createFakeMessage());

	expect(removeUpload.mock.calls).toEqual([['a.png']]);
	expect(dispatchToastMessage).toHaveBeenCalledWith({ type: 'error', message: 'Files_not_sent' });
});

it('should encrypt the text of a group in an encrypted room', async () => {
	const encryptMessageContent = jest.fn(async ({ msg }) => ({ algorithm: 'rc.v2.aes-sha2', ciphertext: `encrypted ${msg}` }));
	jest
		.mocked(e2e.getInstanceByRoomId)
		.mockResolvedValueOnce({ shouldConvertSentMessages: async () => true, encryptMessageContent } as never);
	mockedPost.mockResolvedValue(sent(['a.png', 'b.png']));
	const chat = createChat(['a.png', 'b.png']);
	const uploads = chat.composer?.uploads.get().map((upload) => ({ ...upload, encryptedFile: {}, metadataForEncryption: {} }));
	Object.assign(chat.composer?.uploads ?? {}, { get: () => uploads });

	await processMessageUploads(chat, createFakeMessage({ msg: 'secret' }));

	const [, body] = mockedPost.mock.calls[0] as unknown as [string, Record<string, unknown>];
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
	mockedPost.mockResolvedValue(sent(names));

	await processMessageUploads(createChat(names), createFakeMessage());

	expect(mockedPost.mock.calls[0][1]).toEqual(expect.objectContaining({ mediaGroupType }));
});
