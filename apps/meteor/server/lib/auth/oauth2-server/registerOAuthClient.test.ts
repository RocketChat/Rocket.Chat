import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { requireFresh } from '../../../../tests/mocks/utils/requireFresh';

const oAuthAppsModel = { insertOne: sinon.stub() };

const claude = {
	client_name: 'Claude',
	redirect_uris: ['https://claude.ai/api/mcp/auth_callback'],
	grant_types: ['authorization_code', 'refresh_token'],
	response_types: ['code'],
	token_endpoint_auth_method: 'client_secret_post',
};

const License = { hasModule: sinon.stub() };

const settings = { get: sinon.stub<[string], unknown>() };

let registerOAuthClient: typeof import('./registerOAuthClient').registerOAuthClient;

describe('registerOAuthClient', () => {
	before(() => {
		mockModel('OAuthApps', oAuthAppsModel);
		mock.module('@rocket.chat/license', { exports: { License } });
		mock.module('../../../settings/cached', { exports: { settings } });
		({ registerOAuthClient } = requireFresh<typeof import('./registerOAuthClient')>(require, './registerOAuthClient'));
	});
	after(() => mock.restoreAll());

	beforeEach(() => {
		[License.hasModule, settings.get, oAuthAppsModel.insertOne].forEach((stub) => stub.resetHistory());
		License.hasModule.returns(true);
		settings.get.callsFake((id) => ['MCP_Enabled', 'OAuth2_Allow_Dynamic_Client_Registration'].includes(id));
		oAuthAppsModel.insertOne.resolves({ acknowledged: true, insertedId: 'app-id' });
	});

	(
		[
			['the setting is off', () => settings.get.callsFake((id) => id === 'MCP_Enabled')],
			['MCP is disabled', () => settings.get.callsFake((id) => id === 'OAuth2_Allow_Dynamic_Client_Registration')],
			['the workspace lacks the AI add-on', () => License.hasModule.returns(false)],
		] as const
	).forEach(([scenario, arrange]) => {
		it(`refuses to register while ${scenario}, and says why`, async () => {
			arrange();

			const result = await registerOAuthClient(claude);

			sinon.assert.match(result, {
				statusCode: 403,
				body: { error: 'access_denied', error_description: sinon.match('not enabled') },
			});
			expect(oAuthAppsModel.insertOne.called).to.be.false;
		});
	});

	it('checks the AI license module', async () => {
		await registerOAuthClient(claude);

		sinon.assert.calledWithExactly(License.hasModule, 'chat.rocket.rc-ai');
	});

	it('creates an active OAuth app and returns its credentials', async () => {
		const result = await registerOAuthClient(claude);

		expect(result.statusCode).to.equal(201);
		if (result.statusCode !== 201) {
			throw new Error('Expected the client to be registered');
		}
		sinon.assert.match(result.body, {
			client_id: sinon.match.string,
			client_secret: sinon.match.string,
			client_secret_expires_at: 0,
			client_name: 'Claude',
			redirect_uris: claude.redirect_uris,
			grant_types: ['authorization_code', 'refresh_token'],
			response_types: ['code'],
			token_endpoint_auth_method: 'client_secret_post',
		});
		sinon.assert.calledWithExactly(
			oAuthAppsModel.insertOne,
			sinon.match({
				name: 'Claude',
				active: true,
				clientId: result.body.client_id,
				clientSecret: result.body.client_secret,
				redirectUri: 'https://claude.ai/api/mcp/auth_callback',
			}),
		);
	});

	it('stores several redirect URIs in the comma-separated form the authorize endpoint reads', async () => {
		await registerOAuthClient({
			...claude,
			redirect_uris: ['http://127.0.0.1:33418/callback', 'cursor://anysphere.cursor-mcp/oauth/callback'],
		});

		sinon.assert.calledWithExactly(
			oAuthAppsModel.insertOne,
			sinon.match({ redirectUri: 'http://127.0.0.1:33418/callback,cursor://anysphere.cursor-mcp/oauth/callback' }),
		);
	});

	// Every client of this server must authenticate at the token endpoint.
	it('issues a secret to a client that asks to be public', async () => {
		const result = await registerOAuthClient({ ...claude, token_endpoint_auth_method: 'none' });

		sinon.assert.match(result, {
			statusCode: 201,
			body: { client_secret: sinon.match.string, token_endpoint_auth_method: 'client_secret_basic' },
		});
	});

	it('defaults to HTTP Basic client authentication', async () => {
		const { token_endpoint_auth_method: _, ...metadata } = claude;

		sinon.assert.match(await registerOAuthClient(metadata), { body: { token_endpoint_auth_method: 'client_secret_basic' } });
	});

	it('accepts the private-use scheme of a native app', async () => {
		sinon.assert.match(await registerOAuthClient({ ...claude, redirect_uris: ['com.example.app:/oauth/callback'] }), {
			statusCode: 201,
		});
	});

	it('names an unnamed native client after its redirect URI, within the name length limit', async () => {
		const { client_name: _, ...metadata } = claude;
		const redirectUri = `com.example.app:/${'x'.repeat(200)}`;

		const result = await registerOAuthClient({ ...metadata, redirect_uris: [redirectUri] });

		sinon.assert.match(result, { statusCode: 201, body: { client_name: redirectUri.slice(0, 100) } });
	});

	it('names an unnamed client after its redirect host', async () => {
		const { client_name: _, ...metadata } = claude;

		sinon.assert.match(await registerOAuthClient(metadata), { body: { client_name: 'claude.ai' } });
	});

	(
		[
			['no redirect URIs', { redirect_uris: [] }],
			['a redirect URI that is not a string', { redirect_uris: [42] }],
			['a relative redirect URI', { redirect_uris: ['/callback'] }],
			['a plain http redirect URI outside loopback', { redirect_uris: ['http://client.example/callback'] }],
			['a redirect URI with a fragment', { redirect_uris: ['https://client.example/callback#done'] }],
			['a redirect URI containing a comma', { redirect_uris: ['https://client.example/callback?a=1,2'] }],
			['a javascript redirect URI', { redirect_uris: ['javascript:alert(1)'] }],
			['an ftp redirect URI', { redirect_uris: ['ftp://client.example/callback'] }],
			['a mailto redirect URI', { redirect_uris: ['mailto:someone@client.example'] }],
			['a websocket redirect URI', { redirect_uris: ['wss://client.example/callback'] }],
			['a redirect URI containing whitespace', { redirect_uris: ['https://client.example/call back'] }],
			['a redirect URI with a trailing newline', { redirect_uris: ['https://client.example/callback\n'] }],
			['too many redirect URIs', { redirect_uris: Array.from({ length: 11 }, (_, i) => `https://client.example/${i}`) }],
		] as const
	).forEach(([scenario, metadata]) => {
		it(`rejects ${scenario}`, async () => {
			sinon.assert.match(await registerOAuthClient({ ...claude, ...metadata }), {
				statusCode: 400,
				body: { error: 'invalid_redirect_uri' },
			});
			expect(oAuthAppsModel.insertOne.called).to.be.false;
		});
	});

	(
		[
			['an unsupported grant type', { grant_types: ['client_credentials'] }],
			['an unsupported response type', { response_types: ['token'] }],
			['an unsupported client authentication method', { token_endpoint_auth_method: 'private_key_jwt' }],
			['a client name longer than 100 characters', { client_name: 'x'.repeat(101) }],
		] as const
	).forEach(([scenario, metadata]) => {
		it(`rejects ${scenario}`, async () => {
			sinon.assert.match(await registerOAuthClient({ ...claude, ...metadata }), {
				statusCode: 400,
				body: { error: 'invalid_client_metadata' },
			});
			expect(oAuthAppsModel.insertOne.called).to.be.false;
		});
	});

	it('rejects a body that is not a JSON object', async () => {
		sinon.assert.match(await registerOAuthClient(undefined), { statusCode: 400 });
		sinon.assert.match(await registerOAuthClient([claude]), { statusCode: 400 });
	});
});
