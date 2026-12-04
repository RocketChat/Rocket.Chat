import { hashLoginToken } from '@rocket.chat/account-utils';
import { createNodeServer, createRootApp, mountRouter } from '@rocket.chat/http-router';
import { mockModel } from '@rocket.chat/models/testing';
import request from 'supertest';

const mockSettingsStore = new Map<string, unknown>([
	['API_Enable_Rate_Limiter', false],
	['API_Enable_Rate_Limiter_Limit_Calls_Default', 10],
	['API_Enable_Rate_Limiter_Limit_Time_Default', 60000],
]);

const mockLogin = jest.fn();
jest.mock('meteor/meteor', () => ({ Meteor: { callAsync: mockLogin } }), { virtual: true });
jest.mock('../lib/http/httpServer', () => ({ httpApp: jest.requireActual('@rocket.chat/http-router').createRootApp() }));
jest.mock(
	'meteor/rate-limit',
	() => ({
		RateLimiter: jest.fn(() => ({
			addRule: jest.fn(),
			increment: jest.fn(),
			check: () => ({ allowed: false, timeToReset: 60000, numInvocationsLeft: 0 }),
		})),
	}),
	{ virtual: true },
);
jest.mock('meteor/accounts-base', () => ({ Accounts: { _accountData: {} as Record<string, unknown> } }), { virtual: true });
jest.mock('meteor/ddp', () => ({ DDP: { _CurrentInvocation: { withValue: (_invocation: unknown, run: () => unknown) => run() } } }), {
	virtual: true,
});
jest.mock('meteor/ddp-common', () => ({ DDPCommon: { MethodInvocation: jest.fn() } }), { virtual: true });
jest.mock('meteor/facts-base', () => ({ Facts: { incrementServerFact: () => undefined } }), { virtual: true });

jest.mock('../../rocketchat.info', () => ({ Info: { version: '0.0.0' } }));

jest.mock('../settings', () => ({
	settings: {
		get: (id: string) => mockSettingsStore.get(id),
		watch: jest.fn(),
		watchMultiple: jest.fn(),
		watchByRegex: jest.fn(),
		getByRegexp: jest.fn(() => []),
	},
}));

jest.mock('../lib/notifyListener', () => ({ notifyOnUserChangeAsync: jest.fn() }));
jest.mock('./lib/getUserInfo', () => ({ getUserInfo: (user: unknown) => user }));
const { ClientSafeError } = jest.requireActual<typeof import('@rocket.chat/core-services')>('@rocket.chat/core-services');
const { API } = jest.requireActual<typeof import('./api')>('./api');
jest.requireActual('./v1/twoFactorChallenges');
const { APIClass } = jest.requireActual<typeof import('./ApiClass')>('./ApiClass');

const api = new APIClass({ apiPath: 'auth-test', useDefaultAuth: true, prettyJson: false });
const root = createRootApp();
mountRouter(root, api.router);
mountRouter(root, API.v1.router);
const app = createNodeServer(root);
const user = { _id: 'user-id', username: 'alice' };
const logoutSession = jest.fn();

beforeAll(() => {
	mockModel('Users', { findOne: jest.fn().mockResolvedValue(user), updateOne: jest.fn() });
	mockModel('TwoFactorChallenges', { findOneByPendingChallengeId: jest.fn().mockResolvedValue(null) });
	mockModel('Sessions', { logoutBySessionIdAndUserId: logoutSession });
	jest.spyOn(api, 'authenticatedRoute').mockResolvedValue(user as Awaited<ReturnType<typeof api.authenticatedRoute>>);
});

it('passes provider-specific login fields through and returns the authenticated user', async () => {
	mockLogin.mockResolvedValueOnce({ id: user._id, token: 'session-token' });
	const response = await request(app).post('/auth-test/login').send({ resume: 'resume-token' }).expect(200);
	expect(mockLogin).toHaveBeenCalledWith('login', { resume: 'resume-token' });
	expect(response.body).toEqual({ success: true, status: 'success', data: { userId: user._id, authToken: 'session-token', me: user } });
});

it('keeps challenge details in the unauthorized login response', async () => {
	mockLogin.mockRejectedValueOnce(new ClientSafeError('totp-required', 'Code required', { method: 'email' }));
	const response = await request(app).post('/auth-test/login').send({ username: 'alice', password: 'password' }).expect(401);
	expect(response.body).toMatchObject({ success: false, error: 'totp-required', details: { method: 'email' } });
});

it.each(['post', 'get'] as const)('invalidates the session and keeps the empty %s logout response', async (method) => {
	logoutSession.mockClear();
	const token = `${method}-session-token`;
	const response = await request(app)[method]('/auth-test/logout').set('x-auth-token', token).expect(200);
	expect(response.text).toBe('');
	const operation = api.router.typedRoutes['/auth-test/logout'][method];
	expect(operation.responses[200]).not.toHaveProperty('content');
	expect(Boolean(operation.deprecated)).toBe(method === 'get');
	expect(logoutSession).toHaveBeenCalledTimes(1);
	expect(logoutSession).toHaveBeenCalledWith({ userId: user._id, loginToken: hashLoginToken(token) });
});

it('requires a verification code before looking up a two-factor challenge', async () => {
	const response = await request(app).post('/v1/twoFactorChallenges.verifyChallenge').send({ challengeId: 'challenge' }).expect(400);
	expect(response.body.errorType).toBe('error-invalid-params');
});

it.each(['sendEmailCode', 'verifyChallenge'])('returns the rate limit before validating malformed %s requests', async (route) => {
	mockSettingsStore.set('API_Enable_Rate_Limiter', true);
	try {
		const response = await request(app).post(`/v1/twoFactorChallenges.${route}`).send({}).expect(429);
		expect(response.headers['x-ratelimit-limit']).toBe('5');
	} finally {
		mockSettingsStore.set('API_Enable_Rate_Limiter', false);
	}
});

it.each(['sendEmailCode', 'verifyChallenge'])('does not accept an unknown %s challenge', async (route) => {
	const response = await request(app)
		.post(`/v1/twoFactorChallenges.${route}`)
		.send(route === 'sendEmailCode' ? { challengeId: 'missing' } : { challengeId: 'missing', code: '123456' })
		.expect(400);
	expect(response.body.errorType).toBe('error-challenge-not-found');
});
