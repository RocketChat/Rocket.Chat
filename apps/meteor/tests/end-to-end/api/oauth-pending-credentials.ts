import { randomBytes } from 'crypto';

import { expect } from 'chai';
import { after, before, describe, it } from 'mocha';
import { MongoClient } from 'mongodb';

import { methodCallAnon, request } from '../../data/api-data';
import { URL_MONGODB } from '../../e2e/config/constants';

const PENDING_CREDENTIALS = 'meteor_oauth_pendingCredentials';

type PendingCredential = {
	_id: string;
	key: string;
	credentialSecret?: string | null;
	credential:
		| { serviceName: string; serviceData: { id: string; accessToken: string }; options: Record<string, never> }
		| { error: { meteorError: boolean; error: string; reason: string } };
	createdAt: Date;
};

describe('[OAuth pending credentials]', () => {
	let connection: MongoClient;

	const key = `pending-${randomBytes(8).toString('hex')}`;
	const credentialSecret = randomBytes(32).toString('hex');
	const accessToken = `token-${randomBytes(8).toString('hex')}`;
	const errorKeys = [`${key}-null`, `${key}-missing`];

	before(async () => {
		connection = await MongoClient.connect(URL_MONGODB);

		await connection
			.db()
			.collection<PendingCredential>(PENDING_CREDENTIALS)
			.insertOne({
				_id: key,
				key,
				credentialSecret,
				credential: { serviceName: 'test', serviceData: { id: 'oauth-user', accessToken }, options: {} },
				createdAt: new Date(),
			});
		await connection
			.db()
			.collection<PendingCredential>(PENDING_CREDENTIALS)
			.insertMany(
				errorKeys.map((errorKey, index) => ({
					_id: errorKey,
					key: errorKey,
					...(index === 0 && { credentialSecret: null }),
					credential: { error: { meteorError: true, error: 'oauth-error', reason: 'OAuth failed' } },
					createdAt: new Date(),
				})),
			);
	});

	after(async () => {
		await connection
			.db()
			.collection<PendingCredential>(PENDING_CREDENTIALS)
			.deleteMany({ _id: { $in: [key, ...errorKeys] } });
		await connection.close();
	});

	const retrieveCredential = (...params: unknown[]) =>
		request.post(methodCallAnon('OAuth.retrieveCredential')).send({
			message: JSON.stringify({ msg: 'method', id: 'id1', method: 'OAuth.retrieveCredential', params }),
		});

	const findPendingCredential = (credentialKey: string) =>
		connection.db().collection<PendingCredential>(PENDING_CREDENTIALS).findOne({ key: credentialKey });

	describe('OAuth.retrieveCredential', () => {
		it('should return the credential when the secret matches', async () => {
			await retrieveCredential(key, credentialSecret)
				.expect(200)
				.expect((res) => {
					expect(JSON.parse(res.body.message).result.serviceData).to.have.property('accessToken', accessToken);
				});
		});

		it('should allow the same credential to be retrieved again for a 2FA retry', async () => {
			await retrieveCredential(key, credentialSecret)
				.expect(200)
				.expect((res) => {
					expect(JSON.parse(res.body.message).result.serviceData).to.have.property('accessToken', accessToken);
				});
		});

		for (const [description, errorKey, params] of [
			['null secret', errorKeys[0], [errorKeys[0], null]],
			['omitted secret', errorKeys[1], [errorKeys[1]]],
		] as const) {
			it(`should retrieve an OAuth error with a ${description}`, async () => {
				await retrieveCredential(...params)
					.expect(200)
					.expect((res) => {
						expect(JSON.parse(res.body.message).result).to.have.property('error', 'oauth-error');
					});
				expect(await findPendingCredential(errorKey)).to.equal(null);
			});
		}

		for (const invalidKey of [{}, 123, null]) {
			it(`should reject a credential token that is not a string: ${JSON.stringify(invalidKey)}`, async () => {
				await retrieveCredential(invalidKey, credentialSecret)
					.expect(400)
					.expect((res) => {
						const message = JSON.parse(res.body.message);
						expect(message).to.have.property('error');
						expect(message).to.not.have.property('result');
					});
			});
		}

		for (const secret of [{}, 123, false, []]) {
			it(`should reject a credential secret that is not a string: ${JSON.stringify(secret)}`, async () => {
				await retrieveCredential(key, secret)
					.expect(400)
					.expect((res) => {
						const message = JSON.parse(res.body.message);

						expect(message).to.have.property('error');
						expect(message).to.not.have.property('result');
					});
			});
		}

		for (const [description, params] of [
			['omitted', [key]],
			['null', [key, null]],
			['wrong', [key, 'not-the-secret']],
		] as const) {
			it(`should not return the credential when the secret is ${description}`, async () => {
				await retrieveCredential(...params)
					.expect(200)
					.expect((res) => {
						expect(JSON.parse(res.body.message)).to.not.have.property('result');
					});
			});
		}
	});
});
