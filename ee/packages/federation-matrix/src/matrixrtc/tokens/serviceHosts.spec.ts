import { requestJson } from './outbound.js';
import { forgetHomeserverHosts, hostOf, isTokenServiceOf } from './serviceHosts.js';

jest.mock('./outbound.js', () => ({ requestJson: jest.fn() }));

const mockRequestJson = jest.mocked(requestJson);

const wellKnowns = (answers: { server?: unknown; client?: unknown }) =>
	mockRequestJson.mockImplementation(async (url) => {
		const body = url.endsWith('/server') ? answers.server : answers.client;
		return body === undefined ? { status: 404, body: undefined } : { status: 200, body };
	});

describe('hostOf', () => {
	it.each([
		['matrix.org', 'matrix.org'],
		['Matrix.ORG:8448', 'matrix.org'],
		['[2001:db8::1]:8448', '2001:db8::1'],
		['2001:db8::1', '2001:db8::1'],
	])('reads the host of %s', (authority, host) => {
		expect(hostOf(authority)).toBe(host);
	});
});

describe('isTokenServiceOf', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		forgetHomeserverHosts();
	});

	it("accepts a service on the homeserver's own host, as Rocket.Chat announces it", async () => {
		wellKnowns({});

		expect(await isTokenServiceOf('rc2', 'https://rc2/matrixrtc/livekit-jwt')).toBe(true);
	});

	it('accepts a service on the host the homeserver delegates federation to', async () => {
		wellKnowns({ server: { 'm.server': 'synapse.example.org:443' } });

		expect(await isTokenServiceOf('example.org', 'https://synapse.example.org/livekit/jwt')).toBe(true);
	});

	it("accepts a service the homeserver's .well-known tells its clients to use", async () => {
		wellKnowns({
			client: { 'org.matrix.msc4143.rtc_foci': [{ type: 'livekit', livekit_service_url: 'https://livekit-jwt.call.example.net' }] },
		});

		expect(await isTokenServiceOf('example.org', 'https://livekit-jwt.call.example.net/')).toBe(true);
	});

	it("refuses a service on a host the homeserver does not name, such as another server's or an internal one", async () => {
		wellKnowns({
			server: { 'm.server': 'synapse.example.org:443' },
			client: { 'org.matrix.msc4143.rtc_foci': [{ type: 'livekit', livekit_service_url: 'https://livekit-jwt.example.org' }] },
		});

		expect(await isTokenServiceOf('example.org', 'https://collector.attacker.test/rtc')).toBe(false);
		expect(await isTokenServiceOf('example.org', 'https://metadata.internal/latest')).toBe(false);
	});

	it('reads only the announcing homeserver, asking it once', async () => {
		wellKnowns({ server: { 'm.server': 'synapse.example.org' } });

		await isTokenServiceOf('example.org', 'https://synapse.example.org/livekit/jwt');
		await isTokenServiceOf('example.org', 'https://example.org/livekit/jwt');

		expect(mockRequestJson.mock.calls.map(([url]) => url).sort()).toEqual([
			'https://example.org/.well-known/matrix/client',
			'https://example.org/.well-known/matrix/server',
		]);
	});

	it('follows a .well-known that redirects, as Matrix discovery does', async () => {
		mockRequestJson.mockImplementation(async (url) => {
			if (url === 'https://example.org/.well-known/matrix/server') {
				return { status: 301, body: undefined, location: 'https://www.example.org/.well-known/matrix/server' };
			}
			if (url === 'https://www.example.org/.well-known/matrix/server') {
				return { status: 200, body: { 'm.server': 'sfu.example.net:443' } };
			}
			return { status: 404, body: undefined };
		});

		await expect(isTokenServiceOf('example.org', 'https://sfu.example.net/livekit/jwt')).resolves.toBe(true);
	});

	it('stops following a .well-known that keeps redirecting', async () => {
		mockRequestJson.mockImplementation(async (url) =>
			url.includes('/server') ? { status: 302, body: undefined, location: `${url}?again` } : { status: 404, body: undefined },
		);

		await expect(isTokenServiceOf('example.org', 'https://example.org/livekit/jwt')).resolves.toBe(true);
		expect(mockRequestJson.mock.calls.filter(([url]) => url.includes('/server'))).toHaveLength(4);
	});

	it("still accepts the homeserver's own host when its .well-known cannot be read", async () => {
		mockRequestJson.mockRejectedValue(new Error('Refusing example.org: it resolves to 10.0.0.1, which is not public'));

		expect(await isTokenServiceOf('example.org', 'https://example.org/livekit/jwt')).toBe(true);
		expect(await isTokenServiceOf('example.org', 'https://elsewhere.example.net/livekit/jwt')).toBe(false);
	});
});
