import { describe, it } from 'node:test';

import { expect } from 'chai';

import { getLoginOptions, getLoginUsername, isLoginAttempt } from './ILoginAttempt.js';
import type { ILoginAttempt } from './ILoginAttempt.js';

const password = { digest: 'abc123', algorithm: 'sha-256' };

const attempt = (methodArgument: Record<string, unknown>, overrides: Record<string, unknown> = {}) => ({
	type: 'password',
	allowed: true,
	user: { _id: 'uid', username: 'admin' },
	methodName: 'login',
	methodArguments: [methodArgument],
	connection: { clientAddress: '127.0.0.1' },
	...overrides,
});

describe('isLoginAttempt', () => {
	describe('valid payloads', () => {
		it('accepts a password login with username', () => {
			expect(isLoginAttempt(attempt({ user: { username: 'admin' }, password }))).to.be.true;
		});

		it('accepts a password login with user id', () => {
			expect(isLoginAttempt(attempt({ user: { id: 'uid' }, password }))).to.be.true;
		});

		it('accepts a password login with email', () => {
			expect(isLoginAttempt(attempt({ user: { email: 'a@b.com' }, password }))).to.be.true;
		});

		it('accepts a resume token login', () => {
			expect(isLoginAttempt(attempt({ resume: 'token123' }, { type: 'resume' }))).to.be.true;
		});

		it('accepts a CAS login with credentialToken', () => {
			expect(isLoginAttempt(attempt({ cas: { credentialToken: 'abc123' } }, { type: 'cas' }))).to.be.true;
		});

		it('accepts a TOTP login wrapping a password login', () => {
			expect(isLoginAttempt(attempt({ totp: { code: '123456', login: { user: { username: 'admin' }, password } } }))).to.be.true;
		});

		it('accepts a TOTP login wrapping an LDAP login', () => {
			const login = { ldap: true, username: 'admin', ldapPass: 'secret', ldapOptions: {} };
			expect(isLoginAttempt(attempt({ totp: { code: '123456', login } }, { type: 'ldap' }))).to.be.true;
		});

		it('accepts an LDAP login', () => {
			expect(isLoginAttempt(attempt({ ldap: true, username: 'admin', ldapPass: 'secret', ldapOptions: {} }, { type: 'ldap' }))).to.be.true;
		});

		it('accepts an LDAP login with a user selector as username', () => {
			const login = { ldap: true, username: { email: 'a@b.com' }, ldapPass: 'secret', ldapOptions: {} };
			expect(isLoginAttempt(attempt(login, { type: 'ldap' }))).to.be.true;
		});

		it('accepts a SAML login', () => {
			expect(isLoginAttempt(attempt({ saml: true, credentialToken: 'abc123' }, { type: 'saml' }))).to.be.true;
		});

		it('accepts an iframe login', () => {
			expect(isLoginAttempt(attempt({ iframe: true, token: 'abc123' }, { type: 'iframe' }))).to.be.true;
		});

		it('accepts a login token login', () => {
			expect(isLoginAttempt(attempt({ loginToken: 'abc123' }, { type: 'login-token' }))).to.be.true;
		});

		it('accepts an Apple login', () => {
			const login = { identityToken: 'abc123', fullName: { givenName: 'Rocket', familyName: 'Cat' } };
			expect(isLoginAttempt(attempt(login, { type: 'apple' }))).to.be.true;
		});

		it('accepts an Apple login of a returning user, whose name parts are null', () => {
			const login = { identityToken: 'abc123', email: null, fullName: { givenName: null, familyName: null } };
			expect(isLoginAttempt(attempt(login, { type: 'apple' }))).to.be.true;
		});

		it('accepts an Apple login with a null full name', () => {
			expect(isLoginAttempt(attempt({ identityToken: 'abc123', fullName: null }, { type: 'apple' }))).to.be.true;
		});

		it('accepts a rejected attempt without a user', () => {
			const { user: _omitted, ...payload } = attempt({ user: { username: 'admin' }, password }, { allowed: false });
			expect(isLoginAttempt(payload)).to.be.true;
		});

		it('accepts extra properties on the login options', () => {
			expect(isLoginAttempt(attempt({ user: { username: 'admin' }, password, foo: 'bar' }))).to.be.true;
		});

		it('accepts a password reset with token and new password', () => {
			expect(isLoginAttempt(attempt({}, { methodName: 'resetPassword', methodArguments: ['reset-token', 'new-password'] }))).to.be.true;
		});

		it('accepts a password reset with a hashed new password', () => {
			expect(isLoginAttempt(attempt({}, { methodName: 'resetPassword', methodArguments: ['reset-token', password] }))).to.be.true;
		});

		it('accepts a createUser with its options', () => {
			expect(isLoginAttempt(attempt({ username: 'admin', email: 'a@b.com', password }, { methodName: 'createUser' }))).to.be.true;
		});

		it('accepts an email verification with token', () => {
			expect(isLoginAttempt(attempt({}, { methodName: 'verifyEmail', methodArguments: ['verify-token'] }))).to.be.true;
		});
	});

	describe('injection payloads', () => {
		it('rejects an operator as an Apple name part', () => {
			const login = { identityToken: 'abc123', fullName: { givenName: { $ne: null }, familyName: null } };
			expect(isLoginAttempt(attempt(login, { type: 'apple' }))).to.be.false;
		});

		it('rejects a $regex operator as username', () => {
			expect(isLoginAttempt(attempt({ user: { username: { $regex: '.*' } }, password }))).to.be.false;
		});

		it('rejects a $gt operator as username', () => {
			expect(isLoginAttempt(attempt({ user: { username: { $gt: '' } }, password }))).to.be.false;
		});

		it('rejects a $ne operator as username', () => {
			expect(isLoginAttempt(attempt({ user: { username: { $ne: '' } }, password }))).to.be.false;
		});

		it('rejects an array as username', () => {
			expect(isLoginAttempt(attempt({ user: { username: ['admin'] }, password }))).to.be.false;
		});

		it('rejects an operator object as user id', () => {
			expect(isLoginAttempt(attempt({ user: { id: { $ne: '' } }, password }))).to.be.false;
		});

		it('rejects an operator object as email', () => {
			expect(isLoginAttempt(attempt({ user: { email: { $ne: '' } }, password }))).to.be.false;
		});

		it('rejects extra properties on the user sub-object', () => {
			expect(isLoginAttempt(attempt({ user: { username: 'admin', $where: '1' }, password }))).to.be.false;
		});

		it('rejects an operator object as CAS credentialToken', () => {
			expect(isLoginAttempt(attempt({ cas: { credentialToken: { $gt: '' } } }, { type: 'cas' }))).to.be.false;
		});

		it('rejects extra properties on the CAS sub-object', () => {
			expect(isLoginAttempt(attempt({ cas: { credentialToken: 'abc', $where: '1' } }, { type: 'cas' }))).to.be.false;
		});
	});

	describe('options per login handler', () => {
		it('rejects options no login handler takes', () => {
			expect(isLoginAttempt(attempt({ token: 'abc123' }))).to.be.false;
		});

		it('rejects a CAS login without a credential token', () => {
			expect(isLoginAttempt(attempt({ cas: true }, { type: 'cas' }))).to.be.false;
		});

		it('rejects a password login without a user', () => {
			expect(isLoginAttempt(attempt({ password }))).to.be.false;
		});

		it('rejects a user selector with more than one key', () => {
			expect(isLoginAttempt(attempt({ user: { username: 'admin', email: 'a@b.com' }, password }))).to.be.false;
		});

		it('rejects a hashed password with an unknown algorithm', () => {
			expect(isLoginAttempt(attempt({ user: { username: 'admin' }, password: { digest: 'abc123', algorithm: 'md5' } }))).to.be.false;
		});

		it('rejects a TOTP login without the wrapped login', () => {
			expect(isLoginAttempt(attempt({ totp: { code: '123456' } }))).to.be.false;
		});

		it('rejects an operator object inside the wrapped login of a TOTP login', () => {
			const login = { user: { username: { $ne: '' } }, password };
			expect(isLoginAttempt(attempt({ totp: { code: '123456', login } }))).to.be.false;
		});

		it('rejects an LDAP login whose username is an operator object', () => {
			const login = { ldap: true, username: { $ne: '' }, ldapPass: 'secret', ldapOptions: {} };
			expect(isLoginAttempt(attempt(login, { type: 'ldap' }))).to.be.false;
		});

		it('rejects a SAML login whose credential token is an operator object', () => {
			expect(isLoginAttempt(attempt({ saml: true, credentialToken: { $ne: '' } }, { type: 'saml' }))).to.be.false;
		});

		it('rejects a login token that is an operator object', () => {
			expect(isLoginAttempt(attempt({ loginToken: { $ne: '' } }, { type: 'login-token' }))).to.be.false;
		});
	});

	describe('arguments per method', () => {
		it('rejects an unknown method', () => {
			expect(isLoginAttempt(attempt({ resume: 'token123' }, { methodName: 'somethingElse' }))).to.be.false;
		});

		it('rejects a login whose options are a string', () => {
			expect(isLoginAttempt(attempt({}, { methodArguments: ['token123'] }))).to.be.false;
		});

		it('rejects a createUser whose options are a string', () => {
			expect(isLoginAttempt(attempt({}, { methodName: 'createUser', methodArguments: ['admin'] }))).to.be.false;
		});

		it('rejects a password reset whose new password is a number', () => {
			expect(isLoginAttempt(attempt({}, { methodName: 'resetPassword', methodArguments: ['reset-token', 42] }))).to.be.false;
		});

		it('rejects a password reset whose hashed password has no algorithm', () => {
			const methodArguments = ['reset-token', { digest: 'abc123' }];
			expect(isLoginAttempt(attempt({}, { methodName: 'resetPassword', methodArguments }))).to.be.false;
		});

		it('rejects an email verification without the token', () => {
			expect(isLoginAttempt(attempt({}, { methodName: 'verifyEmail', methodArguments: [] }))).to.be.false;
		});

		it('rejects a password reset without the new password', () => {
			expect(isLoginAttempt(attempt({}, { methodName: 'resetPassword', methodArguments: ['reset-token'] }))).to.be.false;
		});

		it('rejects a password reset whose token is an operator object', () => {
			expect(isLoginAttempt(attempt({}, { methodName: 'resetPassword', methodArguments: [{ $ne: '' }, 'new-password'] }))).to.be.false;
		});

		it('rejects an email verification whose token is an operator object', () => {
			expect(isLoginAttempt(attempt({}, { methodName: 'verifyEmail', methodArguments: [{ $ne: '' }] }))).to.be.false;
		});

		it('rejects an email verification with extra arguments', () => {
			expect(isLoginAttempt(attempt({}, { methodName: 'verifyEmail', methodArguments: ['verify-token', 'extra'] }))).to.be.false;
		});
	});

	describe('structural validation', () => {
		for (const field of ['type', 'allowed', 'methodName', 'methodArguments', 'connection']) {
			it(`rejects a payload missing ${field}`, () => {
				const { [field]: _omitted, ...payload } = attempt({ resume: 'token123' }) as Record<string, unknown>;
				expect(isLoginAttempt(payload)).to.be.false;
			});
		}

		it('rejects a non-object login argument', () => {
			expect(isLoginAttempt(attempt({}, { methodArguments: [42] }))).to.be.false;
		});

		it('rejects an empty methodArguments array', () => {
			expect(isLoginAttempt(attempt({}, { methodArguments: [] }))).to.be.false;
		});

		it('rejects a connection without clientAddress', () => {
			expect(isLoginAttempt(attempt({ resume: 'token123' }, { connection: {} }))).to.be.false;
		});

		it('rejects a non-string clientAddress', () => {
			expect(isLoginAttempt(attempt({ resume: 'token123' }, { connection: { clientAddress: { $ne: '' } } }))).to.be.false;
		});

		it('rejects a non-boolean allowed', () => {
			expect(isLoginAttempt(attempt({ resume: 'token123' }, { allowed: 'true' }))).to.be.false;
		});

		it('rejects a non-string type', () => {
			expect(isLoginAttempt(attempt({ resume: 'token123' }, { type: 1 }))).to.be.false;
		});

		it('rejects allowed: true without a user', () => {
			const { user: _omitted, ...payload } = attempt({ user: { username: 'admin' }, password });
			expect(isLoginAttempt(payload)).to.be.false;
		});

		it('accepts allowed: false without a user', () => {
			const { user: _omitted, ...payload } = attempt({ resume: 'token123' }, { allowed: false });
			expect(isLoginAttempt(payload)).to.be.true;
		});
	});

	describe('getLoginUsername', () => {
		it('returns the username of a password login', () => {
			const login = attempt({ user: { username: 'admin' }, password }) as unknown as ILoginAttempt;
			expect(getLoginUsername(login)).to.equal('admin');
		});

		it('returns undefined for a password login by email', () => {
			const login = attempt({ user: { email: 'a@b.com' }, password }) as unknown as ILoginAttempt;
			expect(getLoginUsername(login)).to.be.undefined;
		});

		it('returns undefined for a resume login', () => {
			const login = attempt({ resume: 'token123' }) as unknown as ILoginAttempt;
			expect(getLoginUsername(login)).to.be.undefined;
		});

		it('returns undefined when the username is not a string, whatever the login shape', () => {
			for (const options of [
				{ resume: 'token123', user: { username: {} } },
				{ loginToken: 'token123', user: { username: ['admin'] } },
				{ resume: 'token123', user: { username: 42 } },
				{ resume: 'token123', user: 'admin' },
			]) {
				expect(getLoginUsername(attempt(options) as unknown as ILoginAttempt)).to.be.undefined;
			}
		});
	});

	describe('getLoginOptions', () => {
		it('returns the options of a login', () => {
			const login = attempt({ resume: 'token123' }) as unknown as ILoginAttempt;
			expect(getLoginOptions(login)).to.deep.equal({ resume: 'token123' });
		});

		it('returns undefined for a createUser', () => {
			const login = attempt({ username: 'admin' }, { methodName: 'createUser' }) as unknown as ILoginAttempt;
			expect(getLoginOptions(login)).to.be.undefined;
		});

		it('returns undefined for a password reset', () => {
			const login = attempt(
				{},
				{ methodName: 'resetPassword', methodArguments: ['reset-token', 'new-password'] },
			) as unknown as ILoginAttempt;
			expect(getLoginOptions(login)).to.be.undefined;
		});

		it('returns undefined for an email verification', () => {
			const login = attempt({}, { methodName: 'verifyEmail', methodArguments: ['verify-token'] }) as unknown as ILoginAttempt;
			expect(getLoginOptions(login)).to.be.undefined;
		});
	});
});
