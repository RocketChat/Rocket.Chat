import { createHash, randomBytes } from 'node:crypto';
import { after, before, describe, it } from 'node:test';

import type { IUser } from '@rocket.chat/core-typings';
import bcrypt from 'bcrypt';
import { expect } from 'chai';
import speakeasy from 'speakeasy';

import { api, getCredentials, methodCall, methodCallAnon, request } from '../../data/api-data';
import { withDatabase } from '../../data/database.helper';
import type { MethodResult } from '../../data/ddp.helper';
import { closeDdpSessions, closesWithin, openAnonymousDdpSession, openDdpSession } from '../../data/ddp.helper';
import { getSettingValueById, updateSetting } from '../../data/permissions.helper';
import { retry } from '../../data/retry';
import { password } from '../../data/user';
import { createUser, deleteUser } from '../../data/users.helper';
import { IS_EE } from '../../e2e/config/constants';

type StageCode = 'error-login-blocked-for-user' | 'error-invalid-login-attempt';

type Outcome = 'pass' | { code?: number | StageCode; rows: number };

type CaseUser = { _id: string; username: string; email: string; password: string; token: string; expiredToken: string };

type LoginCase = {
	name: string;
	password?: string;
	active?: boolean;
	withoutPasswordHash?: boolean;
	params: (user: CaseUser) => [] | [options: Record<string, unknown>];
	asWritten: Outcome;
	preBlocked: Outcome;
	restStatus?: number;
	lockoutKey?: string;
};

const blocked = { code: 'error-login-blocked-for-user', rows: 0 } as const;
const invalid = { code: 'error-invalid-login-attempt', rows: 0 } as const;
const unauthorized = { code: 401, rows: 1 } as const;
const internalError = { code: 500, rows: 0 } as const;

const hashToken = (token: string) => createHash('sha256').update(token).digest('base64');

const sha256Hex = (value: string) => createHash('sha256').update(value).digest('hex');

const dayMs = 86_400_000;

const loginCases: LoginCase[] = [
	{
		name: 'password by username',
		params: ({ username, password }) => [{ user: { username }, password }],
		asWritten: 'pass',
		preBlocked: blocked,
	},
	{
		name: 'plaintext by email, mixed case',
		params: ({ email, password }) => [{ user: { email: email.replace(/^./, (first) => first.toUpperCase()) }, password }],
		asWritten: 'pass',
		preBlocked: blocked,
	},
	{
		name: 'by id',
		params: ({ _id, password }) => [{ user: { id: _id }, password }],
		asWritten: 'pass',
		preBlocked: blocked,
	},
	{
		name: 'non-BMP plaintext password',
		password: `${password}\u{1F600}\u{1D49C}`,
		params: ({ username, password }) => [{ user: { username }, password }],
		asWritten: 'pass',
		preBlocked: blocked,
	},
	{
		name: 'email with surrounding spaces',
		params: ({ email, password }) => [{ user: { email: ` ${email}\t` }, password }],
		asWritten: 'pass',
		preBlocked: blocked,
	},
	{
		name: 'wrong password',
		params: ({ username }) => [{ user: { username }, password: 'wrong' }],
		asWritten: unauthorized,
		preBlocked: blocked,
	},
	{
		name: 'uppercase digest of the right password',
		params: ({ username, password }) => [
			{ user: { username }, password: { digest: createHash('sha256').update(password).digest('hex').toUpperCase(), algorithm: 'sha-256' } },
		],
		asWritten: 'pass',
		preBlocked: blocked,
	},
	{
		name: 'unknown user',
		params: ({ password }) => [{ user: { username: `unknown-${randomBytes(8).toString('hex')}` }, password }],
		asWritten: unauthorized,
		preBlocked: unauthorized,
	},
	{
		name: 'two fields in user',
		params: ({ username, email, password }) => [{ user: { username, email }, password }],
		asWritten: invalid,
		preBlocked: invalid,
	},
	{
		name: 'username of only spaces',
		lockoutKey: '   ',
		params: ({ password }) => [{ user: { username: '   ' }, password }],
		asWritten: unauthorized,
		preBlocked: unauthorized,
	},
	{
		name: 'user.email is an EJSON date',
		params: ({ password }) => [{ user: { email: { $date: 0 } }, password }],
		asWritten: invalid,
		preBlocked: invalid,
	},
	{
		name: 'unknown key',
		params: ({ username, password }) => [{ user: { username }, password, unknown: true }],
		asWritten: internalError,
		preBlocked: blocked,
	},
	{
		name: 'code null',
		params: ({ username, password }) => [{ user: { username }, password, code: null }],
		asWritten: invalid,
		preBlocked: invalid,
	},
	{
		name: 'digest of wrong length',
		params: ({ username, password }) => [
			{ user: { username }, password: { digest: createHash('sha256').update(password).digest('hex').slice(1), algorithm: 'sha-256' } },
		],
		asWritten: internalError,
		preBlocked: blocked,
	},
	{
		name: '257-character password',
		params: ({ username }) => [{ user: { username }, password: 'a'.repeat(257) }],
		asWritten: internalError,
		preBlocked: blocked,
	},
	{
		name: 'valid resume',
		params: ({ token }) => [{ resume: token }],
		asWritten: 'pass',
		preBlocked: blocked,
	},
	{
		name: 'unknown resume',
		params: () => [{ resume: randomBytes(32).toString('hex') }],
		asWritten: unauthorized,
		preBlocked: unauthorized,
	},
	{
		name: 'expired resume',
		params: ({ expiredToken }) => [{ resume: expiredToken }],
		asWritten: unauthorized,
		preBlocked: blocked,
	},
	{
		name: 'resume not a string',
		params: () => [{ resume: 1 }],
		asWritten: invalid,
		preBlocked: invalid,
	},
	{
		name: 'no handler matches',
		params: ({ username }) => [{ user: { username } }],
		asWritten: invalid,
		preBlocked: invalid,
	},
	{
		// TEST_MODE skips the second factor, so a totp-required answer is only reachable from unit tests
		name: 'totp options without a code (unrecognized)',
		params: ({ username, password }) => [{ totp: { login: { user: { username }, password } } }],
		asWritten: invalid,
		preBlocked: invalid,
	},
	{
		name: 'user without a password hash',
		withoutPasswordHash: true,
		params: ({ username, password }) => [{ user: { username }, password }],
		asWritten: unauthorized,
		preBlocked: blocked,
	},
	{
		name: 'deactivated user',
		active: false,
		params: ({ username, password }) => [{ user: { username }, password }],
		asWritten: { rows: 1 },
		preBlocked: blocked,
	},
	{
		name: 'first argument not an object',
		params: () => [],
		asWritten: internalError,
		preBlocked: internalError,
		restStatus: 400,
	},
];

