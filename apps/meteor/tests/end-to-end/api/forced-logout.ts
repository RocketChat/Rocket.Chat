import { after, before, describe, it } from 'node:test';

import type { IUser } from '@rocket.chat/core-typings';
import { expect } from 'chai';

import { api, credentials, getCredentials, request } from '../../data/api-data';
import type { DdpSession } from '../../data/ddp.helper';
import { closeDdpSessions, openDdpSession } from '../../data/ddp.helper';
import { retry } from '../../data/retry';
import { password } from '../../data/user';
import type { TestUser } from '../../data/users.helper';
import { createUser, deleteUser, login } from '../../data/users.helper';
import { IS_EE } from '../../e2e/config/constants';

const closesWithin = (session: DdpSession, ms: number) =>
	Promise.race([session.closed.then(() => true), new Promise<boolean>((resolve) => setTimeout(() => resolve(false), ms))]);

describe('[Forced logout of DDP sessions]', () => {
	let user: TestUser<IUser>;

	const openUserSession = async () => openDdpSession((await login(user.username, password))['X-Auth-Token']);

	before((_t, done) => getCredentials(done));

	before(async () => {
		user = await createUser();
	});

	after(async () => {
		closeDdpSessions();
		await deleteUser(user);
	});

	(IS_EE ? it : it.skip)('closes only the session an admin logs out', async () => {
		const target = await openUserSession();
		const other = await openUserSession();

		await retry(
			'the session record is written after the login answers',
			async () => {
				await request.get(api('sessions/info.admin')).set(credentials).query({ sessionId: target.id }).expect(200);
			},
			{ retries: 20, delayMs: 250 },
		);

		await request.post(api('sessions/logout')).set(credentials).send({ sessionId: target.id }).expect(200);

		expect(await closesWithin(target, 5000)).to.equal(true);
		expect(await closesWithin(other, 500)).to.equal(false);
	});

	it('closes every session of a user whose E2E key an admin resets', async () => {
		const first = await openUserSession();
		const second = await openUserSession();

		await request.post(api('users.resetE2EKey')).set(credentials).send({ userId: user._id }).expect(200);

		expect(await closesWithin(first, 5000)).to.equal(true);
		expect(await closesWithin(second, 5000)).to.equal(true);
	});
});
