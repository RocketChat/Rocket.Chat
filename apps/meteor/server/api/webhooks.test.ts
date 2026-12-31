import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import { createNodeServer, createRootApp } from '@rocket.chat/http-router';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';
import request from 'supertest';

import { metrics } from '../lib/metrics/lib/metrics';
import './validation/ajv';

const mockIntegrations = {
	findOneByIdAndToken: sinon.stub(),
	findOneByUrl: sinon.stub(),
};

const mockUsers = {
	findOneById: sinon.stub(),
};

const mockHasPermissionAsync = sinon.stub();
const mockProcessWebhookMessage = sinon.stub();
const mockAddOutgoingIntegration = sinon.stub();
const mockDeleteOutgoingIntegration = sinon.stub();

const mockSettingsStore = new Map<string, unknown>([
	['API_Enable_Rate_Limiter_Limit_Calls_Default', 1],
	['API_Enable_Rate_Limiter_Limit_Time_Default', 60000],
	['API_Enable_Rate_Limiter', false],
]);

const rateLimiterCounters = new Map<string, number>();
let mockConsumeError: unknown;

class MockRateLimiter {
	private numRequestsAllowed = Number.POSITIVE_INFINITY;

	private intervalTimeInMS = 0;

	private counters = rateLimiterCounters;

	addRule({ numRequestsAllowed, intervalTime }: { numRequestsAllowed: number; intervalTime: number }) {
		this.numRequestsAllowed = numRequestsAllowed;
		this.intervalTimeInMS = intervalTime;
	}

	consume(match: Record<string, unknown>) {
		if (mockConsumeError) {
			throw mockConsumeError;
		}
		const key = JSON.stringify(match);
		const used = (this.counters.get(key) ?? 0) + 1;
		this.counters.set(key, used);
		return {
			allowed: used <= this.numRequestsAllowed,
			numInvocationsLeft: Math.max(0, this.numRequestsAllowed - used),
			timeToReset: this.intervalTimeInMS,
		};
	}
}

const INTEGRATION = {
	_id: 'integration-id',
	name: 'my-integration',
	enabled: true,
	userId: 'assigned-user-id',
	channel: ['#general'],
	alias: 'alias',
	avatar: 'avatar-url',
	emoji: ':ghost:',
	scriptEnabled: false,
	overrideDestinationChannelEnabled: false,
	_updatedAt: new Date(0),
};

const ASSIGNED_USER = { _id: 'assigned-user-id', username: 'rocket.cat', name: 'Rocket Cat' };

const HOOK_URL = '/hooks/integration-id/the-token';
const LEGACY_HOOK_URL = '/hooks/integration-id/legacy-user-id/the-token';

let app: ReturnType<typeof createNodeServer>;

