import { Settings } from '@rocket.chat/core-services';
import { federationSDK } from '@rocket.chat/federation-sdk';
import { mockModel } from '@rocket.chat/models/testing';

import { configureMatrixRTC } from '../../matrixrtc/config.js';
import { legacyLiveKitIdentityFor, liveKitRoomAliasFor, sfuGetLiveKitIdentityFor } from '../../matrixrtc/derive.js';
import type { IMatrixRTCLiveKitIssuer } from '../../matrixrtc/issuer.js';
import { setMatrixRTCLiveKitIssuer } from '../../matrixrtc/issuer.js';
import { issueOpenIdToken } from '../../matrixrtc/openid.js';
import { getMatrixRTCTokenServiceRoutes } from './livekit-jwt.js';

jest.mock('@rocket.chat/core-services', () => ({
	Settings: { get: jest.fn() },
	License: { hasModule: jest.fn(async () => true) },
}));

jest.mock('@rocket.chat/federation-sdk', () => ({
	federationSDK: {
		getConfig: jest.fn(),
		isUserJoined: jest.fn(),
		getJoinedServers: jest.fn(),
		makeSignedRequest: jest.fn(),
	},
}));

const mockSettingsGet = jest.mocked(Settings.get);
const mockGetConfig = jest.mocked(federationSDK.getConfig);
const mockIsUserJoined = jest.mocked(federationSDK.isUserJoined);
const mockGetJoinedServers = jest.mocked(federationSDK.getJoinedServers);
const mockMakeSignedRequest = jest.mocked(federationSDK.makeSignedRequest);

const OWN_SFU = 'wss://livekit.rc1';
const ROOM_ID = '!room:hs1';

const issuer = {
	getOwnTransport: jest.fn(() => ({ url: OWN_SFU, serviceUrl: 'https://rc1/matrixrtc/livekit-jwt' })),
	mintToken: jest.fn(async () => 'jwt'),
	closeRoom: jest.fn(async () => undefined),
} satisfies IMatrixRTCLiveKitIssuer;

/** The room as this server sees it: who is joined, by Matrix user id. Any other room is one it does not know. */
const joined = (...userIds: string[]) => {
	mockIsUserJoined.mockImplementation(async (roomId, userId) => roomId === ROOM_ID && userIds.includes(userId));
	mockGetJoinedServers.mockImplementation(async (roomId) =>
		roomId === ROOM_ID ? [...new Set(userIds.map((userId) => userId.split(':')[1]))] : [],
	);
};

const userInfoAnswer = (body: unknown) => ({ json: async () => body }) as Awaited<ReturnType<typeof federationSDK.makeSignedRequest>>;

const openidToken = { access_token: 'opaque', token_type: 'Bearer', matrix_server_name: 'hs1', expires_in: 3600 };

const getTokenRequest = {
	room_id: ROOM_ID,
	slot_id: 'm.call#ROOM',
	openid_token: openidToken,
	member: { id: 'member1', claimed_user_id: '@carol:hs1', claimed_device_id: 'DEVICE' },
};

const sfuGetRequest = { room: ROOM_ID, openid_token: openidToken, device_id: 'DEVICE' };

const request = (path: string, init: RequestInit = {}) =>
	getMatrixRTCTokenServiceRoutes()
		.getHonoRouter()
		.request(path, { ...init, headers: { Origin: 'https://element', ...init.headers } });

