import { createRequire } from 'node:module';
import { after, before, beforeEach, describe, it } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import { SHA256 } from '@rocket.chat/sha256';
import bcrypt from 'bcrypt';
import { expect } from 'chai';
import sinon from 'sinon';

import { passwordLoginHandler } from './passwordHandler.js';
import { LoginValidationError } from './schemas.js';

const { mockModel } = createRequire(import.meta.url)('@rocket.chat/models/testing') as typeof import('@rocket.chat/models/testing');

const findOneById = sinon.stub();
const findOneByUsernameIgnoringCase = sinon.stub();
const findOneByEmailAddress = sinon.stub();
const setBcryptPasswordHash = sinon.stub();
const onError = sinon.stub();
const context = { onError, loginExpirationInDays: undefined };

const password = 'correct horse';
const digest = SHA256(password);
const flush = () => new Promise((resolve) => setImmediate(resolve));

const rejection = (result: unknown) =>
	Promise.resolve(result).then(
		() => expect.fail('expected a rejection'),
		(error: unknown) => error,
	);

const expectCredentialsError = (error: unknown) =>
	expect(error)
		.to.be.instanceOf(ClientSafeError)
		.and.include({ error: 403, reason: 'Something went wrong. Please check your credentials.' });

describe('password login handler', () => {
	let hashCost10: string;
	let hashCost4: string;

	before(async () => {
		mockModel('Users', { findOneById, findOneByUsernameIgnoringCase, findOneByEmailAddress, setBcryptPasswordHash });
		[hashCost10, hashCost4] = await Promise.all([bcrypt.hash(digest, 10), bcrypt.hash(digest, 4)]);
	});

	beforeEach(() => {
		[findOneById, findOneByUsernameIgnoringCase, findOneByEmailAddress, setBcryptPasswordHash, onError].forEach((stub) => stub.reset());
		findOneByUsernameIgnoringCase.resolves({ _id: 'user-id', services: { password: { bcrypt: hashCost10 } } });
	});

	after(() => sinon.restore());

	it('leaves requests without a password to the other handlers', async () => {
		expect(await passwordLoginHandler({ user: { username: 'john' }, password: '' }, context)).to.be.undefined;
		expect(findOneByUsernameIgnoringCase.called).to.be.false;
	});

	it('logs in with the plaintext password or its digest', async () => {
		expect(await passwordLoginHandler({ user: { username: 'john' }, password }, context)).to.deep.equal({ userId: 'user-id' });
		expect(await passwordLoginHandler({ user: { username: 'john' }, password: { digest, algorithm: 'sha-256' } }, context)).to.deep.equal({
			userId: 'user-id',
		});
		expect(findOneByUsernameIgnoringCase.alwaysCalledWithExactly('john')).to.be.true;
	});

	it('rejects an uppercase digest of the right password', async () => {
		const result = await passwordLoginHandler(
			{ user: { username: 'john' }, password: { digest: digest.toUpperCase(), algorithm: 'sha-256' } },
			context,
		);

		expect(result).to.have.property('userId', 'user-id');
		expectCredentialsError(result?.error);
	});

	it('hashes plaintext with @rocket.chat/sha256, non-BMP included', async () => {
		const nonBmp = `${password}\u{1F600}\u{1D49C}`;
		const utf8Sha256OfNonBmp = 'fa01d0af5e0bb74868ef5c034dae90245971f5d544d7e0400dd36cdbcb1c09bf';
		findOneByUsernameIgnoringCase.resolves({ _id: 'user-id', services: { password: { bcrypt: await bcrypt.hash(SHA256(nonBmp), 4) } } });

		expect(await passwordLoginHandler({ user: { username: 'john' }, password: nonBmp }, context)).to.deep.equal({ userId: 'user-id' });
		expect(SHA256(nonBmp)).to.not.equal(utf8Sha256OfNonBmp);
	});

	it('returns { userId, error } on a wrong password', async () => {
		const result = await passwordLoginHandler({ user: { username: 'john' }, password: 'wrong' }, context);

		expect(result).to.have.all.keys('userId', 'error');
		expect(result).to.have.property('userId', 'user-id');
		expectCredentialsError(result?.error);
	});

	it('throws the ambiguous error for an unknown user or a user with no bcrypt hash, argon2 included', async () => {
		findOneByUsernameIgnoringCase.resolves(null);
		expectCredentialsError(await rejection(passwordLoginHandler({ user: { username: 'john' }, password }, context)));

		findOneByUsernameIgnoringCase.resolves({ _id: 'user-id', services: { password: { argon2: '$argon2id$v=19$m=65536,t=3,p=4$abc' } } });
		expectCredentialsError(await rejection(passwordLoginHandler({ user: { username: 'john' }, password }, context)));
	});

	it('fails for an unknown key, code null, two user fields, a short digest or a 257-character password', async () => {
		const invalidOptions = [
			{ user: { username: 'john' }, password, unknown: true },
			{ user: { username: 'john' }, password, code: null },
			{ user: { username: 'john' }, password, code: '' },
			{ user: { username: 'john', email: 'john@example.com' }, password },
			{ user: {}, password },
			{ user: { username: '' }, password },
			{ user: { username: 'john' }, password: { digest: digest.slice(1), algorithm: 'sha-256' } },
			{ user: { username: 'john' }, password: { digest, algorithm: 'sha-1' } },
			{ user: { username: 'john' }, password: { digest, algorithm: 'sha-256', extra: 1 } },
			{ user: { username: 'john' }, password: 'a'.repeat(257) },
			{ user: { username: 'john' }, password: '\u{1F600}'.repeat(129) },
		];

		for await (const options of invalidOptions) {
			expect(await rejection(passwordLoginHandler(options, context))).to.be.instanceOf(LoginValidationError);
		}
		expect(findOneByUsernameIgnoringCase.called).to.be.false;
		expect(await passwordLoginHandler({ user: { username: 'john' }, password: 'a'.repeat(256), code: '123456' }, context)).to.have.property(
			'error',
		);
		expect(
			await passwordLoginHandler(
				{ user: { username: 'john' }, password: { digest: '\u{1F600}'.repeat(32), algorithm: 'sha-256' } },
				context,
			),
		).to.have.property('error');
	});

	it('trims the email before the lookup', async () => {
		findOneByEmailAddress.resolves({ _id: 'user-id', services: { password: { bcrypt: hashCost10 } } });

		expect(await passwordLoginHandler({ user: { email: '  john@example.com\t' }, password }, context)).to.deep.equal({ userId: 'user-id' });
		expect(findOneByEmailAddress.calledOnceWithExactly('john@example.com')).to.be.true;
	});

	it('trims the username but not the id', async () => {
		findOneById.resolves(null);

		await passwordLoginHandler({ user: { username: ' john ' }, password }, context);
		await rejection(passwordLoginHandler({ user: { id: ' user-id ' }, password }, context));

		expect(findOneByUsernameIgnoringCase.calledOnceWithExactly('john')).to.be.true;
		expect(findOneById.calledOnceWithExactly(' user-id ')).to.be.true;
	});

	it('treats a username of only spaces as an unknown user', async () => {
		expectCredentialsError(await rejection(passwordLoginHandler({ user: { username: '   ' }, password }, context)));
		expect(findOneByUsernameIgnoringCase.called).to.be.false;
	});

	it('fails for an EJSON Date where an object is expected, with no .error on the thrown error', async () => {
		const dateOptions = Object.assign(new Date(0), { user: { username: 'john' }, password });

		for await (const options of [
			dateOptions,
			{ user: new Date(0), password },
			{ user: { email: new Date(0) }, password },
			{ user: { username: 'john' }, password: new Date(0) },
		]) {
			const error = await rejection(passwordLoginHandler(options, context));
			expect(error).to.be.instanceOf(LoginValidationError).and.not.have.property('error');
		}
		expect(findOneByUsernameIgnoringCase.called).to.be.false;
	});

	it('leaves a hash of cost 10 alone', async () => {
		await passwordLoginHandler({ user: { username: 'john' }, password }, context);
		await flush();

		expect(setBcryptPasswordHash.called).to.be.false;
	});

	it('rehashes the digest as sent with cost 10 after returning, and reports a failure', async () => {
		findOneByUsernameIgnoringCase.resolves({ _id: 'user-id', services: { password: { bcrypt: hashCost4 } } });
		const written = Promise.withResolvers<[string, string]>();
		setBcryptPasswordHash.callsFake(async (userId: string, hash: string) => written.resolve([userId, hash]));

		expect(await passwordLoginHandler({ user: { username: 'john' }, password: { digest, algorithm: 'sha-256' } }, context)).to.deep.equal({
			userId: 'user-id',
		});
		expect(setBcryptPasswordHash.called).to.be.false;

		const [userId, hash] = await written.promise;
		expect(userId).to.equal('user-id');
		expect(bcrypt.getRounds(hash)).to.equal(10);
		expect(await bcrypt.compare(digest, hash)).to.be.true;

		const error = new Error('write failed');
		const reported = Promise.withResolvers<void>();
		setBcryptPasswordHash.reset();
		setBcryptPasswordHash.rejects(error);
		onError.callsFake(() => reported.resolve());

		await passwordLoginHandler({ user: { username: 'john' }, password }, context);
		await reported.promise;

		expect(onError.calledOnceWithExactly('Exception in defer callback', error)).to.be.true;
	});
});
