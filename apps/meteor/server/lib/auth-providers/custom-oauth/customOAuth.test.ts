import { afterEach, beforeEach, describe, it, mock } from 'node:test';

import type { IUser, OAuthConfiguration } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'expect';
import type { SpiedFunction, Mock } from 'jest-mock';
import { ModuleMocker } from 'jest-mock';
import { OAuth2 } from 'oauth';

import type { CustomOAuthStrategy } from './customOAuth';
import { requireFresh } from '../../../../tests/mocks/utils/requireFresh';

const mocks = new ModuleMocker(globalThis);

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
		addAutopublishFields: mocks.fn(),
	};
	const users = {
		findOneByUsernameIgnoringCase: mocks.fn<(...args: unknown[]) => Promise<Partial<IUser> | null>>(),
		findOneByUsernameAndServiceNameIgnoringCase: mocks.fn<(...args: unknown[]) => Promise<Partial<IUser> | null>>(),
		findOneByEmailAddress: mocks.fn<(...args: unknown[]) => Promise<Partial<IUser> | null>>(),
		findOneByEmailAddressAndServiceNameIgnoringCase: mocks.fn<(...args: unknown[]) => Promise<Partial<IUser> | null>>(),
		findOneById: mocks.fn<(...args: unknown[]) => Promise<Partial<IUser> | null>>(),
		getUpdater: mocks.fn(),
		updateFromUpdater: mocks.fn<(...args: unknown[]) => Promise<void>>().mockResolvedValue(undefined),
	};
	const updater = { set: mocks.fn() };
	users.getUpdater.mockReturnValue(updater);
	const session = {
		startTransaction: mocks.fn(),
		commitTransaction: mocks.fn<(...args: unknown[]) => Promise<void>>().mockResolvedValue(undefined),
		abortTransaction: mocks.fn<(...args: unknown[]) => Promise<void>>().mockResolvedValue(undefined),
		endSession: mocks.fn<(...args: unknown[]) => Promise<void>>().mockResolvedValue(undefined),
	};
	const startSession = mocks.fn().mockReturnValue(session);
	const settingValues = new Map<string, unknown>([['Site_Url', 'https://chat.example.com/']]);
	const settings = { get: mocks.fn((key: string) => settingValues.get(key)) };
	const runCallback = mocks.fn<(...args: unknown[]) => Promise<void>>().mockResolvedValue(undefined);
	const notify = mocks.fn();
	const saveIdentity = mocks
		.fn<(input: { session: { onceSuccesfulCommit(cb: () => Promise<void>): void } }) => Promise<boolean>>()
		.mockResolvedValue(true);
	const hasModule = mocks.fn().mockReturnValue(false);

	mock.module(require.resolve('meteor/accounts-base'), { exports: { Accounts: accounts } });
	mock.module('@rocket.chat/logger', { exports: { Logger: mocks.fn(() => ({ debug: mocks.fn() })) } });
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
		createStrategy: (config: Partial<Config> = {}, name = 'test') => new Strategy(name, makeConfig(config), mocks.fn()),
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
		mocks.restoreAllMocks();
		mock.restoreAll();
	});

	describe('configuration', () => {
		[undefined, '', 42].forEach((serverURL) => {
			it(`rejects an invalid server URL (${serverURL})`, () => {
				expect(() => env.createStrategy({ serverURL: serverURL as string })).toThrow('serverURL is required and must be String');
			});
		});

		it('configures Passport with provider URLs, credentials, scope and state', () => {
			const strategy = env.createStrategy();
			expect(strategy.options).toEqual({
				authorizationURL: 'https://identity.example.com/authorize',
				tokenURL: 'https://identity.example.com/token',
				clientID: 'client-id',
				clientSecret: 'client-secret',
				callbackURL: 'https://chat.example.com/_oauth/test',
				state: true,
				pkce: true,
				scope: 'openid email',
			});
			expect(strategy.name).toBe('test');
		});

		['https://chat.example.com', 'https://chat.example.com/'].forEach((siteUrl) => {
			it(`builds the callback from ${siteUrl}`, () => {
				env.settingValues.set('Site_Url', siteUrl);
				expect(env.createStrategy({}, 'provider').options.callbackURL).toBe('https://chat.example.com/_oauth/provider');
			});
		});

		[true, false].forEach((pkce) => {
			it(`respects explicit PKCE ${pkce}`, () => {
				expect(env.createStrategy({ pkce }).options.pkce).toBe(pkce);
			});
		});

		it('defaults stored paths, claims and token parameter names', () => {
			const strategy = env.createStrategy({ tokenPath: '', identityPath: '' });
			expect(strategy.tokenPath).toBe('https://identity.example.com/oauth/token');
			expect(strategy.identityPath).toBe('https://identity.example.com/me');
			expect(strategy.rolesClaim).toBe('roles');
			expect(strategy.accessTokenParam).toBe('access_token');
		});

		(
			[
				['/profile', 'https://identity.example.com/profile'],
				['https://profile.example.com/me', 'https://profile.example.com/me'],
			] as const
		).forEach(([identityPath, expected]) => {
			it(`resolves the identity path ${identityPath}`, () => {
				expect(env.createStrategy({ identityPath }).identityPath).toBe(expected);
			});
		});

		it('appends a query-only identity path to serverURL unchanged', () => {
			const strategy = env.createStrategy({ serverURL: 'https://identity.example.com/api/me', identityPath: '?fields=id,email' });
			expect(strategy.identityPath).toBe('https://identity.example.com/api/me?fields=id,email');
		});

		it('preserves an absolute tokenPath property', () => {
			const tokenPath = 'https://tokens.example.com/token';
			expect(env.createStrategy({ tokenPath }).tokenPath).toBe(tokenPath);
		});

		(
			[
				['https://tokens.example.com/token', 'https://tokens.example.com/token'],
				['HTTPS://tokens.example.com/token', 'HTTPS://tokens.example.com/token'],
				['/token', 'https://identity.example.com/token'],
			] as const
		).forEach(([tokenPath, expected]) => {
			it(`resolves the token path ${tokenPath}`, () => {
				expect(env.createStrategy({ tokenPath }).options.tokenURL).toBe(expected);
			});
		});

		it('passes absolute provider endpoints to Passport unchanged', () => {
			const strategy = env.createStrategy({
				authorizePath: 'https://authorize.example.com/authorize',
				tokenPath: 'https://tokens.example.com/token',
			});
			expect(strategy.options.authorizationURL).toBe('https://authorize.example.com/authorize');
			expect(strategy.options.tokenURL).toBe('https://tokens.example.com/token');
		});

		['', undefined].forEach((authorizePath) => {
			it(`passes the default authorization endpoint to Passport when authorizePath is ${JSON.stringify(authorizePath)}`, () => {
				expect(env.createStrategy({ authorizePath: authorizePath as string }).options.authorizationURL).toBe(
					'https://identity.example.com/oauth/authorize',
				);
			});
		});

		['', undefined].forEach((tokenPath) => {
			it(`passes the default token endpoint to Passport when tokenPath is ${JSON.stringify(tokenPath)}`, () => {
				expect(env.createStrategy({ tokenPath: tokenPath as string }).options.tokenURL).toBe('https://identity.example.com/oauth/token');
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
				expect(strategy.options.authorizationURL).toBe('https://identity.example.com/token');
				expect(strategy.options.tokenURL).toBe('https://identity.example.com/token');
				expect(strategy.tokenPath).toBe('https://identity.example.com/token');
				expect(strategy.identityPath).toBe('https://identity.example.com/token');
			});
		});

		it('keeps the provider path prefix when serverURL has a trailing slash', () => {
			const strategy = env.createStrategy({ serverURL: 'https://identity.example.com/realms/main/', authorizePath: '/authorize' });
			expect(strategy.options.authorizationURL).toBe('https://identity.example.com/realms/main/authorize');
		});

		([undefined, 'default'] as const).forEach((identityTokenSentVia) => {
			it(`falls back to token transport when identity transport is ${identityTokenSentVia}`, () => {
				const header = mocks.spyOn(OAuth2.prototype, 'useAuthorizationHeaderforGET');
				const strategy = env.createStrategy({ tokenSentVia: 'header', identityTokenSentVia });
				expect(strategy.identityTokenSentVia).toBe('header');
				expect(header).toHaveBeenCalledWith(true);
			});
		});

		it('uses an explicitly configured header transport for identity requests', () => {
			const header = mocks.spyOn(OAuth2.prototype, 'useAuthorizationHeaderforGET');
			env.createStrategy({ identityTokenSentVia: 'header' });
			expect(header).toHaveBeenCalledWith(true);
		});

		it('keeps identity payload transport independent of token headers', () => {
			const header = mocks.spyOn(OAuth2.prototype, 'useAuthorizationHeaderforGET');
			const strategy = env.createStrategy({ tokenSentVia: 'header', identityTokenSentVia: 'payload' });
			expect(strategy.identityTokenSentVia).toBe('payload');
			expect(header).not.toHaveBeenCalled();
		});

		it('applies a custom token parameter and role claim', () => {
			const tokenName = mocks.spyOn(OAuth2.prototype, 'setAccessTokenName');
			const strategy = env.createStrategy({ accessTokenParam: 'bearer', rolesClaim: 'permissions' });
			expect(strategy.accessTokenParam).toBe('bearer');
			expect(strategy.rolesClaim).toBe('permissions');
			expect(tokenName).toHaveBeenCalledWith('bearer');
		});

		it('leaves the standard token parameter unchanged', () => {
			const tokenName = mocks.spyOn(OAuth2.prototype, 'setAccessTokenName');
			env.createStrategy({ accessTokenParam: 'access_token' });
			expect(tokenName).not.toHaveBeenCalled();
			expect(env.accounts.addAutopublishFields).not.toHaveBeenCalled();
		});

		it('registers configured autopublish fields', () => {
			const fields = { forLoggedInUser: ['services.test.id'], forOtherUsers: [] };
			env.createStrategy({ addAutopublishFields: fields });
			expect(env.accounts.addAutopublishFields).toHaveBeenCalledWith(fields);
		});

		[null, 'invalid'].forEach((addAutopublishFields) => {
			it(`ignores invalid autopublish configuration ${addAutopublishFields}`, () => {
				env.createStrategy({ addAutopublishFields: addAutopublishFields as unknown as Config['addAutopublishFields'] });
				expect(env.accounts.addAutopublishFields).not.toHaveBeenCalled();
			});
		});

		it('trims identity field mappings', () => {
			const strategy = env.createStrategy({
				usernameField: ' profile.login ',
				emailField: ' profile.mail ',
				nameField: ' profile.displayName ',
				avatarField: ' profile.avatar ',
			});
			expect([strategy.usernameField, strategy.emailField, strategy.nameField, strategy.avatarField]).toEqual([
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
				expect(strategy.normalizeIdentity({ ...identity })).toEqual({ ...identity, displayName: identity.name });
			});
		});

		it('preserves the provider avatar URL when no avatar mapping is configured', () => {
			const avatarUrl = 'https://identity.example.com/avatar.png';
			expect(env.createStrategy().normalizeIdentity({ id: 'external-id', avatarUrl }).avatarUrl).toBe(avatarUrl);
		});

		it('maps nested fields and templates and renames invalid persisted properties', () => {
			const strategy = env.createStrategy({
				usernameField: 'profile.login',
				emailField: 'profile.mail',
				nameField: '{{profile.first}} {{profile.last}}',
				avatarField: 'profile.avatar',
			});
			const profile = { login: 'alice', mail: 'alice@example.com', first: 'Alice', last: 'Smith', avatar: 'https://example.com/avatar' };
			expect(strategy.normalizeIdentity({ 'id': 'external-id', profile, 'custom.claim': [{ 'nested.claim': true }] })).toEqual({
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
			expect(strategy.normalizeIdentity(identity)).toMatchObject({ name: 'Alice Smith', displayName: 'Alice Smith' });
		});

		it('keeps the provider display name when no name resolves', () => {
			expect(env.createStrategy().normalizeIdentity({ id: 'external-id', displayName: 'Alice' })).toMatchObject({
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
				expect(() => strategy[method]({ profile: {} })).toThrow(
					expect.objectContaining({
						message: `CustomOAuth: Failed to extract ${label}`,
						cause: expect.objectContaining({ error: 'field_not_found', reason: expect.stringContaining('profile.missing') }),
					}),
				);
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
				expect(() => strategy[method]({ value: 'alice' })).toThrow(
					expect.objectContaining({ message: `CustomOAuth: Failed to extract ${label}`, cause: expect.any(SyntaxError) }),
				);
			});
		});

		['name', 'username', 'nickname', 'CharacterName', 'userName', 'preferred_username', 'user'].forEach((field) => {
			it(`falls back to ${field}`, () => {
				const strategy = env.createStrategy({ nameField: 'missing' });
				expect(strategy.getCustomName({ [field]: field === 'user' ? { name: 'Alice' } : 'Alice' })).toBe('Alice');
			});
		});

		it('prefers the standard name over other fallback names', () => {
			expect(env.createStrategy().normalizeIdentity({ name: 'Alice', username: 'alice' }).name).toBe('Alice');
		});

		it('allows missing optional avatar and display name', () => {
			const strategy = env.createStrategy({ avatarField: 'missing', nameField: 'missing' });
			expect(strategy.getAvatarUrl({})).toBeUndefined();
			expect(strategy.getCustomName({})).toBeUndefined();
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
				expect(env.createStrategy().normalizeIdentity(identity)).toMatchObject(expected);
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
				expect(env.users[method]).not.toHaveBeenCalled();
			}
			expect(env.runCallback).not.toHaveBeenCalled();
			expect(env.startSession).not.toHaveBeenCalled();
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
					expect(env.users[method]).not.toHaveBeenCalled();
				}
				expect(env.runCallback).not.toHaveBeenCalled();
				expect(env.startSession).not.toHaveBeenCalled();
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
				expect(env.users[method]).toHaveBeenCalledTimes(1);
				expect(env.users[method]).toHaveBeenCalledWith(...args);
				for (const other of lookupMethods.filter((name) => name !== method)) {
					expect(env.users[other]).not.toHaveBeenCalled();
				}
				expect(env.runCallback).not.toHaveBeenCalled();
				expect(env.startSession).not.toHaveBeenCalled();
			});
		});

		it('looks up an email key without a username', async () => {
			env.createStrategy({ keyField: 'email', mergeUsersDistinctServices: true }, 'github');
			await login({ id: 'external-id', email: 'alice@example.com' });
			expect(env.users.findOneByEmailAddress).toHaveBeenCalledWith('alice@example.com');
		});

		it('merges into the user found by an email key without a username', async () => {
			env.createStrategy({ keyField: 'email', mergeUsers: true, mergeUsersDistinctServices: true }, 'github');
			env.users.findOneByEmailAddress.mockResolvedValue(makeUser({ username: undefined, name: undefined }));
			await login({ id: 'external-id', email: 'alice@example.com' });
			expect(env.updater.set).toHaveBeenCalledWith('services.github.id', 'external-id');
			expect(env.users.updateFromUpdater).toHaveBeenCalled();
			expect(env.session.commitTransaction).toHaveBeenCalled();
		});

		it('does not look up an email key when the identity has no email', async () => {
			env.createStrategy({ keyField: 'email', mergeUsersDistinctServices: true }, 'github');
			await login({ id: 'external-id', username: 'alice' });
			for (const method of lookupMethods) {
				expect(env.users[method]).not.toHaveBeenCalled();
			}
		});

		it('runs the OAuth user callback for an existing, unchanged user without updating it', async () => {
			env.createStrategy({}, 'github');
			const user = makeUser({
				name: identity.name,
				services: { github: { id: identity.id } },
				emails: [{ address: identity.email, verified: true }],
			});
			env.users.findOneByUsernameAndServiceNameIgnoringCase.mockResolvedValue(user);
			await login();
			expect(env.runCallback).toHaveBeenCalledWith('afterProcessOAuthUser', { serviceName: 'github', serviceData: identity, user });
			expect(env.saveIdentity).not.toHaveBeenCalled();
			expect(env.startSession).not.toHaveBeenCalled();
		});

		(['email', 'username'] as const).forEach((keyField) => {
			it(`does not update an unchanged linked user using ${keyField}`, async () => {
				env.createStrategy({ keyField, mergeUsers: true }, 'github');
				const user = makeUser({ name: identity.name, services: { github: { id: identity.id } } });
				const method =
					keyField === 'email' ? 'findOneByEmailAddressAndServiceNameIgnoringCase' : 'findOneByUsernameAndServiceNameIgnoringCase';
				env.users[method].mockResolvedValue(user);
				const data = keyField === 'email' ? identity : { ...identity, email: undefined };
				await login(data);
				expect(env.users[method]).toHaveBeenCalled();
				expect(env.runCallback).toHaveBeenCalledWith('afterProcessOAuthUser', { serviceName: 'github', serviceData: data, user });
				expect(env.startSession).not.toHaveBeenCalled();
				expect(env.users.updateFromUpdater).not.toHaveBeenCalled();
			});
		});

		it('rejects a collision when merging is disabled', async () => {
			env.createStrategy({}, 'github');
			env.users.findOneByUsernameAndServiceNameIgnoringCase.mockResolvedValue(makeUser());
			await expect(login()).rejects.toMatchObject({ error: 'CustomOAuth', reason: 'User with username alice already exists' });
			expect(env.runCallback).toHaveBeenCalledWith('afterProcessOAuthUser', expect.any(Object));
			expect(env.startSession).not.toHaveBeenCalled();
			expect(env.notify).not.toHaveBeenCalled();
		});

		describe('transactions', () => {
			beforeEach(() => {
				env.createStrategy({ mergeUsers: true }, 'github');
				env.users.findOneByUsernameAndServiceNameIgnoringCase.mockResolvedValue(makeUser());
			});

			it('persists the linked ID and verified email, then notifies with the committed user diff', async () => {
				const diff = {
					name: identity.name,
					emails: [{ address: identity.email, verified: true }],
					services: { github: { id: identity.id } },
				};
				env.users.findOneById.mockResolvedValue({ _id: 'local-user', ...diff });
				const afterCommit = mocks.fn(async () => undefined);
				env.saveIdentity.mockImplementation(async ({ session }) => {
					session.onceSuccesfulCommit(afterCommit);
					return true;
				});
				const commit = Promise.withResolvers<void>();
				env.session.commitTransaction.mockReturnValue(commit.promise);
				const result = login();
				await new Promise(setImmediate);
				try {
					expect(env.session.commitTransaction).toHaveBeenCalledTimes(1);
					expect(env.notify).not.toHaveBeenCalled();
					expect(afterCommit).not.toHaveBeenCalled();
				} finally {
					commit.resolve();
					await result;
				}
				await new Promise(setImmediate);
				expect(env.session.startTransaction).toHaveBeenCalledTimes(1);
				expect(env.updater.set).toHaveBeenCalledTimes(2);
				expect(env.updater.set).toHaveBeenCalledWith('emails', [{ address: identity.email, verified: true }]);
				expect(env.updater.set).toHaveBeenCalledWith('services.github.id', identity.id);
				expect(env.saveIdentity.mock.calls).toContainEqual([
					{
						_id: 'local-user',
						name: identity.name,
						username: 'alice',
						updater: env.updater,
						session: env.session,
						updateUsernameInBackground: true,
					},
				]);
				expect(env.users.updateFromUpdater).toHaveBeenCalledWith({ _id: 'local-user' }, env.updater, { session: env.session });
				expect(env.session.commitTransaction).toHaveBeenCalledTimes(1);
				expect(env.session.abortTransaction).not.toHaveBeenCalled();
				expect(env.session.endSession).toHaveBeenCalledTimes(1);
				expect(env.users.findOneById).toHaveBeenCalledWith('local-user', {
					projection: { 'name': 1, 'emails': 1, 'services.github.id': 1 },
				});
				expect(env.notify).toHaveBeenCalledWith({ clientAction: 'updated', id: 'local-user', diff });
				expect(afterCommit).toHaveBeenCalledTimes(1);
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
					env.users.findOneByUsernameAndServiceNameIgnoringCase.mockResolvedValue({ ...makeUser(), ...overrides });
					await login();
					expect(env.saveIdentity).toHaveBeenCalledWith(expect.objectContaining({ _id: 'local-user', name: identity.name }));
					expect(env.users.updateFromUpdater).toHaveBeenCalled();
					expect(env.session.commitTransaction).toHaveBeenCalledTimes(1);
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
					env.users[lookupMethod].mockResolvedValue(makeUser());
					await login(data);
					expect(env.users[lookupMethod]).toHaveBeenCalledTimes(1);
					expect(env.updater.set.mock.calls).toEqual([['services.github.id', identity.id]]);
					expect(env.users.updateFromUpdater).toHaveBeenCalledTimes(1);
					expect(env.session.commitTransaction).toHaveBeenCalledTimes(1);
				});
			});

			it('does not notify when the committed user can no longer be loaded', async () => {
				const loadedUser = Promise.withResolvers<IUser | null>();
				env.users.findOneById.mockReturnValue(loadedUser.promise);
				await login();
				loadedUser.resolve(null);
				await new Promise(setImmediate);
				expect(env.session.commitTransaction).toHaveBeenCalled();
				expect(env.users.findOneById).toHaveBeenCalledWith('local-user', expect.any(Object));
				expect(env.notify).not.toHaveBeenCalled();
			});

			(['saveIdentity', 'updateFromUpdater', 'commitTransaction'] as const).forEach((stage) => {
				it(`aborts and ends the session when ${stage} fails`, async () => {
					const error = new Error(`${stage} failed`);
					const failingOperation = {
						saveIdentity: env.saveIdentity,
						updateFromUpdater: env.users.updateFromUpdater,
						commitTransaction: env.session.commitTransaction,
					}[stage];
					const afterCommit = mocks.fn(async () => undefined);
					env.saveIdentity.mockImplementation(async ({ session }) => {
						session.onceSuccesfulCommit(afterCommit);
						return true;
					});
					failingOperation.mockRejectedValue(error);
					await expect(login()).rejects.toBe(error);
					expect(failingOperation).toHaveBeenCalledTimes(1);
					expect(env.session.startTransaction).toHaveBeenCalledTimes(1);
					expect(env.session.abortTransaction).toHaveBeenCalledTimes(1);
					expect(env.session.endSession).toHaveBeenCalledTimes(1);
					expect(env.session.commitTransaction).toHaveBeenCalledTimes(stage === 'commitTransaction' ? 1 : 0);
					expect(env.users.updateFromUpdater).toHaveBeenCalledTimes(stage === 'saveIdentity' ? 0 : 1);
					expect(env.notify).not.toHaveBeenCalled();
					expect(afterCommit).not.toHaveBeenCalled();
				});
			});

			it('still ends the session if aborting the transaction fails', async () => {
				env.users.updateFromUpdater.mockRejectedValue(new Error('update failed'));
				env.session.abortTransaction.mockRejectedValue(new Error('abort failed'));
				await expect(login()).rejects.toThrow();
				expect(env.users.updateFromUpdater).toHaveBeenCalledTimes(1);
				expect(env.session.abortTransaction).toHaveBeenCalledTimes(1);
				expect(env.session.endSession).toHaveBeenCalledTimes(1);
				expect(env.notify).not.toHaveBeenCalled();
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
			expect(user).toMatchObject({ username: 'mapped', email: 'mapped@example.com', name: 'Mapped name' });
		});

		[undefined, { gitlab: { id: 'other-id' } }, { github: {} }].forEach((services) => {
			it(`leaves users with no matching service ID unchanged (${JSON.stringify(services)})`, () => {
				env.createStrategy({ usernameField: 'login', emailField: 'mail', nameField: 'displayName' }, 'github');
				const user = makeUser({ services });
				const before = structuredClone(user);
				env.applyCustomOAuthUserFields(user);
				expect(user).toEqual(before);
			});
		});

		it('rejects a mapped username that fails the username validation setting', () => {
			env.createStrategy({ usernameField: 'login' }, 'github');
			const user = makeUser({ services: { github: { id: 'id', username: 'alice@example.com' } } });
			expect(() => env.applyCustomOAuthUserFields(user)).toThrow(expect.objectContaining({ error: 'error-invalid-username' }));
		});

		it('accepts a mapped username that the username validation setting allows', () => {
			env.settingValues.set('UTF8_User_Names_Validation', '[0-9a-zA-Z-_.@]+');
			env.createStrategy({ usernameField: 'login' }, 'github');
			const user = makeUser({ services: { github: { id: 'id', username: 'alice@example.com' } } });
			env.applyCustomOAuthUserFields(user);
			expect(user.username).toBe('alice@example.com');
		});

		it('preserves account fields when mappings are not configured', () => {
			env.createStrategy({}, 'github');
			const user = makeUser({
				services: { github: { id: 'id', username: 'different', email: 'different@example.com', name: 'Different' } },
			});
			const before = structuredClone(user);
			env.applyCustomOAuthUserFields(user);
			expect(user).toEqual(before);
		});
	});

	describe('license', () => {
		it('refuses an admin-configured custom OAuth service without the oauth-enterprise module', () => {
			env.settingValues.set('Accounts_OAuth_Custom-Test', true);
			expect(env.isCustomOAuthServiceAllowed('test')).toBe(false);
			expect(env.hasModule).toHaveBeenCalledWith('oauth-enterprise');
		});

		it('allows an admin-configured custom OAuth service with the oauth-enterprise module', () => {
			env.settingValues.set('Accounts_OAuth_Custom-Test', true);
			env.hasModule.mockReturnValue(true);
			expect(env.isCustomOAuthServiceAllowed('test')).toBe(true);
		});

		it('allows a service that is not admin-configured without checking the license', () => {
			expect(env.isCustomOAuthServiceAllowed('github')).toBe(true);
			expect(env.hasModule).not.toHaveBeenCalled();
		});
	});

	describe('provider responses', () => {
		let strategy: CustomOAuthStrategy;
		let get: SpiedFunction<OAuth2['get']>;
		let done: Mock<(error: unknown, profile?: unknown) => void>;

		const respondWith = (body: string | Buffer, statusCode = 200) => {
			get.mockImplementation((_url, _token, callback) => {
				// @types/oauth omits null from successful response errors.
				const respond = callback as (error: { statusCode: number } | null, body: string | Buffer, response: { statusCode: number }) => void;
				respond(null, body, { statusCode });
			});
		};

		beforeEach(() => {
			strategy = env.createStrategy({ usernameField: 'login' });
			get = mocks.spyOn(OAuth2.prototype, 'get').mockImplementation(() => undefined);
			done = mocks.fn();
		});

		it('rejects a missing identity path before requesting the provider', () => {
			strategy.identityPath = '';
			strategy.userProfile('token', done);
			expect(done).toHaveBeenCalledTimes(1);
			expect(done).toHaveBeenCalledWith(new Error('identityPath is required for test custom oauth'));
			expect(get).not.toHaveBeenCalled();
		});

		it('reports a provider request failure without normalizing or returning a profile', () => {
			const error = { statusCode: 401, data: 'expired token' };
			const normalize = mocks.spyOn(strategy, 'normalizeIdentity');
			get.mockImplementation((_url, _token, callback) => callback(error, '{"login":"alice"}'));
			strategy.userProfile('token', done);
			expect(done).toHaveBeenCalledTimes(1);
			expect(get).toHaveBeenCalledWith(strategy.identityPath, 'token', expect.any(Function));
			expect(done).toHaveBeenCalledWith(JSON.stringify(error));
			expect(done.mock.calls[0][1]).toBeUndefined();
			expect(normalize).not.toHaveBeenCalled();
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
				expect(done).toHaveBeenCalledTimes(1);
				expect(get).toHaveBeenCalledTimes(1);
				expect(done).toHaveBeenCalledWith(
					expect.objectContaining({ message: expect.stringContaining('Failed to fetch identity from test') }),
				);
			});
		});

		['string', 'buffer'].forEach((format) => {
			it(`parses a ${format} response, normalizes it and includes the provider URL`, () => {
				const json = JSON.stringify({ sub: 'id', login: 'alice' });
				respondWith(format === 'string' ? json : Buffer.from(json));
				strategy.userProfile('token', done);
				expect(done).toHaveBeenCalledTimes(1);
				expect(get).toHaveBeenCalledWith('https://identity.example.com/profile', 'token', expect.any(Function));
				expect(done).toHaveBeenCalledWith(null, {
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
				expect(done).toHaveBeenCalledTimes(1);
				expect(get).toHaveBeenCalledTimes(1);
				expect(done).toHaveBeenCalledWith(
					expect.objectContaining({ message: expect.stringContaining(`Failed to parse identity from test at ${strategy.identityPath}.`) }),
				);
				expect((done.mock.calls[0][0] as Error).message).toContain(cause);
			});
		});

		['login', undefined].forEach((usernameField) => {
			it(`rejects a null identity with username mapping ${usernameField} without returning a profile`, () => {
				strategy = env.createStrategy({ usernameField });
				respondWith('null');
				strategy.userProfile('token', done);
				expect(get).toHaveBeenCalledTimes(1);
				expect(done).toHaveBeenCalledTimes(1);
				expect(done.mock.calls[0][0]).toBeInstanceOf(Error);
				expect(done.mock.calls[0][1]).toBeUndefined();
			});
		});
	});
});
