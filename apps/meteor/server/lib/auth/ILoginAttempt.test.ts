import { describe, it } from 'node:test';

import { expect } from 'chai';

import { isLoginAttempt } from './ILoginAttempt';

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

	describe('structural validation', () => {
		for (const field of ['type', 'allowed', 'methodName', 'methodArguments', 'connection']) {
			it(`rejects a payload missing ${field}`, () => {
				const { [field]: _omitted, ...payload } = attempt({ resume: 'token123' }) as Record<string, unknown>;
				expect(isLoginAttempt(payload)).to.be.false;
			});
		}

		it('rejects an empty methodArguments array', () => {
			expect(isLoginAttempt(attempt({}, { methodArguments: [] }))).to.be.false;
		});

		it('accepts a connection without clientAddress', () => {
			expect(isLoginAttempt(attempt({ resume: 'token123' }, { connection: {} }))).to.be.true;
		});

		it('accepts a connection with undefined or null clientAddress', () => {
			expect(isLoginAttempt(attempt({ resume: 'token123' }, { connection: { clientAddress: undefined } }))).to.be.true;
			expect(isLoginAttempt(attempt({ resume: 'token123' }, { connection: { clientAddress: null } }))).to.be.true;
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
});
