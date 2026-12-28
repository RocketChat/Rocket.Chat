import { after, before, beforeEach, describe, it } from 'node:test';

import type { IUser } from '@rocket.chat/core-typings';
import { expect } from 'chai';

import { api, getCredentials, request } from '../../data/api-data';
import type { DdpSession } from '../../data/ddp.helper';
import { closeDdpSessions, openDdpSession } from '../../data/ddp.helper';
import { updateSetting } from '../../data/permissions.helper';
import { password } from '../../data/user';
import type { TestUser } from '../../data/users.helper';
import { createUser, deleteUser, login } from '../../data/users.helper';

describe('[Status set over the DDP socket]', () => {
	let user: TestUser<IUser>;
	let userCredentials: Awaited<ReturnType<typeof login>>;
	let session: DdpSession;

	const ownStatus = async () => {
		const { body } = await request.get(api('me')).set(userCredentials).expect(200);
		return { statusDefault: body.statusDefault, statusText: body.statusText };
	};

	before((_t, done) => getCredentials(done));

	before(async () => {
		user = await createUser();
		userCredentials = await login(user.username, password);
		session = await openDdpSession(userCredentials['X-Auth-Token']);
	});

	beforeEach(async () => {
		await updateSetting('Accounts_AllowUserStatusMessageChange', true);
		await updateSetting('Accounts_AllowInvisibleStatusOption', true);
	});

	after(async () => {
		closeDdpSessions();
		await updateSetting('Accounts_AllowUserStatusMessageChange', true);
		await updateSetting('Accounts_AllowInvisibleStatusOption', true);
		await deleteUser(user);
	});

	it('sets the status and message the user chose', async () => {
		const { error } = await session.call('setUserStatus', 'busy', 'In a meeting');

		expect(error).to.equal(undefined);
		expect(await ownStatus()).to.deep.equal({ statusDefault: 'busy', statusText: 'In a meeting' });
	});

	it('refuses a status message when status messages are disabled', async () => {
		await updateSetting('Accounts_AllowUserStatusMessageChange', false);

		const { error } = await session.call('setUserStatus', 'away', 'Not allowed');

		expect(error?.error).to.equal('error-not-allowed');
		expect((await ownStatus()).statusText).to.not.equal('Not allowed');
	});

	it('refuses the invisible status when it is disabled', async () => {
		await updateSetting('Accounts_AllowInvisibleStatusOption', false);

		const { error } = await session.call('setUserStatus', 'offline', '');

		expect(error?.error).to.equal('error-status-not-allowed');
		expect((await ownStatus()).statusDefault).to.not.equal('offline');
	});

	it('refuses a status that is not one a client can choose', async () => {
		expect((await session.call('setUserStatus', 'not-a-status', '')).error?.error).to.equal('error-invalid-status');
		expect((await session.call('setUserStatus', { nested: 'object' }, '')).error?.error).to.equal('error-invalid-status');
	});
});
