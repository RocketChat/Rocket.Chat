import { randomUUID } from 'node:crypto';
import { after, afterEach, before, describe, it } from 'node:test';

import type { ICredentialToken, ISetting, IUser } from '@rocket.chat/core-typings';
import { expect } from 'chai';

import { getCredentials, request } from '../../data/api-data';
import { withDatabase } from '../../data/database.helper';
import { getSettingValueById, updateSetting } from '../../data/permissions.helper';
import { createUser, deleteUserIfExists } from '../../data/users.helper';

const closePopupPage = '<html><head><script>window.close()</script></head></html>';

const storeCredential = (userInfo: ICredentialToken['userInfo'], expireAt = new Date(Date.now() + 60_000)) =>
	withDatabase(async (db) => {
		const credentialToken = randomUUID();
		await db
			.collection<ICredentialToken>('rocketchat_credential_tokens')
			.insertOne({ _id: credentialToken, userInfo, expireAt } as ICredentialToken);
		return credentialToken;
	});

const findCredential = (credentialToken: string) =>
	withDatabase((db) => db.collection<ICredentialToken>('rocketchat_credential_tokens').findOne({ _id: credentialToken }));

const findUserByUsername = (username: string) => withDatabase((db) => db.collection<IUser>('users').findOne({ username }));

const loginWithCAS = (credentialToken: string) => request.post('/api/v1/login').send({ cas: { credentialToken } });

const casSettings = [
	'CAS_enabled',
	'CAS_base_url',
	'CAS_version',
	'CAS_trust_username',
	'CAS_Creation_User_Enabled',
	'CAS_Sync_User_Data_Enabled',
	'CAS_Sync_User_Data_FieldMap',
];

