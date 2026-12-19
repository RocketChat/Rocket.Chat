import { describe, it } from 'node:test';

import { expect } from 'chai';

import { getLoginOptions, isLoginAttempt } from './ILoginAttempt';
import type { ILoginAttempt } from './ILoginAttempt';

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

		it('accepts a CAS login with boolean', () => {
			expect(isLoginAttempt(attempt({ cas: true }, { type: 'cas' }))).to.be.true;
		});

		it('accepts a CAS login with credentialToken', () => {
			expect(isLoginAttempt(attempt({ cas: { credentialToken: 'abc123' } }, { type: 'cas' }))).to.be.true;
		});

		it('accepts a TOTP login', () => {
			expect(isLoginAttempt(attempt({ totp: { code: '123456' } }))).to.be.true;
		});

		it('accepts a rejected attempt without a user', () => {
			const { user: _omitted, ...payload } = attempt({ user: { username: 'admin' }, password }, { allowed: false });
			expect(isLoginAttempt(payload)).to.be.true;
		});

		it('accepts extra properties on methodArguments', () => {
			expect(isLoginAttempt(attempt({ ldap: true, ldapOptions: { foo: 'bar' }, saml: true }))).to.be.true;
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

	describe('getLoginOptions', () => {
		it('returns the options of a login', () => {
			const login = attempt({ user: { username: 'admin' }, password }) as unknown as ILoginAttempt;
			expect(getLoginOptions(login)?.user?.username).to.equal('admin');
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
