import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { createRootApp } from '@rocket.chat/http-router';
import { expect } from 'chai';
import sinon from 'sinon';

import { requireFresh } from '../../../../tests/mocks/utils/requireFresh';

const settingValues: Record<string, unknown> = {};

const runtimeGlobal = globalThis as typeof globalThis & { __meteor_runtime_config__?: { ROOT_URL_PATH_PREFIX?: string } };

const deploy = (siteUrl: string, { pathPrefix = '', mcpEnabled = true } = {}) => {
	Object.assign(settingValues, { Site_Url: siteUrl, MCP_Enabled: mcpEnabled });
	runtimeGlobal.__meteor_runtime_config__ = { ROOT_URL_PATH_PREFIX: pathPrefix };
};

describe('MCP protected resource metadata', () => {
	let getProtectedResourceMetadataUrl: (typeof import('./metadata'))['getProtectedResourceMetadataUrl'];
	let serveProtectedResourceMetadata: (typeof import('./metadata'))['serveProtectedResourceMetadata'];

	let app: ReturnType<typeof createRootApp>;

	let previousConfig: typeof runtimeGlobal.__meteor_runtime_config__;

	before(() => {
		mock.module('../../../../server/lib/http/httpServer', { exports: { httpApp: { get: sinon.stub<[string], unknown>() } } });
		mock.module('../../../../server/settings', {
			exports: {
				settings: { get: (id: string) => settingValues[id] },
			},
		});
		mock.module('../../../../server/settings/cached', {
			exports: {
				settings: { get: (id: string) => settingValues[id] },
			},
		});
		previousConfig = runtimeGlobal.__meteor_runtime_config__;
		({ getProtectedResourceMetadataUrl, serveProtectedResourceMetadata } = requireFresh<typeof import('./metadata')>(
			require,
			'./metadata',
			'../../../../server/oauth2-server/metadata',
			'../../../../server/lib/utils/getURL',
		));
		app = createRootApp().get('/.well-known/oauth-protected-resource/*', serveProtectedResourceMetadata);
	});

	after(() => {
		mock.restoreAll();
		if (previousConfig === undefined) {
			delete runtimeGlobal.__meteor_runtime_config__;
		} else {
			runtimeGlobal.__meteor_runtime_config__ = previousConfig;
		}
	});

	beforeEach(() => {
		deploy('https://chat.example.com/');
	});

	it('is located at the path-aware well-known URL of the MCP endpoint', () => {
		expect(getProtectedResourceMetadataUrl()).to.equal('https://chat.example.com/.well-known/oauth-protected-resource/api/v1/mcp');
	});

	['/.well-known/oauth-protected-resource/api/v1/mcp', '/.well-known/oauth-protected-resource'].forEach((path) => {
		it(`names the workspace as the authorization server of the MCP endpoint at ${path}`, async () => {
			const response = await app.request(path);

			expect(response.status).to.equal(200);
			expect(await response.json()).to.deep.equal({
				resource: 'https://chat.example.com/api/v1/mcp',
				authorization_servers: ['https://chat.example.com'],
				bearer_methods_supported: ['header'],
			});
		});
	});

	it('places the path of a workspace under a prefix after the well-known segment', async () => {
		deploy('https://example.com/chat', { pathPrefix: '/chat' });

		expect(getProtectedResourceMetadataUrl()).to.equal('https://example.com/.well-known/oauth-protected-resource/chat/api/v1/mcp');

		const response = await app.request('/.well-known/oauth-protected-resource/chat/api/v1/mcp');

		expect(response.status).to.equal(200);
		expect(await response.json()).to.deep.include({
			resource: 'https://example.com/chat/api/v1/mcp',
			authorization_servers: ['https://example.com/chat'],
		});
	});

	it('accepts a trailing slash', async () => {
		expect((await app.request('/.well-known/oauth-protected-resource/api/v1/mcp/')).status).to.equal(200);
	});

	it('answers GET and HEAD only', async () => {
		expect((await app.request('/.well-known/oauth-protected-resource/api/v1/mcp', { method: 'HEAD' })).status).to.equal(200);
		expect((await app.request('/.well-known/oauth-protected-resource/api/v1/mcp', { method: 'POST' })).status).to.equal(404);
	});

	it('does not describe other resources', async () => {
		const response = await app.request('/.well-known/oauth-protected-resource/api/v1/chat.postMessage');

		expect(response.status).to.equal(404);
		expect(response.headers.get('content-type')).to.not.match(/json/);
	});

	it('is not found while MCP is disabled', async () => {
		deploy('https://chat.example.com', { mcpEnabled: false });

		const response = await app.request('/.well-known/oauth-protected-resource/api/v1/mcp');

		expect(response.status).to.equal(404);
		expect(await response.json()).to.deep.include({ error: 'not_found' });
	});
});
