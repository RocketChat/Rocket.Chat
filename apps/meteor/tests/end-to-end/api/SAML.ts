import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';

import type { ICredentialToken, ISetting, IUser } from '@rocket.chat/core-typings';
import { expect } from 'chai';
import type { Response } from 'supertest';

import { getCredentials, api, apiUrl, request, credentials } from '../../data/api-data';
import { withDatabase } from '../../data/database.helper';
import { getSettingValueById, updatePermission, updateSetting } from '../../data/permissions.helper';
import { retry } from '../../data/retry';
import {
	createLogoutRequestQuery,
	createSAMLResponse,
	createUntrustedSigningKey,
	encodeSAMLResponse,
	idpCertificate,
	samlIdpIssuer,
} from '../../data/saml.helper';
import { password } from '../../data/user';
import { createUser, deleteUserIfExists, login } from '../../data/users.helper';
import { IS_EE } from '../../e2e/config/constants';

const provider = 'api-test-sp';
const issuer = `${apiUrl}/_saml/metadata/${provider}`;
const entryPoint = 'https://idp.example.com/sso';
const sloRedirectUrl = 'https://idp.example.com/slo';

const providerSettings: Record<string, ISetting['value']> = {
	SAML_Custom_Default_provider: provider,
	SAML_Custom_Default_issuer: issuer,
	SAML_Custom_Default_entry_point: entryPoint,
	SAML_Custom_Default_idp_slo_redirect_url: sloRedirectUrl,
	SAML_Custom_Default_cert: idpCertificate,
	SAML_Custom_Default_user_data_fieldmap: '{"username":"username", "email":"email", "name": "cn"}',
	SAML_Custom_Default: true,
};

const storeCredential = (userInfo: ICredentialToken['userInfo'], expireAt = new Date(Date.now() + 60_000)) =>
	withDatabase(async (db) => {
		const credentialToken = randomUUID();
		await db
			.collection<ICredentialToken>('rocketchat_credential_tokens')
			.insertOne({ _id: credentialToken, userInfo, expireAt } as ICredentialToken);
		return credentialToken;
	});

const findUserByUsername = (username: string) => withDatabase((db) => db.collection<IUser>('users').findOne({ username }));

