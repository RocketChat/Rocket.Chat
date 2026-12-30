import type { ClientRequest, IncomingMessage, ServerResponse } from 'http';
import http from 'http';
import { PassThrough } from 'stream';

import { proxy } from './proxy';

const incoming = (url: string) =>
	Object.assign(new PassThrough(), { url, method: 'POST', headers: { 'x-user-id': 'uid' } }) as unknown as IncomingMessage;

describe('proxy', () => {
	const request = jest.spyOn(http, 'request');

	beforeEach(() => {
		request.mockReset();
		request.mockReturnValue(new PassThrough() as unknown as ClientRequest);
	});

	afterAll(() => request.mockRestore());

	it('sends the request to the local server with its path, query, method and headers', () => {
		const next = jest.fn();

		proxy()(incoming('/api/v1/rooms.info?roomName=a%20b&x=1'), {} as ServerResponse, next);

		expect(request.mock.calls[0][0]).toMatchObject({
			hostname: 'localhost',
			port: 3000,
			path: '/api/v1/rooms.info?roomName=a%20b&x=1',
			method: 'POST',
			headers: { 'x-user-id': 'uid' },
		});
		expect(next).not.toHaveBeenCalled();
	});

	it.each(['/health', '/sockjs/info?cb=abc'])('leaves %s to this service', (url) => {
		const next = jest.fn();

		proxy()(incoming(url), {} as ServerResponse, next);

		expect(next).toHaveBeenCalledTimes(1);
		expect(request).not.toHaveBeenCalled();
	});
});
