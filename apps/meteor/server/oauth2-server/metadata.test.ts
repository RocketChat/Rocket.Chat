import { after, before, describe, it, mock } from 'node:test';

import { createRootApp } from '@rocket.chat/http-router';
import { expect } from 'chai';
import sinon from 'sinon';

import { requireFresh } from '../../tests/mocks/utils/requireFresh';

const settings = { get: sinon.stub<[string], unknown>() };

describe('OAuth authorization server metadata', () => {
	let originalRuntime: PropertyDescriptor | undefined;
	let metadata: typeof import('./metadata');
	let app: ReturnType<typeof createRootApp>;

	before(() => {
		originalRuntime = Object.getOwnPropertyDescriptor(globalThis, '__meteor_runtime_config__');
		mock.module('../settings', { exports: { settings } });
		metadata = requireFresh(require, './metadata', '../lib/utils/getURL');
		app = createRootApp().get('/.well-known/oauth-authorization-server/*', metadata.serveAuthorizationServerMetadata);
	});
	after(() => {
		mock.restoreAll();
		if (originalRuntime) Object.defineProperty(globalThis, '__meteor_runtime_config__', originalRuntime);
		else Reflect.deleteProperty(globalThis, '__meteor_runtime_config__');
	});
	const runtimeGlobal = globalThis as typeof globalThis & { __meteor_runtime_config__?: { ROOT_URL_PATH_PREFIX?: string } };

	const deploy = (siteUrl: string, pathPrefix = '') => {
		settings.get.callsFake((id) => (id === 'Site_Url' ? siteUrl : undefined));
		runtimeGlobal.__meteor_runtime_config__ = { ROOT_URL_PATH_PREFIX: pathPrefix };
	};

	describe('getOAuthIssuer', () => {
		it('derives the issuer from the site URL without a trailing slash', () => {
			deploy('https://chat.example.com/');

			expect(metadata.getOAuthIssuer()).to.equal('https://chat.example.com');
		});

		it('keeps the path of a workspace served under a prefix', () => {
			deploy('https://example.com/chat', '/chat');

			expect(metadata.getOAuthIssuer()).to.equal('https://example.com/chat');
		});

		it('adds a path prefix the site URL leaves out', () => {
			deploy('https://example.com', '/chat');

			expect(metadata.getOAuthIssuer()).to.equal('https://example.com/chat');
		});
	});

	describe('getWellKnownUrl', () => {
		it('appends the well-known segment to an identifier without a path', () => {
			expect(metadata.getWellKnownUrl('https://chat.example.com', 'oauth-authorization-server')).to.equal(
				'https://chat.example.com/.well-known/oauth-authorization-server',
			);
		});

		it('inserts the well-known segment between the host and the path', () => {
			expect(metadata.getWellKnownUrl('https://example.com/chat/api/v1/mcp', 'oauth-protected-resource')).to.equal(
				'https://example.com/.well-known/oauth-protected-resource/chat/api/v1/mcp',
			);
		});
	});

	describe('getAuthorizationServerMetadata', () => {
		// The token endpoint requires a client secret, and the library rejects the plain method.
		it('describes the code flow with S256 PKCE and secret-based client authentication, at endpoints under the issuer', () => {
			expect(metadata.getAuthorizationServerMetadata('https://chat.example.com')).to.deep.equal({
				issuer: 'https://chat.example.com',
				authorization_endpoint: 'https://chat.example.com/oauth/authorize',
				token_endpoint: 'https://chat.example.com/oauth/token',
				registration_endpoint: 'https://chat.example.com/oauth/register',
				response_types_supported: ['code'],
				grant_types_supported: ['authorization_code', 'refresh_token'],
				token_endpoint_auth_methods_supported: ['client_secret_basic', 'client_secret_post'],
				code_challenge_methods_supported: ['S256'],
			});
		});

		// A client that finds no registration endpoint guesses one, and gets an empty 405 from the workspace.
		it('advertises the registration endpoint', () => {
			expect(metadata.getAuthorizationServerMetadata('https://chat.example.com')).to.deep.include({
				registration_endpoint: 'https://chat.example.com/oauth/register',
			});
		});
	});

	describe('serveAuthorizationServerMetadata', () => {
		it('serves the metadata at the well-known path', async () => {
			deploy('https://chat.example.com');

			const response = await app.request('/.well-known/oauth-authorization-server');

			expect(response.status).to.equal(200);
			expect(await response.json()).to.deep.include({ issuer: 'https://chat.example.com' });
		});

		it('serves the metadata of a workspace under a prefix at the host root, followed by the prefix', async () => {
			deploy('https://example.com/chat', '/chat');

			const response = await app.request('/.well-known/oauth-authorization-server/chat');

			expect(response.status).to.equal(200);
			expect(await response.json()).to.deep.include({ issuer: 'https://example.com/chat' });
			expect((await app.request('/.well-known/oauth-authorization-server')).status).to.equal(404);
		});

		it('accepts a trailing slash', async () => {
			deploy('https://chat.example.com');

			expect((await app.request('/.well-known/oauth-authorization-server/')).status).to.equal(200);
		});

		it('answers GET and HEAD only', async () => {
			deploy('https://chat.example.com');

			expect((await app.request('/.well-known/oauth-authorization-server', { method: 'HEAD' })).status).to.equal(200);
			expect((await app.request('/.well-known/oauth-authorization-server', { method: 'POST' })).status).to.equal(404);
		});
	});
});
