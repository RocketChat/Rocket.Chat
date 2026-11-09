import type { IMatrixRTCMembership } from '@rocket.chat/core-typings';
import { federationSDK } from '@rocket.chat/federation-sdk';
import { Logger } from '@rocket.chat/logger';

import { isFederationDomainAllowed } from '../../allowList.js';
import { isMatrixRTCEnabled } from '../config.js';
import { MATRIXRTC_ROOM_CALL_SLOT_ID, legacyLiveKitIdentityFor, liveKitRoomAliasFor, sfuGetLiveKitIdentityFor } from '../derive.js';
import { issueOpenIdToken } from '../openid.js';
import type { Fields } from './body.js';
import { fieldsOf, hasText } from './body.js';
import { MatrixRTCTokenError } from './errors.js';
import { requestJson } from './outbound.js';
import { hasJoinedServer, isUserJoined } from './roomMembership.js';
import { isTokenServiceOf } from './serviceHosts.js';
import { getOwnSFU, mintRemoteMemberToken, serverNameOfUserId } from './sfu.js';

const logger = new Logger('MatrixRTCTokens');

/** Where this server serves the lk-jwt-service contract: the `livekit_service_url` its memberships announce. */
export const MATRIXRTC_TOKEN_SERVICE_PATH = '/matrixrtc/livekit-jwt';

type OpenIdToken = { access_token: string; matrix_server_name: string };

/** The `/get_token` body: an OpenID token, and the member of which session it is for. */
export type ServiceTokenRequest = {
	room_id: string;
	slot_id: string;
	openid_token: OpenIdToken;
	member: { id: string; claimed_user_id: string; claimed_device_id: string };
};

/** The `/sfu/get` body, from before sessions had slots and members had ids. */
export type SfuGetRequest = {
	room: string;
	openid_token: OpenIdToken;
	device_id: string;
};

const badJson = (message: string) => new MatrixRTCTokenError(400, 'M_BAD_JSON', message);

/** Delegating the leave to this service is only for its own homeserver's users, which members of others never are. */
const refuseDelayedEventDelegation = (fields: Fields): void => {
	const given = [hasText(fields, 'delay_id'), fields.delay_timeout !== undefined, fields.delay_cs_api_url !== undefined];
	if (given.every((field) => !field)) {
		return;
	}
	if (
		!given.every(Boolean) ||
		typeof fields.delay_timeout !== 'number' ||
		fields.delay_timeout <= 0 ||
		!hasText(fields, 'delay_cs_api_url')
	) {
		throw badJson('The request body must give all of `delay_id`, `delay_timeout` and `delay_cs_api_url`, or none');
	}
	throw badJson('Delegation of delayed events is only supported for full access users');
};

const parseServiceTokenRequest = (body: unknown): ServiceTokenRequest => {
	const fields = fieldsOf(body);
	if (!hasText(fields, 'room_id', 'slot_id')) {
		throw badJson('The request body is missing `room_id` or `slot_id`');
	}
	if (!hasText(fieldsOf(fields.member), 'id', 'claimed_user_id', 'claimed_device_id')) {
		throw badJson('The request body `member` is missing a `id`, `claimed_user_id` or `claimed_device_id`');
	}
	if (!hasText(fieldsOf(fields.openid_token), 'access_token', 'matrix_server_name')) {
		throw badJson('The request body `openid_token` is missing a `access_token` or `matrix_server_name`');
	}
	refuseDelayedEventDelegation(fields);

	return fields as ServiceTokenRequest;
};

const parseSfuGetRequest = (body: unknown): SfuGetRequest => {
	const fields = fieldsOf(body);
	if (!hasText(fields, 'room')) {
		throw badJson('Missing room parameter');
	}
	if (!hasText(fieldsOf(fields.openid_token), 'access_token', 'matrix_server_name')) {
		throw badJson('Missing OpenID token parameters');
	}
	refuseDelayedEventDelegation(fields);

	return { ...fields, device_id: typeof fields.device_id === 'string' ? fields.device_id : '' } as SfuGetRequest;
};

/** Who the token's homeserver says its bearer is. */
async function lookUpOpenIdSubject({
	access_token: accessToken,
	matrix_server_name: serverName,
}: OpenIdToken): Promise<string | undefined> {
	try {
		// Userinfo needs no signature; the signed request is what reaches a homeserver through the SDK's discovery.
		const response = await federationSDK.makeSignedRequest({
			method: 'GET',
			domain: serverName,
			uri: '/_matrix/federation/v1/openid/userinfo',
			queryString: new URLSearchParams({ access_token: accessToken }).toString(),
		});
		const { sub } = fieldsOf(await response.json());

		return typeof sub === 'string' ? sub : undefined;
	} catch (err) {
		logger.warn({ msg: 'Could not check an OpenID token with its homeserver', serverName, err });
		return undefined;
	}
}