describe('Webhooks API', () => {
	const originalEnv = process.env.NODE_ENV;

	before(async () => {
		const httpApp = createRootApp();
		mock.module('../lib/http/httpServer', { exports: { httpApp } });
		mock.module('../lib/rateLimiting/RateLimiter', { exports: { RateLimiter: MockRateLimiter } });
		mock.module(require.resolve('meteor/accounts-base'), { exports: { Accounts: { _accountData: {} as Record<string, unknown> } } });
		mock.module('../../rocketchat.info', { exports: { Info: { version: '0.0.0' } } });
		mock.module('../settings', {
			exports: {
				settings: {
					get: (id: string) => mockSettingsStore.get(id),
					watch: sinon.stub(),
					watchMultiple: sinon.stub(),
					watchByRegex: sinon.stub(),
					getByRegexp: sinon.stub().returns([]),
				},
			},
		});
		mock.module('../lib/authorization/hasPermission', { exports: { hasPermissionAsync: mockHasPermissionAsync } });
		mock.module('../lib/messages/processWebhookMessage', { exports: { processWebhookMessage: mockProcessWebhookMessage } });
		mock.module('../meteor-methods/integrations/outgoing/addOutgoingIntegration', {
			exports: {
				addOutgoingIntegration: mockAddOutgoingIntegration,
			},
		});
		mock.module('../meteor-methods/integrations/outgoing/deleteOutgoingIntegration', {
			exports: {
				deleteOutgoingIntegration: mockDeleteOutgoingIntegration,
			},
		});
		mock.module('../lib/2fa/code', {
			exports: {
				checkCodeForUser: () => {
					throw new Error('Unexpected two-factor check on a public route');
				},
			},
		});
		mock.module('../lib/metrics', { exports: { metrics } });
		mockModel('Integrations', mockIntegrations);
		mockModel('Users', mockUsers);
		await import('./api');
		await import('./webhooks');
		app = createNodeServer(httpApp);
	});
	after(() => {
		mock.restoreAll();
		if (originalEnv === undefined) delete process.env.NODE_ENV;
		else process.env.NODE_ENV = originalEnv;
	});

	beforeEach(() => {
		[
			mockIntegrations.findOneByIdAndToken,
			mockIntegrations.findOneByUrl,
			mockUsers.findOneById,
			mockHasPermissionAsync,
			mockProcessWebhookMessage,
			mockAddOutgoingIntegration,
			mockDeleteOutgoingIntegration,
		].forEach((stub) => stub.reset());
		rateLimiterCounters.clear();
		mockConsumeError = undefined;
		mockSettingsStore.set('API_Enable_Rate_Limiter', false);
		process.env.NODE_ENV = 'test';

		mockIntegrations.findOneByIdAndToken.resolves({ ...INTEGRATION });
		mockUsers.findOneById.resolves({ ...ASSIGNED_USER });
		mockHasPermissionAsync.resolves(true);
		mockProcessWebhookMessage.resolves([{ _id: 'message-id' }]);
	});

	describe('authentication and routing', () => {
		it('accepts a POST for a valid integration id and token', async () => {
			const response = await request(app).post(HOOK_URL).send({ text: 'hello' });

			expect(response.statusCode).to.equal(200);
			expect(response.body).to.deep.equal({ success: true });
			sinon.assert.calledWithExactly(mockIntegrations.findOneByIdAndToken, 'integration-id', 'the-token');
		});

		it('accepts a GET for a valid integration id and token', async () => {
			const response = await request(app).get(`${HOOK_URL}?text=hello`);

			expect(response.statusCode).to.equal(200);
			expect(mockProcessWebhookMessage.called).to.be.false;
		});

		it('accepts the legacy route carrying a userId segment', async () => {
			const response = await request(app).post(LEGACY_HOOK_URL).send({ text: 'hello' });

			expect(response.statusCode).to.equal(200);
			sinon.assert.calledWithExactly(mockIntegrations.findOneByIdAndToken, 'integration-id', 'the-token');
			expect(mockProcessWebhookMessage.callCount).to.equal(1);
		});

		it('url-decodes the token before looking the integration up', async () => {
			await request(app).post('/hooks/integration-id/token%2520with%2520spaces').send({ text: 'hello' });

			sinon.assert.calledWithExactly(mockIntegrations.findOneByIdAndToken, 'integration-id', 'token with spaces');
		});

		// 500 is the current behavior and it is wrong: authenticatedRoute throws instead of returning null, so this never reaches the 401 path.
		it('rejects an unknown integration id or token without processing anything', async () => {
			mockIntegrations.findOneByIdAndToken.resolves(null);

			const response = await request(app).post(HOOK_URL).send({ text: 'hello' });

			expect(response.statusCode).to.equal(500);
			expect(mockProcessWebhookMessage.called).to.be.false;
		});

		it('rejects the request when the integration has no assigned user', async () => {
			mockUsers.findOneById.resolves(null);

			const response = await request(app).post(HOOK_URL).send({ text: 'hello' });

			expect(response.statusCode).to.equal(401);
			expect(mockProcessWebhookMessage.called).to.be.false;
		});

		it('impersonates the user assigned to the integration', async () => {
			mockUsers.findOneById.resolves({ _id: 'other-user', username: 'other', name: 'Other' });

			await request(app).post(HOOK_URL).send({ text: 'hello' });

			sinon.assert.calledWithExactly(mockUsers.findOneById, 'assigned-user-id');
			sinon.assert.calledWithExactly(mockProcessWebhookMessage, sinon.match.object, sinon.match({ _id: 'other-user' }), sinon.match.object);
		});
	});

	describe('request body handling', () => {
		it('forwards a plain JSON body untouched', async () => {
			await request(app)
				.post(HOOK_URL)
				.send({ text: 'hello', attachments: [{ title: 't' }] });

			sinon.assert.calledWithExactly(
				mockProcessWebhookMessage,
				sinon.match({ text: 'hello', attachments: [{ title: 't' }] }),
				sinon.match.object,
				sinon.match.object,
			);
		});

		it('unwraps a url-encoded `payload` field holding JSON', async () => {
			await request(app)
				.post(HOOK_URL)
				.type('form')
				.send({ payload: JSON.stringify({ text: 'from payload' }) });

			sinon.assert.calledWithExactly(
				mockProcessWebhookMessage,
				sinon.match({ text: 'from payload' }),
				sinon.match.object,
				sinon.match.object,
			);
		});

		it('keeps the original body when the url-encoded `payload` is not valid JSON', async () => {
			await request(app).post(HOOK_URL).type('form').send({ payload: '{not json' });

			sinon.assert.calledWithExactly(
				mockProcessWebhookMessage,
				sinon.match({ payload: '{not json' }),
				sinon.match.object,
				sinon.match.object,
			);
		});

		(
			[
				['an array', JSON.stringify([{ text: 'hello' }])],
				['a primitive', '42'],
			] as const
		).forEach(([label, payload]) => {
			it(`rejects a url-encoded \`payload\` holding ${label}`, async () => {
				const response = await request(app).post(HOOK_URL).type('form').send({ payload });

				expect(response.statusCode).to.equal(400);
				expect(response.body.error).to.equal('Integration payload must be a JSON object, not an array or primitive');
				expect(mockProcessWebhookMessage.called).to.be.false;
			});
		});

		it('does not unwrap `payload` when the url-encoded body carries other fields', async () => {
			await request(app)
				.post(HOOK_URL)
				.type('form')
				.send({ payload: JSON.stringify({ text: 'from payload' }), token: 'abc' });

			sinon.assert.calledWithExactly(
				mockProcessWebhookMessage,
				sinon.match({ payload: JSON.stringify({ text: 'from payload' }), token: 'abc' }),
				sinon.match.object,
				sinon.match.object,
			);
		});

		it('does not unwrap `payload` when the content type is JSON', async () => {
			await request(app)
				.post(HOOK_URL)
				.send({ payload: JSON.stringify({ text: 'from payload' }) });

			sinon.assert.calledWithExactly(
				mockProcessWebhookMessage,
				sinon.match({ payload: JSON.stringify({ text: 'from payload' }) }),
				sinon.match.object,
				sinon.match.object,
			);
		});

		it('accepts an empty body without producing a message', async () => {
			const response = await request(app).post(HOOK_URL);

			expect(response.statusCode).to.equal(200);
			expect(response.body).to.deep.equal({ success: true });
			expect(mockProcessWebhookMessage.called).to.be.false;
		});

		it('discards a JSON body that is not an object', async () => {
			const response = await request(app)
				.post(HOOK_URL)
				.send([{ text: 'hello' }]);

			expect(response.statusCode).to.equal(200);
			expect(mockProcessWebhookMessage.called).to.be.false;
		});

		it('still processes an empty body when the integration has scripting enabled', async () => {
			mockIntegrations.findOneByIdAndToken.resolves({ ...INTEGRATION, scriptEnabled: true });

			const response = await request(app).post(HOOK_URL);

			expect(response.statusCode).to.equal(200);
			expect(mockProcessWebhookMessage.callCount).to.equal(1);
		});
	});

	describe('integration execution', () => {
		it('reports the service as unavailable when the integration is disabled', async () => {
			mockIntegrations.findOneByIdAndToken.resolves({ ...INTEGRATION, enabled: false });

			const response = await request(app).post(HOOK_URL).send({ text: 'hello' });

			expect(response.statusCode).to.equal(503);
			expect(response.body).to.deep.equal({ success: false, error: 'Service Unavailable' });
			expect(mockProcessWebhookMessage.called).to.be.false;
		});

		it('refuses to post when the assigned user lacks message-impersonate', async () => {
			mockHasPermissionAsync.resolves(false);

			const response = await request(app).post(HOOK_URL).send({ text: 'hello' });

			expect(response.statusCode).to.equal(403);
			expect(response.body.error).to.equal('error-user-lacks-message-impersonate-permission');
			expect(mockProcessWebhookMessage.called).to.be.false;
		});

		it('sends the integration defaults and bot marker along with the message', async () => {
			await request(app).post(HOOK_URL).send({ text: 'hello' });

			sinon.assert.calledWithExactly(
				mockProcessWebhookMessage,
				sinon.match({ text: 'hello', bot: { i: 'integration-id' } }),
				sinon.match({ _id: 'assigned-user-id' }),
				{ channel: ['#general'], alias: 'alias', avatar: 'avatar-url', emoji: ':ghost:' },
			);
		});

		it('falls back to empty defaults when the integration sets no alias, avatar or emoji', async () => {
			mockIntegrations.findOneByIdAndToken.resolves({
				...INTEGRATION,
				alias: undefined,
				avatar: undefined,
				emoji: undefined,
			});

			await request(app).post(HOOK_URL).send({ text: 'hello' });

			sinon.assert.calledWithExactly(mockProcessWebhookMessage, sinon.match.object, sinon.match.object, {
				channel: ['#general'],
				alias: '',
				avatar: '',
				emoji: '',
			});
		});

		it('refuses a `channel` override when overriding is disabled', async () => {
			const response = await request(app).post(HOOK_URL).send({ text: 'hello', channel: '#other' });

			expect(response.statusCode).to.equal(403);
			expect(response.body.error).to.equal('overriding destination channel is disabled for this integration');
			expect(mockProcessWebhookMessage.called).to.be.false;
		});

		it('refuses a `roomId` override when overriding is disabled', async () => {
			const response = await request(app).post(HOOK_URL).send({ text: 'hello', roomId: 'room-id' });

			expect(response.statusCode).to.equal(403);
			expect(response.body.error).to.equal('overriding destination channel is disabled for this integration');
			expect(mockProcessWebhookMessage.called).to.be.false;
		});

		it('forwards a `channel` override when the integration allows it', async () => {
			mockIntegrations.findOneByIdAndToken.resolves({ ...INTEGRATION, overrideDestinationChannelEnabled: true });

			const response = await request(app).post(HOOK_URL).send({ text: 'hello', channel: '#other' });

			expect(response.statusCode).to.equal(200);
			sinon.assert.calledWithExactly(mockProcessWebhookMessage, sinon.match({ channel: '#other' }), sinon.match.object, sinon.match.object);
		});

		it('fails when message processing produces no message', async () => {
			mockProcessWebhookMessage.resolves([]);

			const response = await request(app).post(HOOK_URL).send({ text: 'hello' });

			expect(response.statusCode).to.equal(500);
			expect(response.body.error).to.equal('unknown-error');
		});

		it('surfaces the error code when message processing rejects with one', async () => {
			mockProcessWebhookMessage.rejects(Object.assign(new Error('boom'), { error: 'error-invalid-room' }));

			const response = await request(app).post(HOOK_URL).send({ text: 'hello' });

			expect(response.statusCode).to.equal(404);
			expect(response.body.error).to.equal('error-invalid-room');
		});

		['error-not-allowed', 'error-not-authorized', 'not-authorized', 'not_authorized', 'no-permission', 'error-forbidden'].forEach(
			(code) => {
				it(`answers 403 when message processing rejects with the refusal code ${code}`, async () => {
					mockProcessWebhookMessage.rejects(Object.assign(new Error('boom'), { error: code }));

					const response = await request(app).post(HOOK_URL).send({ text: 'hello' });

					expect(response.statusCode).to.equal(403);
					expect(response.body).to.deep.equal({ success: false, error: code, errorType: 'error-forbidden' });
				});
			},
		);

		it('answers a refusal thrown as a ClientSafeError with its reason, without the code suffix', async () => {
			mockProcessWebhookMessage.rejects(new ClientSafeError('error-not-allowed', 'Not allowed'));

			const response = await request(app).post(HOOK_URL).send({ text: 'hello' });

			expect(response.statusCode).to.equal(403);
			expect(response.body).to.deep.equal({ success: false, error: 'Not allowed', errorType: 'error-forbidden' });
		});

		it('answers a refusal thrown as a ClientSafeError without a reason with the default message', async () => {
			mockProcessWebhookMessage.rejects(new ClientSafeError('not_authorized'));

			const response = await request(app).post(HOOK_URL).send({ text: 'hello' });

			expect(response.statusCode).to.equal(403);
			expect(response.body).to.deep.equal({ success: false, error: 'You are not allowed to do this', errorType: 'error-forbidden' });
		});

		it('answers 400 with the code when message processing rejects with a ClientSafeError that is not a refusal', async () => {
			mockProcessWebhookMessage.rejects(new ClientSafeError('invalid-channel'));

			const response = await request(app).post(HOOK_URL).send({ text: 'hello' });

			expect(response.statusCode).to.equal(400);
			expect(response.body.error).to.equal('invalid-channel');
		});

		it('surfaces the message when message processing rejects without an error code', async () => {
			mockProcessWebhookMessage.rejects(new Error('something exploded'));

			const response = await request(app).post(HOOK_URL).send({ text: 'hello' });

			expect(response.statusCode).to.equal(400);
			expect(response.body.error).to.equal('something exploded');
		});

		it('reports an unknown error when message processing rejects with no detail', async () => {
			mockProcessWebhookMessage.rejects({});

			const response = await request(app).post(HOOK_URL).send({ text: 'hello' });

			expect(response.statusCode).to.equal(400);
			expect(response.body.error).to.equal('Unknown error');
		});
	});

	// The real engine caches compiled scripts per integration id and _updatedAt; reusing a pair silently runs the previous script.
	describe('integration scripts', () => {
		let scriptSeq = 0;

		const withScript = (body: string, overrides: Record<string, unknown> = {}): void => {
			scriptSeq += 1;
			mockIntegrations.findOneByIdAndToken.resolves({
				...INTEGRATION,
				_id: `integration-${scriptSeq}`,
				_updatedAt: new Date(scriptSeq * 1000),
				scriptEnabled: true,
				script: '',
				scriptCompiled: `class Script { process_incoming_request({ request }) { ${body} } }`,
				...overrides,
			});
		};

		it('posts the payload the script produced instead of the original one', async () => {
			withScript("return { content: { text: 'rewritten by script' } };");

			const response = await request(app).post(HOOK_URL).send({ text: 'original' });

			expect(response.statusCode).to.equal(200);
			sinon.assert.calledWithExactly(
				mockProcessWebhookMessage,
				sinon.match({ text: 'rewritten by script' }),
				sinon.match.object,
				sinon.match.object,
			);
		});

		it('hands the script the request payload, raw content and context', async () => {
			withScript(
				'return { content: { text: "x", seen: { content: request.content, content_raw: request.content_raw, url_params: request.url_params, pathname: request.url.pathname, query: request.url.query, host: request.headers.host, user: request.user } } };',
			);

			await request(app).post(`${HOOK_URL}?a=1`).set('host', 'example.com').send({ text: 'hello' });

			sinon.assert.calledWithExactly(mockProcessWebhookMessage, sinon.match.object, sinon.match.object, sinon.match.object);
			expect(mockProcessWebhookMessage.firstCall.args[0]).to.deep.include({
				seen: {
					content: { text: 'hello' },
					content_raw: JSON.stringify({ text: 'hello' }),
					url_params: { integrationId: 'integration-id', token: 'the-token' },
					pathname: HOOK_URL,
					query: { a: '1' },
					host: 'example.com',
					user: { _id: 'assigned-user-id', name: 'Rocket Cat', username: 'rocket.cat' },
				},
			});
		});

		it('leaves the payload alone when the integration has no compiled script', async () => {
			withScript('return { content: { text: "rewritten by script" } };', { scriptCompiled: undefined });

			await request(app).post(HOOK_URL).send({ text: 'original' });

			sinon.assert.calledWithExactly(mockProcessWebhookMessage, sinon.match({ text: 'original' }), sinon.match.object, sinon.match.object);
		});

		it('leaves the payload alone for a GET request, which carries no body', async () => {
			withScript('return { content: { text: "rewritten by script" } };');

			const response = await request(app).get(`${HOOK_URL}?text=hello`);

			expect(response.statusCode).to.equal(200);
			sinon.assert.calledWithExactly(
				mockProcessWebhookMessage,
				{ bot: { i: `integration-${scriptSeq}` } },
				sinon.match.object,
				sinon.match.object,
			);
		});

		it('accepts the request without posting when the script returns nothing', async () => {
			withScript('return undefined;');

			const response = await request(app).post(HOOK_URL).send({ text: 'hello' });

			expect(response.statusCode).to.equal(200);
			expect(response.body).to.deep.equal({ success: true });
			expect(mockProcessWebhookMessage.called).to.be.false;
		});

		it('propagates an error reported by the script', async () => {
			withScript("return { error: 'script-said-no' };");

			const response = await request(app).post(HOOK_URL).send({ text: 'hello' });

			expect(response.statusCode).to.equal(400);
			expect(response.body.error).to.equal('script-said-no');
			expect(mockProcessWebhookMessage.called).to.be.false;
		});

		it('keeps custom fields in a script-defined error response', async () => {
			withScript("return { error: { code: 'order-closed', retryable: false } };");

			const response = await request(app).post(HOOK_URL).send({ text: 'hello' });

			expect(response.statusCode).to.equal(400);
			expect(response.body).to.deep.equal({ success: false, code: 'order-closed', retryable: false });
			expect(mockProcessWebhookMessage.called).to.be.false;
		});

		it('fails when the script returns no usable payload', async () => {
			withScript('return { content: undefined };');

			const response = await request(app).post(HOOK_URL).send({ text: 'hello' });

			expect(response.statusCode).to.equal(500);
			expect(response.body.error).to.equal('error-running-script');
			expect(mockProcessWebhookMessage.called).to.be.false;
		});

		it('fails when running the script throws', async () => {
			withScript("throw new Error('boom');");

			const response = await request(app).post(HOOK_URL).send({ text: 'hello' });

			expect(response.statusCode).to.equal(500);
			expect(response.body.error).to.equal('error-running-script');
			expect(mockProcessWebhookMessage.called).to.be.false;
		});

		it('keeps the requested separateResponse when the script does not set one', async () => {
			withScript("return { content: { text: 'from script' } };");

			const response = await request(app).post(HOOK_URL).send({ text: 'original', separateResponse: true });

			expect(response.statusCode).to.equal(200);
			expect(response.body).to.deep.equal({ responses: [{ _id: 'message-id' }], success: true });
		});

		it('lets the script turn separateResponse off', async () => {
			withScript("return { content: { text: 'from script', separateResponse: false } };");

			const response = await request(app).post(HOOK_URL).send({ text: 'original', separateResponse: true });

			expect(response.statusCode).to.equal(200);
			expect(response.body).to.deep.equal({ success: true });
		});

		it('posts as the user the script returned', async () => {
			withScript("return { content: { text: 'hello' }, user: { _id: 'script-user', username: 'script.user' } };");

			await request(app).post(HOOK_URL).send({ text: 'hello' });

			sinon.assert.calledWithExactly(
				mockProcessWebhookMessage,
				sinon.match.object,
				sinon.match({ _id: 'script-user' }),
				sinon.match.object,
			);
		});

		[{ value: ['accepted'] }, { value: 'accepted' }, { value: 1 }, { value: true }].forEach(({ value }) => {
			it(`returns a script-defined JSON response verbatim: ${JSON.stringify(value)}`, async () => {
				withScript(`return { content: { text: 'hello' }, response: ${JSON.stringify(value)} };`);

				const response = await request(app).post(HOOK_URL).send({ text: 'hello' });

				expect(response.statusCode).to.equal(200);
				expect(response.body).to.deep.equal(value);
			});
		});

		[false, 0, '', null].forEach((value) => {
			it(`uses the normal delivery response when the script response is ${JSON.stringify(value)}`, async () => {
				withScript(`return { content: { text: 'hello' }, response: ${JSON.stringify(value)} };`);

				const response = await request(app).post(HOOK_URL).send({ text: 'hello' });

				expect(response.statusCode).to.equal(200);
				expect(response.body).to.deep.equal({ success: true });
			});
		});

		it('returns the custom response the script produced', async () => {
			withScript("return { content: { text: 'hello' }, response: { custom: 'body' } };");

			const response = await request(app).post(HOOK_URL).send({ text: 'hello' });

			expect(response.statusCode).to.equal(200);
			expect(response.body).to.deep.equal({ custom: 'body', success: true });
		});
	});

	describe('separate responses', () => {
		it('returns every delivery when at least one succeeded', async () => {
			mockProcessWebhookMessage.resolves([{ _id: 'ok' }, { error: 'error-invalid-room' }]);

			const response = await request(app).post(HOOK_URL).send({ text: 'hello', separateResponse: true });

			expect(response.statusCode).to.equal(200);
			expect(response.body).to.deep.equal({ responses: [{ _id: 'ok' }, { error: 'error-invalid-room' }], success: true });
		});

		it('fails when every delivery failed', async () => {
			mockProcessWebhookMessage.resolves([{ error: 'error-invalid-room' }, { error: 'error-not-allowed' }]);

			const response = await request(app).post(HOOK_URL).send({ text: 'hello', separateResponse: true });

			expect(response.statusCode).to.equal(400);
			expect(response.body).to.deep.equal({
				responses: [{ error: 'error-invalid-room' }, { error: 'error-not-allowed' }],
				success: false,
			});
		});
	});

	// Only the legacy userId routes are reachable: :integrationId/:userId/:token is registered first and swallows the two-segment variants.
	describe('sample and info endpoints', () => {
		it('returns sample messages', async () => {
			const response = await request(app).get('/hooks/sample/integration-id/legacy-user-id/the-token');

			expect(response.statusCode).to.equal(200);
			expect(response.body).to.have.lengthOf(3);
			sinon.assert.match(response.body[0], {
				channel_name: 'general',
				user_name: 'rocket.cat',
				text: 'Sample text 1',
				trigger_word: 'Sample',
			});
		});

		it('reports integration info', async () => {
			const response = await request(app).get('/hooks/info/integration-id/legacy-user-id/the-token');

			expect(response.statusCode).to.equal(200);
			expect(response.body).to.deep.equal({ success: true });
		});
	});

	describe('creating outgoing integrations', () => {
		beforeEach(() => {
			mockAddOutgoingIntegration.resolves({
				...INTEGRATION,
				_id: 'created-id',
				type: 'webhook-outgoing',
				_createdBy: ASSIGNED_USER,
				_createdAt: new Date(0),
				username: 'rocket.cat',
				event: 'sendMessage',
			});
		});

		it('creates a channel integration, prefixing the channel name with #', async () => {
			const response = await request(app)
				.post('/hooks/add/integration-id/legacy-user-id/the-token')
				.send({
					event: 'newMessageOnChannel',
					name: 'my hook',
					target_url: 'https://example.com/hook',
					data: { channel_name: 'general' },
				});

			expect(response.statusCode).to.equal(200);
			sinon.assert.match(response.body, { success: true, _id: 'created-id', type: 'webhook-outgoing' });
			sinon.assert.calledWithExactly(
				mockAddOutgoingIntegration,
				'assigned-user-id',
				sinon.match({ channel: '#general', name: 'my hook', urls: ['https://example.com/hook'], enabled: true }),
			);
		});

		it('keeps a channel name that already starts with #', async () => {
			await request(app)
				.post('/hooks/add/integration-id/legacy-user-id/the-token')
				.send({
					event: 'newMessageOnChannel',
					name: 'my hook',
					target_url: 'https://example.com/hook',
					data: { channel_name: '#general' },
				});

			sinon.assert.calledWithExactly(mockAddOutgoingIntegration, 'assigned-user-id', sinon.match({ channel: '#general' }));
		});

		it('creates a channel integration with no channel when none was given', async () => {
			await request(app)
				.post('/hooks/add/integration-id/legacy-user-id/the-token')
				.send({ event: 'newMessageOnChannel', name: 'my hook', target_url: 'https://example.com/hook' });

			sinon.assert.calledWithExactly(mockAddOutgoingIntegration, 'assigned-user-id', sinon.match.object);
			expect(mockAddOutgoingIntegration.firstCall.args[1]).to.have.property('channel', undefined);
		});

		it('creates a user integration, prefixing the username with @', async () => {
			await request(app)
				.post('/hooks/add/integration-id/legacy-user-id/the-token')
				.send({
					event: 'newMessageToUser',
					name: 'my hook',
					target_url: 'https://example.com/hook',
					data: { username: 'rocket.cat' },
				});

			sinon.assert.calledWithExactly(mockAddOutgoingIntegration, 'assigned-user-id', sinon.match({ channel: '@rocket.cat' }));
		});

		it('keeps a username that already starts with @', async () => {
			await request(app)
				.post('/hooks/add/integration-id/legacy-user-id/the-token')
				.send({
					event: 'newMessageToUser',
					name: 'my hook',
					target_url: 'https://example.com/hook',
					data: { username: '@rocket.cat' },
				});

			sinon.assert.calledWithExactly(mockAddOutgoingIntegration, 'assigned-user-id', sinon.match({ channel: '@rocket.cat' }));
		});

		it('refuses a user integration with no username', async () => {
			const response = await request(app)
				.post('/hooks/add/integration-id/legacy-user-id/the-token')
				.send({ event: 'newMessageToUser', name: 'my hook', target_url: 'https://example.com/hook' });

			expect(response.statusCode).to.equal(400);
			expect(response.body.error).to.equal('username-required');
			expect(mockAddOutgoingIntegration.called).to.be.false;
		});

		it('refuses an unsupported event', async () => {
			const response = await request(app)
				.post('/hooks/add/integration-id/legacy-user-id/the-token')
				.send({ event: 'somethingElse', name: 'my hook', target_url: 'https://example.com/hook' });

			expect(response.statusCode).to.equal(400);
			expect(response.body.errorType).to.equal('error-invalid-params');
			expect(mockAddOutgoingIntegration.called).to.be.false;
		});
	});

	describe('removing outgoing integrations', () => {
		it('removes the integration registered for the given url', async () => {
			mockIntegrations.findOneByUrl.resolves({ _id: 'outgoing-id' });

			const response = await request(app)
				.post('/hooks/remove/integration-id/legacy-user-id/the-token')
				.send({ target_url: 'https://example.com/hook' });

			expect(response.statusCode).to.equal(200);
			sinon.assert.calledWithExactly(mockIntegrations.findOneByUrl, 'https://example.com/hook');
			sinon.assert.calledWithExactly(mockDeleteOutgoingIntegration, 'outgoing-id', 'assigned-user-id');
		});

		it('reports integration-not-found and deletes nothing when no integration matches the url', async () => {
			mockIntegrations.findOneByUrl.resolves(null);

			const response = await request(app)
				.post('/hooks/remove/integration-id/legacy-user-id/the-token')
				.send({ target_url: 'https://example.com/missing' });

			expect(response.statusCode).to.equal(404);
			expect(response.body.error).to.equal('integration-not-found');
			expect(mockDeleteOutgoingIntegration.called).to.be.false;
		});
	});

	describe('rate limiting', () => {
		const enableRateLimiter = (overrides: Record<string, unknown> = {}): void => {
			mockSettingsStore.set('API_Enable_Rate_Limiter', true);
			Object.entries(overrides).forEach(([key, value]) => mockSettingsStore.set(key, value));
		};

		const post = (url: string, text: string) => request(app).post(url).send({ text });

		['add', 'remove'].forEach((action) => {
			it(`counts malformed ${action} requests against the limit`, async () => {
				enableRateLimiter();
				const url = `/hooks/${action}/integration-id/legacy-user-id/the-token`;

				const invalid = await request(app).post(url).send({}).expect(400);
				expect(invalid.body.errorType).to.equal('error-invalid-params');
				await request(app).post(url).send({}).expect(429);
			});
		});

		it('answers an error from the rate limit check as a failed request', async () => {
			enableRateLimiter();
			mockConsumeError = new Error('limiter unavailable');

			const response = await post(HOOK_URL, 'a');

			expect(response.statusCode).to.equal(400);
			expect(response.body).to.include({ success: false, error: 'limiter unavailable' });
			expect(mockProcessWebhookMessage.called).to.be.false;
		});

		it('rejects requests over the limit', async () => {
			enableRateLimiter();

			const first = await post(HOOK_URL, 'a');
			const second = await post(HOOK_URL, 'b');

			expect(first.statusCode).to.equal(200);
			expect(second.statusCode).to.equal(429);
			expect(second.body.error).to.match(/too many requests/i);
			expect(second.headers['cache-control']).to.equal('no-store');
			expect(second.headers.pragma).to.equal('no-cache');
		});

		it('does not limit requests while the rate limiter is disabled', async () => {
			const first = await post(HOOK_URL, 'a');
			const second = await post(HOOK_URL, 'b');
			const third = await post(HOOK_URL, 'c');

			expect(first.statusCode).to.equal(200);
			expect(second.statusCode).to.equal(200);
			expect(third.statusCode).to.equal(200);
		});

		it('does not limit requests in development unless the dev rate limiter is enabled', async () => {
			process.env.NODE_ENV = 'development';
			enableRateLimiter({ API_Enable_Rate_Limiter_Dev: false });

			const first = await post(HOOK_URL, 'a');
			const second = await post(HOOK_URL, 'b');

			expect(first.statusCode).to.equal(200);
			expect(second.statusCode).to.equal(200);
		});

		it('limits requests in development when the dev rate limiter is enabled', async () => {
			process.env.NODE_ENV = 'development';
			enableRateLimiter({ API_Enable_Rate_Limiter_Dev: true });

			const first = await post(HOOK_URL, 'a');
			const second = await post(HOOK_URL, 'b');

			expect(first.statusCode).to.equal(200);
			expect(second.statusCode).to.equal(429);
		});

		it('gives each webhook url its own budget', async () => {
			enableRateLimiter();

			const firstOnA = await post('/hooks/integration-a/the-token', 'a');
			const firstOnB = await post('/hooks/integration-b/the-token', 'b');
			const firstOnLegacy = await post(LEGACY_HOOK_URL, 'c');
			const secondOnA = await post('/hooks/integration-a/the-token', 'd');

			expect(firstOnA.statusCode).to.equal(200);
			expect(firstOnB.statusCode).to.equal(200);
			expect(firstOnLegacy.statusCode).to.equal(200);
			expect(secondOnA.statusCode).to.equal(429);
		});

		it('counts a webhook url against one budget whatever host it is called on', async () => {
			enableRateLimiter();

			const first = await request(app).post(HOOK_URL).set('Host', 'chat.example.com').send({ text: 'a' });
			const second = await request(app).post(HOOK_URL).set('Host', 'internal.example.com:3000').send({ text: 'b' });

			expect(first.statusCode).to.equal(200);
			expect(second.statusCode).to.equal(429);
		});

		it('counts a webhook url against one budget whatever query string it carries', async () => {
			enableRateLimiter();

			const first = await post(`${HOOK_URL}?attempt=1`, 'a');
			const second = await post(`${HOOK_URL}?attempt=2`, 'b');

			expect(first.statusCode).to.equal(200);
			expect(second.statusCode).to.equal(429);
		});
	});
});