// The EE stack serves /websocket from ddp-streamer, which accepts only resume logins and runs other account methods without a connection.
const itOverMeteorDdp = IS_EE ? it.skip : it;

const createdUsers: Pick<IUser, '_id'>[] = [];

const findUserInDb = (userId: string) => withDatabase((db) => db.collection<IUser>('users').findOne({ _id: userId }));

const setOnUserInDb = (userId: string, fields: Record<string, unknown>) =>
	withDatabase((db) => db.collection<Pick<IUser, '_id'>>('users').updateOne({ _id: userId }, { $set: fields }));

const loginTokensOf = async (userId: string) =>
	(await findUserInDb(userId))?.services?.resume?.loginTokens?.map(({ hashedToken }) => hashedToken);

const countFailedLoginRows = () =>
	withDatabase((db) => db.collection('rocketchat_server_events').countDocuments({ t: 'failed-login-attempt' }));

const releaseLockout = (username: string) =>
	withDatabase((db) => db.collection('rocketchat_server_events').deleteMany({ 't': 'failed-login-attempt', 'u.username': username }));

const createCaseUser = async ({
	password: userPassword = password,
	active = true,
	withoutPasswordHash = false,
}: Pick<LoginCase, 'password' | 'active' | 'withoutPasswordHash'> = {}) => {
	const user = await createUser({ password: userPassword, active });
	createdUsers.push(user);
	if (withoutPasswordHash) {
		await withDatabase((db) =>
			db.collection<Pick<IUser, '_id'>>('users').updateOne({ _id: user._id }, { $unset: { 'services.password.bcrypt': 1 } }),
		);
	}
	const token = randomBytes(32).toString('hex');
	const expiredToken = randomBytes(32).toString('hex');
	await setOnUserInDb(user._id, {
		'services.resume.loginTokens': [
			{ hashedToken: hashToken(token), when: new Date() },
			{ hashedToken: hashToken(expiredToken), when: new Date(0) },
		],
	});
	return { _id: user._id, username: user.username, email: `${user.username}@rocket.chat`, password: userPassword, token, expiredToken };
};

const enableTotp = async (user: CaseUser) => {
	const { base32 } = speakeasy.generateSecret();
	await setOnUserInDb(user._id, { 'services.totp': { enabled: true, secret: base32, hashedBackup: [] } });
	return base32;
};

const updatedAtOf = async (userId: string) => (await findUserInDb(userId))?._updatedAt;

const waitForStatus = (userId: string, status: string) =>
	retry(
		`presence marks the user ${status}`,
		async () => {
			expect(await findUserInDb(userId)).to.have.property('status', status);
		},
		{ retries: 20, delayMs: 250 },
	);

const waitForSessionRecord = (userId: string, sessionId: string) =>
	retry(
		'the SAU monitor records the session after the login answers',
		async () => {
			expect(await withDatabase((db) => db.collection('rocketchat_sessions').countDocuments({ userId, sessionId }))).to.equal(1);
		},
		{ retries: 20, delayMs: 250 },
	);

const preBlock = (user: CaseUser) =>
	request
		.post(api('login'))
		.send({ user: { username: user.username }, password: 'wrong' })
		.expect(401);

const rowsOf = (outcome: Outcome) => (outcome === 'pass' ? 0 : outcome.rows);

const expectMethodOutcome = async (call: () => Promise<MethodResult>, outcome: Outcome, userId: string) => {
	const rowsBefore = await countFailedLoginRows();
	const response = await call();

	expect((await countFailedLoginRows()) - rowsBefore).to.equal(rowsOf(outcome));
	if (outcome === 'pass') {
		expect(response).to.not.have.property('error');
		expect(response.result).to.have.all.keys('id', 'token', 'tokenExpires', 'type');
		expect(response.result).to.have.property('id', userId);
		return response;
	}
	expect(response).to.not.have.property('result');
	expect(response).to.have.property('error');
	if (outcome.code !== undefined) {
		expect(response.error).to.have.property('error', outcome.code);
	}
	return response;
};

const expectDdpLogin = async (loginCase: LoginCase, user: CaseUser, outcome: Outcome) => {
	if (loginCase.lockoutKey) {
		await releaseLockout(loginCase.lockoutKey);
	}
	const session = await openAnonymousDdpSession();

	await expectMethodOutcome(() => session.call('login', ...loginCase.params(user)), outcome, user._id);
};

const restStatusOf = (loginCase: LoginCase, outcome: Outcome) => {
	if (loginCase.restStatus) {
		return loginCase.restStatus;
	}
	if (outcome === 'pass') {
		return 200;
	}
	return outcome.code === 500 ? 500 : 401;
};

const expectRestLogin = async (loginCase: LoginCase, user: CaseUser, outcome: Outcome) => {
	if (loginCase.lockoutKey) {
		await releaseLockout(loginCase.lockoutKey);
	}
	const rowsBefore = await countFailedLoginRows();

	const response = await request.post(api('login')).send(loginCase.params(user)[0] ?? []);

	expect(response.status).to.equal(restStatusOf(loginCase, outcome));
	if (outcome === 'pass') {
		expect(response.body.data).to.have.property('userId', user._id);
	}
	if (outcome !== 'pass' && typeof outcome.code === 'string') {
		expect(response.body).to.have.property('error', outcome.code);
	}
	expect((await countFailedLoginRows()) - rowsBefore).to.equal(rowsOf(outcome));
};