const unauthorized = () => new MatrixRTCTokenError(401, 'M_UNAUTHORIZED', 'The request could not be authorised.');

const notJoined = () => new MatrixRTCTokenError(403, 'M_FORBIDDEN', 'The requesting user is not a member of the room');

/**
 * Refuses an OpenID token this server issued. This server's own users get their tokens from it directly and never
 * through this service, so such a token can only be one this server handed another homeserver's token service for
 * a call there, presented back here for a call it was not given for.
 */
function refuseOwnToken({ matrix_server_name: serverName }: OpenIdToken): void {
	if (serverName.toLowerCase() === String(federationSDK.getConfig('serverName')).toLowerCase()) {
		throw new MatrixRTCTokenError(403, 'M_FORBIDDEN', 'This server does not accept OpenID tokens it issued');
	}
}

/**
 * Refuses, before asking it about the token, a homeserver this server does not federate with: its requests never reach
 * the federation API, so neither may its users' tokens reach this SFU.
 */
async function requireAllowedHomeserver({ matrix_server_name: serverName }: OpenIdToken): Promise<void> {
	if (!(await isFederationDomainAllowed(serverName))) {
		throw new MatrixRTCTokenError(403, 'M_FORBIDDEN', 'Federation from this domain is not allowed.');
	}
}

/** Only the room-wide call is run here, so only its SFU room is ever handed out. */
function requireRoomCall(slotId: string): void {
	if (slotId !== MATRIXRTC_ROOM_CALL_SLOT_ID) {
		throw new MatrixRTCTokenError(403, 'M_FORBIDDEN', 'This server only runs the room-wide call');
	}
}

/**
 * Refuses, before any other server is asked about the token, a request whose token could only come from a homeserver
 * with nobody joined to the room: the homeserver of the room's members is the only one this service ever asks.
 */
async function requireJoinedHomeserver(
	roomId: string,
	{ matrix_server_name: serverName }: OpenIdToken,
	claimedUserId?: string,
): Promise<void> {
	if (claimedUserId === undefined) {
		if (!(await hasJoinedServer(roomId, serverName))) {
			throw notJoined();
		}
		return;
	}

	if (serverNameOfUserId(claimedUserId) !== serverName) {
		throw unauthorized();
	}
	if (!(await isUserJoined(roomId, claimedUserId))) {
		throw notJoined();
	}
}

/** The Matrix user an OpenID token stands for, if its homeserver vouches for them and they are who they claim. */
async function verifyOpenIdToken(token: OpenIdToken, claimedUserId?: string): Promise<string> {
	const sub = await lookUpOpenIdSubject(token);
	if (!sub || serverNameOfUserId(sub) !== token.matrix_server_name || (claimedUserId !== undefined && claimedUserId !== sub)) {
		throw unauthorized();
	}

	return sub;
}

/** The SFU this service hands tokens for; while LiveKit is not configured, there is no service here. */
const requireOwnSFU = () => {
	if (!isMatrixRTCEnabled()) {
		throw new MatrixRTCTokenError(404, 'M_UNRECOGNIZED', 'Calls in federated rooms are off on this server');
	}

	const sfu = getOwnSFU();
	if (!sfu) {
		throw new MatrixRTCTokenError(404, 'M_UNRECOGNIZED', 'This server hosts no SFU');
	}

	return sfu;
};

async function grantToJoinedUser(
	sfu: ReturnType<typeof requireOwnSFU>,
	{ userId, roomId, slotId, identity }: { userId: string; roomId: string; slotId: string; identity: string },
): Promise<{ url: string; jwt: string }> {
	if (!(await isUserJoined(roomId, userId))) {
		throw notJoined();
	}

	const jwt = await mintRemoteMemberToken(sfu.issuer, liveKitRoomAliasFor(roomId, slotId), identity);

	return { url: sfu.transport.url, jwt };
}

