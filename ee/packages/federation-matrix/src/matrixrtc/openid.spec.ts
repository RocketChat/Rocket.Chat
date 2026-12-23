import type { IMatrixRTCOpenIdToken } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';

import { getOpenIdTokenSubject, issueOpenIdToken } from './openid.js';

describe('MatrixRTC OpenID provider', () => {
	const stored = new Map<string, IMatrixRTCOpenIdToken>();
	const insertToken = jest.fn(async (token: IMatrixRTCOpenIdToken) => {
		stored.set(token._id, token);
	});
	const findOneUnexpiredById = jest.fn(async (_id: string, now = new Date()) => {
		const token = stored.get(_id);
		return token && token.expiresAt > now ? token : null;
	});

	beforeAll(() => {
		mockModel('MatrixRTCOpenIdTokens', { insertToken, findOneUnexpiredById });
	});

	beforeEach(() => {
		stored.clear();
		jest.clearAllMocks();
	});

	it('issues a bearer token that names this server and resolves to the user it was issued for', async () => {
		const token = await issueOpenIdToken('@alice:rc1', 'rc1');

		expect(token).toEqual({ access_token: expect.any(String), token_type: 'Bearer', matrix_server_name: 'rc1', expires_in: 3600 });
		expect(await getOpenIdTokenSubject(token.access_token)).toBe('@alice:rc1');
	});

	// Whoever can read the database must not be able to present a token found there.
	it('keeps the token only by its hash', async () => {
		const { access_token: accessToken } = await issueOpenIdToken('@alice:rc1', 'rc1');

		const [[kept]] = insertToken.mock.calls;
		expect(kept._id).toMatch(/^[0-9a-f]{64}$/);
		expect(JSON.stringify(kept)).not.toContain(accessToken);
	});

	// Another instance answers userinfo from what is stored, not from what this one remembers.
	it('resolves a token from the store alone', async () => {
		const { access_token: accessToken } = await issueOpenIdToken('@alice:rc1', 'rc1');
		const [[kept]] = insertToken.mock.calls;
		stored.clear();
		stored.set(kept._id, kept);

		expect(await getOpenIdTokenSubject(accessToken)).toBe('@alice:rc1');
	});

	it('issues a different token every time, even for the same user', async () => {
		expect((await issueOpenIdToken('@alice:rc1', 'rc1')).access_token).not.toBe((await issueOpenIdToken('@alice:rc1', 'rc1')).access_token);
	});

	it('does not recognize a token it never issued', async () => {
		expect(await getOpenIdTokenSubject('forged')).toBeUndefined();
	});

	it('does not look up an empty token', async () => {
		expect(await getOpenIdTokenSubject('')).toBeUndefined();
		expect(findOneUnexpiredById).not.toHaveBeenCalled();
	});

	it('stops vouching for a token once it expires', async () => {
		const now = new Date();
		const { access_token: accessToken, expires_in: expiresIn } = await issueOpenIdToken('@alice:rc1', 'rc1', now);

		expect(await getOpenIdTokenSubject(accessToken, new Date(now.getTime() + expiresIn * 1000 - 1))).toBe('@alice:rc1');
		expect(await getOpenIdTokenSubject(accessToken, new Date(now.getTime() + expiresIn * 1000))).toBeUndefined();
	});
});
