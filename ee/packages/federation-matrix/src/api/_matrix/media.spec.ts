import { getMatrixMediaRoutes } from './media';

jest.mock('@rocket.chat/federation-sdk', () => ({
	federationSDK: {
		verifyRequestSignature: jest.fn().mockResolvedValue('remote.example'),
		canAccessResource: jest.fn().mockResolvedValue(true),
		getConfig: jest.fn().mockReturnValue('local.example'),
	},
}));

jest.mock('../../services/MatrixMediaService', () => ({
	MatrixMediaService: {
		getLocalFileForMatrixNode: jest.fn().mockResolvedValue({ name: 'file.bin', type: 'application/octet-stream' }),
		getLocalFileBuffer: jest.fn().mockResolvedValue(Buffer.alloc(128 * 1024, 0xff)),
	},
}));

it('streams the multipart headers separately from the opaque file and preserves exact bytes and length', async () => {
	const response = await getMatrixMediaRoutes()
		.getHonoRouter()
		.request('/v1/media/download/file', {
			headers: { Authorization: 'X-Matrix origin="remote.example"' },
		});
	expect(response.status).toBe(200);
	const boundary = response.headers.get('content-type')?.split('boundary=')[1];
	expect(boundary).toBeTruthy();
	const reader = response.body?.getReader();
	if (!reader) throw new Error('Missing media response');
	const header = `--${boundary}\r\nContent-Type: application/json\r\n\r\n{}\r\n--${boundary}\r\nContent-Type: application/octet-stream\r\nContent-Disposition: attachment; filename="file.bin"\r\n\r\n`;
	const end = `\r\n--${boundary}--\r\n`;
	const file = Buffer.alloc(128 * 1024, 0xff);
	expect(response.headers.get('content-length')).toBe(String(header.length + file.length + end.length));
	const first = await reader.read();
	expect(first.value?.byteLength).toBe(header.length);
	expect(new TextDecoder().decode(first.value)).toBe(header);
	const next = await reader.read();
	expect(next.value && file.equals(next.value)).toBe(true);
	expect(new TextDecoder().decode((await reader.read()).value)).toBe(end);
	expect((await reader.read()).done).toBe(true);
});