const post = (path: string, body: unknown) =>
	request(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

describe('lk-jwt-service compatible token service (/matrixrtc/livekit-jwt)', () => {
	beforeAll(() => {
		mockModel('MatrixRTCOpenIdTokens', { insertToken: jest.fn() });
	});

	beforeEach(() => {
		jest.clearAllMocks();
		configureMatrixRTC({ enabled: true, profile: 'compatibility' });
		setMatrixRTCLiveKitIssuer(issuer);
		mockSettingsGet.mockImplementation(async (key: string) => (key === 'Federation_Service_Allow_List' ? 'rc1, hs1' : true));
		mockGetConfig.mockImplementation(((key: string) => (key === 'serverName' ? 'rc1' : undefined)) as typeof federationSDK.getConfig);
		joined('@alice:rc1', '@carol:hs1', '@dave:hs2');
		mockMakeSignedRequest.mockResolvedValue(userInfoAnswer({ sub: '@carol:hs1' }));
	});

	afterAll(() => {
		setMatrixRTCLiveKitIssuer(undefined);
		configureMatrixRTC({ enabled: false, profile: 'compatibility' });
	});

	it.each(['/get_token', '/sfu/get'])('issues no token at %s while calls in federated rooms are off', async (path) => {
		configureMatrixRTC({ enabled: false, profile: 'compatibility' });

		const response = await post(path, path.endsWith('get_token') ? getTokenRequest : sfuGetRequest);

		expect(response.status).toBe(404);
		expect(await response.json()).toMatchObject({ errcode: 'M_UNRECOGNIZED' });
		expect(issuer.mintToken).not.toHaveBeenCalled();
	});

	it('refuses a body larger than lk-jwt-service accepts, before reading it as JSON', async () => {
		const response = await post('/get_token', { ...getTokenRequest, padding: 'x'.repeat(1024 * 1024) });

		expect(response.status).toBe(413);
		expect(issuer.mintToken).not.toHaveBeenCalled();
	});

	describe('CORS', () => {
		it('answers the browser preflight for any origin', async () => {
			const response = await request('/get_token', {
				method: 'OPTIONS',
				headers: { 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' },
			});

			expect(response.status).toBe(204);
			expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
			expect(response.headers.get('Access-Control-Allow-Methods')).toContain('POST');
			expect(response.headers.get('Access-Control-Allow-Headers')).toContain('Content-Type');
		});

		it('lets the browser read a token', async () => {
			const response = await post('/get_token', getTokenRequest);

			expect(response.status).toBe(200);
			expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
		});

		it('lets the browser read a refusal', async () => {
			const response = await post('/get_token', {});

			expect(response.status).toBe(400);
			expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
		});

		it('lets the browser read that federation is off, as a Matrix error', async () => {
			mockSettingsGet.mockResolvedValue(false);

			const response = await post('/get_token', getTokenRequest);

			expect(response.status).toBe(403);
			expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
			expect(await response.json()).toEqual({ errcode: 'M_FORBIDDEN', error: 'Federation is not enabled' });
		});
	});

	describe('POST /get_token', () => {
		it('mints a subscribe-only token for the member the OpenID token stands for, with this SFU', async () => {
			const response = await post('/get_token', getTokenRequest);

			expect(response.status).toBe(200);
			expect(await response.json()).toEqual({ url: OWN_SFU, jwt: 'jwt' });
			expect(issuer.mintToken).toHaveBeenCalledWith({
				roomName: liveKitRoomAliasFor(ROOM_ID, 'm.call#ROOM'),
				identity: legacyLiveKitIdentityFor('@carol:hs1', 'DEVICE', 'member1'),
				canPublish: false,
			});
		});

		it("checks the OpenID token with its homeserver's userinfo endpoint", async () => {
			await post('/get_token', getTokenRequest);

			expect(mockMakeSignedRequest).toHaveBeenCalledWith({
				method: 'GET',
				domain: 'hs1',
				uri: '/_matrix/federation/v1/openid/userinfo',
				queryString: 'access_token=opaque',
			});
		});

		// This server's users get tokens from it directly; one it issued can only be a token handed to another server's
		// token service, presented back here for a call it was not given for.
		it('refuses an OpenID token this server issued, though the user it stands for is joined', async () => {
			joined('@alice:rc1');
			const ownToken = await issueOpenIdToken('@alice:rc1', 'rc1');

			const response = await post('/get_token', {
				...getTokenRequest,
				openid_token: ownToken,
				member: { id: 'member1', claimed_user_id: '@alice:rc1', claimed_device_id: 'DEVICE' },
			});

			expect(response.status).toBe(403);
			expect(await response.json()).toEqual({ errcode: 'M_FORBIDDEN', error: 'This server does not accept OpenID tokens it issued' });
			expect(issuer.mintToken).not.toHaveBeenCalled();
			expect(mockMakeSignedRequest).not.toHaveBeenCalled();
		});

		// Element may ask before announcing itself, so a slot is refused for what it is, not for an absent membership.
		it('refuses a call slot other than the room-wide call, the only one run here', async () => {
			const response = await post('/get_token', { ...getTokenRequest, slot_id: 'm.call#other' });

			expect(response.status).toBe(403);
			expect(await response.json()).toEqual({ errcode: 'M_FORBIDDEN', error: 'This server only runs the room-wide call' });
			expect(issuer.mintToken).not.toHaveBeenCalled();
			expect(mockMakeSignedRequest).not.toHaveBeenCalled();
		});

		it('refuses a body that is not JSON', async () => {
			const response = await request('/get_token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' });

			expect(response.status).toBe(400);
			expect(await response.json()).toMatchObject({ errcode: 'M_NOT_JSON' });
		});

		it.each([
			['room_id', { room_id: '' }],
			['slot_id', { slot_id: undefined }],
			['member.id', { member: { ...getTokenRequest.member, id: '' } }],
			['member.claimed_user_id', { member: { ...getTokenRequest.member, claimed_user_id: undefined } }],
			['member.claimed_device_id', { member: { ...getTokenRequest.member, claimed_device_id: '' } }],
			['openid_token.access_token', { openid_token: { ...openidToken, access_token: '' } }],
			['openid_token.matrix_server_name', { openid_token: { ...openidToken, matrix_server_name: undefined } }],
			['delay_timeout, with delay_id', { delay_id: 'delay', delay_cs_api_url: 'https://hs.example.org' }],
			['delay_id, with delay_timeout', { delay_timeout: 1000, delay_cs_api_url: 'https://hs.example.org' }],
			['delay_id and delay_timeout, with delay_cs_api_url', { delay_cs_api_url: 'https://hs.example.org' }],
			['a positive delay_timeout', { delay_id: 'delay', delay_timeout: 0, delay_cs_api_url: 'https://hs.example.org' }],
		])('refuses a request without %s', async (_field, change) => {
			const response = await post('/get_token', { ...getTokenRequest, ...change });

			expect(response.status).toBe(400);
			expect(await response.json()).toMatchObject({ errcode: 'M_BAD_JSON' });
			expect(issuer.mintToken).not.toHaveBeenCalled();
		});

		it('refuses to take over the leave of a member of another homeserver', async () => {
			const response = await post('/get_token', {
				...getTokenRequest,
				delay_id: 'delay',
				delay_timeout: 1000,
				delay_cs_api_url: 'https://hs.example.org',
			});

			expect(response.status).toBe(400);
			expect(await response.json()).toEqual({
				errcode: 'M_BAD_JSON',
				error: 'Delegation of delayed events is only supported for full access users',
			});
		});

		it('refuses an OpenID token its homeserver does not vouch for', async () => {
			mockMakeSignedRequest.mockRejectedValue(new Error('Federation request failed: 401'));

			const response = await post('/get_token', getTokenRequest);

			expect(response.status).toBe(401);
			expect(await response.json()).toMatchObject({ errcode: 'M_UNAUTHORIZED' });
		});

		it('refuses a homeserver vouching for a user of another homeserver', async () => {
			mockMakeSignedRequest.mockResolvedValue(userInfoAnswer({ sub: '@carol:rc1' }));

			const response = await post('/get_token', {
				...getTokenRequest,
				member: { ...getTokenRequest.member, claimed_user_id: '@carol:rc1' },
			});

			expect(response.status).toBe(401);
			expect(await response.json()).toMatchObject({ errcode: 'M_UNAUTHORIZED' });
		});

		it('refuses a member claiming to be someone the OpenID token does not stand for', async () => {
			joined('@alice:rc1', '@carol:hs1', '@mallory:hs1');

			const response = await post('/get_token', {
				...getTokenRequest,
				member: { ...getTokenRequest.member, claimed_user_id: '@mallory:hs1' },
			});

			expect(response.status).toBe(401);
			expect(await response.json()).toMatchObject({ errcode: 'M_UNAUTHORIZED' });
			expect(issuer.mintToken).not.toHaveBeenCalled();
		});

		it('refuses a user who is not joined to the room, without asking their homeserver', async () => {
			joined('@alice:rc1');

			const response = await post('/get_token', getTokenRequest);

			expect(response.status).toBe(403);
			expect(await response.json()).toMatchObject({ errcode: 'M_FORBIDDEN' });
			expect(issuer.mintToken).not.toHaveBeenCalled();
			expect(mockMakeSignedRequest).not.toHaveBeenCalled();
		});

		it("refuses a token from another homeserver than the claimed member's, without asking it", async () => {
			const response = await post('/get_token', {
				...getTokenRequest,
				openid_token: { ...openidToken, matrix_server_name: 'collector.example' },
			});

			expect(response.status).toBe(401);
			expect(await response.json()).toMatchObject({ errcode: 'M_UNAUTHORIZED' });
			expect(mockMakeSignedRequest).not.toHaveBeenCalled();
		});

		it('refuses a member of a homeserver off the allow list, without asking it', async () => {
			const response = await post('/get_token', {
				...getTokenRequest,
				openid_token: { ...openidToken, matrix_server_name: 'hs2' },
				member: { ...getTokenRequest.member, claimed_user_id: '@dave:hs2' },
			});

			expect(response.status).toBe(403);
			expect(await response.json()).toMatchObject({ errcode: 'M_FORBIDDEN' });
			expect(mockMakeSignedRequest).not.toHaveBeenCalled();
			expect(issuer.mintToken).not.toHaveBeenCalled();
		});

		it('refuses a room this server does not federate, without asking anyone', async () => {
			const response = await post('/get_token', {
				...getTokenRequest,
				room_id: '!probe:collector.example',
				openid_token: { ...openidToken, matrix_server_name: 'collector.example' },
				member: { ...getTokenRequest.member, claimed_user_id: '@probe:collector.example' },
			});

			expect(response.status).toBe(403);
			expect(await response.json()).toMatchObject({ errcode: 'M_FORBIDDEN' });
			expect(mockMakeSignedRequest).not.toHaveBeenCalled();
		});

		it('is not here while LiveKit is not configured', async () => {
			setMatrixRTCLiveKitIssuer(undefined);

			const response = await post('/get_token', getTokenRequest);

			expect(response.status).toBe(404);
			expect(await response.json()).toMatchObject({ errcode: 'M_UNRECOGNIZED' });
			expect(mockMakeSignedRequest).not.toHaveBeenCalled();
		});
	});

	describe('POST /sfu/get', () => {
		it('mints a subscribe-only token for the room-wide call, named after the device', async () => {
			const response = await post('/sfu/get', sfuGetRequest);

			expect(response.status).toBe(200);
			expect(await response.json()).toEqual({ url: OWN_SFU, jwt: 'jwt' });
			expect(issuer.mintToken).toHaveBeenCalledWith({
				roomName: liveKitRoomAliasFor(ROOM_ID, 'm.call#ROOM'),
				identity: sfuGetLiveKitIdentityFor('@carol:hs1', 'DEVICE'),
				canPublish: false,
			});
		});

		it.each([
			['room', { room: '' }],
			['openid_token.access_token', { openid_token: { ...openidToken, access_token: undefined } }],
			['openid_token.matrix_server_name', { openid_token: { ...openidToken, matrix_server_name: '' } }],
		])('refuses a request without %s', async (_field, change) => {
			const response = await post('/sfu/get', { ...sfuGetRequest, ...change });

			expect(response.status).toBe(400);
			expect(await response.json()).toMatchObject({ errcode: 'M_BAD_JSON' });
		});

		it('refuses an OpenID token this server issued', async () => {
			joined('@alice:rc1');

			const response = await post('/sfu/get', { ...sfuGetRequest, openid_token: await issueOpenIdToken('@alice:rc1', 'rc1') });

			expect(response.status).toBe(403);
			expect(await response.json()).toMatchObject({ errcode: 'M_FORBIDDEN' });
			expect(issuer.mintToken).not.toHaveBeenCalled();
		});

		it('refuses an OpenID token its homeserver does not vouch for', async () => {
			mockMakeSignedRequest.mockResolvedValue(userInfoAnswer({ errcode: 'M_UNKNOWN_TOKEN' }));

			const response = await post('/sfu/get', sfuGetRequest);

			expect(response.status).toBe(401);
		});

		it('refuses a token from a homeserver with nobody joined to the room, without asking it', async () => {
			joined('@alice:rc1');

			const response = await post('/sfu/get', sfuGetRequest);

			expect(response.status).toBe(403);
			expect(mockMakeSignedRequest).not.toHaveBeenCalled();
		});

		it('refuses a homeserver off the allow list, without asking it', async () => {
			const response = await post('/sfu/get', { ...sfuGetRequest, openid_token: { ...openidToken, matrix_server_name: 'hs2' } });

			expect(response.status).toBe(403);
			expect(mockMakeSignedRequest).not.toHaveBeenCalled();
			expect(issuer.mintToken).not.toHaveBeenCalled();
		});

		it('refuses a room this server does not federate, without asking anyone', async () => {
			const response = await post('/sfu/get', { ...sfuGetRequest, room: '!probe:collector.example' });

			expect(response.status).toBe(403);
			expect(mockMakeSignedRequest).not.toHaveBeenCalled();
		});

		it('refuses a user who is not joined to the room, though someone of their homeserver is', async () => {
			mockMakeSignedRequest.mockResolvedValue(userInfoAnswer({ sub: '@dave:hs1' }));

			const response = await post('/sfu/get', sfuGetRequest);

			expect(response.status).toBe(403);
		});
	});

	describe('GET /healthz', () => {
		it('answers while the service is up', async () => {
			const response = await request('/healthz');

			expect(response.status).toBe(200);
		});
	});
});
