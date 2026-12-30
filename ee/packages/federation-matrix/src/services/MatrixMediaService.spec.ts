import { Upload } from '@rocket.chat/core-services';
import { federationSDK } from '@rocket.chat/federation-sdk';
import { mockModel } from '@rocket.chat/models/testing';

import { getMatrixMediaRoutes } from '../api/_matrix/media';
import { MatrixMediaService } from './MatrixMediaService';

jest.mock('@rocket.chat/core-services', () => ({ Upload: { getFileBuffer: jest.fn() } }));
jest.mock('@rocket.chat/federation-sdk', () => ({
	federationSDK: { getConfig: () => 'rc1', getLatestRoomState: jest.fn(), verifyRequestSignature: jest.fn(), canAccessResource: jest.fn() },
	roomIdSchema: { parse: (id: string) => id },
}));
jest.mock('@rocket.chat/logger', () => ({ Logger: jest.fn(() => ({ error: jest.fn() })) }));

describe('Matrix encrypted federation media access', () => {
	const mediaId = 'c'.repeat(32);
	const mrid = '!dm:rc1';
	const encryption = { algorithm: 'm.megolm.v1.aes-sha2' };
	const room = { _id: 'room', t: 'd', federated: true, federation: { mrid, encryption } };
	const federation = { mrid, serverName: 'rc1', mediaId, mxcUri: `mxc://rc1/${mediaId}`, encrypted: true };
	const file = {
		_id: 'native',
		rid: 'room',
		userId: 'me',
		name: `${mediaId}.bin`,
		type: 'application/octet-stream',
		size: 2,
		complete: true,
		federation,
	};
	const findMedia = jest.fn();
	const findRoom = jest.fn();
	const getFile = (origin?: string) => MatrixMediaService.getLocalFileForMatrixNode(mediaId, 'rc1', origin);

	beforeAll(() => {
		mockModel('Rooms', { findOneById: findRoom });
		mockModel('Avatars', { findOneByETag: jest.fn().mockResolvedValue(null) });
		mockModel('Uploads', { findByFederationMediaIdAndServerName: findMedia, findOneById: jest.fn().mockResolvedValue(file) });
	});

	beforeEach(() => {
		findMedia.mockResolvedValue(file);
		findRoom.mockResolvedValue(room);
		(federationSDK.getLatestRoomState as jest.Mock).mockResolvedValue(
			new Map<string, object>([
				['m.room.create:', {}],
				['m.room.encryption:', { getContent: () => encryption }],
				['m.room.member:@one:hs1:8448', { getMembership: () => 'join' }],
				['m.room.member:@two:hs2', { getMembership: () => 'invite' }],
				['m.room.member:@three:hs3', { getMembership: () => 'leave' }],
			]),
		);
	});

	it('only serves a signed origin still joined to the mapped encrypted room', async () => {
		for (const origin of [undefined, 'hs1', 'hs2', 'hs3']) await expect(getFile(origin)).resolves.toBeNull();
		await expect(getFile('hs1:8448')).resolves.toBe(file);
		findRoom.mockResolvedValue({ ...room, federation: { ...room.federation, mrid: '!other:rc1' } });
		await expect(getFile('hs1:8448')).resolves.toBeNull();
	});

	it('returns exact ciphertext in a signed multipart download only for a currently joined server', async () => {
		const app = getMatrixMediaRoutes().getHonoRouter();
		const request = () => app.request(`/v1/media/download/${mediaId}`, { headers: { Authorization: 'X-Matrix origin="hs1:8448"' } });
		jest.mocked(federationSDK.canAccessResource).mockResolvedValue(true);
		jest.mocked(federationSDK.verifyRequestSignature).mockResolvedValueOnce('hs2').mockResolvedValueOnce('hs1:8448');
		const ciphertext = Buffer.from([255, 0]);
		jest.mocked(Upload.getFileBuffer).mockResolvedValue(ciphertext);
		expect((await request()).status).toBe(404);
		expect(Upload.getFileBuffer).not.toHaveBeenCalled();
		const response = await request();
		expect(response.status).toBe(200);
		const boundary = response.headers.get('content-type')?.match(/^multipart\/mixed; boundary=(.+)$/)?.[1];
		expect(boundary).toBeDefined();
		const expected = Buffer.concat([
			Buffer.from(
				`--${boundary}\r\nContent-Type: application/json\r\n\r\n{}\r\n--${boundary}\r\nContent-Type: application/octet-stream\r\nContent-Disposition: attachment; filename="${mediaId}.bin"\r\n\r\n`,
			),
			ciphertext,
			Buffer.from(`\r\n--${boundary}--\r\n`),
		]);
		expect(Buffer.from(await response.arrayBuffer())).toEqual(expected);
	});

	it('refuses to serve encrypted media whose stored name or MIME could disclose original metadata', async () => {
		for (const change of [{ name: 'private.webm' }, { type: 'video/webm' }]) {
			findMedia.mockResolvedValueOnce({ ...file, ...change });
			await expect(getFile('hs1:8448')).resolves.toBeNull();
		}
	});

	it('never falls back to native upload IDs or clear message attachments', async () => {
		findMedia.mockResolvedValueOnce(null);
		await expect(MatrixMediaService.getLocalFileForMatrixNode('native', 'rc1', 'hs1:8448')).resolves.toBeNull();
		await expect(MatrixMediaService.prepareLocalFileForMatrix('native', 'rc1', mrid)).rejects.toThrow(/encrypted/i);
		await expect(MatrixMediaService.downloadAndStoreRemoteFile(federation.mxcUri, mrid, file)).rejects.toThrow(/encrypted/i);
	});
});
