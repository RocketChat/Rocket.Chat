import { createHash, randomBytes } from 'node:crypto';

import { MatrixRTCOpenIdTokens } from '@rocket.chat/models';

/** What Synapse issues, so services that cache by it see the lifetime they expect. */
const OPENID_TOKEN_TTL_SECONDS = 3600;

/** The Matrix client-server answer to `openid/request_token`, which is what token services expect to be handed. */
export type MatrixOpenIdToken = {
	access_token: string;
	token_type: 'Bearer';
	matrix_server_name: string;
	expires_in: number;
};

const hashOf = (accessToken: string): string => createHash('sha256').update(accessToken).digest('hex');

/**
 * An OpenID token with which a service of another homeserver can learn, from this server's userinfo endpoint, that
 * its bearer is `matrixUserId`. Only for this server's own users: the token names this server as the one vouching.
 */
export async function issueOpenIdToken(matrixUserId: string, serverName: string, now = new Date()): Promise<MatrixOpenIdToken> {
	const accessToken = randomBytes(32).toString('base64url');
	await MatrixRTCOpenIdTokens.insertToken({
		_id: hashOf(accessToken),
		sub: matrixUserId,
		expiresAt: new Date(now.getTime() + OPENID_TOKEN_TTL_SECONDS * 1000),
	});

	return { access_token: accessToken, token_type: 'Bearer', matrix_server_name: serverName, expires_in: OPENID_TOKEN_TTL_SECONDS };
}

/** The Matrix user an OpenID token issued here vouches for, while it is valid. */
export async function getOpenIdTokenSubject(accessToken: string, now = new Date()): Promise<string | undefined> {
	if (!accessToken) {
		return undefined;
	}

	return (await MatrixRTCOpenIdTokens.findOneUnexpiredById(hashOf(accessToken), now))?.sub;
}
