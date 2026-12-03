import { once } from 'node:events';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

type NodeHandler = (req: IncomingMessage & { cookies?: unknown }, res: ServerResponse, next: () => void) => void;

const CHECKOUT_URL = 'https://checkout.example/session';
const FALLBACK_URL = 'https://fallback.example/contact-sales';

const cloudManager = { _id: 'cloud-manager-id', token: 'cloud-manager-token' };

const getCheckoutUrl = sinon.stub();
const hasPermission = sinon.stub();
const saveSeatRequest = sinon.stub();
const Users = { findOneByIdAndLoginToken: sinon.stub(), getActiveLocalUserCount: sinon.stub() };
const Settings = { getValueById: sinon.stub(), findSetupWizardSettings: sinon.stub() };

let apiServer: NodeHandler;
const meteorCookieParser: { cookies: Record<string, unknown> } = { cookies: {} };
let server: Server;

before(async () => {
	mock.module(require.resolve('meteor/webapp'), {
		exports: {
			WebApp: {
				connectHandlers: {
					use: (app: NodeHandler) => {
						apiServer = app;
					},
				},
			},
		},
	});
	mock.module('@rocket.chat/core-services', {
		exports: { Analytics: { saveSeatRequest }, Authorization: { hasPermission } },
	});
	mock.module('../../server/lib/auth/oauth2-server/oauth2-server', { exports: { oAuth2ServerAuth: async () => undefined } });
	mock.module('../../server/lib/cloud/getCheckoutUrl', { exports: { getCheckoutUrl, fallback: FALLBACK_URL } });
	mock.module('../../server/lib/logger/system', { exports: { SystemLogger: { error: () => undefined } } });
	await import('./requestSeatsRoute');

	// Meteor's cookie parser runs ahead of the route and turns a `j:` cookie into the JSON it holds.
	server = createServer((req, res) => {
		apiServer(Object.assign(req, { cookies: meteorCookieParser.cookies }), res, () => res.writeHead(404).end('handed on'));
	}).listen(0, '127.0.0.1');
	await once(server, 'listening');
});

after(() => {
	server.close();
});

// A request the route leaves unanswered fails here instead of holding the suite until its timeout.
const send = (path: string, headers: Record<string, string> = {}) =>
	fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`, {
		headers,
		redirect: 'manual',
		signal: AbortSignal.timeout(2000),
	});

const asCloudManager = { 'x-user-id': cloudManager._id, 'x-auth-token': cloudManager.token };

const withoutQuery = (location: string | null) => {
	const url = new URL(location ?? '');
	return `${url.origin}${url.pathname}`;
};

describe('request seats when a call it makes fails', () => {
	before(() => {
		mockModel('Users', Users);
		mockModel('Settings', Settings);
	});

	beforeEach(() => {
		meteorCookieParser.cookies = {};
		for (const stub of [getCheckoutUrl, hasPermission, saveSeatRequest, ...Object.values(Users), ...Object.values(Settings)]) {
			stub.reset();
		}
		getCheckoutUrl.resolves({ url: CHECKOUT_URL });
		hasPermission.resolves(true);
		saveSeatRequest.resolves();
		Users.findOneByIdAndLoginToken.resolves({ _id: cloudManager._id });
		Users.getActiveLocalUserCount.resolves(3);
		Settings.getValueById.resolves('workspace-id');
		Settings.findSetupWizardSettings.returns({ toArray: async () => [] });
	});

	for (const path of ['/requestSeats', '/links/manage-subscription']) {
		describe(path, () => {
			it('should send a user who manages the cloud to the checkout', async () => {
				const res = await send(path, asCloudManager);

				expect(res.status).to.equal(302);
				expect(withoutQuery(res.headers.get('location'))).to.equal(CHECKOUT_URL);
			});

			it('should send a query value it cannot convert to a string to the sales contact page as an object', async () => {
				const res = await send(`${path}?seats%5BtoString%5D=5`);

				expect(res.status).to.equal(302);
				expect(withoutQuery(res.headers.get('location'))).to.equal(FALLBACK_URL);
				expect(new URL(res.headers.get('location') ?? '').searchParams.get('seats')).to.equal('[object Object]');
			});

			it('should send a session cookie that is not a string to the sales contact page', async () => {
				meteorCookieParser.cookies = { rc_uid: cloudManager._id, rc_token: 1 };

				const res = await send(path);

				expect(res.status).to.equal(302);
				expect(withoutQuery(res.headers.get('location'))).to.equal(FALLBACK_URL);
				expect(getCheckoutUrl.called).to.equal(false);
			});

			it('should send the user to the sales contact page when looking the user up fails', async () => {
				Users.findOneByIdAndLoginToken.rejects(new Error('database down'));

				const res = await send(path, asCloudManager);

				expect(res.status).to.equal(302);
				expect(withoutQuery(res.headers.get('location'))).to.equal(FALLBACK_URL);
				expect(getCheckoutUrl.called).to.equal(false);
			});

			it('should send the user to the sales contact page when checking the permission fails', async () => {
				hasPermission.rejects(new Error('database down'));

				const res = await send(path, asCloudManager);

				expect(res.status).to.equal(302);
				expect(withoutQuery(res.headers.get('location'))).to.equal(FALLBACK_URL);
				expect(getCheckoutUrl.called).to.equal(false);
			});

			for (const [name, setUp] of [
				['asking for the checkout fails', () => getCheckoutUrl.rejects(new Error('billing down'))],
				['the checkout answers without a link', () => getCheckoutUrl.resolves({})],
				['reading the workspace fails', () => Settings.getValueById.rejects(new Error('database down'))],
			] as const) {
				it(`should send the user to the sales contact page when ${name}`, async () => {
					setUp();

					const res = await send(path, asCloudManager);

					expect(res.status).to.equal(302);
					expect(res.headers.get('location')).to.equal(FALLBACK_URL);
				});
			}

			it('should still send the user to the checkout when counting the request fails', async () => {
				saveSeatRequest.rejects(new Error('database down'));

				const res = await send(path, asCloudManager);

				expect(res.status).to.equal(302);
				expect(withoutQuery(res.headers.get('location'))).to.equal(CHECKOUT_URL);
			});

			it('should hand a path under it on when looking the user up fails', async () => {
				Users.findOneByIdAndLoginToken.rejects(new Error('database down'));

				const res = await send(`${path}/unknown`, asCloudManager);

				expect(res.status).to.equal(404);
				expect(await res.text()).to.equal('handed on');
			});
		});
	}
});