(IS_EE ? describe : describe.skip)('SAML', () => {
	before((_t, done) => getCredentials(done));

	describe('[/saml.parseMetadata]', () => {
		after(() => updatePermission('test-admin-options', ['admin']));

		it('should fail without the test-admin-options permission', async () => {
			await updatePermission('test-admin-options', []);
			await request
				.post(api('saml.parseMetadata'))
				.set(credentials)
				.send({ url: 'https://example.com/metadata.xml' })
				.expect('Content-Type', 'application/json')
				.expect(403);
			await updatePermission('test-admin-options', ['admin']);
		});

		it('should reject a body without url', async () => {
			await request
				.post(api('saml.parseMetadata'))
				.set(credentials)
				.send({})
				.expect('Content-Type', 'application/json')
				.expect(400)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', false);
				});
		});

		it('should reject a URL blocked by SSRF protection', async () => {
			await request
				.post(api('saml.parseMetadata'))
				.set(credentials)
				.send({ url: 'http://169.254.169.254/latest/meta-data' })
				.expect('Content-Type', 'application/json')
				.expect(400)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', false);
					expect(res.body.error).to.equal('SAML_Metadata_url_blocked');
				});
		});
	});

	describe('a configured service provider', () => {
		const originalSettings = new Map<string, ISetting['value']>();

		before(async () => {
			for (const setting of Object.keys(providerSettings)) {
				originalSettings.set(setting, await getSettingValueById(setting));
			}
			for (const [setting, value] of Object.entries(providerSettings)) {
				await updateSetting(setting, value);
			}
			await retry(
				'the provider is loaded',
				() =>
					request
						.get(`/_saml/metadata/${provider}`)
						.expect(200)
						.then(() => undefined),
				{
					retries: 20,
					delayMs: 250,
				},
			);
		});

		after(async () => {
			for (const [setting, value] of originalSettings) {
				await updateSetting(setting, value);
			}
		});

		describe('GET /_saml/metadata/:provider', () => {
			it('should describe the service provider', async () => {
				const res = await request
					.get(`/_saml/metadata/${provider}`)
					.buffer(true)
					.parse((r, done) => {
						let body = '';
						r.on('data', (chunk) => {
							body += chunk;
						});
						r.on('end', () => done(null, body));
					})
					.expect(200);

				expect(res.body).to.include(`entityID="${issuer}"`);
				expect(res.body).to.include(`Location="${apiUrl}/_saml/validate/${provider}"`);
				expect(res.body).to.include(`Location="${apiUrl}/_saml/logout/${provider}/"`);
			});

			it('should redirect home for an unknown provider', async () => {
				await request.get('/_saml/metadata/unknown-provider').expect(302).expect('Location', `${apiUrl}/home`);
			});
		});

		describe('GET /_saml/authorize/:provider/:credentialToken', () => {
			it('should redirect to the identity provider with a SAML request', async () => {
				const res = await request.get(`/_saml/authorize/${provider}/${randomUUID()}`).expect(302);

				const location = new URL(res.headers.location);
				expect(`${location.origin}${location.pathname}`).to.equal(entryPoint);
				expect(location.searchParams.get('SAMLRequest')).to.be.a('string').that.is.not.empty;
				expect(location.searchParams.get('RelayState')).to.be.a('string').that.is.not.empty;
			});

			it('should keep a supported login client in the relay state', async () => {
				const res = await request.get(`/_saml/authorize/${provider}/${randomUUID()}`).query({ loginClient: 'desktop' }).expect(302);

				expect(new URL(res.headers.location).searchParams.get('RelayState')).to.equal(`provider=${provider}&loginClient=desktop`);
			});

			it('should leave an unsupported login client out of the relay state', async () => {
				const res = await request.get(`/_saml/authorize/${provider}/${randomUUID()}`).query({ loginClient: 'other' }).expect(302);

				expect(new URL(res.headers.location).searchParams.get('RelayState')).to.equal(provider);
			});
		});

		describe('POST /_saml/validate/:provider', () => {
			it('should redirect to the workspace without a SAML response', async () => {
				await request.post(`/_saml/validate/${provider}`).expect(302).expect('Location', `${apiUrl}/`);
			});

			it('should redirect to the workspace for a SAML response that is not a valid assertion', async () => {
				await request
					.post(`/_saml/validate/${provider}`)
					.type('form')
					.send({ SAMLResponse: Buffer.from('not xml').toString('base64') })
					.expect(302)
					.expect('Location', `${apiUrl}/`);
			});
		});

		describe('POST /_saml/validate/:provider with a response from the identity provider', () => {
			const createdUserIds = new Set<string>();

			const credentialTokenFrom = (location: string) => {
				const match = /\/saml\/([^?]+)\?saml_idp_credentialToken=([^&]+)/.exec(location);
				expect(match, `a redirect to finish the login, got ${location}`).to.not.be.null;
				expect(match?.[1]).to.equal(match?.[2]);
				return match?.[1] as string;
			};

			const responseFor = (username: string, options: Partial<Parameters<typeof createSAMLResponse>[0]> = {}) =>
				createSAMLResponse({
					nameID: username,
					attributes: { username, email: `${username}@example.com`, cn: `Name of ${username}` },
					...options,
				});

			const postResponse = (xml: string, relayState = provider) =>
				request
					.post(`/_saml/validate/${provider}`)
					.type('form')
					.send({ SAMLResponse: encodeSAMLResponse(xml), RelayState: relayState });

			after(() => Promise.all([...createdUserIds].map((_id) => deleteUserIfExists({ _id }))));

			it('should store the login for a signed response and redirect to finish it', async () => {
				const username = `saml-idp-user-${Date.now()}`;

				const res = await postResponse(responseFor(username)).expect(302);

				const login = await request.post(api('login')).send({ saml: true, credentialToken: credentialTokenFrom(res.headers.location) });
				expect(login.status).to.equal(200);
				createdUserIds.add(login.body.data.userId);
				const user = await findUserByUsername(username);
				expect(user).to.have.property('name', `Name of ${username}`);
				expect(user).to.have.nested.property('services.saml.idp', samlIdpIssuer);
			});

			it('should accept the response in a JSON body', async () => {
				const res = await request
					.post(`/_saml/validate/${provider}`)
					.send({ SAMLResponse: encodeSAMLResponse(responseFor(`saml-idp-user-${Date.now()}`)), RelayState: provider })
					.expect(302);

				credentialTokenFrom(res.headers.location);
			});

			it('should accept a response larger than 1 MB', async () => {
				const username = `saml-idp-user-${Date.now()}`;
				const xml = createSAMLResponse({
					nameID: username,
					attributes: { username, email: `${username}@example.com`, cn: username, padding: 'x'.repeat(1024 * 1024) },
				});

				const res = await postResponse(xml).expect(302);

				credentialTokenFrom(res.headers.location);
			});

			it('should pass the login client from the relay state on to the redirect', async () => {
				const res = await postResponse(responseFor(`saml-idp-user-${Date.now()}`), `provider=${provider}&loginClient=desktop`).expect(302);

				credentialTokenFrom(res.headers.location);
				expect(res.headers.location).to.match(/&loginClient=desktop$/);
			});

			it('should refuse a response whose assertion was already used', async () => {
				const xml = responseFor(`saml-idp-user-${Date.now()}`);
				await postResponse(xml).expect(302);

				await postResponse(xml).expect(302).expect('Location', `${apiUrl}/`);
			});

			it('should refuse a response changed after it was signed', async () => {
				const username = `saml-idp-user-${Date.now()}`;
				const xml = responseFor(username).replace(`Name of ${username}`, 'Someone else');

				await postResponse(xml).expect(302).expect('Location', `${apiUrl}/`);
			});

			it('should refuse an unsigned response', async () => {
				await postResponse(responseFor(`saml-idp-user-${Date.now()}`, { signed: false }))
					.expect(302)
					.expect('Location', `${apiUrl}/`);
			});

			it('should refuse a response signed by another key', async () => {
				await postResponse(responseFor(`saml-idp-user-${Date.now()}`, { signingKey: createUntrustedSigningKey() }))
					.expect(302)
					.expect('Location', `${apiUrl}/`);
			});

			it('should refuse an expired assertion', async () => {
				await postResponse(responseFor(`saml-idp-user-${Date.now()}`, { notOnOrAfter: new Date(Date.now() - 60_000) }))
					.expect(302)
					.expect('Location', `${apiUrl}/`);
			});
		});

		describe('GET /_saml/logout/:provider with a logout request from the identity provider', () => {
			const username = `saml-logout-user-${Date.now()}`;
			const sessionIndex = `_session-${Date.now()}`;
			let userId: string;
			let authToken: string;

			const isLoggedIn = async () => (await request.get(api('me')).set({ 'X-User-Id': userId, 'X-Auth-Token': authToken })).status === 200;

			before(async () => {
				const validate = await request
					.post(`/_saml/validate/${provider}`)
					.type('form')
					.send({
						SAMLResponse: encodeSAMLResponse(
							createSAMLResponse({
								nameID: username,
								sessionIndex,
								attributes: { username, email: `${username}@example.com`, cn: username },
							}),
						),
						RelayState: provider,
					})
					.expect(302);
				const credentialToken = /saml_idp_credentialToken=([^&]+)/.exec(validate.headers.location)?.[1];
				const login = await request.post(api('login')).send({ saml: true, credentialToken }).expect(200);
				({ userId, authToken } = login.body.data);
			});

			after(() => deleteUserIfExists({ _id: userId }));

			it('should refuse an unsigned logout request and keep the user logged in', async () => {
				await request
					.get(`/_saml/logout/${provider}/?${createLogoutRequestQuery({ nameID: username, sessionIndex, signed: false })}`)
					.expect(302)
					.expect('Location', `${apiUrl}/home`);

				expect(await isLoggedIn()).to.be.true;
			});

			it('should refuse a logout request signed by another key and keep the user logged in', async () => {
				const query = createLogoutRequestQuery({ nameID: username, sessionIndex, signingKey: createUntrustedSigningKey() });

				await request.get(`/_saml/logout/${provider}/?${query}`).expect(302).expect('Location', `${apiUrl}/home`);

				expect(await isLoggedIn()).to.be.true;
			});

			it('should redirect to the workspace for a session no user has', async () => {
				const query = createLogoutRequestQuery({ nameID: `nobody-${Date.now()}`, sessionIndex: `_nobody-${Date.now()}` });

				await request.get(`/_saml/logout/${provider}/?${query}`).expect(302).expect('Location', `${apiUrl}/`);

				expect(await isLoggedIn()).to.be.true;
			});

			it('should log the user out and answer the identity provider with a logout response', async () => {
				const query = createLogoutRequestQuery({ nameID: username, sessionIndex, relayState: 'idp-relay-state' });

				const res = await request.get(`/_saml/logout/${provider}/?${query}`).expect(302);

				const location = new URL(res.headers.location);
				expect(`${location.origin}${location.pathname}`).to.equal(sloRedirectUrl);
				expect(location.searchParams.get('SAMLResponse')).to.be.a('string').that.is.not.empty;
				expect(location.searchParams.get('RelayState')).to.equal('idp-relay-state');
				await request.get(api('me')).set({ 'X-User-Id': userId, 'X-Auth-Token': authToken }).expect(401);
			});
		});

		describe('GET /_saml/sloRedirect/:provider', () => {
			it('should redirect to the configured single logout URL', async () => {
				const redirect = `${sloRedirectUrl}?SAMLRequest=abc`;

				await request.get(`/_saml/sloRedirect/${provider}/`).query({ redirect }).expect(302).expect('Location', redirect);
			});

			it('should refuse a redirect to another origin', async () => {
				await request.get(`/_saml/sloRedirect/${provider}/`).query({ redirect: 'https://attacker.example.com/slo' }).expect(403);
			});

			it('should refuse a redirect to another path of the identity provider', async () => {
				await request.get(`/_saml/sloRedirect/${provider}/`).query({ redirect: 'https://idp.example.com/elsewhere' }).expect(403);
			});

			it('should reject a request without a redirect', async () => {
				await request.get(`/_saml/sloRedirect/${provider}/`).expect(400);
			});
		});

		it('should answer 404 for a /_saml path that names no service provider', async () => {
			await request.get('/_saml/metadata').expect(404);
			await request.get('/_saml').expect(404);
		});

		it('should redirect home for an unknown action', async () => {
			await request.get(`/_saml/unknown-action/${provider}`).expect(302).expect('Location', `${apiUrl}/home`);
		});

		describe('[/saml.logout]', () => {
			let user: IUser;
			let userCredentials: Awaited<ReturnType<typeof login>>;

			const setSamlSession = (saml: Record<string, string>) =>
				withDatabase((db) => db.collection<IUser>('users').updateOne({ _id: user._id }, { $set: { 'services.saml': saml } }));

			before(async () => {
				user = await createUser();
				userCredentials = await login(user.username, password);
			});

			after(() => deleteUserIfExists(user));

			it('should return the identity provider URL that ends the caller SAML session', async () => {
				await setSamlSession({ provider, idp: 'https://idp.example.com', nameID: 'name-id', idpSession: 'idp-session' });

				const res = await request.post(api('saml.logout')).set(userCredentials).send({ provider }).expect(200);

				const url = new URL(res.body.url);
				expect(`${url.origin}${url.pathname}`).to.equal(sloRedirectUrl);
				expect(url.searchParams.get('SAMLRequest')).to.be.a('string').and.not.be.empty;
				const stored = await withDatabase((db) => db.collection<IUser>('users').findOne({ _id: user._id }));
				expect(stored).to.have.nested.property('services.saml.inResponseTo').that.is.a('string');
			});

			it('should return no URL when the caller has no SAML session with the provider', async () => {
				await setSamlSession({
					provider: 'another-provider',
					idp: 'https://idp.example.com',
					nameID: 'name-id',
					idpSession: 'idp-session',
				});

				const res = await request.post(api('saml.logout')).set(userCredentials).send({ provider }).expect(200);

				expect(res.body).to.not.have.property('url');
			});

			it('should reject a request without a provider', async () => {
				await request.post(api('saml.logout')).set(userCredentials).send({}).expect(400);
			});

			it('should reject an unauthenticated request', async () => {
				await request.post(api('saml.logout')).send({ provider }).expect(401);
			});
		});

		describe('POST /api/v1/login with a SAML credential token', () => {
			const createdUserIds = new Set<string>();

			const loginWithSAML = (credentialToken: string) => request.post(api('login')).send({ saml: true, credentialToken });

			const loginAsNewUser = async (credentialToken: string) => {
				const res = await loginWithSAML(credentialToken);
				expect(res.status).to.equal(200);
				createdUserIds.add(res.body.data.userId);
				return res;
			};

			const profileFor = (username: string, email = `${username}@example.com`) => ({
				profile: {
					username,
					email,
					cn: `Name of ${username}`,
					issuer: 'https://idp.example.com',
					nameID: username,
				},
			});

			after(() => Promise.all([...createdUserIds].map((_id) => deleteUserIfExists({ _id }))));

			it('should create a user from the profile the identity provider sent and log them in', async () => {
				const username = `saml-user-${Date.now()}`;

				const res = await loginAsNewUser(await storeCredential(profileFor(username)));

				const user = await findUserByUsername(username);
				expect(user).to.have.property('_id', res.body.data.userId);
				expect(user).to.have.property('name', `Name of ${username}`);
				expect(user).to.have.nested.property('emails[0].address', `${username}@example.com`);
				expect(user).to.have.nested.property('services.saml.idp', 'https://idp.example.com');
			});

			it('should not accept a credential token twice', async () => {
				const credentialToken = await storeCredential(profileFor(`saml-user-${Date.now()}`));
				await loginAsNewUser(credentialToken);

				const res = await loginWithSAML(credentialToken);

				expect(res.status).to.equal(401);
			});

			it('should log in the user an email already belongs to', async () => {
				const username = `saml-user-${Date.now()}`;
				const first = await loginAsNewUser(await storeCredential(profileFor(username)));

				const second = await loginWithSAML(await storeCredential(profileFor(`${username}-renamed`, `${username}@example.com`)));

				expect(second.status).to.equal(200);
				expect(second.body.data.userId).to.equal(first.body.data.userId);
			});

			it('should reject an unknown credential token', async () => {
				const res = await loginWithSAML(randomUUID());

				expect(res.status).to.equal(401);
			});

			it('should reject an expired credential token', async () => {
				const username = `saml-user-${Date.now()}`;

				const res = await loginWithSAML(await storeCredential(profileFor(username), new Date(Date.now() - 1000)));

				expect(res.status).to.equal(401);
				expect(await findUserByUsername(username)).to.be.null;
			});
		});
	});
});
