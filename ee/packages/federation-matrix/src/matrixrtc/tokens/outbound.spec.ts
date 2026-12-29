import { lookup } from 'node:dns';
import { EventEmitter } from 'node:events';
import { request } from 'node:https';
import { Readable } from 'node:stream';

import { BodyTooLargeError, checkedLookup, isPublicAddress, readBoundedBody, requestJson } from './outbound.js';

jest.mock('node:dns', () => ({ lookup: jest.fn() }));
jest.mock('node:https', () => ({ request: jest.fn() }));

const mockRequest = jest.mocked(request) as unknown as jest.Mock;

/** Answers the next request with a redirect to `location`, the way a server would. */
const answersRedirect = (location: string) =>
	mockRequest.mockImplementation((_url, _options, onResponse: (res: unknown) => void) => {
		const req = Object.assign(new EventEmitter(), {
			end: () => onResponse(Object.assign(Readable.from([]), { statusCode: 301, headers: { location } })),
		});
		return req;
	});

const mockLookup = jest.mocked(lookup) as unknown as jest.Mock;

const resolvesTo = (...addresses: string[]) =>
	mockLookup.mockImplementation((_host, _options, callback) =>
		callback(
			null,
			addresses.map((address) => ({ address, family: address.includes(':') ? 6 : 4 })),
		),
	);

const lookupOf = (hostname: string, all = false) =>
	new Promise<{ err: NodeJS.ErrnoException | null; address: unknown; family?: number }>((resolve) =>
		checkedLookup(hostname, { all }, (err, address, family) => resolve({ err, address, family })),
	);

describe('isPublicAddress', () => {
	it.each(['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111', '::ffff:8.8.8.8'])('takes %s as public', (address) => {
		expect(isPublicAddress(address)).toBe(true);
	});

	it.each([
		'127.0.0.1',
		'10.1.2.3',
		'172.20.0.5',
		'192.168.1.1',
		'169.254.169.254',
		'100.64.0.1',
		'0.0.0.0',
		'::1',
		'::',
		'fd00::1',
		'fe80::1',
		'::ffff:127.0.0.1',
		'::ffff:10.0.0.1',
		'not-an-address',
	])('refuses %s', (address) => {
		expect(isPublicAddress(address)).toBe(false);
	});
});

describe('checkedLookup', () => {
	const previous = process.env.MATRIXRTC_ALLOW_PRIVATE_TOKEN_SERVICES;

	beforeEach(() => {
		jest.clearAllMocks();
		delete process.env.MATRIXRTC_ALLOW_PRIVATE_TOKEN_SERVICES;
	});

	afterAll(() => {
		process.env.MATRIXRTC_ALLOW_PRIVATE_TOKEN_SERVICES = previous;
	});

	it('connects to the public address it checked', async () => {
		resolvesTo('203.0.113.7');

		expect(await lookupOf('rc2.example.org')).toEqual({ err: null, address: '203.0.113.7', family: 4 });
	});

	it('refuses a host that resolves to a private address', async () => {
		resolvesTo('10.0.0.5');

		const { err } = await lookupOf('internal.example.org');
		expect(err?.message).toContain('not public');
	});

	it('refuses a host when any of its addresses is private, so the connection cannot pick that one', async () => {
		resolvesTo('203.0.113.7', '127.0.0.1');

		const { err } = await lookupOf('rebinding.example.org', true);
		expect(err?.message).toContain('127.0.0.1');
	});

	it('lets private addresses through when local development opts out', async () => {
		process.env.MATRIXRTC_ALLOW_PRIVATE_TOKEN_SERVICES = 'true';
		resolvesTo('172.20.0.5');

		expect(await lookupOf('rc2')).toEqual({ err: null, address: '172.20.0.5', family: 4 });
	});
});

describe('readBoundedBody', () => {
	it('reads a body within the bound', async () => {
		expect((await readBoundedBody(Readable.from([Buffer.from('{"a":1}')]), 64, 'https://x')).toString()).toBe('{"a":1}');
	});

	it('stops reading a body past the bound', async () => {
		const stream = Readable.from([Buffer.alloc(40), Buffer.alloc(40), Buffer.alloc(40)]);

		await expect(readBoundedBody(stream, 64, 'https://x')).rejects.toBeInstanceOf(BodyTooLargeError);
	});
});

describe('requestJson', () => {
	beforeEach(() => jest.clearAllMocks());

	it('refuses a service not served over HTTPS, without resolving it', async () => {
		await expect(
			requestJson('http://rc2/matrixrtc/livekit-jwt/get_token', { method: 'POST', maxBytes: 64, timeoutMs: 1000 }),
		).rejects.toThrow('HTTPS');
		expect(mockLookup).not.toHaveBeenCalled();
	});

	it.each(['https://127.0.0.1/get_token', 'https://[::1]/get_token', 'https://169.254.169.254/latest'])(
		'refuses %s, an address that would be connected to without a lookup',
		async (url) => {
			await expect(requestJson(url, { method: 'POST', maxBytes: 64, timeoutMs: 1000 })).rejects.toThrow('not a public address');
		},
	);

	it('reads where a redirect points, relative to the request', async () => {
		answersRedirect('/elsewhere/server');

		await expect(
			requestJson('https://example.org/.well-known/matrix/server', { method: 'GET', maxBytes: 64, timeoutMs: 1000 }),
		).resolves.toEqual({ status: 301, body: undefined, location: 'https://example.org/elsewhere/server' });
	});

	it('fails on a redirect that does not point to a URL', async () => {
		answersRedirect('https://[');

		await expect(
			requestJson('https://example.org/.well-known/matrix/server', { method: 'GET', maxBytes: 64, timeoutMs: 1000 }),
		).rejects.toThrow('Invalid URL');
	});
});
