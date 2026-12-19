import { after, before, describe, it } from 'node:test';

import type { Credentials } from '@rocket.chat/api-client';
import type { IUser } from '@rocket.chat/core-typings';
import { expect } from 'chai';

import { api, credentials, getCredentials, request } from '../../data/api-data';
import { adminEmail, password } from '../../data/user';
import type { TestUser } from '../../data/users.helper';
import { createUser, deleteUser, login } from '../../data/users.helper';

describe('[Action settings]', () => {
	let user: TestUser<IUser>;
	let userCredentials: Credentials;

	before((_t, done) => getCredentials(done));

	before(async () => {
		user = await createUser();
		userCredentials = await login(user.username, password);
	});

	after(() => deleteUser(user));

	const actions = [
		['SMTP_Test_Button', 'smtp.test'],
		['Restart', 'server.restart'],
		['API_Embed_clear_cache_now', 'oembedCache.clear'],
		['IRC_Reset_Connection', 'ircConnection.reset'],
		['SlackBridge_Remove_Channel_Links', 'slackbridgeChannelLinks.remove'],
	] as const;

	describe('setting values', () => {
		for (const [settingId, endpoint] of actions) {
			it(`${settingId} runs POST /v1/${endpoint}`, async () => {
				await request
					.get(api(`settings/${settingId}`))
					.set(credentials)
					.expect(200)
					.expect((res) => {
						expect(res.body.value).to.deep.equal({ method: 'POST', path: `/v1/${endpoint}` });
					});
			});
		}
	});

	describe('authentication', () => {
		for (const [, endpoint] of actions) {
			it(`POST /${endpoint} refuses an unauthenticated caller`, async () => {
				await request.post(api(endpoint)).send({}).expect(401);
			});
		}
	});

	describe('permissions', () => {
		it('refuses a user without the permission of each endpoint', async () => {
			const responses = await Promise.all(actions.map(([, endpoint]) => request.post(api(endpoint)).set(userCredentials).send({})));
			for (const res of responses) {
				expect(res.status).to.equal(403);
				expect(res.body).to.have.property('errorType', 'error-forbidden');
			}
		});
	});

	describe('POST [/oembedCache.clear]', () => {
		it('clears the cache', async () => {
			await request
				.post(api('oembedCache.clear'))
				.set(credentials)
				.send({})
				.expect(200)
				.expect((res) => {
					expect(res.body).to.include({ success: true, message: 'cache_cleared' });
				});
		});
	});

	describe('POST [/ircConnection.reset]', () => {
		it('resets the connection again when it was already reset', async () => {
			await request.post(api('ircConnection.reset')).set(credentials).send({}).expect(200);
			await request.post(api('ircConnection.reset')).set(credentials).send({}).expect(200);
		});

		it('reports the connection as closed while IRC is disabled', async () => {
			await request
				.post(api('ircConnection.reset'))
				.set(credentials)
				.send({})
				.expect(200)
				.expect((res) => {
					expect(res.body).to.deep.include({ success: true, message: 'Connection_Closed', params: [] });
				});
		});
	});

	describe('POST [/slackbridgeChannelLinks.remove]', () => {
		it('fails while SlackBridge is disabled', async () => {
			await request
				.post(api('slackbridgeChannelLinks.remove'))
				.set(credentials)
				.send({})
				.expect(400)
				.expect((res) => {
					expect(res.body).to.have.property('errorType', 'SlackBridge_disabled');
				});
		});
	});

	describe('POST [/smtp.test]', () => {
		it('sends a test email to the caller', async () => {
			await request
				.post(api('smtp.test'))
				.set(credentials)
				.send({})
				.expect(200)
				.expect((res) => {
					expect(res.body).to.deep.include({ success: true, message: 'Sending_your_mail_to_s', params: [adminEmail] });
				});
		});
	});
});
