import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { hashLoginToken } from '@rocket.chat/account-utils';
import { RESPONSE_ALREADY_SENT, createNodeServer, createRootApp } from '@rocket.chat/http-router';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const CHECKOUT_URL = 'https://checkout.example/session';
const FALLBACK_URL = 'https://fallback.example/contact-sales';
const PREFIX = '/step6';

const cloudManager = { _id: 'cloud-manager-id', token: 'cloud-manager-token' };
const member = { _id: 'member-id', token: 'member-token' };

const httpApp = createRootApp();
const getCheckoutUrl = sinon.stub();
const hasPermission = sinon.stub();
const Users = { findOneByIdAndLoginToken: sinon.stub() };

let server: Server;

const sendUnprefixed = (path: string, headers: Record<string, string> = {}) =>
	fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`, { headers, redirect: 'manual' });

const send = (path: string, headers: Record<string, string> = {}) => sendUnprefixed(`${PREFIX}${path}`, headers);

const sessionCookie = ({ _id, token }: { _id: string; token: string }) => ({ cookie: `rc_uid=${_id}; rc_token=${token}` });

describe('request seats', () => {
	let previousConfig: PropertyDescriptor | undefined;

	before(async () => {
		previousConfig = Object.getOwnPropertyDescriptor(globalThis, '__meteor_runtime_config__');
		Object.assign(globalThis, { __meteor_runtime_config__: { ROOT_URL_PATH_PREFIX: PREFIX } });

		mock.module('@rocket.chat/core-services', {
			exports: { Analytics: { saveSeatRequest: async () => undefined }, Authorization: { hasPermission } },
		});
		mock.module('../../server/lib/auth/oauth2-server/oauth2-server', { exports: { oAuth2ServerAuth: async () => undefined } });
		mock.module('../../server/lib/cloud/getCheckoutUrl', { exports: { getCheckoutUrl, fallback: FALLBACK_URL } });
		mock.module('../../server/lib/http/httpServer', { exports: { httpApp } });
		mock.module('./lib/license/getSeatsRequestLink', {
			exports: {
				getSeatsRequestLink: async (url: string, params: Record<string, string> = {}) => {
					const link = new URL(url);
					Object.entries(params).forEach(([key, value]) => link.searchParams.append(key, value));
					return link.toString();
				},
			},
		});
		mockModel('Users', Users);
		await import('./requestSeatsRoute');

		httpApp.notFound((c) => {
			c.env.outgoing.writeHead(404).end('handed on');
			return RESPONSE_ALREADY_SENT;
		});
		server = createNodeServer(httpApp).listen(0, '127.0.0.1');
		await once(server, 'listening');
	});

	after(() => {
		server?.close();
		mock.restoreAll();
		if (previousConfig) {
			Object.defineProperty(globalThis, '__meteor_runtime_config__', previousConfig);
		} else {
			Reflect.deleteProperty(globalThis, '__meteor_runtime_config__');
		}
	});

	beforeEach(() => {
		getCheckoutUrl.reset();
		getCheckoutUrl.resolves({ url: CHECKOUT_URL });
		hasPermission.reset();
		hasPermission.callsFake(async (userId: string, permission: string) => userId === cloudManager._id && permission === 'manage-cloud');
		Users.findOneByIdAndLoginToken.reset();
		Users.findOneByIdAndLoginToken.callsFake(
			async (userId: string, hashedToken: string) =>
				[cloudManager, member].find(({ _id, token }) => _id === userId && hashLoginToken(token) === hashedToken) ?? null,
		);
	});

	for (const path of ['/requestSeats', '/links/manage-subscription']) {
		describe(path, () => {
			it('should send the session cookie of a user who manages the cloud to the checkout', async () => {
				const res = await send(path, sessionCookie(cloudManager));

				expect(res.status).to.equal(302);
				expect(res.headers.get('location')).to.equal(CHECKOUT_URL);
				expect(getCheckoutUrl.calledOnce).to.equal(true);
			});

			it('should send the same user authenticated by headers to the checkout', async () => {
				const res = await send(path, { 'x-user-id': cloudManager._id, 'x-auth-token': cloudManager.token });

				expect(res.headers.get('location')).to.equal(CHECKOUT_URL);
			});

			for (const [name, headers] of [
				['the session cookie', sessionCookie(cloudManager)],
				['headers', { 'x-user-id': cloudManager._id, 'x-auth-token': cloudManager.token }],
			] as const) {
				it(`should not send an access token in the query of a user authenticated by ${name} to the checkout`, async () => {
					const res = await send(`${path}?access_token=secret&seats=5`, headers);
					const location = new URL(String(res.headers.get('location')));

					expect(`${location.origin}${location.pathname}`).to.equal(CHECKOUT_URL);
					expect(location.searchParams.has('access_token')).to.equal(false);
					expect(location.searchParams.get('seats')).to.equal('5');
				});
			}

			for (const [name, headers] of [
				['an anonymous request', {}],
				['a session cookie with a wrong token', { cookie: `rc_uid=${cloudManager._id}; rc_token=${member.token}` }],
				['a session cookie without the user id', { cookie: `rc_token=${cloudManager.token}` }],
				['a session cookie without the token', { cookie: `rc_uid=${cloudManager._id}` }],
				['the session cookie of a user who does not manage the cloud', sessionCookie(member)],
			] as const) {
				it(`should send ${name} to the sales contact page without asking for a checkout`, async () => {
					const res = await send(path, headers);

					expect(res.status).to.equal(302);
					expect(res.headers.get('location')).to.equal(FALLBACK_URL);
					expect(getCheckoutUrl.called).to.equal(false);
				});
			}

			it('should hand a path under it that it does not serve on without looking the user up', async () => {
				const res = await send(`${path}/unknown`, sessionCookie(cloudManager));

				expect(res.status).to.equal(404);
				expect(await res.text()).to.equal('handed on');
				expect(Users.findOneByIdAndLoginToken.called).to.equal(false);
			});

			it('should hand a request outside the path prefix on without looking the user up', async () => {
				const res = await sendUnprefixed(path, sessionCookie(cloudManager));

				expect(res.status).to.equal(404);
				expect(await res.text()).to.equal('handed on');
				expect(Users.findOneByIdAndLoginToken.called).to.equal(false);
			});
		});
	}
});