describe('[CAS]', () => {
	const createdUserIds = new Set<string>();
	const originalSettings = new Map<string, ISetting['value']>();

	const restoreSettings = (settings: string[]) =>
		Promise.all(settings.map((setting) => updateSetting(setting, originalSettings.get(setting) ?? null)));

	const loginAsNewUser = async (credentialToken: string) => {
		const res = await loginWithCAS(credentialToken);
		expect(res.status).to.equal(200);
		createdUserIds.add(res.body.data.userId);
		return res;
	};

	before((_t, done) => getCredentials(done));

	before(async () => {
		for (const setting of casSettings) {
			originalSettings.set(setting, await getSettingValueById(setting));
		}
	});

	after(async () => {
		await Promise.all([...createdUserIds].map((_id) => deleteUserIfExists({ _id })));
		await restoreSettings(casSettings);
	});

	it('should answer GET /_cas/:credentialToken with the page that closes the login popup', async () => {
		const res = await request
			.get(`/_cas/${randomUUID()}`)
			.query({ ticket: 'ST-1' })
			.expect(200)
			.expect('Content-Type', /text\/html/);

		expect(res.text).to.equal(closePopupPage);
	});

	it('should close the login popup without a credential when the ticket is missing', async () => {
		await request
			.get(`/_cas/${randomUUID()}`)
			.expect('Content-Type', /text\/html/)
			.expect(200, closePopupPage);
	});

	it('should close the login popup without a credential when the service token is missing', async () => {
		await request
			.get('/_cas')
			.expect('Content-Type', /text\/html/)
			.expect(200, closePopupPage);
	});

	describe('POST /api/v1/login with a CAS credential token', () => {
		before(async () => {
			await updateSetting('CAS_enabled', true);
		});

		afterEach(() =>
			restoreSettings([
				'CAS_version',
				'CAS_trust_username',
				'CAS_Creation_User_Enabled',
				'CAS_Sync_User_Data_Enabled',
				'CAS_Sync_User_Data_FieldMap',
			]),
		);

		it('should create a user for a new CAS username and log them in', async () => {
			const username = `cas-user-${Date.now()}`;
			const credentialToken = await storeCredential({ username });

			const res = await loginAsNewUser(credentialToken);

			expect(res.body).to.have.nested.property('data.authToken').that.is.a('string');
			const user = await findUserByUsername(username);
			expect(user).to.have.property('_id', res.body.data.userId);
			expect(user).to.have.nested.property('services.cas.external_id', username);
		});

		it('should not accept a credential token twice', async () => {
			const credentialToken = await storeCredential({ username: `cas-user-${Date.now()}` });
			await loginAsNewUser(credentialToken);

			const res = await loginWithCAS(credentialToken);

			expect(res.status).to.equal(401);
		});

		it('should log in the user a CAS username already belongs to', async () => {
			const username = `cas-user-${Date.now()}`;
			const first = await loginAsNewUser(await storeCredential({ username }));

			const second = await loginWithCAS(await storeCredential({ username }));

			expect(second.status).to.equal(200);
			expect(second.body.data.userId).to.equal(first.body.data.userId);
		});

		it('should reject an unknown credential token', async () => {
			const res = await loginWithCAS(randomUUID());

			expect(res.status).to.equal(401);
		});

		it('should reject an expired credential token', async () => {
			const username = `cas-user-${Date.now()}`;
			const credentialToken = await storeCredential({ username }, new Date(Date.now() - 1000));

			const res = await loginWithCAS(credentialToken);

			expect(res.status).to.equal(401);
			expect(await findUserByUsername(username)).to.be.null;
		});

		it('should not create a user when CAS user creation is disabled', async () => {
			await updateSetting('CAS_Creation_User_Enabled', false);
			const username = `cas-user-${Date.now()}`;

			const res = await loginWithCAS(await storeCredential({ username }));

			expect(res.status).to.equal(401);
			expect(await findUserByUsername(username)).to.be.null;
		});

		it('should fill the name and email of a new user from CAS 2.0 attributes through the attribute map', async () => {
			await updateSetting('CAS_version', '2.0');
			await updateSetting('CAS_Sync_User_Data_FieldMap', JSON.stringify({ name: '%givenname% %sn%', email: '%mail%' }));
			const username = `cas-user-${Date.now()}`;
			const email = `${username}@example.com`;

			await loginAsNewUser(await storeCredential({ username, attributes: { givenname: ['Ada'], sn: ['Lovelace'], mail: [email] } }));

			const user = await findUserByUsername(username);
			expect(user).to.have.property('name', 'Ada Lovelace');
			expect(user).to.have.nested.property('emails[0].address', email);
		});

		it('should update the name of an existing user from the attribute map when sync is enabled', async () => {
			await updateSetting('CAS_version', '2.0');
			await updateSetting('CAS_Sync_User_Data_FieldMap', JSON.stringify({ name: '%givenname%' }));
			const username = `cas-user-${Date.now()}`;
			await loginAsNewUser(await storeCredential({ username, attributes: { givenname: ['Before'] } }));

			const res = await loginWithCAS(await storeCredential({ username, attributes: { givenname: ['After'] } }));

			expect(res.status).to.equal(200);
			expect(await findUserByUsername(username)).to.have.property('name', 'After');
		});

		it('should keep the name of an existing user when sync is disabled', async () => {
			await updateSetting('CAS_version', '2.0');
			await updateSetting('CAS_Sync_User_Data_FieldMap', JSON.stringify({ name: '%givenname%' }));
			const username = `cas-user-${Date.now()}`;
			await loginAsNewUser(await storeCredential({ username, attributes: { givenname: ['Before'] } }));
			await updateSetting('CAS_Sync_User_Data_Enabled', false);

			const res = await loginWithCAS(await storeCredential({ username, attributes: { givenname: ['After'] } }));

			expect(res.status).to.equal(200);
			expect(await findUserByUsername(username)).to.have.property('name', 'Before');
		});

		describe('for a local user with the same username', () => {
			let localUser: IUser;

			before(async () => {
				localUser = await createUser();
			});

			after(() => deleteUserIfExists(localUser));

			it('should not log in as the local user when CAS_trust_username is off', async () => {
				await updateSetting('CAS_Creation_User_Enabled', false);

				const res = await loginWithCAS(await storeCredential({ username: localUser.username }));

				expect(res.status).to.equal(401);
			});

			it('should log in as the local user and link it to CAS when CAS_trust_username is on', async () => {
				await updateSetting('CAS_trust_username', true);

				const res = await loginWithCAS(await storeCredential({ username: localUser.username }));

				expect(res.status).to.equal(200);
				expect(res.body.data.userId).to.equal(localUser._id);
				expect(await findUserByUsername(localUser.username as string)).to.have.nested.property(
					'services.cas.external_id',
					localUser.username,
				);
			});
		});

		it('should leave a CAS credential token unused while CAS is disabled', async () => {
			await updateSetting('CAS_enabled', false);
			const credentialToken = await storeCredential({ username: `cas-user-${Date.now()}` });

			const res = await loginWithCAS(credentialToken);

			expect(res.status).to.equal(401);
			expect(await findCredential(credentialToken)).to.not.be.null;
		});
	});
});
