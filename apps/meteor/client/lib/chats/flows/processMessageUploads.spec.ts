import { createFakeMessage } from '../../../../tests/mocks/data';
import { sdk } from '../../SDKClient';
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

const createChat = (names: string[]) =>
	({
		composer: {
			uploads: {
				get: () => names.map((name) => ({ id: name, url: `/file-upload/${name}`, file: { name, type: mimeTypes[name.split('.')[1]] } })),
				removeUpload: jest.fn(),
				setProcessingUploads: jest.fn(),
			},
		},
		currentEditingMessage: { getMID: () => undefined },
	}) as unknown as ChatAPI;

const sentGroupIds = () => (mockedPost.mock.calls as unknown as [string, { mediaGroupId?: string }][]).map(([, body]) => body.mediaGroupId);

beforeEach(() => {
	mockedPost.mockReset();
});

it('should send files picked together in the same media group', async () => {
	await processMessageUploads(createChat(['a.png', 'b.png', 'c.pdf']), createFakeMessage({ msg: 'files' }));

	const groupIds = sentGroupIds();

	expect(groupIds).toHaveLength(3);
	expect(groupIds[0]).toEqual(expect.any(String));
	expect(new Set(groupIds).size).toBe(1);
});

it('should use another media group for the next files', async () => {
	await processMessageUploads(createChat(['a.png', 'b.png']), createFakeMessage());
	await processMessageUploads(createChat(['c.png', 'd.png']), createFakeMessage());

	expect(new Set(sentGroupIds()).size).toBe(2);
});

it('should send a single file without a media group', async () => {
	await processMessageUploads(createChat(['a.png']), createFakeMessage());

	expect(sentGroupIds()).toEqual([undefined]);
});

it.each([
	['an album when every file is an image', ['a.png', 'b.jpg'], 'album'],
	['a list of files when images are sent with documents', ['a.png', 'b.pdf'], 'files'],
	['a list of files when an image cannot be previewed', ['a.png', 'b.heic'], 'files'],
	['a list of files when images are sent with a video', ['a.png', 'b.mp4'], 'files'],
	['a list of files when there is no image', ['a.pdf', 'b.pdf'], 'files'],
])('should send %s', async (_case, names, mediaGroupType) => {
	await processMessageUploads(createChat(names), createFakeMessage());

	expect(mockedPost.mock.calls.map(([, body]) => body)).toEqual(names.map(() => expect.objectContaining({ mediaGroupType })));
});
