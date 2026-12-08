import { createHash } from 'node:crypto';
import { before, beforeEach, describe, it } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';
import request from 'supertest';

import { requireFresh } from '../../tests/mocks/utils/requireFresh';

const sandbox = sinon.createSandbox();

const oAuthAppsModel = {
	findOneActiveByClientId: sandbox.stub<[...args: unknown[]], Promise<unknown>>(),
	findOneActiveByClientIdAndClientSecret: sandbox.stub<[...args: unknown[]], Promise<unknown>>(),
};
const oAuthAuthCodesModel = {
	upsertByAuthCode: sandbox.stub<[...args: unknown[]], Promise<unknown>>(),
	findOneByAuthCode: sandbox.stub<[...args: unknown[]], Promise<unknown>>(),
	deleteOne: sandbox.stub<[...args: unknown[]], Promise<unknown>>(),
};
const oAuthAccessTokensModel = {
	insertOne: sandbox.stub<[...args: unknown[]], Promise<unknown>>(),
	findOneByRefreshToken: sandbox.stub<[refreshToken: string], Promise<unknown>>(),
	deleteOne: sandbox.stub<[...args: unknown[]], Promise<unknown>>(),
};
const oAuthRefreshTokensModel = {
	findOneByRefreshToken: sandbox.stub<[refreshToken: string], Promise<unknown>>(),
	deleteOne: sandbox.stub<[filter: { refreshToken: string }], Promise<unknown>>(),
};
const usersModel = {
	findOne: sandbox.stub<[...args: unknown[]], Promise<unknown>>(),
	updateOne: sandbox.stub<[...args: unknown[]], Promise<unknown>>(),
	findOneActiveById: sandbox.stub<[...args: unknown[]], Promise<unknown>>(),
};

const client = {
	clientId: 'client-id',
	clientSecret: 'client-secret',
	redirectUri: 'https://client.example/callback',
	active: true,
};

const codeVerifier = 'verifier-'.repeat(6);
const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');

const authorizeQuery = new URLSearchParams({
	response_type: 'code',
	client_id: client.clientId,
	redirect_uri: client.redirectUri,
	state: 'client-state',
});

let app: import('./oauth').OAuth2Server['app'];

// The consent page posts its form back to the authorize URL, so the client's parameters arrive in the query string.
const approve = (query: URLSearchParams) =>
	request(app).post(`/oauth/authorize?${query}`).type('form').send({
		allow: 'yes',
		access_token: 'login-token',
		client_id: client.clientId,
		redirect_uri: client.redirectUri,
		response_type: 'code',
	});

const storedCode = (fields: Record<string, unknown> = {}) => ({
	authCode: 'auth-code',
	clientId: client.clientId,
	userId: 'user-id',
	expires: new Date(Date.now() + 60_000),
	redirectUri: client.redirectUri,
	...fields,
});

const exchange = (fields: Record<string, string>) =>
	request(app)
		.post('/oauth/token')
		.type('form')
		.send({ grant_type: 'authorization_code', code: 'auth-code', client_id: client.clientId, redirect_uri: client.redirectUri, ...fields });

const refresh = () =>
	request(app)
		.post('/oauth/token')
		.type('form')
		.send({ grant_type: 'refresh_token', refresh_token: 'refresh-token', client_id: client.clientId, client_secret: client.clientSecret });

