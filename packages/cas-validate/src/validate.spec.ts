import type { ClientRequest, IncomingMessage, RequestOptions } from 'node:http';
import https from 'node:https';
import { PassThrough } from 'node:stream';

import type { CasCallbackExtendedData, CasOptions } from './validate.js';
import { getQueryPath, validate } from './validate.js';

describe('getQueryPath', () => {
	it('should generate the correct query path without trailing slash', () => {
		const partialPathname = '/cas';
		const validatePath = 'validate';
		const query = { ticket: 'ST-12345', service: 'https://myapp.com' };

		const result = getQueryPath(partialPathname, validatePath, query);

		expect(result).toBe('/cas/validate?ticket=ST-12345&service=https%3A%2F%2Fmyapp.com');
	});

	it('should generate the correct query path with trailing slash', () => {
		const partialPathname = '/cas/';
		const validatePath = 'validate';
		const query = { ticket: 'ST-12345', service: 'https://myapp.com' };

		const result = getQueryPath(partialPathname, validatePath, query);

		expect(result).toBe('/cas/validate?ticket=ST-12345&service=https%3A%2F%2Fmyapp.com');
	});

	it('should generate the correct query path with `/` partialPathname', () => {
		const partialPathname = '/';
		const validatePath = 'validate';
		const query = { ticket: 'ST-12345', service: 'https://myapp.com' };

		const result = getQueryPath(partialPathname, validatePath, query);

		expect(result).toBe('/validate?ticket=ST-12345&service=https%3A%2F%2Fmyapp.com');
	});

	it('should generate the correct query path with empty partialPathname', () => {
		const partialPathname = '';
		const validatePath = 'validate';
		const query = { ticket: 'ST-12345', service: 'https://myapp.com' };

		const result = getQueryPath(partialPathname, validatePath, query);

		expect(result).toBe('/validate?ticket=ST-12345&service=https%3A%2F%2Fmyapp.com');
	});

	it('should generate the correct query path with empty query', () => {
		const partialPathname = '/cas';
		const validatePath = 'validate';
		const query = {};

		const result = getQueryPath(partialPathname, validatePath, query);

		expect(result).toBe('/cas/validate');
	});
});

const CAS2 = { base_url: 'https://cas.example.com/cas', service: 'https://chat.example.com', version: 2.0 } as const;
const CAS1 = { ...CAS2, version: 1.0 } as const;

const serviceResponse = (body: string) => `<cas:serviceResponse xmlns:cas='http://www.yale.edu/tp/cas'>${body}</cas:serviceResponse>`;

const answer = (body: string) =>
	jest.spyOn(https, 'get').mockImplementation(((_options: RequestOptions, onResponse: (res: IncomingMessage) => void) => {
		const res = new PassThrough();
		setImmediate(() => {
			onResponse(res as unknown as IncomingMessage);
			res.end(body);
		});
		return new PassThrough() as unknown as ClientRequest;
	}) as typeof https.get);

const validateTicket = (options: CasOptions, renew = false) =>
	new Promise<{ err: Error | undefined; status: unknown; username?: string; extended?: CasCallbackExtendedData }>((resolve) =>
		validate(options, 'ST-1', (err, status, username, extended) => resolve({ err, status, username, extended }), renew),
	);

