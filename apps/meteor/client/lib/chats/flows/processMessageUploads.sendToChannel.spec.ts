import type { IMessage } from '@rocket.chat/core-typings';

import { processMessageUploads } from './processMessageUploads';
import { createFakeMessage } from '../../../../tests/mocks/data';
import { sdk } from '../../SDKClient';
import { e2e } from '../../e2ee/rocketchat.e2e';
import type { E2ERoom } from '../../e2ee/rocketchat.e2e.room';
import type { ChatAPI } from '../ChatAPI';
import type { EncryptedUpload, Upload } from '../Upload';

jest.mock('@rocket.chat/ui-client', () => ({ imperativeModal: { open: jest.fn(), close: jest.fn() }, GenericModal: () => null }));
jest.mock('../../SDKClient', () => ({ sdk: { rest: { post: jest.fn() } } }));
jest.mock('../../e2ee/rocketchat.e2e', () => ({ e2e: { getInstanceByRoomId: jest.fn() } }));
jest.mock('../../toast', () => ({ dispatchToastMessage: jest.fn() }));

const mockedPost = jest.mocked(sdk.rest.post);
const mockedGetE2ERoom = jest.mocked(e2e.getInstanceByRoomId);

const createUpload = (id: string): Upload => ({
	id,
	url: `/file-upload/${id}/${id}.png`,
	file: new File(['content'], `${id}.png`, { type: 'image/png' }),
	percentage: 100,
});

const createEncryptedUpload = (id: string): EncryptedUpload => ({
	...createUpload(id),
	encryptedFile: {
		file: new File(['encrypted'], `${id}.png`, { type: 'image/png' }),
		key: {},
		iv: 'iv',
		type: 'image/png',
		hash: 'hash',
	},
	metadataForEncryption: { name: `${id}.png` },
});

const createChat = (uploads: Upload[]) =>
	({
		composer: { uploads: { get: () => uploads, removeUpload: jest.fn(), setProcessingUploads: jest.fn() } },
		currentEditingMessage: { getMID: () => undefined },
	}) as unknown as ChatAPI;

const sentBodies = () => mockedPost.mock.calls.map(([, body]) => body);

beforeEach(() => {
	mockedGetE2ERoom.mockResolvedValue(null);
});

afterEach(() => {
	jest.clearAllMocks();
});

describe('processMessageUploads with "Also send to channel"', () => {
	it('should send a thread reply with a file to the channel too', async () => {
		const message: IMessage = createFakeMessage({ msg: 'hello', tmid: 'thread-id', tshow: true });

		await processMessageUploads(createChat([createUpload('file-1')]), message);

		expect(mockedPost).toHaveBeenCalledWith(
			`/v1/rooms.mediaConfirm/${message.rid}/file-1`,
			expect.objectContaining({ tmid: 'thread-id', tshow: true, msg: 'hello' }),
		);
	});

	it.each([
		['a thread reply with the option off', { tmid: 'thread-id' }],
		['a message outside a thread', {}],
	])('should not send %s to the channel', async (_, overrides: Partial<IMessage>) => {
		await processMessageUploads(createChat([createUpload('file-1')]), createFakeMessage({ msg: 'hello', ...overrides }));

		expect(mockedPost).toHaveBeenCalledTimes(1);
		expect(sentBodies()[0]).not.toHaveProperty('tshow');
	});

	it('should send an encrypted thread reply with a file to the channel too', async () => {
		const encryptedContent = { algorithm: 'rc.v1.aes-sha2', ciphertext: 'ciphertext' } as const;
		mockedGetE2ERoom.mockResolvedValue({
			shouldConvertSentMessages: jest.fn().mockResolvedValue(true),
			encryptMessageContent: jest.fn().mockResolvedValue(encryptedContent),
		} as unknown as E2ERoom);
		const message: IMessage = createFakeMessage({ msg: 'hello', tmid: 'thread-id', tshow: true });

		await processMessageUploads(createChat([createEncryptedUpload('file-1')]), message);

		expect(sentBodies()).toEqual([
			expect.objectContaining({ t: 'e2e', tmid: 'thread-id', tshow: true, content: encryptedContent, fileContent: encryptedContent }),
		]);
	});
});
