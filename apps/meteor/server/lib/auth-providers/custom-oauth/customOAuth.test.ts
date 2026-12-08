import { afterEach, beforeEach, describe, it, mock } from 'node:test';

import type { IUser, OAuthConfiguration } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import { OAuth2 } from 'oauth';
import sinon from 'sinon';

import type { CustomOAuthStrategy } from './customOAuth';
import { requireFresh } from '../../../../tests/mocks/utils/requireFresh';

const sandbox = sinon.createSandbox();

type Config = OAuthConfiguration & { clientSecret: string };

const makeConfig = (overrides: Partial<Config> = {}): Config => ({
	custom: true,
	clientId: 'client-id',
	clientSecret: 'client-secret',
	secret: 'encrypted-secret',
	serverURL: 'https://identity.example.com',
	authorizePath: '/authorize',
	tokenPath: '/token',
	identityPath: '/profile',
	scope: 'openid email',
	tokenSentVia: 'payload',
	identityTokenSentVia: 'default',
	accessTokenParam: '',
	keyField: 'username',
	usernameField: '',
	emailField: '',
	nameField: '',
	avatarField: '',
	rolesClaim: '',
	groupsClaim: '',
	channelsMap: '',
	channelsAdmin: '',
	mergeUsers: false,
	mergeUsersDistinctServices: false,
	mapChannels: false,
	mergeRoles: false,
	rolesToSync: '',
	showButton: true,
	buttonLabelText: '',
	buttonLabelColor: '',
	buttonColor: '',
	loginStyle: '',
	...overrides,
});

const makeUser = (overrides: Partial<IUser> = {}): IUser => ({
	_id: 'local-user',
	_updatedAt: new Date('2026-01-01'),
	createdAt: new Date('2026-01-01'),
	roles: ['user'],
	type: 'user',
	active: true,
	username: 'alice',
	name: 'Alice',
	...overrides,
});

function setup() {
	const accounts = {
		addAutopublishFields: sinon.stub(),
	};
	const users = {
		findOneByUsernameIgnoringCase: sinon.stub<unknown[], Promise<Partial<IUser> | null>>(),
		findOneByUsernameAndServiceNameIgnoringCase: sinon.stub<unknown[], Promise<Partial<IUser> | null>>(),
		findOneByEmailAddress: sinon.stub<unknown[], Promise<Partial<IUser> | null>>(),
		findOneByEmailAddressAndServiceNameIgnoringCase: sinon.stub<unknown[], Promise<Partial<IUser> | null>>(),
		findOneById: sinon.stub<unknown[], Promise<Partial<IUser> | null>>(),
		getUpdater: sinon.stub(),
		updateFromUpdater: sinon.stub<unknown[], Promise<void>>().resolves(undefined),
	};
	const updater = { set: sinon.stub() };
	users.getUpdater.returns(updater);
	const session = {
		startTransaction: sinon.stub(),
		commitTransaction: sinon.stub<unknown[], Promise<void>>().resolves(undefined),
		abortTransaction: sinon.stub<unknown[], Promise<void>>().resolves(undefined),
		endSession: sinon.stub<unknown[], Promise<void>>().resolves(undefined),
	};
	const startSession = sinon.stub().returns(session);
	const settingValues = new Map<string, unknown>([['Site_Url', 'https://chat.example.com/']]);
	const settings = { get: sinon.stub().callsFake((key: string) => settingValues.get(key)) };
	const runCallback = sinon.stub<unknown[], Promise<void>>().resolves(undefined);
	const notify = sinon.stub();
	const saveIdentity = sinon.stub<[{ session: { onceSuccesfulCommit(cb: () => Promise<void>): void } }], Promise<boolean>>().resolves(true);
	const hasModule = sinon.stub().returns(false);

	mock.module(require.resolve('meteor/accounts-base'), { exports: { Accounts: accounts } });
	mock.module('@rocket.chat/logger', { exports: { Logger: sinon.stub().callsFake(() => ({ debug: sinon.stub() })) } });
	mockModel('Users', users);
	mock.module('../../../database/utils', { exports: { client: { startSession } } });
	mock.module('../../../settings/cached', { exports: { settings } });
	mock.module('../../../settings', { exports: { settings } });
	mock.module('../../callbacks', { exports: { callbacks: { run: runCallback } } });
	mock.module('../../notifyListener', { exports: { notifyOnUserChange: notify } });
	mock.module('@rocket.chat/license', { exports: { License: { hasModule } } });
	mock.module('../../users/saveUserIdentity', { exports: { saveUserIdentity: saveIdentity } });
	// Each test gets fresh service registrations and exactly one Accounts wrapper.
	const {
		CustomOAuthStrategy: Strategy,
		applyCustomOAuthUserFields,
		isCustomOAuthServiceAllowed,
		processCustomOAuthUser,
	} = requireFresh<typeof import('./customOAuth')>(require, './customOAuth', '../../users/validateUsername');

	return {
		createStrategy: (config: Partial<Config> = {}, name = 'test') => new Strategy(name, makeConfig(config), () => undefined),
		accounts,
		applyCustomOAuthUserFields,
		isCustomOAuthServiceAllowed,
		processCustomOAuthUser,
		users,
		updater,
		session,
		startSession,
		settingValues,
		runCallback,
		notify,
		saveIdentity,
		hasModule,
	};
}