describe('[Login pipeline]', () => {
	before((_t, done) => getCredentials(done));

	before(() =>
		Promise.all([
			updateSetting('Block_Multiple_Failed_Logins_By_Ip', false),
			updateSetting('Block_Multiple_Failed_Logins_Attempts_Until_Block_by_User', 1),
		]),
	);

	after(async () => {
		closeDdpSessions();
		await Promise.all([
			updateSetting('Block_Multiple_Failed_Logins_By_Ip', true),
			updateSetting('Block_Multiple_Failed_Logins_Attempts_Until_Block_by_User', 10),
			...createdUsers.map((user) => deleteUser(user)),
		]);
	});

	describe('login over DDP', () => {
		for (const loginCase of loginCases) {
			itOverMeteorDdp(`${loginCase.name}`, async () => {
				await expectDdpLogin(loginCase, await createCaseUser(loginCase), loginCase.asWritten);
			});

			itOverMeteorDdp(`${loginCase.name}, against a pre-blocked user`, async () => {
				const user = await createCaseUser(loginCase);
				await preBlock(user);

				await expectDdpLogin(loginCase, user, loginCase.preBlocked);
			});
		}
	});

	describe('POST /api/v1/login', () => {
		for (const loginCase of loginCases) {
			it(`${loginCase.name}`, async () => {
				await expectRestLogin(loginCase, await createCaseUser(loginCase), loginCase.asWritten);
			});

			it(`${loginCase.name}, against a pre-blocked user`, async () => {
				const user = await createCaseUser(loginCase);
				await preBlock(user);

				await expectRestLogin(loginCase, user, loginCase.preBlocked);
			});
		}
	});

	describe('POST /api/v1/method.callAnon/login', () => {
		const callAnonCases: [name: string, status: number, code?: number | StageCode][] = [
			['password by username', 200],
			['wrong password', 400, 401],
			['unknown key', 400],
			['no handler matches', 400, 'error-invalid-login-attempt'],
			['first argument not an object', 400],
		];

		for (const [name, status, code] of callAnonCases) {
			it(name, async () => {
				const loginCase = loginCases.find((candidate) => candidate.name === name);
				const user = await createCaseUser(loginCase);

				const response = await request
					.post(methodCallAnon('login'))
					.send({ message: JSON.stringify({ msg: 'method', id: '1', method: 'login', params: loginCase?.params(user) }) });

				expect(response.status).to.equal(status);
				const message: MethodResult = JSON.parse(response.body.message);
				if (status === 200) {
					expect(message.result).to.have.property('id', user._id);
					return;
				}
				expect(message).to.have.property('error');
				if (code !== undefined) {
					expect(message.error).to.have.property('error', code);
				}
			});
		}
	});

	describe('handler order', () => {
		itOverMeteorDdp('lets the resume handler win over a wrong password in the same options', async () => {
			const user = await createCaseUser();
			const session = await openAnonymousDdpSession();

			await expectMethodOutcome(
				() => session.call('login', { resume: user.token, user: { username: user.username }, password: 'wrong' }),
				'pass',
				user._id,
			);
		});

		itOverMeteorDdp('fails on an unknown resume token even with the right password in the same options', async () => {
			const user = await createCaseUser();
			const session = await openAnonymousDdpSession();

			await expectMethodOutcome(
				() => session.call('login', { resume: randomBytes(32).toString('hex'), user: { username: user.username }, password }),
				unauthorized,
				user._id,
			);
		});
	});

	describe('password lookup', () => {
		it('logs in one of two accounts whose usernames differ only in case', async () => {
			const [first, second] = await Promise.all([createCaseUser(), createCaseUser()]);
			await setOnUserInDb(second._id, { username: first.username.toUpperCase() });

			const response = await request
				.post(api('login'))
				.send({ user: { username: first.username.replace(/^./, (initial) => initial.toUpperCase()) }, password });

			expect(response.status).to.equal(200);
			expect(response.body.data.userId).to.be.oneOf([first._id, second._id]);
		});
	});

	describe('side effects of a password login', () => {
		itOverMeteorDdp('stores one hashed token, sets lastLogin and records the session', async () => {
			const user = await createUser();
			createdUsers.push(user);
			expect(await findUserInDb(user._id)).to.not.have.property('lastLogin');
			const session = await openAnonymousDdpSession();

			const { result } = await session.call('login', { user: { username: user.username }, password });

			const stored = await findUserInDb(user._id);
			expect(stored?.services?.resume?.loginTokens).to.have.lengthOf(1);
			expect(stored?.services?.resume?.loginTokens?.[0]).to.have.all.keys('hashedToken', 'when');
			expect(stored?.services?.resume?.loginTokens?.[0]).to.have.property('hashedToken', hashToken((result as { token: string }).token));
			expect(stored?.lastLogin).to.be.an.instanceOf(Date);
			await waitForSessionRecord(user._id, session.id);
		});
	});

	describe('resetPassword', () => {
		const seedResetToken = async (user: CaseUser, field: 'reset' | 'enroll', when: Date) => {
			const token = randomBytes(16).toString('hex');
			await setOnUserInDb(user._id, {
				[`services.password.${field}`]: { token, email: user.email, when, reason: field },
				'services.email.verificationTokens': [{ token: randomBytes(16).toString('hex'), address: user.email, when: new Date() }],
			});
			return token;
		};

		itOverMeteorDdp('logs in with a valid reset token, verifies the email, unsets the tokens and clears the login tokens', async () => {
			const user = await createCaseUser();
			const resetToken = await seedResetToken(user, 'reset', new Date());
			const session = await openAnonymousDdpSession();

			const response = await expectMethodOutcome(() => session.call('resetPassword', resetToken, `${password}-new`), 'pass', user._id);

			const stored = await findUserInDb(user._id);
			expect(stored?.emails?.[0]).to.have.property('verified', true);
			expect(stored?.services?.password).to.not.have.property('reset');
			expect(stored?.services?.email).to.not.have.property('verificationTokens');
			expect(await loginTokensOf(user._id)).to.deep.equal([hashToken((response.result as { token: string }).token)]);
		});

		itOverMeteorDdp('logs in with a valid enroll token', async () => {
			const user = await createCaseUser();
			const enrollToken = await seedResetToken(user, 'enroll', new Date());
			const session = await openAnonymousDdpSession();

			await expectMethodOutcome(() => session.call('resetPassword', enrollToken, `${password}-new`), 'pass', user._id);
			expect((await findUserInDb(user._id))?.services?.password).to.not.have.property('enroll');
		});

		itOverMeteorDdp('fails with an expired reset token', async () => {
			const user = await createCaseUser();
			const resetToken = await seedResetToken(user, 'reset', new Date(0));
			const session = await openAnonymousDdpSession();

			await expectMethodOutcome(() => session.call('resetPassword', resetToken, `${password}-new`), { code: 403, rows: 1 }, user._id);
		});

		itOverMeteorDdp('fails with an unknown token', async () => {
			const session = await openAnonymousDdpSession();

			await expectMethodOutcome(
				() => session.call('resetPassword', randomBytes(16).toString('hex'), `${password}-new`),
				{ code: 403, rows: 1 },
				'',
			);
		});

		itOverMeteorDdp('fails as an invalid login attempt with malformed arguments', async () => {
			const session = await openAnonymousDdpSession();

			await expectMethodOutcome(() => session.call('resetPassword', 1, `${password}-new`), invalid, '');
		});

		it('logs in over method.callAnon with a valid reset token', async () => {
			const user = await createCaseUser();
			const resetToken = await seedResetToken(user, 'reset', new Date());

			const response = await request.post(methodCallAnon('resetPassword')).send({
				message: JSON.stringify({ msg: 'method', id: '1', method: 'resetPassword', params: [resetToken, `${password}-new`] }),
			});

			expect(response.status).to.equal(200);
			expect(JSON.parse(response.body.message).result).to.have.property('id', user._id);
		});

		it('fails over method.callAnon with an unknown token', async () => {
			const response = await request.post(methodCallAnon('resetPassword')).send({
				message: JSON.stringify({ msg: 'method', id: '1', method: 'resetPassword', params: [randomBytes(16).toString('hex'), password] }),
			});

			expect(response.status).to.equal(400);
			expect(JSON.parse(response.body.message).error).to.have.property('error', 403);
		});

		it('sets the password and logs in over users.resetPassword with a valid reset token', async () => {
			const user = await createCaseUser();
			const resetToken = await seedResetToken(user, 'reset', new Date());
			const newPassword = `${password}-new`;

			const response = await request.post(api('users.resetPassword')).send({ token: resetToken, password: newPassword });

			expect(response.status).to.equal(200);
			expect(response.body).to.have.property('userId', user._id);
			expect(await loginTokensOf(user._id)).to.deep.equal([hashToken(response.body.authToken)]);
			await request.post(api('login')).send({ user: user.username, password: newPassword }).expect(200);
			await request.post(api('users.resetPassword')).send({ token: resetToken, password }).expect(403);
		});

		it('logs in over users.resetPassword with a valid enroll token', async () => {
			const user = await createCaseUser();
			const enrollToken = await seedResetToken(user, 'enroll', new Date());

			const response = await request.post(api('users.resetPassword')).send({ token: enrollToken, password: `${password}-new` });

			expect(response.status).to.equal(200);
			expect(response.body).to.have.property('userId', user._id);
		});

		it('refuses an unknown token over users.resetPassword and records a failed login', async () => {
			const rowsBefore = await countFailedLoginRows();

			const response = await request.post(api('users.resetPassword')).send({ token: randomBytes(16).toString('hex'), password });

			expect(response.status).to.equal(403);
			expect(response.body).to.have.property('error', 'Token expired');
			expect((await countFailedLoginRows()) - rowsBefore).to.equal(1);
		});

		it('refuses an expired token over users.resetPassword and keeps the password', async () => {
			const user = await createCaseUser();
			const resetToken = await seedResetToken(user, 'reset', new Date(0));

			await request
				.post(api('users.resetPassword'))
				.send({ token: resetToken, password: `${password}-new` })
				.expect(403);
			await releaseLockout(user.username);
			await request.post(api('login')).send({ user: user.username, password: user.password }).expect(200);
		});

		it('refuses to log a deactivated user in over users.resetPassword', async () => {
			const user = await createCaseUser({ active: false });
			const resetToken = await seedResetToken(user, 'reset', new Date());

			const response = await request.post(api('users.resetPassword')).send({ token: resetToken, password: `${password}-new` });

			expect(response.status).to.equal(400);
			expect(response.body).to.have.property('errorType', 'error-user-is-not-activated');
			expect(await loginTokensOf(user._id)).to.be.empty;
		});

		it('closes the sessions opened before users.resetPassword and keeps the one opened after it', async () => {
			const user = await createCaseUser();
			const resetToken = await seedResetToken(user, 'reset', new Date());
			const oldSession = await openDdpSession(user.token);

			const response = await request.post(api('users.resetPassword')).send({ token: resetToken, password: `${password}-new` });
			const newSession = await openDdpSession(response.body.authToken);

			expect(await closesWithin(oldSession, 5000)).to.equal(true);
			expect(await closesWithin(newSession, 500)).to.equal(false);
		});

		it('closes the open sessions when users.resetPassword sets the password but refuses the login', async () => {
			const user = await createCaseUser();
			const resetToken = await seedResetToken(user, 'reset', new Date());
			const session = await openDdpSession(user.token);
			await setOnUserInDb(user._id, { active: false });

			await request
				.post(api('users.resetPassword'))
				.send({ token: resetToken, password: `${password}-new` })
				.expect(400);

			expect(await closesWithin(session, 5000)).to.equal(true);
		});

		it('rejects a password that does not meet the policy over users.resetPassword and keeps the token', async () => {
			const user = await createCaseUser();
			const resetToken = await seedResetToken(user, 'reset', new Date());
			const policyEnabled = await getSettingValueById('Accounts_Password_Policy_Enabled');
			await updateSetting('Accounts_Password_Policy_Enabled', true);

			try {
				await request.post(api('users.resetPassword')).send({ token: resetToken, password: 'short' }).expect(400);
			} finally {
				await updateSetting('Accounts_Password_Policy_Enabled', policyEnabled);
			}
			expect((await findUserInDb(user._id))?.services?.password).to.have.nested.property('reset.token', resetToken);
		});

		it('rejects a users.resetPassword call without a password', async () => {
			const response = await request.post(api('users.resetPassword')).send({ token: randomBytes(16).toString('hex') });

			expect(response.status).to.equal(400);
			expect(response.body).to.have.property('errorType', 'error-invalid-params');
		});
	});

	describe('verifyEmail', () => {
		const seedVerificationToken = async (user: CaseUser, address: string, when: Date) => {
			const token = randomBytes(16).toString('hex');
			await setOnUserInDb(user._id, { 'services.email.verificationTokens': [{ token, address, when }] });
			return token;
		};

		itOverMeteorDdp('logs in with a valid token and verifies the address', async () => {
			const user = await createCaseUser();
			const token = await seedVerificationToken(user, user.email, new Date());
			const session = await openAnonymousDdpSession();

			await expectMethodOutcome(() => session.call('verifyEmail', token), 'pass', user._id);
			expect((await findUserInDb(user._id))?.emails?.[0]).to.have.property('verified', true);
		});

		itOverMeteorDdp('fails with an expired token', async () => {
			const user = await createCaseUser();
			const token = await seedVerificationToken(user, user.email, new Date(0));
			const session = await openAnonymousDdpSession();

			await expectMethodOutcome(() => session.call('verifyEmail', token), { code: 403, rows: 1 }, user._id);
		});

		itOverMeteorDdp('fails with an unknown token', async () => {
			const session = await openAnonymousDdpSession();

			await expectMethodOutcome(() => session.call('verifyEmail', randomBytes(16).toString('hex')), { code: 403, rows: 1 }, '');
		});

		itOverMeteorDdp('fails when the address is no longer on the user', async () => {
			const user = await createCaseUser();
			const token = await seedVerificationToken(user, `gone-${user.email}`, new Date());
			const session = await openAnonymousDdpSession();

			await expectMethodOutcome(() => session.call('verifyEmail', token), { code: 403, rows: 1 }, user._id);
		});

		itOverMeteorDdp('fails as an invalid login attempt with a malformed token', async () => {
			const session = await openAnonymousDdpSession();

			await expectMethodOutcome(() => session.call('verifyEmail', 1), invalid, '');
		});

		it('logs in over method.callAnon with a valid token', async () => {
			const user = await createCaseUser();
			const token = await seedVerificationToken(user, user.email, new Date());

			const response = await request
				.post(methodCallAnon('verifyEmail'))
				.send({ message: JSON.stringify({ msg: 'method', id: '1', method: 'verifyEmail', params: [token] }) });

			expect(response.status).to.equal(200);
			expect(JSON.parse(response.body.message).result).to.have.property('id', user._id);
		});
	});

	describe('createUser', () => {
		for (const [name, options, outcome] of [
			['an empty object', {}, { code: 403, rows: 1 }],
			['a string', 'x', invalid],
		] as const) {
			itOverMeteorDdp(`fails as a failed login attempt with ${name}`, async () => {
				const session = await openAnonymousDdpSession();

				await expectMethodOutcome(() => session.call('createUser', options), outcome, '');
			});
		}

		it('fails over method.callAnon with an empty object', async () => {
			const response = await request
				.post(methodCallAnon('createUser'))
				.send({ message: JSON.stringify({ msg: 'method', id: '1', method: 'createUser', params: [{}] }) });

			expect(response.status).to.equal(400);
			expect(JSON.parse(response.body.message).error).to.have.property('error', 403);
		});
	});

	describe('changePassword', () => {
		itOverMeteorDdp('pulls every other login token when the old password is right', async () => {
			const user = await createCaseUser();
			const session = await openDdpSession(user.token);

			expect(await session.call('changePassword', password, `${password}-new`)).to.not.have.property('error');
			expect(await loginTokensOf(user._id)).to.deep.equal([hashToken(user.token)]);
		});

		itOverMeteorDdp('fails and keeps every login token when the old password is wrong', async () => {
			const user = await createCaseUser();
			const session = await openDdpSession(user.token);

			const response = await session.call('changePassword', 'wrong', `${password}-new`);

			expect(response.error).to.have.property('error', 403);
			expect(await loginTokensOf(user._id)).to.have.lengthOf(2);
		});

		itOverMeteorDdp('pulls personal access tokens with the other login tokens', async () => {
			const user = await createCaseUser();
			await setOnUserInDb(user._id, {
				'services.resume.loginTokens': [
					{ hashedToken: hashToken(user.token), when: new Date() },
					{ hashedToken: hashToken(randomBytes(32).toString('hex')), when: new Date(), type: 'personalAccessToken', name: 'pat' },
				],
			});
			const session = await openDdpSession(user.token);

			expect(await session.call('changePassword', password, `${password}-new`)).to.not.have.property('error');
			expect(await loginTokensOf(user._id)).to.deep.equal([hashToken(user.token)]);
		});

		it('pulls every other login token over method.call', async () => {
			const user = await createCaseUser();

			const response = await request
				.post(methodCall('changePassword'))
				.set({ 'X-Auth-Token': user.token, 'X-User-Id': user._id })
				.send({ message: JSON.stringify({ msg: 'method', id: '1', method: 'changePassword', params: [password, `${password}-new`] }) });

			expect(response.status).to.equal(200);
			expect(await loginTokensOf(user._id)).to.deep.equal([hashToken(user.token)]);
		});
	});

	describe('forgotPassword', () => {
		itOverMeteorDdp('answers nothing for an unknown email', async () => {
			const session = await openAnonymousDdpSession();

			const response = await session.call('forgotPassword', { email: `unknown-${randomBytes(8).toString('hex')}@rocket.chat` });

			expect(response).to.not.have.property('error');
			expect(response).to.not.have.property('result');
		});

		itOverMeteorDdp('stores a reset token for a known email that resetPassword then accepts', async () => {
			const user = await createCaseUser();
			const session = await openAnonymousDdpSession();

			expect(await session.call('forgotPassword', { email: user.email })).to.not.have.property('error');

			const reset = (await findUserInDb(user._id))?.services?.password?.reset;
			expect(reset).to.include({ email: user.email, reason: 'reset' });
			await expectMethodOutcome(() => session.call('resetPassword', reset?.token, 'a-new-password'), 'pass', user._id);
		});

		itOverMeteorDdp('stores a reset token for a known email in another case', async () => {
			const user = await createCaseUser();
			const session = await openAnonymousDdpSession();

			expect(await session.call('forgotPassword', { email: user.email.toUpperCase() })).to.not.have.property('error');

			expect((await findUserInDb(user._id))?.services?.password?.reset).to.include({ email: user.email, reason: 'reset' });
		});

		itOverMeteorDdp('stores a reset token for the matching email when the given one is padded', async () => {
			const user = await createCaseUser();
			const session = await openAnonymousDdpSession();

			expect(await session.call('forgotPassword', { email: `  ${user.email} ` })).to.not.have.property('error');

			expect((await findUserInDb(user._id))?.services?.password?.reset).to.include({ email: user.email, reason: 'reset' });
		});

		it('answers nothing for an unknown email over method.callAnon', async () => {
			const response = await request.post(methodCallAnon('forgotPassword')).send({
				message: JSON.stringify({
					msg: 'method',
					id: '1',
					method: 'forgotPassword',
					params: [{ email: `unknown-${randomBytes(8).toString('hex')}@rocket.chat` }],
				}),
			});

			expect(response.status).to.equal(200);
			expect(JSON.parse(response.body.message)).to.not.have.property('result');
		});
	});

	describe('token methods over DDP', () => {
		itOverMeteorDdp('getNewToken stores and returns a new token for the user', async () => {
			const user = await createCaseUser();
			const session = await openDdpSession(user.token);

			const { result } = await session.call('getNewToken');

			expect(result).to.have.property('id', user._id);
			expect(await loginTokensOf(user._id)).to.include(hashToken((result as { token: string }).token));
		});

		itOverMeteorDdp('getNewToken inserts its token without touching _updatedAt', async () => {
			const user = await createCaseUser();
			const session = await openDdpSession(user.token);
			await waitForSessionRecord(user._id, session.id);
			await waitForStatus(user._id, 'online');
			const updatedAt = await updatedAtOf(user._id);
			expect(updatedAt).to.be.an.instanceOf(Date);

			const { result } = await session.call('getNewToken');

			expect(await loginTokensOf(user._id)).to.include(hashToken((result as { token: string }).token));
			expect(await updatedAtOf(user._id)).to.deep.equal(updatedAt);
		});

		itOverMeteorDdp('removeOtherTokens keeps only the current token', async () => {
			const user = await createCaseUser();
			const session = await openDdpSession(user.token);

			expect(await session.call('removeOtherTokens')).to.not.have.property('error');
			expect(await loginTokensOf(user._id)).to.deep.equal([hashToken(user.token)]);
		});

		itOverMeteorDdp('logoutAllClients clears every token', async () => {
			const user = await createCaseUser();
			const session = await openDdpSession(user.token);
			await waitForSessionRecord(user._id, session.id);

			expect(await session.call('logoutAllClients')).to.not.have.property('error');
			expect(await loginTokensOf(user._id)).to.deep.equal([]);
		});
	});

	describe('logout', () => {
		itOverMeteorDdp('pulls the token and closes the socket over DDP', async () => {
			const user = await createCaseUser();
			const session = await openDdpSession(user.token);
			await waitForSessionRecord(user._id, session.id);

			const response = await session.call('logout');

			expect(response).to.not.have.property('error');
			expect(response).to.not.have.property('result');
			expect(await loginTokensOf(user._id)).to.not.include(hashToken(user.token));
			expect(await closesWithin(session, 5000)).to.equal(true);
		});

		itOverMeteorDdp('pulls the token without touching _updatedAt while another session keeps the user online', async () => {
			const user = await createCaseUser();
			const otherToken = randomBytes(32).toString('hex');
			await setOnUserInDb(user._id, {
				'services.resume.loginTokens': [
					{ hashedToken: hashToken(user.token), when: new Date() },
					{ hashedToken: hashToken(otherToken), when: new Date() },
				],
			});
			const [session, other] = await Promise.all([openDdpSession(user.token), openDdpSession(otherToken)]);
			await Promise.all([waitForSessionRecord(user._id, session.id), waitForSessionRecord(user._id, other.id)]);
			await waitForStatus(user._id, 'online');
			const updatedAt = await updatedAtOf(user._id);
			expect(updatedAt).to.be.an.instanceOf(Date);

			await session.call('logout');

			expect(await loginTokensOf(user._id)).to.deep.equal([hashToken(otherToken)]);
			expect(await updatedAtOf(user._id)).to.deep.equal(updatedAt);
		});

		itOverMeteorDdp('closes a DDP session whose token a REST logout pulls', async () => {
			const user = await createCaseUser();
			const session = await openDdpSession(user.token);

			await request.post(api('logout')).set({ 'X-Auth-Token': user.token, 'X-User-Id': user._id }).expect(200);

			expect(await closesWithin(session, 5000)).to.equal(true);
		});
	});

	describe('second factor on login', () => {
		itOverMeteorDdp('lets a TOTP user log in with a password and no code in TEST_MODE', async () => {
			const user = await createCaseUser();
			await enableTotp(user);
			const session = await openAnonymousDdpSession();

			await expectMethodOutcome(() => session.call('login', { user: { username: user.username }, password }), 'pass', user._id);
		});

		itOverMeteorDdp('lets a TOTP user log in through the totp handler with a valid code', async () => {
			const user = await createCaseUser();
			const secret = await enableTotp(user);
			const session = await openAnonymousDdpSession();

			await expectMethodOutcome(
				() =>
					session.call('login', {
						totp: { login: { user: { username: user.username }, password }, code: speakeasy.totp({ secret, encoding: 'base32' }) },
					}),
				'pass',
				user._id,
			);
		});

		itOverMeteorDdp('lets a TOTP user log in through the totp handler with a wrong code in TEST_MODE', async () => {
			const user = await createCaseUser();
			await enableTotp(user);
			const session = await openAnonymousDdpSession();

			await expectMethodOutcome(
				() => session.call('login', { totp: { login: { user: { username: user.username }, password }, code: '000000' } }),
				'pass',
				user._id,
			);
		});

		itOverMeteorDdp('fails through the totp handler with the wrong password', async () => {
			const user = await createCaseUser();
			await enableTotp(user);
			const session = await openAnonymousDdpSession();

			await expectMethodOutcome(
				() => session.call('login', { totp: { login: { user: { username: user.username }, password: 'wrong' }, code: '000000' } }),
				unauthorized,
				user._id,
			);
		});

		itOverMeteorDdp('lets an email 2FA user log in with a password and no code in TEST_MODE', async () => {
			const user = await createCaseUser();
			await setOnUserInDb(user._id, { 'services.email2fa': { enabled: true, changedAt: new Date() }, 'emails.0.verified': true });
			const session = await openAnonymousDdpSession();

			await expectMethodOutcome(() => session.call('login', { user: { username: user.username }, password }), 'pass', user._id);
		});
	});

	describe('second factor on a REST call that requires it', () => {
		const newPassword = '1Tsn3wP@ssw0rd1234.!';
		let totpEnabled: unknown;

		before(async () => {
			totpEnabled = await getSettingValueById('Accounts_TwoFactorAuthentication_By_TOTP_Enabled');
			await updateSetting('Accounts_TwoFactorAuthentication_By_TOTP_Enabled', true);
		});

		after(() => updateSetting('Accounts_TwoFactorAuthentication_By_TOTP_Enabled', totpEnabled as boolean));

		const rememberedTokenOf = async (user: CaseUser) =>
			(await findUserInDb(user._id))?.services?.resume?.loginTokens?.find(({ hashedToken }) => hashedToken === hashToken(user.token));

		it('answers totp-required without a code', async () => {
			const user = await createCaseUser();

			const response = await request
				.post(api('users.updateOwnBasicInfo'))
				.set({ 'X-Auth-Token': user.token, 'X-User-Id': user._id })
				.send({ data: { newPassword } });

			expect(response.status).to.equal(400);
			expect(response.body).to.have.property('errorType', 'totp-required');
		});

		it('answers totp-invalid with the wrong password as the code', async () => {
			const user = await createCaseUser();

			const response = await request
				.post(api('users.updateOwnBasicInfo'))
				.set({ 'X-Auth-Token': user.token, 'X-User-Id': user._id })
				.send({ data: { newPassword, currentPassword: sha256Hex('wrong') } });

			expect(response.status).to.equal(400);
			expect(response.body).to.have.property('errorType', 'totp-invalid');
		});

		it('passes with the password as the code and remembers it on the request token', async () => {
			const user = await createCaseUser();

			const response = await request
				.post(api('users.updateOwnBasicInfo'))
				.set({ 'X-Auth-Token': user.token, 'X-User-Id': user._id })
				.send({ data: { newPassword, currentPassword: sha256Hex(password) } });

			expect(response.status).to.equal(200);
			expect(await rememberedTokenOf(user)).to.have.property('twoFactorAuthorizedUntil');
		});

		it('passes with a TOTP code in the headers and remembers it on the request token', async () => {
			const user = await createCaseUser();
			const secret = await enableTotp(user);

			const response = await request
				.post(api('users.updateOwnBasicInfo'))
				.set({
					'X-Auth-Token': user.token,
					'X-User-Id': user._id,
					'X-2fa-code': speakeasy.totp({ secret, encoding: 'base32' }),
					'X-2fa-method': 'totp',
				})
				.send({ data: { newPassword } });

			expect(response.status).to.equal(200);
			expect(await rememberedTokenOf(user)).to.have.property('twoFactorAuthorizedUntil');
		});

		it('passes with an email code in the headers and remembers it on the request token', async () => {
			const user = await createCaseUser();
			await setOnUserInDb(user._id, {
				'services.email2fa': { enabled: true, changedAt: new Date() },
				'emails.0.verified': true,
				'services.emailCode': { code: await bcrypt.hash('123456', 10), expire: new Date(Date.now() + 3_600_000), attempts: 0 },
			});

			const response = await request
				.post(api('users.updateOwnBasicInfo'))
				.set({ 'X-Auth-Token': user.token, 'X-User-Id': user._id, 'X-2fa-code': '123456', 'X-2fa-method': 'email' })
				.send({ data: { newPassword } });

			expect(response.status).to.equal(200);
			expect(await rememberedTokenOf(user)).to.have.property('twoFactorAuthorizedUntil');
		});
	});

	describe('resume token storage', () => {
		itOverMeteorDdp('upgrades a legacy unhashed token to its hashed copy', async () => {
			const user = await createCaseUser();
			const token = randomBytes(32).toString('hex');
			await setOnUserInDb(user._id, { 'services.resume.loginTokens': [{ token, when: new Date() }] });
			const session = await openAnonymousDdpSession();

			await expectMethodOutcome(() => session.call('login', { resume: token }), 'pass', user._id);

			const tokens = (await findUserInDb(user._id))?.services?.resume?.loginTokens;
			expect(tokens).to.have.lengthOf(1);
			expect(tokens?.[0]).to.have.all.keys('hashedToken', 'when');
			expect(tokens?.[0]).to.have.property('hashedToken', hashToken(token));
		});

		for (const [kind, toWhen] of [
			['a Date', (ms: number) => new Date(ms)],
			['a number', (ms: number) => ms],
		] as const) {
			itOverMeteorDdp(`fails with an expired token whose when is ${kind}`, async () => {
				const user = await createCaseUser();
				const token = randomBytes(32).toString('hex');
				await setOnUserInDb(user._id, { 'services.resume.loginTokens': [{ hashedToken: hashToken(token), when: toWhen(0) }] });
				const session = await openAnonymousDdpSession();

				await expectMethodOutcome(() => session.call('login', { resume: token }), unauthorized, user._id);
			});

			itOverMeteorDdp(`derives tokenExpires from a valid token whose when is ${kind}`, async () => {
				const user = await createCaseUser();
				const token = randomBytes(32).toString('hex');
				const when = Date.now() - dayMs;
				await setOnUserInDb(user._id, { 'services.resume.loginTokens': [{ hashedToken: hashToken(token), when: toWhen(when) }] });
				const session = await openAnonymousDdpSession();

				const { result } = await expectMethodOutcome(() => session.call('login', { resume: token }), 'pass', user._id);

				expect(result).to.have.deep.property('tokenExpires', {
					$date: when + Number(await getSettingValueById('Accounts_LoginExpiration')) * dayMs,
				});
			});
		}

		itOverMeteorDdp('getNewToken keeps the when of the current token', async () => {
			const user = await createCaseUser();
			const when = new Date(Date.now() - dayMs);
			await setOnUserInDb(user._id, { 'services.resume.loginTokens': [{ hashedToken: hashToken(user.token), when }] });
			const session = await openDdpSession(user.token);

			const { result } = await session.call('getNewToken');

			expect(result).to.have.deep.property('tokenExpires', {
				$date: when.getTime() + Number(await getSettingValueById('Accounts_LoginExpiration')) * dayMs,
			});
			const tokens = (await findUserInDb(user._id))?.services?.resume?.loginTokens;
			expect(tokens?.find(({ hashedToken }) => hashedToken === hashToken((result as { token: string }).token))).to.have.deep.property(
				'when',
				when,
			);
		});
	});

	describe('password hash cost', () => {
		const waitForRehash = (userId: string) =>
			retry(
				'the hash is rewritten after the login answers',
				async () => {
					const hash = (await findUserInDb(userId))?.services?.password?.bcrypt ?? '';
					expect(bcrypt.getRounds(hash)).to.equal(10);
					expect(await bcrypt.compare(sha256Hex(password), hash)).to.equal(true);
				},
				{ retries: 20, delayMs: 250 },
			);

		itOverMeteorDdp('logs in with a cost-12 hash and rewrites it at cost 10', async () => {
			const user = await createCaseUser();
			await setOnUserInDb(user._id, { 'services.password.bcrypt': await bcrypt.hash(sha256Hex(password), 12) });
			const session = await openAnonymousDdpSession();

			await expectMethodOutcome(() => session.call('login', { user: { username: user.username }, password }), 'pass', user._id);

			await waitForRehash(user._id);
		});

		it('rewrites the hash without moving _updatedAt past the lastLogin write of a REST login', async () => {
			const user = await createCaseUser();
			await setOnUserInDb(user._id, { 'services.password.bcrypt': await bcrypt.hash(sha256Hex(password), 12) });

			await request
				.post(api('login'))
				.send({ user: { username: user.username }, password })
				.expect(200);
			await waitForRehash(user._id);

			const stored = await findUserInDb(user._id);
			expect(stored?._updatedAt.getTime()).to.be.closeTo(stored?.lastLogin?.getTime() ?? 0, 1);
		});
	});

	describe('login-token and iframe handlers', () => {
		itOverMeteorDdp('logs in with a stored login token and unsets it', async () => {
			const user = await createCaseUser();
			const loginToken = randomBytes(16).toString('hex');
			await setOnUserInDb(user._id, { 'services.loginToken': { token: loginToken } });
			const session = await openAnonymousDdpSession();

			await expectMethodOutcome(() => session.call('login', { loginToken }), 'pass', user._id);
			expect((await findUserInDb(user._id))?.services).to.not.have.property('loginToken');
		});

		itOverMeteorDdp('fails with an unknown login token', async () => {
			const session = await openAnonymousDdpSession();

			await expectMethodOutcome(() => session.call('login', { loginToken: randomBytes(16).toString('hex') }), unauthorized, '');
		});

		itOverMeteorDdp('fails with a login token that is not a string', async () => {
			const session = await openAnonymousDdpSession();

			await expectMethodOutcome(() => session.call('login', { loginToken: 1 }), invalid, '');
		});

		itOverMeteorDdp('logs in with a stored iframe token', async () => {
			const user = await createCaseUser();
			const token = randomBytes(16).toString('hex');
			await setOnUserInDb(user._id, { 'services.iframe': { token } });
			const session = await openAnonymousDdpSession();

			await expectMethodOutcome(() => session.call('login', { iframe: true, token }), 'pass', user._id);
		});

		itOverMeteorDdp('fails with an unknown iframe token', async () => {
			const session = await openAnonymousDdpSession();

			await expectMethodOutcome(() => session.call('login', { iframe: true, token: randomBytes(16).toString('hex') }), unauthorized, '');
		});

		itOverMeteorDdp('fails with an iframe token that is not a string', async () => {
			const session = await openAnonymousDdpSession();

			await expectMethodOutcome(() => session.call('login', { iframe: true, token: 1 }), invalid, '');
		});
	});

	describe('login and logout hooks', () => {
		itOverMeteorDdp('records a successful login event', async () => {
			const user = await createCaseUser();
			const session = await openAnonymousDdpSession();

			await session.call('login', { user: { username: user.username }, password });

			await retry(
				'the login event is written after the login answers',
				async () => {
					expect(
						await withDatabase((db) => db.collection('rocketchat_server_events').countDocuments({ 't': 'login', 'u._id': user._id })),
					).to.equal(1);
				},
				{ retries: 20, delayMs: 250 },
			);
		});

		itOverMeteorDdp('trims the login tokens of a user at the limit', async () => {
			const user = await createCaseUser();
			await setOnUserInDb(user._id, {
				'services.resume.loginTokens': Array.from({ length: 50 }, (_, index) => ({
					hashedToken: hashToken(randomBytes(32).toString('hex')),
					when: new Date(Date.now() - (50 - index) * 60_000),
				})),
			});
			const session = await openAnonymousDdpSession();

			await expectMethodOutcome(() => session.call('login', { user: { username: user.username }, password }), 'pass', user._id);

			expect(await loginTokensOf(user._id)).to.have.lengthOf(50);
		});

		itOverMeteorDdp('sets the user online on login and offline on logout', async () => {
			const user = await createCaseUser();
			const session = await openDdpSession(user.token);
			await waitForSessionRecord(user._id, session.id);

			await waitForStatus(user._id, 'online');

			await session.call('logout');

			await waitForStatus(user._id, 'offline');
		});

		itOverMeteorDdp('records logoutAt on the session after logout', async () => {
			const user = await createCaseUser();
			const session = await openDdpSession(user.token);
			await waitForSessionRecord(user._id, session.id);

			await session.call('logout');

			await retry(
				'the SAU monitor closes the session',
				async () => {
					expect(
						await withDatabase((db) => db.collection('rocketchat_sessions').findOne({ userId: user._id, sessionId: session.id })),
					).to.have.property('logoutAt');
				},
				{ retries: 20, delayMs: 250 },
			);
		});

		itOverMeteorDdp('makes a system-modified livechat agent available on login and not available on logout', async () => {
			const agent = await createUser({ roles: ['user', 'livechat-agent'] });
			createdUsers.push(agent);
			const token = randomBytes(32).toString('hex');
			await setOnUserInDb(agent._id, {
				'statusLivechat': 'not-available',
				'livechatStatusSystemModified': true,
				'services.resume.loginTokens': [{ hashedToken: hashToken(token), when: new Date() }],
			});
			const session = await openDdpSession(token);
			await waitForSessionRecord(agent._id, session.id);

			await retry(
				'the business hour manager marks the agent available',
				async () => {
					expect(await findUserInDb(agent._id)).to.have.property('statusLivechat', 'available');
				},
				{ retries: 20, delayMs: 250 },
			);

			await session.call('logout');

			await retry(
				'the omnichannel logout hook marks the agent not available',
				async () => {
					expect(await findUserInDb(agent._id)).to.have.property('statusLivechat', 'not-available');
				},
				{ retries: 20, delayMs: 250 },
			);
		});
	});

	describe('transport limits', () => {
		itOverMeteorDdp('refuses the sixth login on one DDP connection within 10 seconds', async () => {
			const user = await createCaseUser();
			const session = await openAnonymousDdpSession();

			for (let attempt = 0; attempt < 5; attempt++) {
				expect(await session.call('login', { resume: user.token })).to.not.have.property('error');
			}

			expect(await session.call('login', { resume: user.token })).to.have.property('error');
		});

		it('logs in over an authenticated method.call', async () => {
			const user = await createCaseUser();

			const response = await request
				.post(methodCall('login'))
				.set({ 'X-Auth-Token': user.token, 'X-User-Id': user._id })
				.send({
					message: JSON.stringify({ msg: 'method', id: '1', method: 'login', params: [{ user: { username: user.username }, password }] }),
				});

			expect(response.status).to.equal(200);
			expect(JSON.parse(response.body.message).result).to.have.property('id', user._id);
		});
	});
});