describe('OAuth2Server', () => {
	before(() => {
		mockModel('OAuthApps', oAuthAppsModel);
		mockModel('OAuthAuthCodes', oAuthAuthCodesModel);
		mockModel('OAuthAccessTokens', oAuthAccessTokensModel);
		mockModel('OAuthRefreshTokens', oAuthRefreshTokensModel);
		mockModel('Users', usersModel);
		const { OAuth2Server } = requireFresh<typeof import('./oauth')>(require, './oauth', './model');
		({ app } = new OAuth2Server({}));
	});
	beforeEach(() => {
		sandbox.resetHistory();
		oAuthAppsModel.findOneActiveByClientId.resolves(client);
		oAuthAppsModel.findOneActiveByClientIdAndClientSecret.callsFake(async (_clientId, clientSecret) =>
			clientSecret === client.clientSecret ? client : null,
		);
		usersModel.findOne.resolves({ _id: 'user-id' });
		usersModel.findOneActiveById.resolves({ _id: 'user-id' });
		oAuthAccessTokensModel.findOneByRefreshToken.resolves(null);
		oAuthAuthCodesModel.deleteOne.resolves({ acknowledged: true, deletedCount: 1 });
		oAuthAccessTokensModel.insertOne.resolves({ acknowledged: true, insertedId: 'token-id' });
	});

	describe('GET /oauth/authorize', () => {
		(
			[
				['a client id that is not a string', new URLSearchParams({ 'response_type': 'code', 'client_id[$ne]': 'none' }), client],
				['an unknown or inactive client', authorizeQuery, null],
			] as const
		).forEach(([scenario, query, foundClient]) => {
			it(`sends a request with ${scenario} to the error page`, async () => {
				oAuthAppsModel.findOneActiveByClientId.resolves(foundClient);

				const response = await request(app).get(`/oauth/authorize?${query}`);

				expect(response.status).to.equal(302);
				expect(response.headers.location).to.equal('/oauth/error/404');
			});
		});

		it('sends a request with a redirect URI that the client did not register to the invalid redirect page', async () => {
			const query = new URLSearchParams(authorizeQuery);
			query.set('redirect_uri', 'https://attacker.example/callback');

			const response = await request(app).get(`/oauth/authorize?${query}`);

			expect(response.status).to.equal(302);
			expect(response.headers.location).to.equal('/oauth/error/invalid_redirect_uri');
		});
	});

	describe('POST /oauth/authorize', () => {
		(
			[
				['the user denies consent', { allow: 'no', access_token: 'login-token' }, true],
				['the request has no login token', { allow: 'yes' }, true],
				['the login token belongs to no user', { allow: 'yes', access_token: 'login-token' }, false],
			] as const
		).forEach(([scenario, fields, userFound]) => {
			it(`answers 401 and issues no code when ${scenario}`, async () => {
				usersModel.findOne.resolves(userFound ? { _id: 'user-id' } : null);

				const response = await request(app)
					.post(`/oauth/authorize?${authorizeQuery}`)
					.type('form')
					.send({ client_id: client.clientId, redirect_uri: client.redirectUri, response_type: 'code', ...fields });

				expect(response.status).to.equal(401);
				expect(oAuthAuthCodesModel.upsertByAuthCode.called).to.be.false;
				expect(usersModel.updateOne.called).to.be.false;
			});
		});

		it('accepts any of the redirect URIs that the client registered', async () => {
			oAuthAppsModel.findOneActiveByClientId.resolves({
				...client,
				redirectUri: `https://other.example/callback,${client.redirectUri}`,
			});

			const consentPage = await request(app).get(`/oauth/authorize?${authorizeQuery}`);
			const approval = await approve(authorizeQuery);

			expect(consentPage.status).to.equal(404);
			const location = new URL(approval.headers.location);
			expect(`${location.origin}${location.pathname}`).to.equal(client.redirectUri);
		});

		it('records the client as authorized for the user who approves it', async () => {
			const response = await approve(authorizeQuery);

			expect(response.status).to.equal(302);
			sinon.assert.calledWithExactly(
				usersModel.updateOne,
				{ _id: 'user-id' },
				{ $addToSet: { 'oauth.authorizedClients': client.clientId } },
			);
		});

		it('issues no code for a redirect URI that the client did not register', async () => {
			const response = await request(app).post(`/oauth/authorize?${authorizeQuery}`).type('form').send({
				allow: 'yes',
				access_token: 'login-token',
				client_id: client.clientId,
				redirect_uri: 'https://attacker.example/callback',
				response_type: 'code',
			});

			expect(response.status).to.equal(400);
			sinon.assert.match(response.body, { error: 'invalid_client' });
			expect(oAuthAuthCodesModel.upsertByAuthCode.called).to.be.false;
		});

		it('stores the PKCE challenge of the authorization request with the code', async () => {
			const query = new URLSearchParams(authorizeQuery);
			query.set('code_challenge', codeChallenge);
			query.set('code_challenge_method', 'S256');

			const response = await approve(query);

			expect(response.status).to.equal(302);
			const location = new URL(response.headers.location);
			expect(location.searchParams.get('state')).to.equal('client-state');
			sinon.assert.calledWithExactly(
				oAuthAuthCodesModel.upsertByAuthCode,
				location.searchParams.get('code'),
				sinon.match({ clientId: client.clientId, userId: 'user-id', codeChallenge, codeChallengeMethod: 'S256' }),
			);
		});

		it('stores no challenge when the client does not use PKCE', async () => {
			const response = await approve(authorizeQuery);

			expect(response.status).to.equal(302);
			sinon.assert.calledWithExactly(
				oAuthAuthCodesModel.upsertByAuthCode,
				sinon.match.string,
				sinon.match((value) => !sinon.match({ codeChallenge: sinon.match.defined }).test(value)),
			);
		});

		it('refuses the plain challenge method', async () => {
			const query = new URLSearchParams(authorizeQuery);
			query.set('code_challenge', codeVerifier);
			query.set('code_challenge_method', 'plain');

			const response = await approve(query);

			expect(response.status).to.equal(400);
			sinon.assert.match(response.body, { error: 'invalid_request' });
			expect(oAuthAuthCodesModel.upsertByAuthCode.called).to.be.false;
		});
	});

	describe('POST /oauth/token', () => {
		it('issues a token when the verifier matches the stored challenge', async () => {
			oAuthAuthCodesModel.findOneByAuthCode.resolves(storedCode({ codeChallenge, codeChallengeMethod: 'S256' }));

			const response = await exchange({ client_secret: client.clientSecret, code_verifier: codeVerifier });

			expect(response.status).to.equal(200);
			sinon.assert.match(response.body, { access_token: sinon.match.string, token_type: 'Bearer' });
		});

		it('rejects a verifier that does not match the stored challenge', async () => {
			oAuthAuthCodesModel.findOneByAuthCode.resolves(storedCode({ codeChallenge, codeChallengeMethod: 'S256' }));

			const response = await exchange({ client_secret: client.clientSecret, code_verifier: 'other-'.repeat(8) });

			expect(response.status).to.equal(400);
			sinon.assert.match(response.body, { error: 'invalid_grant' });
			expect(oAuthAccessTokensModel.insertOne.called).to.be.false;
			sinon.assert.calledWithExactly(oAuthAuthCodesModel.deleteOne, { authCode: 'auth-code' });
		});

		it('rejects a code issued with a challenge when the request carries no verifier', async () => {
			oAuthAuthCodesModel.findOneByAuthCode.resolves(storedCode({ codeChallenge, codeChallengeMethod: 'S256' }));

			const response = await exchange({ client_secret: client.clientSecret });

			expect(response.status).to.equal(400);
			expect(oAuthAccessTokensModel.insertOne.called).to.be.false;
		});

		// Without this, anyone holding a confidential client's code could redeem it with a verifier of their own choosing.
		it('requires the client secret even when the request carries a PKCE verifier', async () => {
			oAuthAuthCodesModel.findOneByAuthCode.resolves(storedCode({ codeChallenge, codeChallengeMethod: 'S256' }));

			const response = await exchange({ code_verifier: codeVerifier });

			expect(response.status).to.equal(400);
			expect(response.body).to.deep.equal({ error: 'invalid_request', error_description: 'Missing parameter: `client_secret`' });
			expect(oAuthAuthCodesModel.findOneByAuthCode.called).to.be.false;
		});

		(
			[
				['a malformed Basic header', (test: request.Test) => test.set('Authorization', 'Basic !!!')],
				['Basic credentials with an empty secret', (test: request.Test) => test.auth(client.clientId, '')],
			] as const
		).forEach(([scenario, withHeader]) => {
			it(`does not take ${scenario} for the client secret`, async () => {
				oAuthAuthCodesModel.findOneByAuthCode.resolves(storedCode({ codeChallenge, codeChallengeMethod: 'S256' }));

				const response = await withHeader(exchange({ code_verifier: codeVerifier }));

				expect(response.status).to.equal(400);
				expect(response.body).to.deep.equal({ error: 'invalid_request', error_description: 'Missing parameter: `client_secret`' });
				expect(oAuthAccessTokensModel.insertOne.called).to.be.false;
			});
		});

		it('accepts the client secret through HTTP Basic authentication', async () => {
			oAuthAuthCodesModel.findOneByAuthCode.resolves(storedCode({ codeChallenge, codeChallengeMethod: 'S256' }));

			const response = await exchange({ code_verifier: codeVerifier }).auth(client.clientId, client.clientSecret);

			expect(response.status).to.equal(200);
		});

		it('issues a token for a request that sends its parameters as query parameters', async () => {
			oAuthAuthCodesModel.findOneByAuthCode.resolves(storedCode());
			const query = new URLSearchParams({
				grant_type: 'authorization_code',
				code: 'auth-code',
				client_id: client.clientId,
				client_secret: client.clientSecret,
				redirect_uri: client.redirectUri,
			});

			const response = await request(app).post(`/oauth/token?${query}`);

			expect(response.status).to.equal(200);
			sinon.assert.match(response.body, { access_token: sinon.match.string });
		});

		(
			[
				['an unknown code', { client_secret: client.clientSecret }, null, 'Invalid authCode'],
				['a wrong client secret', { client_secret: 'wrong-secret' }, storedCode(), 'Invalid clientId'],
			] as const
		).forEach(([scenario, fields, foundCode, description]) => {
			it(`refuses a token request with ${scenario} with a server error`, async () => {
				oAuthAuthCodesModel.findOneByAuthCode.resolves(foundCode);

				const response = await exchange(fields);

				expect(response.status).to.equal(503);
				expect(response.body).to.deep.equal({ error: 'server_error', error_description: description });
				expect(oAuthAccessTokensModel.insertOne.called).to.be.false;
			});
		});

		it('refuses an expired authorization code', async () => {
			oAuthAuthCodesModel.findOneByAuthCode.resolves(storedCode({ expires: new Date(Date.now() - 1000) }));

			const response = await exchange({ client_secret: client.clientSecret });

			expect(response.status).to.equal(400);
			sinon.assert.match(response.body, { error: 'invalid_grant' });
			expect(oAuthAccessTokensModel.insertOne.called).to.be.false;
		});

		it('refuses the refresh token of a deactivated user with a server error', async () => {
			oAuthAccessTokensModel.findOneByRefreshToken.resolves({
				refreshToken: 'refresh-token',
				clientId: client.clientId,
				userId: 'user-id',
				refreshTokenExpiresAt: new Date(Date.now() + 60_000),
			});
			usersModel.findOneActiveById.resolves(null);

			const response = await refresh();

			expect(response.status).to.equal(503);
			expect(response.body).to.deep.equal({ error: 'server_error', error_description: 'Invalid token' });
			expect(oAuthAccessTokensModel.insertOne.called).to.be.false;
		});

		it('refreshes a legacy refresh token once and refuses it after that with a server error', async () => {
			const legacyTokens = new Map([
				[
					'refresh-token',
					{ refreshToken: 'refresh-token', clientId: client.clientId, userId: 'user-id', expires: new Date(Date.now() + 60_000) },
				],
			]);
			oAuthRefreshTokensModel.findOneByRefreshToken.callsFake(async (refreshToken: string) => legacyTokens.get(refreshToken) ?? null);
			oAuthRefreshTokensModel.deleteOne.callsFake(async ({ refreshToken }: { refreshToken: string }) => legacyTokens.delete(refreshToken));

			const first = await refresh();
			const second = await refresh();

			expect(first.status).to.equal(200);
			sinon.assert.match(first.body, { access_token: sinon.match.string, refresh_token: sinon.match.string });
			expect(second.status).to.equal(503);
			expect(second.body).to.deep.equal({ error: 'server_error', error_description: 'Invalid token' });
			expect(oAuthAccessTokensModel.insertOne.callCount).to.equal(1);
		});

		(
			[
				['current', oAuthAccessTokensModel, { refreshTokenExpiresAt: new Date(Date.now() - 1000) }],
				['legacy', oAuthRefreshTokensModel, { expires: new Date(Date.now() - 1000) }],
			] as const
		).forEach(([scenario, model, expiry]) => {
			it(`refuses an expired ${scenario} refresh token`, async () => {
				model.findOneByRefreshToken.resolves({
					refreshToken: 'refresh-token',
					clientId: client.clientId,
					userId: 'user-id',
					...expiry,
				});

				const response = await refresh();

				expect(response.status).to.equal(400);
				sinon.assert.match(response.body, { error: 'invalid_grant' });
				expect(oAuthAccessTokensModel.insertOne.called).to.be.false;
			});
		});

		it('keeps issuing tokens to clients that do not use PKCE', async () => {
			oAuthAuthCodesModel.findOneByAuthCode.resolves(storedCode());

			const response = await exchange({ client_secret: client.clientSecret });

			expect(response.status).to.equal(200);
		});
	});
});