/** lk-jwt-service's `/get_token`: a token for this server's SFU, for the bearer of an OpenID token of another homeserver. */
export async function grantServiceToken(body: unknown): Promise<{ url: string; jwt: string }> {
	const request = parseServiceTokenRequest(body);
	const sfu = requireOwnSFU();
	refuseOwnToken(request.openid_token);
	requireRoomCall(request.slot_id);
	await requireJoinedHomeserver(request.room_id, request.openid_token, request.member.claimed_user_id);
	await requireAllowedHomeserver(request.openid_token);
	const userId = await verifyOpenIdToken(request.openid_token, request.member.claimed_user_id);

	return grantToJoinedUser(sfu, {
		userId,
		roomId: request.room_id,
		slotId: request.slot_id,
		identity: legacyLiveKitIdentityFor(userId, request.member.claimed_device_id, request.member.id),
	});
}

/** lk-jwt-service's `/sfu/get`, which clients that predate `/get_token` still call, for the room-wide call. */
export async function grantSfuGetToken(body: unknown): Promise<{ url: string; jwt: string }> {
	const request = parseSfuGetRequest(body);
	const sfu = requireOwnSFU();
	refuseOwnToken(request.openid_token);
	await requireJoinedHomeserver(request.room, request.openid_token);
	await requireAllowedHomeserver(request.openid_token);
	const userId = await verifyOpenIdToken(request.openid_token);

	return grantToJoinedUser(sfu, {
		userId,
		roomId: request.room,
		slotId: MATRIXRTC_ROOM_CALL_SLOT_ID,
		identity: sfuGetLiveKitIdentityFor(userId, request.device_id),
	});
}

/** Element Call gives up on a token service after the same time. */
const SERVICE_REQUEST_TIMEOUT_MS = 30_000;

class TokenServiceError extends Error {
	constructor(
		readonly status: number,
		url: string,
	) {
		super(`The token service at ${url} answered ${status}`);
		this.name = 'TokenServiceError';
	}
}

/** A token answer is an SFU address and a JWT; anything much larger is not one. */
const SERVICE_RESPONSE_MAX_BYTES = 64 * 1024;

async function postToTokenService(url: string, body: Record<string, unknown>): Promise<{ serverUrl: string; token: string }> {
	// The request carries an OpenID token, so it goes only to the address that was checked, never where it redirects.
	const { status, body: answer } = await requestJson(url, {
		method: 'POST',
		body,
		maxBytes: SERVICE_RESPONSE_MAX_BYTES,
		timeoutMs: SERVICE_REQUEST_TIMEOUT_MS,
	});
	if (status < 200 || status >= 300) {
		throw new TokenServiceError(status, url);
	}

	const { url: serverUrl, jwt } = fieldsOf(answer);
	if (typeof serverUrl !== 'string' || !serverUrl || typeof jwt !== 'string' || !jwt) {
		throw new Error(`The token service at ${url} answered without an SFU or a token`);
	}

	return { serverUrl, token: jwt };
}

/**
 * A token for the SFU behind another homeserver's token service (a `livekit_service_url`), for one of this server's
 * members to watch it: asked as Element Call asks, with an OpenID token this server issues for the member.
 */
export async function requestServiceToken(
	serviceUrl: string,
	serverName: string,
	member: Pick<IMatrixRTCMembership, 'userId' | 'mrid' | 'slotId' | 'memberId' | 'deviceId'>,
): Promise<{ serverUrl: string; token: string }> {
	// The address comes from another server's announcement, and the request carries a token for one of our users, so it
	// goes only to a service that the announcing homeserver runs.
	if (new URL(serviceUrl).protocol !== 'https:') {
		throw new Error(`Refusing a token service that is not served over HTTPS: ${serviceUrl}`);
	}
	if (!(await isTokenServiceOf(serverName, serviceUrl))) {
		throw new Error(`Refusing a token service that is not on one of ${serverName}'s hosts: ${serviceUrl}`);
	}

	const base = serviceUrl.replace(/\/+$/, '');
	const openidToken = await issueOpenIdToken(member.userId, federationSDK.getConfig('serverName'));

	try {
		return await postToTokenService(`${base}/get_token`, {
			room_id: member.mrid,
			slot_id: member.slotId,
			openid_token: openidToken,
			member: { id: member.memberId, claimed_user_id: member.userId, claimed_device_id: member.deviceId },
		});
	} catch (err) {
		// A service that predates `/get_token` answers `/sfu/get`, which only knows the room-wide call.
		if (!(err instanceof TokenServiceError && err.status === 404) || member.slotId !== MATRIXRTC_ROOM_CALL_SLOT_ID) {
			throw err;
		}
	}

	return postToTokenService(`${base}/sfu/get`, { room: member.mrid, openid_token: openidToken, device_id: member.deviceId });
}