describe('validate', () => {
	afterEach(() => {
		jest.restoreAllMocks();
	});

	describe('CAS 1.0', () => {
		it('accepts the ticket for the user the server names after yes', async () => {
			answer('yes\njsmith\n');

			expect(await validateTicket(CAS1)).toEqual({ err: undefined, status: true, username: 'jsmith', extended: undefined });
		});

		it('rejects the ticket when the server answers no', async () => {
			answer('no\n');

			expect(await validateTicket(CAS1)).toEqual({ err: undefined, status: false, username: undefined, extended: undefined });
		});

		it('gives a format error for any other answer', async () => {
			answer('maybe\n');

			const { err, status } = await validateTicket(CAS1);

			expect(err?.message).toBe('Bad response format.');
			expect(status).toBeUndefined();
		});

		it('gives a format error for yes without a user', async () => {
			answer('yes');

			expect((await validateTicket(CAS1)).err?.message).toBe('Bad response format.');
		});
	});

	describe('CAS 2.0', () => {
		it('accepts the ticket with the username, the proxy granting ticket and the proxies', async () => {
			answer(
				serviceResponse(`<cas:authenticationSuccess>
					<cas:user>jsmith</cas:user>
					<cas:proxyGrantingTicket>PGTIOU-84678-8a9d2</cas:proxyGrantingTicket>
					<cas:proxies>
						<cas:proxy>https://proxy1.example.com/pgtUrl</cas:proxy>
					</cas:proxies>
				</cas:authenticationSuccess>`),
			);

			expect(await validateTicket(CAS2)).toEqual({
				err: undefined,
				status: true,
				username: 'jsmith',
				extended: {
					username: 'jsmith',
					attributes: {},
					PGTIOU: 'PGTIOU-84678-8a9d2',
					ticket: 'ST-1',
					proxies: ['https://proxy1.example.com/pgtUrl'],
				},
			});
		});

		it('reads Jasig attributes, with a repeated name as a list', async () => {
			answer(
				serviceResponse(`<cas:authenticationSuccess>
					<cas:user>jsmith</cas:user>
					<cas:attributes>
						<cas:surname>Smith</cas:surname>
						<cas:memberOf>Staff</cas:memberOf>
						<cas:memberOf>Spanish</cas:memberOf>
					</cas:attributes>
				</cas:authenticationSuccess>`),
			);

			expect((await validateTicket(CAS2)).extended?.attributes).toEqual({ surname: ['Smith'], memberof: ['Staff', 'Spanish'] });
		});

		it('reads RubyCAS attributes, with a repeated name as a list', async () => {
			answer(
				serviceResponse(`<cas:authenticationSuccess>
					<cas:user>jsmith</cas:user>
					<cas:surname>Smith</cas:surname>
					<cas:memberOf>Staff</cas:memberOf>
					<cas:memberOf>Spanish</cas:memberOf>
					<cas:proxyGrantingTicket>PGTIOU-1</cas:proxyGrantingTicket>
				</cas:authenticationSuccess>`),
			);

			expect((await validateTicket(CAS2)).extended?.attributes).toEqual({ surname: ['Smith'], memberof: ['Staff', 'Spanish'] });
		});

		it('reads name-value attributes, with a repeated name as a list', async () => {
			answer(
				serviceResponse(
					`<cas:authenticationSuccess><cas:user>jsmith</cas:user><cas:attribute name='surname' value='Smith'/><cas:attribute name='memberOf' value='Staff'/><cas:attribute name='memberOf' value='Spanish'/></cas:authenticationSuccess>`,
				),
			);

			expect((await validateTicket(CAS2)).extended?.attributes).toEqual({ surname: ['Smith'], memberOf: ['Staff', 'Spanish'] });
		});

		it('reads name-value attributes on separate lines as one attribute named attribute', async () => {
			answer(
				serviceResponse(`<cas:authenticationSuccess>
					<cas:user>jsmith</cas:user>
					<cas:attribute name='surname' value='Smith' />
					<cas:attribute name='memberOf' value='Staff' />
				</cas:authenticationSuccess>`),
			);

			expect(Object.keys((await validateTicket(CAS2)).extended?.attributes ?? {})).toEqual(['attribute']);
		});

		it('joins the proxies of one proxies list into one string', async () => {
			answer(
				serviceResponse(`<cas:authenticationSuccess>
					<cas:user>jsmith</cas:user>
					<cas:proxies><cas:proxy>https://p1.example.com</cas:proxy><cas:proxy>https://p2.example.com</cas:proxy></cas:proxies>
				</cas:authenticationSuccess>`),
			);

			expect((await validateTicket(CAS2)).extended?.proxies).toEqual(['https://p1.example.comhttps://p2.example.com']);
		});

		it('gives the failure code and text when the server refuses the ticket', async () => {
			answer(serviceResponse(`<cas:authenticationFailure code='INVALID_TICKET'>Ticket ST-1 not recognized</cas:authenticationFailure>`));

			const { err, status } = await validateTicket(CAS2);

			expect(err?.message).toBe('Validation failed [INVALID_TICKET]: Ticket ST-1 not recognized');
			expect(status).toBe(false);
		});

		it('gives a format error for an answer with neither success nor failure', async () => {
			answer(serviceResponse(''));

			expect((await validateTicket(CAS2)).err?.message).toBe('Bad response format.');
		});
	});

	describe('request', () => {
		it('asks the CAS 1.0 validate path with the ticket and the service, over a verified TLS connection', async () => {
			const get = answer('no\n');

			await validateTicket(CAS1);

			expect(get.mock.calls[0][0]).toMatchObject({
				host: 'cas.example.com',
				rejectUnauthorized: true,
				path: '/cas/validate?ticket=ST-1&service=https%3A%2F%2Fchat.example.com',
			});
		});

		it('asks the CAS 2.0 proxy validation path, with renew=1 when renew is asked', async () => {
			const get = answer('');

			await validateTicket(CAS2, true);

			expect(get.mock.calls[0][0]).toMatchObject({ path: '/cas/proxyValidate?ticket=ST-1&service=https%3A%2F%2Fchat.example.com&renew=1' });
		});

		it.each([
			['the default port', 'https://cas.example.com/cas', 'cas.example.com', 443],
			['the port of the base URL', 'https://cas.example.com:8443/cas/', 'cas.example.com', 8443],
			['an IPv6 host without its brackets', 'https://[::1]:8443/cas', '::1', 8443],
		])('connects to %s', async (_case, base_url, host, port) => {
			const get = answer('no\n');

			await validateTicket({ ...CAS1, base_url });

			const options = get.mock.calls[0][0] as RequestOptions;
			expect(options).toMatchObject({ host, path: '/cas/validate?ticket=ST-1&service=https%3A%2F%2Fchat.example.com' });
			expect(Number(options.port ?? 443)).toBe(port);
		});

		it('asks the validate path at the root when the base URL has no path', async () => {
			const get = answer('no\n');

			await validateTicket({ ...CAS1, base_url: 'https://cas.example.com' });

			expect(get.mock.calls[0][0]).toMatchObject({ path: '/validate?ticket=ST-1&service=https%3A%2F%2Fchat.example.com' });
		});

		it.each([
			['without a base URL', { ...CAS2, base_url: '' }, 'Required CAS option `base_url` missing.'],
			['without https', { ...CAS2, base_url: 'http://cas.example.com/cas' }, 'Only https CAS servers are supported.'],
			['without a host', { ...CAS2, base_url: 'https:///cas' }, 'Option `base_url` must be a valid url like: https://example.com/cas'],
			['with only a protocol', { ...CAS2, base_url: 'https://' }, 'Option `base_url` must be a valid url like: https://example.com/cas'],
			[
				'without the slashes before the host',
				{ ...CAS2, base_url: 'https:cas.example.com/cas' },
				'Option `base_url` must be a valid url like: https://example.com/cas',
			],
			['that is not a URL', { ...CAS2, base_url: 'cas' }, 'Only https CAS servers are supported.'],
			['without a service', { ...CAS2, service: '' }, 'Required CAS option `service` missing.'],
		])('refuses a configuration %s', (_case, options, message) => {
			const get = jest.spyOn(https, 'get');

			expect(() => validate(options, 'ST-1', jest.fn())).toThrow(message);
			expect(get).not.toHaveBeenCalled();
		});
	});
});