describe('CustomOAuthStrategy', () => {
	let env: ReturnType<typeof setup>;

	beforeEach(() => {
		env = setup();
	});

	afterEach(() => {
		sandbox.restore();
		mock.restoreAll();
	});

	describe('configuration', () => {
		[undefined, '', 42].forEach((serverURL) => {
			it(`rejects an invalid server URL (${serverURL})`, () => {
				expect(() => env.createStrategy({ serverURL: serverURL as string })).to.throw('serverURL is required and must be String');
			});
		});

		it('configures Passport with provider URLs, credentials, scope and state', () => {
			const strategy = env.createStrategy();
			expect(strategy.options).to.deep.equal({
				authorizationURL: 'https://identity.example.com/authorize',
				tokenURL: 'https://identity.example.com/token',
				clientID: 'client-id',
				clientSecret: 'client-secret',
				callbackURL: 'https://chat.example.com/_oauth/test',
				state: true,
				pkce: true,
				scope: 'openid email',
			});
			expect(strategy.name).to.equal('test');
		});

		['https://chat.example.com', 'https://chat.example.com/'].forEach((siteUrl) => {
			it(`builds the callback from ${siteUrl}`, () => {
				env.settingValues.set('Site_Url', siteUrl);
				expect(env.createStrategy({}, 'provider').options.callbackURL).to.equal('https://chat.example.com/_oauth/provider');
			});
		});

		[true, false].forEach((pkce) => {
			it(`respects explicit PKCE ${pkce}`, () => {
				expect(env.createStrategy({ pkce }).options.pkce).to.equal(pkce);
			});
		});

		it('defaults stored paths, claims and token parameter names', () => {
			const strategy = env.createStrategy({ tokenPath: '', identityPath: '' });
			expect(strategy.tokenPath).to.equal('https://identity.example.com/oauth/token');
			expect(strategy.identityPath).to.equal('https://identity.example.com/me');
			expect(strategy.rolesClaim).to.equal('roles');
			expect(strategy.accessTokenParam).to.equal('access_token');
		});

		(
			[
				['/profile', 'https://identity.example.com/profile'],
				['https://profile.example.com/me', 'https://profile.example.com/me'],
			] as const
		).forEach(([identityPath, expected]) => {
			it(`resolves the identity path ${identityPath}`, () => {
				expect(env.createStrategy({ identityPath }).identityPath).to.equal(expected);
			});
		});

		it('appends a query-only identity path to serverURL unchanged', () => {
			const strategy = env.createStrategy({ serverURL: 'https://identity.example.com/api/me', identityPath: '?fields=id,email' });
			expect(strategy.identityPath).to.equal('https://identity.example.com/api/me?fields=id,email');
		});

		it('preserves an absolute tokenPath property', () => {
			const tokenPath = 'https://tokens.example.com/token';
			expect(env.createStrategy({ tokenPath }).tokenPath).to.equal(tokenPath);
		});

		(
			[
				['https://tokens.example.com/token', 'https://tokens.example.com/token'],
				['HTTPS://tokens.example.com/token', 'HTTPS://tokens.example.com/token'],
				['/token', 'https://identity.example.com/token'],
			] as const
		).forEach(([tokenPath, expected]) => {
			it(`resolves the token path ${tokenPath}`, () => {
				expect(env.createStrategy({ tokenPath }).options.tokenURL).to.equal(expected);
			});
		});

		it('passes absolute provider endpoints to Passport unchanged', () => {
			const strategy = env.createStrategy({
				authorizePath: 'https://authorize.example.com/authorize',
				tokenPath: 'https://tokens.example.com/token',
			});
			expect(strategy.options.authorizationURL).to.equal('https://authorize.example.com/authorize');
			expect(strategy.options.tokenURL).to.equal('https://tokens.example.com/token');
		});

		['', undefined].forEach((authorizePath) => {
			it(`passes the default authorization endpoint to Passport when authorizePath is ${JSON.stringify(authorizePath)}`, () => {
				expect(env.createStrategy({ authorizePath: authorizePath as string }).options.authorizationURL).to.equal(
					'https://identity.example.com/oauth/authorize',
				);
			});
		});

		['', undefined].forEach((tokenPath) => {
			it(`passes the default token endpoint to Passport when tokenPath is ${JSON.stringify(tokenPath)}`, () => {
				expect(env.createStrategy({ tokenPath: tokenPath as string }).options.tokenURL).to.equal(
					'https://identity.example.com/oauth/token',
				);
			});
		});

		(
			[
				['https://identity.example.com', '/token'],
				['https://identity.example.com/', '/token'],
				['https://identity.example.com/', 'token'],
				['https://identity.example.com', 'token'],
			] as const
		).forEach(([serverURL, path]) => {
			it(`joins serverURL ${serverURL} and path ${path} with a single slash`, () => {
				const strategy = env.createStrategy({ serverURL, authorizePath: path, tokenPath: path, identityPath: path });
				expect(strategy.options.authorizationURL).to.equal('https://identity.example.com/token');
				expect(strategy.options.tokenURL).to.equal('https://identity.example.com/token');
				expect(strategy.tokenPath).to.equal('https://identity.example.com/token');
				expect(strategy.identityPath).to.equal('https://identity.example.com/token');
			});
		});

		it('keeps the provider path prefix when serverURL has a trailing slash', () => {
			const strategy = env.createStrategy({ serverURL: 'https://identity.example.com/realms/main/', authorizePath: '/authorize' });
			expect(strategy.options.authorizationURL).to.equal('https://identity.example.com/realms/main/authorize');
		});

		([undefined, 'default'] as const).forEach((identityTokenSentVia) => {
			it(`falls back to token transport when identity transport is ${identityTokenSentVia}`, () => {
				const header = sandbox.spy(OAuth2.prototype, 'useAuthorizationHeaderforGET');
				const strategy = env.createStrategy({ tokenSentVia: 'header', identityTokenSentVia });
				expect(strategy.identityTokenSentVia).to.equal('header');
				sinon.assert.calledWithExactly(header, true);
			});
		});

		it('uses an explicitly configured header transport for identity requests', () => {
			const header = sandbox.spy(OAuth2.prototype, 'useAuthorizationHeaderforGET');
			env.createStrategy({ identityTokenSentVia: 'header' });
			sinon.assert.calledWithExactly(header, true);
		});

		it('keeps identity payload transport independent of token headers', () => {
			const header = sandbox.spy(OAuth2.prototype, 'useAuthorizationHeaderforGET');
			const strategy = env.createStrategy({ tokenSentVia: 'header', identityTokenSentVia: 'payload' });
			expect(strategy.identityTokenSentVia).to.equal('payload');
			expect(header.called).to.be.false;
		});

		it('applies a custom token parameter and role claim', () => {
			const tokenName = sandbox.spy(OAuth2.prototype, 'setAccessTokenName');
			const strategy = env.createStrategy({ accessTokenParam: 'bearer', rolesClaim: 'permissions' });
			expect(strategy.accessTokenParam).to.equal('bearer');
			expect(strategy.rolesClaim).to.equal('permissions');
			sinon.assert.calledWithExactly(tokenName, 'bearer');
		});

		it('leaves the standard token parameter unchanged', () => {
			const tokenName = sandbox.spy(OAuth2.prototype, 'setAccessTokenName');
			env.createStrategy({ accessTokenParam: 'access_token' });
			expect(tokenName.called).to.be.false;
			expect(env.accounts.addAutopublishFields.called).to.be.false;
		});

		it('registers configured autopublish fields', () => {
			const fields = { forLoggedInUser: ['services.test.id'], forOtherUsers: [] };
			env.createStrategy({ addAutopublishFields: fields });
			sinon.assert.calledWithExactly(env.accounts.addAutopublishFields, fields);
		});

		[null, 'invalid'].forEach((addAutopublishFields) => {
			it(`ignores invalid autopublish configuration ${addAutopublishFields}`, () => {
				env.createStrategy({ addAutopublishFields: addAutopublishFields as unknown as Config['addAutopublishFields'] });
				expect(env.accounts.addAutopublishFields.called).to.be.false;
			});
		});

		it('trims identity field mappings', () => {
			const strategy = env.createStrategy({
				usernameField: ' profile.login ',
				emailField: ' profile.mail ',
				nameField: ' profile.displayName ',
				avatarField: ' profile.avatar ',
			});
			expect([strategy.usernameField, strategy.emailField, strategy.nameField, strategy.avatarField]).to.deep.equal([
				'profile.login',
				'profile.mail',
				'profile.displayName',
				'profile.avatar',
			]);
		});
	});

	describe('identity extraction', () => {
		(['usernameField', 'emailField', 'nameField', 'avatarField'] as const).forEach((field) => {
			it(`preserves provider identity fields when ${field} is omitted`, () => {
				const strategy = env.createStrategy({ [field]: undefined });
				const identity = { id: 'external-id', username: 'alice', email: 'alice@example.com', name: 'Alice Smith' };
				expect(strategy.normalizeIdentity({ ...identity })).to.deep.equal({ ...identity, displayName: identity.name });
			});
		});

		it('preserves the provider avatar URL when no avatar mapping is configured', () => {
			const avatarUrl = 'https://identity.example.com/avatar.png';
			expect(env.createStrategy().normalizeIdentity({ id: 'external-id', avatarUrl }).avatarUrl).to.equal(avatarUrl);
		});

		it('maps nested fields and templates and renames invalid persisted properties', () => {
			const strategy = env.createStrategy({
				usernameField: 'profile.login',
				emailField: 'profile.mail',
				nameField: '{{profile.first}} {{profile.last}}',
				avatarField: 'profile.avatar',
			});
			const profile = { login: 'alice', mail: 'alice@example.com', first: 'Alice', last: 'Smith', avatar: 'https://example.com/avatar' };
			expect(strategy.normalizeIdentity({ 'id': 'external-id', profile, 'custom.claim': [{ 'nested.claim': true }] })).to.deep.equal({
				id: 'external-id',
				profile,
				username: 'alice',
				email: 'alice@example.com',
				name: 'Alice Smith',
				displayName: 'Alice Smith',
				avatarUrl: 'https://example.com/avatar',
				custom_claim: [{ nested_claim: true }],
			});
		});

		it('replaces the provider display name with the resolved name', () => {
			const strategy = env.createStrategy({ nameField: '{{profile.first}} {{profile.last}}' });
			const identity = { id: 'external-id', displayName: 'alice.smith', profile: { first: 'Alice', last: 'Smith' } };
			expect(strategy.normalizeIdentity(identity)).to.deep.include({ name: 'Alice Smith', displayName: 'Alice Smith' });
		});

		it('keeps the provider display name when no name resolves', () => {
			expect(env.createStrategy().normalizeIdentity({ id: 'external-id', displayName: 'Alice' })).to.deep.include({
				name: undefined,
				displayName: 'Alice',
			});
		});

		(
			[
				['usernameField', 'getUsername', 'username'],
				['emailField', 'getEmail', 'email'],
			] as const
		).forEach(([field, method, label]) => {
			it(`wraps missing ${field} with the extraction error and cause`, () => {
				const strategy = env.createStrategy({ [field]: 'profile.missing' });
				const expected = sinon.match({
					message: `CustomOAuth: Failed to extract ${label}`,
					cause: sinon.match({ error: 'field_not_found', reason: sinon.match('profile.missing') }),
				});
				expect(() => strategy[method]({ profile: {} }))
					.to.throw()
					.that.satisfies((error: unknown) => expected.test(error));
			});
		});

		(
			[
				['usernameField', 'getUsername', 'username'],
				['emailField', 'getEmail', 'email'],
				['nameField', 'getCustomName', 'custom name'],
				['avatarField', 'getAvatarUrl', 'avatar url'],
			] as const
		).forEach(([field, method, label]) => {
			it(`wraps invalid expressions in ${field}`, () => {
				const strategy = env.createStrategy({ [field]: '{{/+/::value}}' });
				const expected = sinon.match({ message: `CustomOAuth: Failed to extract ${label}`, cause: sinon.match.instanceOf(SyntaxError) });
				expect(() => strategy[method]({ value: 'alice' }))
					.to.throw()
					.that.satisfies((error: unknown) => expected.test(error));
			});
		});

		['name', 'username', 'nickname', 'CharacterName', 'userName', 'preferred_username', 'user'].forEach((field) => {
			it(`falls back to ${field}`, () => {
				const strategy = env.createStrategy({ nameField: 'missing' });
				expect(strategy.getCustomName({ [field]: field === 'user' ? { name: 'Alice' } : 'Alice' })).to.equal('Alice');
			});
		});

		it('prefers the standard name over other fallback names', () => {
			expect(env.createStrategy().normalizeIdentity({ name: 'Alice', username: 'alice' }).name).to.equal('Alice');
		});

		it('allows missing optional avatar and display name', () => {
			const strategy = env.createStrategy({ avatarField: 'missing', nameField: 'missing' });
			expect(strategy.getAvatarUrl({})).to.be.undefined;
			expect(strategy.getCustomName({})).to.be.undefined;
		});

		(
			[
				['_id', { _id: 'id' }, { id: 'id' }],
				['Reddit', { result: { ID: 'id' } }, { id: 'id' }],
				['WordPress', { ID: 'id' }, { id: 'id' }],
				['Auth0', { user_id: 'id' }, { id: 'id' }],
				['EVE', { CharacterID: 'id' }, { id: 'id' }],
				['Dataporten', { user: { userid: 'id', email: 'alice@example.com' } }, { id: 'id', email: 'alice@example.com' }],
				['Xenforo', { user: { user_id: 'id', user_email: 'alice@example.com' } }, { id: 'id', email: 'alice@example.com' }],
				['Phabricator', { phid: 'id' }, { id: 'id' }],
				['Keycloak', { sub: 'id' }, { id: 'id' }],
				['OpenShift', { metadata: { uid: 'id' }, fullName: 'Alice' }, { id: 'id', name: 'Alice' }],
				['userid', { userid: 'id' }, { id: 'id' }],
				[
					'Nextcloud',
					{ ocs: { data: { id: 'id', displayname: 'Alice', email: 'alice@example.com' } } },
					{ id: 'id', name: 'Alice', email: 'alice@example.com' },
				],
				['Meteor', { emails: [{ address: 'alice@example.com' }] }, { email: 'alice@example.com' }],
			] as const
		).forEach(([provider, identity, expected]) => {
			it(`applies the ${provider} normalizer`, () => {
				expect(env.createStrategy().normalizeIdentity(identity)).to.deep.include(expected);
			});
		});
	});

	describe('account linking', () => {
		const identity = { id: 'external-id', username: 'alice', name: 'Alice Smith', email: 'alice@example.com' };
		const lookupMethods = [
			'findOneByUsernameIgnoringCase',
			'findOneByUsernameAndServiceNameIgnoringCase',
			'findOneByEmailAddress',
			'findOneByEmailAddressAndServiceNameIgnoringCase',
		] as const;
		const login = (data: Record<string, unknown> = identity, service = 'github') => env.processCustomOAuthUser(service, data);

		it('does not link an existing user when keyField is omitted', async () => {
			env.createStrategy({ keyField: undefined }, 'github');
			await login();
			for (const method of lookupMethods) {
				expect(env.users[method].called).to.be.false;
			}
			expect(env.runCallback.called).to.be.false;
			expect(env.startSession.called).to.be.false;
		});

		(
			[
				['different service', 'gitlab', identity],
				['missing username', 'github', { id: 'external-id', email: 'alice@example.com' }],
			] as const
		).forEach(([label, service, data]) => {
			it(`does not look up or modify users for ${label}`, async () => {
				env.createStrategy({}, 'github');
				await login(data, service);
				for (const method of lookupMethods) {
					expect(env.users[method].called).to.be.false;
				}
				expect(env.runCallback.called).to.be.false;
				expect(env.startSession.called).to.be.false;
			});
		});

		(
			[
				['username', false, 'findOneByUsernameAndServiceNameIgnoringCase', ['alice', 'external-id', 'github']],
				['username', true, 'findOneByUsernameIgnoringCase', ['alice']],
				['email', false, 'findOneByEmailAddressAndServiceNameIgnoringCase', ['alice@example.com', 'external-id', 'github']],
				['email', true, 'findOneByEmailAddress', ['alice@example.com']],
			] as const
		).forEach(([keyField, mergeUsersDistinctServices, method, args]) => {
			it(`looks up ${keyField} with cross-service merging ${mergeUsersDistinctServices}`, async () => {
				env.createStrategy({ keyField, mergeUsersDistinctServices }, 'github');
				await login();
				expect(env.users[method].callCount).to.equal(1);
				sinon.assert.calledWithExactly(env.users[method], ...args);
				for (const other of lookupMethods.filter((name) => name !== method)) {
					expect(env.users[other].called).to.be.false;
				}
				expect(env.runCallback.called).to.be.false;
				expect(env.startSession.called).to.be.false;
			});
		});

		it('looks up an email key without a username', async () => {
			env.createStrategy({ keyField: 'email', mergeUsersDistinctServices: true }, 'github');
			await login({ id: 'external-id', email: 'alice@example.com' });
			sinon.assert.calledWithExactly(env.users.findOneByEmailAddress, 'alice@example.com');
		});

		it('merges into the user found by an email key without a username', async () => {
			env.createStrategy({ keyField: 'email', mergeUsers: true, mergeUsersDistinctServices: true }, 'github');
			env.users.findOneByEmailAddress.resolves(makeUser({ username: undefined, name: undefined }));
			await login({ id: 'external-id', email: 'alice@example.com' });
			sinon.assert.calledWithExactly(env.updater.set, 'services.github.id', 'external-id');
			expect(env.users.updateFromUpdater.called).to.be.true;
			expect(env.session.commitTransaction.called).to.be.true;
		});

		it('does not look up an email key when the identity has no email', async () => {
			env.createStrategy({ keyField: 'email', mergeUsersDistinctServices: true }, 'github');
			await login({ id: 'external-id', username: 'alice' });
			for (const method of lookupMethods) {
				expect(env.users[method].called).to.be.false;
			}
		});

		it('runs the OAuth user callback for an existing, unchanged user without updating it', async () => {
			env.createStrategy({}, 'github');
			const user = makeUser({
				name: identity.name,
				services: { github: { id: identity.id } },
				emails: [{ address: identity.email, verified: true }],
			});
			env.users.findOneByUsernameAndServiceNameIgnoringCase.resolves(user);
			await login();
			sinon.assert.calledWithExactly(env.runCallback, 'afterProcessOAuthUser', { serviceName: 'github', serviceData: identity, user });
			expect(env.saveIdentity.called).to.be.false;
			expect(env.startSession.called).to.be.false;
		});

		(['email', 'username'] as const).forEach((keyField) => {
			it(`does not update an unchanged linked user using ${keyField}`, async () => {
				env.createStrategy({ keyField, mergeUsers: true }, 'github');
				const user = makeUser({ name: identity.name, services: { github: { id: identity.id } } });
				const method =
					keyField === 'email' ? 'findOneByEmailAddressAndServiceNameIgnoringCase' : 'findOneByUsernameAndServiceNameIgnoringCase';
				env.users[method].resolves(user);
				const data = keyField === 'email' ? identity : { ...identity, email: undefined };
				await login(data);
				expect(env.users[method].called).to.be.true;
				sinon.assert.calledWithExactly(env.runCallback, 'afterProcessOAuthUser', { serviceName: 'github', serviceData: data, user });
				expect(env.startSession.called).to.be.false;
				expect(env.users.updateFromUpdater.called).to.be.false;
			});
		});

		it('rejects a collision when merging is disabled', async () => {
			env.createStrategy({}, 'github');
			env.users.findOneByUsernameAndServiceNameIgnoringCase.resolves(makeUser());
			await expect(login()).to.be.rejected.and.eventually.deep.include({
				error: 'CustomOAuth',
				reason: 'User with username alice already exists',
			});
			sinon.assert.calledWithExactly(env.runCallback, 'afterProcessOAuthUser', sinon.match.object);
			expect(env.startSession.called).to.be.false;
			expect(env.notify.called).to.be.false;
		});

		describe('transactions', () => {
			beforeEach(() => {
				env.createStrategy({ mergeUsers: true }, 'github');
				env.users.findOneByUsernameAndServiceNameIgnoringCase.resolves(makeUser());
			});

			it('persists the linked ID and verified email, then notifies with the committed user diff', async () => {
				const diff = {
					name: identity.name,
					emails: [{ address: identity.email, verified: true }],
					services: { github: { id: identity.id } },
				};
				env.users.findOneById.resolves({ _id: 'local-user', ...diff });
				const afterCommit = sinon.stub<[], Promise<void>>().resolves();
				env.saveIdentity.callsFake(async ({ session }) => {
					session.onceSuccesfulCommit(afterCommit);
					return true;
				});
				const commit = Promise.withResolvers<void>();
				env.session.commitTransaction.returns(commit.promise);
				const result = login();
				await new Promise(setImmediate);
				try {
					expect(env.session.commitTransaction.callCount).to.equal(1);
					expect(env.notify.called).to.be.false;
					expect(afterCommit.called).to.be.false;
				} finally {
					commit.resolve();
					await result;
				}
				await new Promise(setImmediate);
				expect(env.session.startTransaction.callCount).to.equal(1);
				expect(env.updater.set.callCount).to.equal(2);
				sinon.assert.calledWithExactly(env.updater.set, 'emails', [{ address: identity.email, verified: true }]);
				sinon.assert.calledWithExactly(env.updater.set, 'services.github.id', identity.id);
				expect(env.saveIdentity.args).to.deep.include([
					{
						_id: 'local-user',
						name: identity.name,
						username: 'alice',
						updater: env.updater,
						session: env.session,
						updateUsernameInBackground: true,
					},
				]);
				sinon.assert.calledWithExactly(env.users.updateFromUpdater, { _id: 'local-user' }, env.updater, { session: env.session });
				expect(env.session.commitTransaction.callCount).to.equal(1);
				expect(env.session.abortTransaction.called).to.be.false;
				expect(env.session.endSession.callCount).to.equal(1);
				sinon.assert.calledWithExactly(env.users.findOneById, 'local-user', {
					projection: { 'name': 1, 'emails': 1, 'services.github.id': 1 },
				});
				sinon.assert.calledWithExactly(env.notify, { clientAction: 'updated', id: 'local-user', diff });
				expect(afterCommit.callCount).to.equal(1);
			});

			(
				[
					[
						'changed service ID',
						{ services: { github: { id: 'old-id' } }, name: identity.name, emails: [{ address: identity.email, verified: true }] },
					],
					[
						'changed name',
						{ services: { github: { id: identity.id } }, name: 'Old name', emails: [{ address: identity.email, verified: true }] },
					],
					[
						'changed email',
						{ services: { github: { id: identity.id } }, name: identity.name, emails: [{ address: 'old@example.com', verified: true }] },
					],
					['missing email', { services: { github: { id: identity.id } }, name: identity.name }],
				] satisfies [string, Partial<IUser>][]
			).forEach(([label, overrides]) => {
				it(`updates a linked user with ${label}`, async () => {
					env.users.findOneByUsernameAndServiceNameIgnoringCase.resolves({ ...makeUser(), ...overrides });
					await login();
					sinon.assert.calledWithExactly(env.saveIdentity, sinon.match({ _id: 'local-user', name: identity.name }));
					expect(env.users.updateFromUpdater.called).to.be.true;
					expect(env.session.commitTransaction.callCount).to.equal(1);
				});
			});

			(
				[
					['email', 'findOneByEmailAddressAndServiceNameIgnoringCase', identity],
					['username', 'findOneByUsernameAndServiceNameIgnoringCase', { ...identity, email: undefined }],
				] as const
			).forEach(([keyField, lookupMethod, data]) => {
				it(`only updates the service ID when linking by ${keyField} without an email change`, async () => {
					env.createStrategy({ keyField, mergeUsers: true }, 'github');
					env.users[lookupMethod].resolves(makeUser());
					await login(data);
					expect(env.users[lookupMethod].callCount).to.equal(1);
					expect(env.updater.set.args).to.deep.equal([['services.github.id', identity.id]]);
					expect(env.users.updateFromUpdater.callCount).to.equal(1);
					expect(env.session.commitTransaction.callCount).to.equal(1);
				});
			});

			it('does not notify when the committed user can no longer be loaded', async () => {
				const loadedUser = Promise.withResolvers<IUser | null>();
				env.users.findOneById.returns(loadedUser.promise);
				await login();
				loadedUser.resolve(null);
				await new Promise(setImmediate);
				expect(env.session.commitTransaction.called).to.be.true;
				sinon.assert.calledWithExactly(env.users.findOneById, 'local-user', sinon.match.object);
				expect(env.notify.called).to.be.false;
			});

			(['saveIdentity', 'updateFromUpdater', 'commitTransaction'] as const).forEach((stage) => {
				it(`aborts and ends the session when ${stage} fails`, async () => {
					const error = new Error(`${stage} failed`);
					const failingOperation = {
						saveIdentity: env.saveIdentity,
						updateFromUpdater: env.users.updateFromUpdater,
						commitTransaction: env.session.commitTransaction,
					}[stage];
					const afterCommit = sinon.stub<[], Promise<void>>().resolves();
					env.saveIdentity.callsFake(async ({ session }) => {
						session.onceSuccesfulCommit(afterCommit);
						return true;
					});
					failingOperation.rejects(error);
					await expect(login()).to.be.rejectedWith(error);
					expect(failingOperation.callCount).to.equal(1);
					expect(env.session.startTransaction.callCount).to.equal(1);
					expect(env.session.abortTransaction.callCount).to.equal(1);
					expect(env.session.endSession.callCount).to.equal(1);
					expect(env.session.commitTransaction.callCount).to.equal(stage === 'commitTransaction' ? 1 : 0);
					expect(env.users.updateFromUpdater.callCount).to.equal(stage === 'saveIdentity' ? 0 : 1);
					expect(env.notify.called).to.be.false;
					expect(afterCommit.called).to.be.false;
				});
			});

			it('still ends the session if aborting the transaction fails', async () => {
				env.users.updateFromUpdater.rejects(new Error('update failed'));
				env.session.abortTransaction.rejects(new Error('abort failed'));
				await expect(login()).to.be.rejectedWith(Error);
				expect(env.users.updateFromUpdater.callCount).to.equal(1);
				expect(env.session.abortTransaction.callCount).to.equal(1);
				expect(env.session.endSession.callCount).to.equal(1);
				expect(env.notify.called).to.be.false;
			});
		});
	});

	describe('new-user field mapping', () => {
		it('copies configured identity fields from the matching service', () => {
			env.createStrategy({ usernameField: 'login', emailField: 'mail', nameField: 'displayName' }, 'github');
			env.createStrategy({}, 'gitlab');
			const user: IUser & { email?: string } = makeUser({
				services: { github: { id: 'id', username: 'mapped', email: 'mapped@example.com', name: 'Mapped name' } },
			});
			env.applyCustomOAuthUserFields(user);
			expect(user).to.deep.include({ username: 'mapped', email: 'mapped@example.com', name: 'Mapped name' });
		});

		[undefined, { gitlab: { id: 'other-id' } }, { github: {} }].forEach((services) => {
			it(`leaves users with no matching service ID unchanged (${JSON.stringify(services)})`, () => {
				env.createStrategy({ usernameField: 'login', emailField: 'mail', nameField: 'displayName' }, 'github');
				const user = makeUser({ services });
				const before = structuredClone(user);
				env.applyCustomOAuthUserFields(user);
				expect(user).to.deep.equal(before);
			});
		});

		it('rejects a mapped username that fails the username validation setting', () => {
			env.createStrategy({ usernameField: 'login' }, 'github');
			const user = makeUser({ services: { github: { id: 'id', username: 'alice@example.com' } } });
			expect(() => env.applyCustomOAuthUserFields(user))
				.to.throw()
				.with.property('error', 'error-invalid-username');
		});

		it('accepts a mapped username that the username validation setting allows', () => {
			env.settingValues.set('UTF8_User_Names_Validation', '[0-9a-zA-Z-_.@]+');
			env.createStrategy({ usernameField: 'login' }, 'github');
			const user = makeUser({ services: { github: { id: 'id', username: 'alice@example.com' } } });
			env.applyCustomOAuthUserFields(user);
			expect(user.username).to.equal('alice@example.com');
		});

		it('preserves account fields when mappings are not configured', () => {
			env.createStrategy({}, 'github');
			const user = makeUser({
				services: { github: { id: 'id', username: 'different', email: 'different@example.com', name: 'Different' } },
			});
			const before = structuredClone(user);
			env.applyCustomOAuthUserFields(user);
			expect(user).to.deep.equal(before);
		});
	});

	describe('license', () => {
		it('refuses an admin-configured custom OAuth service without the oauth-enterprise module', () => {
			env.settingValues.set('Accounts_OAuth_Custom-Test', true);
			expect(env.isCustomOAuthServiceAllowed('test')).to.equal(false);
			sinon.assert.calledWithExactly(env.hasModule, 'oauth-enterprise');
		});

		it('allows an admin-configured custom OAuth service with the oauth-enterprise module', () => {
			env.settingValues.set('Accounts_OAuth_Custom-Test', true);
			env.hasModule.returns(true);
			expect(env.isCustomOAuthServiceAllowed('test')).to.equal(true);
		});

		it('allows a service that is not admin-configured without checking the license', () => {
			expect(env.isCustomOAuthServiceAllowed('github')).to.equal(true);
			expect(env.hasModule.called).to.be.false;
		});
	});

	describe('provider responses', () => {
		let strategy: CustomOAuthStrategy;
		let get: sinon.SinonStub<Parameters<OAuth2['get']>, ReturnType<OAuth2['get']>>;
		let done: sinon.SinonStub<[error: unknown, profile?: unknown], void>;

		const respondWith = (body: string | Buffer, statusCode = 200) => {
			get.callsFake((_url, _token, callback) => {
				// @types/oauth omits null from successful response errors.
				const respond = callback as (error: { statusCode: number } | null, body: string | Buffer, response: { statusCode: number }) => void;
				respond(null, body, { statusCode });
			});
		};

		beforeEach(() => {
			strategy = env.createStrategy({ usernameField: 'login' });
			get = sandbox.stub(OAuth2.prototype, 'get').callsFake(() => undefined);
			done = sinon.stub();
		});

		it('rejects a missing identity path before requesting the provider', () => {
			strategy.identityPath = '';
			strategy.userProfile('token', done);
			expect(done.callCount).to.equal(1);
			sinon.assert.calledWithExactly(
				done,
				sinon.match.instanceOf(Error).and(sinon.match.has('message', 'identityPath is required for test custom oauth')),
			);
			expect(get.called).to.be.false;
		});

		it('reports a provider request failure without normalizing or returning a profile', () => {
			const error = { statusCode: 401, data: 'expired token' };
			const normalize = sandbox.spy(strategy, 'normalizeIdentity');
			get.callsFake((_url, _token, callback) => callback(error, '{"login":"alice"}'));
			strategy.userProfile('token', done);
			expect(done.callCount).to.equal(1);
			sinon.assert.calledWithExactly(get, strategy.identityPath, 'token', sinon.match.func);
			sinon.assert.calledWithExactly(done, JSON.stringify(error));
			expect(done.firstCall.args[1]).to.be.undefined;
			expect(normalize.called).to.be.false;
		});

		(
			[
				['non-success status', 403, '{"login":"alice"}'],
				['empty body', 200, ''],
			] as const
		).forEach(([label, statusCode, body]) => {
			it(`rejects a response with ${label}`, () => {
				respondWith(body, statusCode);
				strategy.userProfile('token', done);
				expect(done.callCount).to.equal(1);
				expect(get.callCount).to.equal(1);
				sinon.assert.calledWithExactly(done, sinon.match({ message: sinon.match('Failed to fetch identity from test') }));
			});
		});

		['string', 'buffer'].forEach((format) => {
			it(`parses a ${format} response, normalizes it and includes the provider URL`, () => {
				const json = JSON.stringify({ sub: 'id', login: 'alice' });
				respondWith(format === 'string' ? json : Buffer.from(json));
				strategy.userProfile('token', done);
				expect(done.callCount).to.equal(1);
				sinon.assert.calledWithExactly(get, 'https://identity.example.com/profile', 'token', sinon.match.func);
				sinon.assert.calledWithExactly(done, null, {
					sub: 'id',
					id: 'id',
					login: 'alice',
					username: 'alice',
					name: 'alice',
					displayName: 'alice',
					serverURL: 'https://identity.example.com',
					_OAuthCustom: true,
				});
			});
		});

		(
			[
				['invalid JSON', '{', 'SyntaxError'],
				['missing username', '{}', 'Failed to extract username'],
			] as const
		).forEach(([label, body, cause]) => {
			it(`returns a descriptive parsing or normalization failure for ${label}`, () => {
				respondWith(body);
				strategy.userProfile('token', done);
				expect(done.callCount).to.equal(1);
				expect(get.callCount).to.equal(1);
				sinon.assert.calledWithExactly(
					done,
					sinon.match({ message: sinon.match(`Failed to parse identity from test at ${strategy.identityPath}.`) }),
				);
				expect((done.firstCall.args[0] as Error).message).to.include(cause);
			});
		});

		['login', undefined].forEach((usernameField) => {
			it(`rejects a null identity with username mapping ${usernameField} without returning a profile`, () => {
				strategy = env.createStrategy({ usernameField });
				respondWith('null');
				strategy.userProfile('token', done);
				expect(get.callCount).to.equal(1);
				expect(done.callCount).to.equal(1);
				expect(done.firstCall.args[0]).to.be.instanceOf(Error);
				expect(done.firstCall.args[1]).to.be.undefined;
			});
		});
	});
});
