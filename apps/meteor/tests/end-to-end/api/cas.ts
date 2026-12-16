import { randomUUID } from 'node:crypto';
import { after, afterEach, before, describe, it } from 'node:test';

import type { ICredentialToken, IUser } from '@rocket.chat/core-typings';
import { expect } from 'chai';

import { getCredentials, request } from '../../data/api-data';
import { withDatabase } from '../../data/database.helper';
import { updateSetting } from '../../data/permissions.helper';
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

describe('[CAS]', () => {
	const createdUserIds = new Set<string>();

	const loginAndTrack = async (credentialToken: string) => {
		const res = await loginWithCAS(credentialToken);
		if (res.body?.data?.userId) {
			createdUserIds.add(res.body.data.userId);
		}
		return res;
	};

	before((_t, done) => getCredentials(done));

	after(async () => {
		await Promise.all([...createdUserIds].map((_id) => deleteUserIfExists({ _id })));
		await Promise.all([
			updateSetting('CAS_enabled', false),
			updateSetting('CAS_base_url', ''),
			updateSetting('CAS_version', '1.0'),
			updateSetting('CAS_trust_username', false),
			updateSetting('CAS_Creation_User_Enabled', true),
			updateSetting('CAS_Sync_User_Data_Enabled', true),
			updateSetting('CAS_Sync_User_Data_FieldMap', '{}'),
		]);
	});

	describe('GET /_cas/:credentialToken', () => {
		it('should close the login popup without storing a credential while CAS is disabled', async () => {
			await updateSetting('CAS_enabled', false);
			const credentialToken = randomUUID();

			const res = await request
				.get(`/_cas/${credentialToken}`)
				.query({ ticket: 'ST-1' })
				.expect(200)
				.expect('Content-Type', /text\/html/);

			expect(res.text).to.equal(closePopupPage);
			expect(await findCredential(credentialToken)).to.be.null;
		});

		describe('while CAS is enabled', () => {
			before(async () => {
				await updateSetting('CAS_enabled', true);
				// Nothing listens on port 1, so every ticket validation fails to connect.
				await updateSetting('CAS_base_url', 'https://127.0.0.1:1/cas');
			});

			after(() => updateSetting('CAS_enabled', false));

			it('should close the login popup without storing a credential when the CAS server cannot be reached', async () => {
				const credentialToken = randomUUID();

				const res = await request
					.get(`/_cas/${credentialToken}`)
					.query({ ticket: 'ST-1' })
					.expect(200)
					.expect('Content-Type', /text\/html/);

				expect(res.text).to.equal(closePopupPage);
				expect(await findCredential(credentialToken)).to.be.null;
			});

			it('should close the login popup without storing a credential when the CAS server URL is not https', async () => {
				await updateSetting('CAS_base_url', 'http://127.0.0.1:1/cas');
				const credentialToken = randomUUID();

				const res = await request
					.get(`/_cas/${credentialToken}`)
					.query({ ticket: 'ST-1' })
					.expect(200)
					.expect('Content-Type', /text\/html/);

				expect(res.text).to.equal(closePopupPage);
				expect(await findCredential(credentialToken)).to.be.null;
			});

			it('should close the login popup when the URL carries no credential token', async () => {
				const res = await request
					.get('/_cas/')
					.query({ ticket: 'ST-1' })
					.expect(200)
					.expect('Content-Type', /text\/html/);

				expect(res.text).to.equal(closePopupPage);
			});
		});
	});

	describe('POST /api/v1/login with a CAS credential token', () => {
		before(async () => {
			await updateSetting('CAS_enabled', true);
		});

		afterEach(async () => {
			await Promise.all([
				updateSetting('CAS_version', '1.0'),
				updateSetting('CAS_trust_username', false),
				updateSetting('CAS_Creation_User_Enabled', true),
				updateSetting('CAS_Sync_User_Data_Enabled', true),
				updateSetting('CAS_Sync_User_Data_FieldMap', '{}'),
			]);
		});

		it('should create a user for a new CAS username and log them in', async () => {
			const username = `cas-user-${Date.now()}`;
			const credentialToken = await storeCredential({ username });

			const res = await loginAndTrack(credentialToken);

			expect(res.status).to.equal(200);
			expect(res.body).to.have.nested.property('data.authToken').that.is.a('string');
			const user = await findUserByUsername(username);
			expect(user).to.have.property('_id', res.body.data.userId);
			expect(user).to.have.nested.property('services.cas.external_id', username);
		});

		it('should not accept a credential token twice', async () => {
			const credentialToken = await storeCredential({ username: `cas-user-${Date.now()}` });
			await loginAndTrack(credentialToken).then((res) => expect(res.status).to.equal(200));

			const res = await loginAndTrack(credentialToken);

			expect(res.status).to.equal(401);
		});

		it('should log in the user a CAS username already belongs to', async () => {
			const username = `cas-user-${Date.now()}`;
			const first = await loginAndTrack(await storeCredential({ username }));
			expect(first.status).to.equal(200);

			const second = await loginAndTrack(await storeCredential({ username }));

			expect(second.status).to.equal(200);
			expect(second.body.data.userId).to.equal(first.body.data.userId);
		});

		it('should reject an unknown credential token', async () => {
			const res = await loginAndTrack(randomUUID());

			expect(res.status).to.equal(401);
		});

		it('should reject an expired credential token', async () => {
			const username = `cas-user-${Date.now()}`;
			const credentialToken = await storeCredential({ username }, new Date(Date.now() - 1000));

			const res = await loginAndTrack(credentialToken);

			expect(res.status).to.equal(401);
			expect(await findUserByUsername(username)).to.be.null;
		});

		it('should not create a user when CAS user creation is disabled', async () => {
			await updateSetting('CAS_Creation_User_Enabled', false);
			const username = `cas-user-${Date.now()}`;

			const res = await loginAndTrack(await storeCredential({ username }));

			expect(res.status).to.equal(401);
			expect(await findUserByUsername(username)).to.be.null;
		});

		it('should fill the name and email of a new user from CAS 2.0 attributes through the attribute map', async () => {
			await updateSetting('CAS_version', '2.0');
			await updateSetting('CAS_Sync_User_Data_FieldMap', JSON.stringify({ name: '%givenname% %sn%', email: '%mail%' }));
			const username = `cas-user-${Date.now()}`;
			const email = `${username}@example.com`;

			const res = await loginAndTrack(
				await storeCredential({ username, attributes: { givenname: ['Ada'], sn: ['Lovelace'], mail: [email] } }),
			);

			expect(res.status).to.equal(200);
			const user = await findUserByUsername(username);
			expect(user).to.have.property('name', 'Ada Lovelace');
			expect(user).to.have.nested.property('emails[0].address', email);
		});

		it('should update the name of an existing user from the attribute map when sync is enabled', async () => {
			await updateSetting('CAS_version', '2.0');
			await updateSetting('CAS_Sync_User_Data_FieldMap', JSON.stringify({ name: '%givenname%' }));
			const username = `cas-user-${Date.now()}`;
			await loginAndTrack(await storeCredential({ username, attributes: { givenname: ['Before'] } }));

			const res = await loginAndTrack(await storeCredential({ username, attributes: { givenname: ['After'] } }));

			expect(res.status).to.equal(200);
			expect(await findUserByUsername(username)).to.have.property('name', 'After');
		});

		it('should keep the name of an existing user when sync is disabled', async () => {
			await updateSetting('CAS_version', '2.0');
			await updateSetting('CAS_Sync_User_Data_FieldMap', JSON.stringify({ name: '%givenname%' }));
			const username = `cas-user-${Date.now()}`;
			await loginAndTrack(await storeCredential({ username, attributes: { givenname: ['Before'] } }));
			await updateSetting('CAS_Sync_User_Data_Enabled', false);

			const res = await loginAndTrack(await storeCredential({ username, attributes: { givenname: ['After'] } }));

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

				const res = await loginAndTrack(await storeCredential({ username: localUser.username }));

				expect(res.status).to.equal(401);
			});

			it('should log in as the local user and link it to CAS when CAS_trust_username is on', async () => {
				await updateSetting('CAS_trust_username', true);

				const res = await loginAndTrack(await storeCredential({ username: localUser.username }));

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

			const res = await loginAndTrack(credentialToken);

			expect(res.status).to.equal(401);
			expect(await findCredential(credentialToken)).to.not.be.null;
		});
	});
});
