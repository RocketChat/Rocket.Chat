import type { IMatrixLoginBinding } from '@rocket.chat/core-typings';
import { MongoClient } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server-core';

import { UsersRaw } from './Users';

const cutoff = new Date('2026-03-01T00:00:00Z');
const binding = { deviceId: 'DEVICE', userId: '@alice:example.org', publicKey: 'key' };
const other = { ...binding, deviceId: 'OTHER', publicKey: 'other-key' };
const expired = { hashedToken: 'expired', when: new Date(+cutoff - 1), matrixDevice: binding };
const fresh = { hashedToken: 'fresh', when: cutoff };
const pat = { hashedToken: 'pat', type: 'personalAccessToken', createdAt: expired.when };

describe('Matrix login binding ownership', () => {
	let mongo: MongoMemoryServer;
	let client: MongoClient;
	let users: UsersRaw;

	beforeAll(async () => {
		mongo = await MongoMemoryServer.create();
		client = await MongoClient.connect(mongo.getUri());
		users = new UsersRaw(client.db());
		await users.createIndexes();
	});

	afterEach(async () => {
		await users.removeById('alice');
	});

	afterAll(async () => {
		await client?.close();
		await mongo?.stop();
	});

	async function seed(loginTokens: Record<string, unknown>[], matrixSuspended?: IMatrixLoginBinding[], active = true) {
		await client
			.db()
			.collection<{ _id: string; [key: string]: unknown }>('users')
			.insertOne({
				_id: 'alice',
				active,
				roles: ['user'],
				createdAt: expired.when,
				services: { resume: { loginTokens, ...(matrixSuspended && { matrixSuspended }) } },
			});
	}

	const readResume = async () => (await users.findOneById('alice'))?.services?.resume;

	it('parks only binding fields, removes legacy and unenrolled expired logins, and keeps PATs and the cutoff login', async () => {
		const stampedPat = { ...pat, when: expired.when };
		await seed(
			[
				{ ...expired, when: +expired.when, twoFactorAuthorizedHash: 'secret', matrixDevice: { ...binding, hashedToken: 'secret' } },
				{ hashedToken: 'unenrolled', when: expired.when },
				fresh,
				pat,
				stampedPat,
			],
			[other],
		);
		await users.removeLoginTokensOlderThan(cutoff);
		await users.removeLoginTokensOlderThan(cutoff);
		expect(await readResume()).toEqual({ loginTokens: [fresh, pat, stampedPat], matrixSuspended: [other, binding] });
	});

	it('does not add suspension state for an unenrolled account', async () => {
		await seed([
			{ hashedToken: 'plain', when: expired.when },
			{ ...expired, matrixDevice: { deviceId: binding.deviceId, userId: binding.userId } },
		]);
		await users.removeLoginTokensOlderThan(cutoff);
		expect(await readResume()).toEqual({ loginTokens: [] });
	});

	it('enrolls a fresh login once without overwriting another owner or taking a suspended device', async () => {
		const next = { ...fresh, hashedToken: 'next' };
		await seed([fresh, next], [other]);
		expect((await users.enrollMatrixLogin('alice', 'fresh', binding, cutoff)).modifiedCount).toBe(1);
		expect((await users.enrollMatrixLogin('alice', 'fresh', { ...binding, deviceId: 'THIRD' }, cutoff)).matchedCount).toBe(0);
		expect((await users.enrollMatrixLogin('alice', 'next', binding, cutoff)).matchedCount).toBe(0);
		expect((await users.enrollMatrixLogin('alice', 'next', other, cutoff)).matchedCount).toBe(0);
		expect(await readResume()).toEqual({ loginTokens: [{ ...fresh, matrixDevice: binding }, next], matrixSuspended: [other] });
	});

	it.each([false, true])('transfers exactly once across competing fresh logins (swept: %s)', async (swept) => {
		const next = { hashedToken: 'next', when: +cutoff };
		await seed([expired, fresh, next, pat], [other]);
		if (swept) {
			await users.removeLoginTokensOlderThan(cutoff);
		}
		for (const wrong of [
			{ ...binding, userId: '@mallory:example.org' },
			{ ...binding, publicKey: 'wrong' },
		]) {
			expect((await users.resumeMatrixLogin('alice', 'fresh', wrong, cutoff)).matchedCount).toBe(0);
		}
		const results = await Promise.all(
			[fresh, next].map(({ hashedToken }) => users.resumeMatrixLogin('alice', hashedToken, binding, cutoff)),
		);
		expect(results.map(({ modifiedCount }) => modifiedCount).sort()).toEqual([0, 1]);
		const winner = results[0].modifiedCount ? fresh : next;
		expect(await readResume()).toEqual({
			loginTokens: [...[fresh, next].map((token) => (token === winner ? { ...token, matrixDevice: binding } : token)), pat],
			matrixSuspended: [other],
		});
	});

	it.each<[string, Record<string, unknown>[], boolean]>([
		['missing', [], true],
		['expired', [{ ...fresh, when: expired.when }], true],
		['PAT', [{ ...fresh, type: 'personalAccessToken' }], true],
		['already bound', [{ ...fresh, matrixDevice: other }], true],
		['inactive', [fresh], false],
		['ambiguous token', [fresh, { ...fresh, when: expired.when }], true],
	])('rejects a %s target login for both enrollment and transfer', async (_label, target, active) => {
		await seed([...target, { ...fresh, hashedToken: 'unrelated' }], [binding], active);
		expect((await users.enrollMatrixLogin('alice', 'fresh', { ...binding, deviceId: 'NEW' }, cutoff)).matchedCount).toBe(0);
		expect((await users.resumeMatrixLogin('alice', 'fresh', binding, cutoff)).matchedCount).toBe(0);
	});

	it.each([
		{ ...expired, when: cutoff },
		{ ...expired, when: +cutoff },
		{ ...expired, type: 'personalAccessToken' },
	])('does not transfer from a live source or PAT (%#)', async (owner) => {
		await seed([owner, fresh]);
		expect((await users.resumeMatrixLogin('alice', 'fresh', binding, cutoff)).matchedCount).toBe(0);
		expect(await readResume()).toEqual({ loginTokens: [owner, fresh] });
	});

	it('preserves one owner when cleanup races with transfer', async () => {
		await seed([{ ...expired, when: +expired.when }, fresh]);
		const [, transfer] = await Promise.all([
			users.removeLoginTokensOlderThan(cutoff),
			users.resumeMatrixLogin('alice', 'fresh', binding, cutoff),
		]);
		expect(transfer.modifiedCount).toBe(1);
		expect(await readResume()).toEqual({ loginTokens: [{ ...fresh, matrixDevice: binding }], matrixSuspended: [] });
	});

	it('does not take a device from a live login even if there is a stale duplicate suspension', async () => {
		await seed([fresh, { ...expired, when: cutoff }], [binding]);
		expect((await users.resumeMatrixLogin('alice', 'fresh', binding, cutoff)).matchedCount).toBe(0);
	});

	it('prunes only the specified suspended device', async () => {
		await seed([fresh], [other, binding]);
		await users.removeSuspendedMatrixDevice('alice', binding.deviceId);
		expect(await readResume()).toEqual({ loginTokens: [fresh], matrixSuspended: [other] });
	});

	it.each<[string, () => Promise<unknown>]>([
		['targeted logout', () => users.unsetOneLoginToken('alice', 'expired')],
		['session limit', () => users.removeOlderResumeTokensByUserId('alice', cutoff)],
	])('revokes only the targeted login on %s', async (_label, invalidate) => {
		await seed([{ ...expired, when: +expired.when }, fresh], [other]);
		await invalidate();
		await users.removeLoginTokensOlderThan(cutoff);
		expect(await readResume()).toEqual({ loginTokens: [fresh], matrixSuspended: [other] });
	});

	it.each<[string, () => Promise<unknown>]>([
		['logout all', () => users.unsetLoginTokens('alice')],
		['logout others', () => users.removeNonLoginTokensExcept('alice', 'fresh')],
		['logout non-PATs', () => users.removeNonPATLoginTokensExcept('alice', 'fresh')],
		['password reset', () => users.resetPasswordAndSetRequirePasswordChange('alice', true, 'reset')],
		['deactivation', () => users.setUserActive('alice', false)],
		['idle deactivation', () => users.setActiveNotLoggedInAfterWithRole(cutoff)],
	])('does not leave reclaimable devices after %s', async (_label, invalidate) => {
		await seed([expired, fresh], [other]);
		await invalidate();
		await users.setUserActive('alice', true);
		await users.removeLoginTokensOlderThan(cutoff);
		expect((await readResume())?.matrixSuspended ?? []).toEqual([]);
	});
});
