import type { ServerResponse } from 'node:http';

import { ClientSafeError } from '@rocket.chat/core-services';
import type { IUser, IIncomingMessage, IRole, SettingValue } from '@rocket.chat/core-typings';
import { CredentialTokens, Rooms, Users, Roles, SamlUsedAssertions } from '@rocket.chat/models';
import { Random } from '@rocket.chat/random';
import { escapeRegExp, escapeHTML } from '@rocket.chat/tools';

import { i18n } from '../../../../../lib/i18n';
import { ensureArray } from '../../../../../lib/utils/arrayUtils';
import { insertUser } from '../../../../../server/lib/auth/insertUser';
import { SystemLogger } from '../../../../../server/lib/logger/system';
import { addUserToRoom } from '../../../../../server/lib/rooms/addUserToRoom';
import { createRoom } from '../../../../../server/lib/rooms/createRoom';
import { generateUsernameSuggestion } from '../../../../../server/lib/users/getUsernameSuggestion';
import { saveUserIdentity } from '../../../../../server/lib/users/saveUserIdentity';
import { getWorkspaceURL } from '../../../../../server/lib/utils/getURL';
import { settings } from '../../../../../server/settings';
import type { ISAMLAction } from '../definition/ISAMLAction';
import type { ISAMLGlobalSettings } from '../definition/ISAMLGlobalSettings';
import type { ISAMLUser } from '../definition/ISAMLUser';
import type { IServiceProviderOptions } from '../definition/IServiceProviderOptions';
import { getSAMLEnvelope } from './getSAMLEnvelope';
import { SAMLServiceProvider } from './ServiceProvider';
import { SAMLUtils } from './Utils';

const showErrorMessage = function (res: ServerResponse, err: string): void {
	res.writeHead(200, {
		'Content-Type': 'text/html',
	});
	const content = `<html><body><h2>Sorry, an annoying error occurred</h2><div>${escapeHTML(err)}</div></body></html>`;
	res.end(content, 'utf-8');
};

const convertRoleNamesToIds = async (roleNamesOrIds: string[]): Promise<IRole['_id'][]> => {
	const normalizedRoleNamesOrIds = roleNamesOrIds.map((role) => role.trim()).filter((role) => role.length > 0);
	if (!normalizedRoleNamesOrIds.length) {
		throw new Error(`No valid role names or ids provided for conversion: ${roleNamesOrIds.join(', ')}`);
	}

	const roles = (await Roles.findInIdsOrNames(normalizedRoleNamesOrIds).toArray()).map((role) => role._id);

	if (roles.length !== normalizedRoleNamesOrIds.length) {
		SystemLogger.warn({
			msg: 'Failed to convert some role names to ids',
			roles: normalizedRoleNamesOrIds,
		});
	}

	if (!roles.length) {
		throw new Error(`We should have at least one existing role to create the user: ${normalizedRoleNamesOrIds.join(', ')}`);
	}

	return roles;
};

export class SAML {
	public static async processRequest(
		req: IIncomingMessage,
		res: ServerResponse,
		service: IServiceProviderOptions,
		samlObject: ISAMLAction,
	): Promise<void> {
		// Skip everything if there's no service set by the saml middleware
		if (!service) {
			if (samlObject.actionName === 'metadata') {
				showErrorMessage(res, `Unexpected SAML service ${samlObject.serviceName}`);
				return;
			}

			throw new Error(`Unexpected SAML service ${samlObject.serviceName}`);
		}

		switch (samlObject.actionName) {
			case 'metadata':
				return this.processMetadataAction(res, service);
			case 'logout':
				return this.processLogoutAction(req, res, service);
			case 'sloRedirect':
				return this.processSLORedirectAction(req, res, service);
			case 'authorize':
				return this.processAuthorizeAction(req, res, service, samlObject);
			case 'validate':
				return this.processValidateAction(req, res, service, samlObject);
			default:
				throw new Error(`Unexpected SAML action ${samlObject.actionName}`);
		}
	}

	public static async hasCredential(credentialToken: string): Promise<boolean> {
		return (await CredentialTokens.findOneNotExpiredById(credentialToken)) != null;
	}

	public static async retrieveCredential(credentialToken: string): Promise<Record<string, any> | undefined> {
		// The credentialToken in all these functions corresponds to SAMLs inResponseTo field and is mandatory to check.
		const data = await CredentialTokens.findOneNotExpiredById(credentialToken);
		if (data) {
			return data.userInfo;
		}
	}

	public static async storeCredential(credentialToken: string, loginResult: { profile: Record<string, any> }): Promise<void> {
		await CredentialTokens.create(credentialToken, loginResult);
	}

	private static async insertSAMLUser(
		userObject: ISAMLUser,
		{
			username: requestedUsername,
			fullName,
			active,
			emails,
			customIdentifierAttributeName,
			generateUsername,
			defaultUserRole,
			channelsAttributeUpdate,
		}: {
			username: ISAMLUser['username'];
			fullName: ISAMLUser['fullName'];
			active: boolean;
			emails: { address: string; verified: SettingValue }[];
			customIdentifierAttributeName: string | null;
		} & Pick<ISAMLGlobalSettings, 'generateUsername' | 'defaultUserRole' | 'channelsAttributeUpdate'>,
	): Promise<{ user: IUser | null; username: ISAMLUser['username'] }> {
		let username = requestedUsername;

		let roleNamesOrIds: string[] = [];
		if (userObject.roles && userObject.roles.length > 0) {
			roleNamesOrIds = userObject.roles;
		} else if (defaultUserRole) {
			roleNamesOrIds = ensureArray<string>(defaultUserRole.split(','));
		}

		const roles = roleNamesOrIds.length > 0 ? await convertRoleNamesToIds(roleNamesOrIds) : [];

		const newUser: Record<string, any> = {
			name: fullName,
			active,
			globalRoles: roles,
			emails,
			services: {
				saml: {
					provider: userObject.samlLogin.provider,
					idp: userObject.samlLogin.idp,
				},
			},
		};

		if (customIdentifierAttributeName) {
			newUser.services.saml[customIdentifierAttributeName] = userObject.attributeList.get(customIdentifierAttributeName);
		}

		if (generateUsername === true) {
			username = await generateUsernameSuggestion(newUser);
		}

		if (username) {
			newUser.username = username;
			newUser.name = newUser.name || SAML.guessNameFromUsername(username);
		}

		if (userObject.language) {
			if (i18n.languages?.includes(userObject.language)) {
				newUser.language = userObject.language;
			}
		}

		// only set skipAuthServiceDefaultRoles if SAML is providing its own roles
		// otherwise, leave it as false to fallback to generic auth service default roles
		// from Accounts_Registration_AuthenticationServices_Default_Roles
		const skipAuthServiceDefaultRoles = roleNamesOrIds.length > 0;
		const userId = await insertUser({ skipAuthServiceDefaultRoles, skipNewUserRolesSetting: true }, newUser);
		const user = await Users.findOneById(userId);

		if (user && userObject.channels && channelsAttributeUpdate !== true) {
			await SAML.subscribeToSAMLChannels(userObject.channels, user);
		}

		return { user, username };
	}

	public static async insertOrUpdateSAMLUser(userObject: ISAMLUser): Promise<{ userId: string }> {
		const { generateUsername, immutableProperty, nameOverwrite, mailOverwrite, channelsAttributeUpdate, defaultUserRole } =
			SAMLUtils.globalSettings;

		let customIdentifierMatch = false;
		let customIdentifierAttributeName: string | null = null;
		let user = null;

		// First, try searching by custom identifier
		if (
			userObject.identifier.type === 'custom' &&
			userObject.identifier.attribute &&
			userObject.attributeList.has(userObject.identifier.attribute)
		) {
			customIdentifierAttributeName = userObject.identifier.attribute;

			const query: Record<string, any> = {};
			query[`services.saml.${customIdentifierAttributeName}`] = userObject.attributeList.get(customIdentifierAttributeName);
			user = await Users.findOne(query);

			if (user) {
				customIdentifierMatch = true;
			}
		}

		// Second, try searching by username or email (according to the immutableProperty setting)
		if (!user) {
			const expression = userObject.emailList.map((email) => `^${escapeRegExp(email)}$`).join('|');
			const emailRegex = new RegExp(expression, 'i');

			user = await SAML.findUser(userObject.username, emailRegex);
		}

		const emails = userObject.emailList.map((email) => ({
			address: email,
			verified: settings.get('Accounts_Verify_Email_For_External_Accounts'),
		}));

		let { username } = userObject;
		const { fullName } = userObject;

		const active = !settings.get('Accounts_ManuallyApproveNewUsers');

		if (!user) {
			const inserted = await SAML.insertSAMLUser(userObject, {
				username,
				fullName,
				active,
				emails,
				customIdentifierAttributeName,
				generateUsername,
				defaultUserRole,
				channelsAttributeUpdate,
			});
			user = inserted.user;
			username = inserted.username;
		}

		if (!user) {
			throw new Error('Failed to create user');
		}
		const updateData: Record<string, any> = {
			'services.saml.provider': userObject.samlLogin.provider,
			'services.saml.idp': userObject.samlLogin.idp,
			'services.saml.idpSession': userObject.samlLogin.idpSession,
			'services.saml.nameID': userObject.samlLogin.nameID,
		};

		// If the user was not found through the customIdentifier property, then update it's value
		if (customIdentifierMatch === false && customIdentifierAttributeName) {
			updateData[`services.saml.${customIdentifierAttributeName}`] = userObject.attributeList.get(customIdentifierAttributeName);
		}

		// Overwrite mail if needed
		if (mailOverwrite === true && (customIdentifierMatch === true || immutableProperty !== 'EMail')) {
			updateData.emails = emails;
		}

		// When updating an user, we only update the roles if we received them from the mapping
		if (userObject.roles?.length) {
			const roles = await convertRoleNamesToIds(userObject.roles);
			updateData.roles = roles;
		}

		if (userObject.channels && channelsAttributeUpdate === true) {
			await SAML.subscribeToSAMLChannels(userObject.channels, user);
		}

		await Users.updateOne(
			{
				_id: user._id,
			},
			{
				$set: updateData,
			},
		);

		if ((username && username !== user.username) || (nameOverwrite && fullName && fullName !== user.name)) {
			await saveUserIdentity({ _id: user._id, name: nameOverwrite ? fullName || undefined : user.name, username });
		}
		return { userId: user._id };
	}

	private static processMetadataAction(res: ServerResponse, service: IServiceProviderOptions): void {
		try {
			const serviceProvider = new SAMLServiceProvider(service);

			res.writeHead(200);
			res.write(serviceProvider.generateServiceProviderMetadata());
			res.end();
		} catch (err: any) {
			showErrorMessage(res, err);
		}
	}

	private static async processLogoutAction(req: IIncomingMessage, res: ServerResponse, service: IServiceProviderOptions): Promise<void> {
		// This is where we receive SAML LogoutResponse
		if (req.query.SAMLRequest) {
			return this.processLogoutRequest(req, res, service);
		}

		return this.processLogoutResponse(req, res, service);
	}

	private static async _logoutRemoveTokens(userId: string): Promise<void> {
		SAMLUtils.log({ msg: 'Found user', userId });

		await Users.unsetLoginTokens(userId);
		await Users.removeSamlServiceSession(userId);
	}

	private static async processLogoutRequest(req: IIncomingMessage, res: ServerResponse, service: IServiceProviderOptions): Promise<void> {
		const errorHandler = (err: unknown) => {
			SystemLogger.error({ err });
			throw new ClientSafeError('Unable to Validate Logout Request');
		};

		const envelope = await getSAMLEnvelope(req, 'SAMLRequest', 'HTTP-Redirect').catch(errorHandler);
		if (!envelope) {
			errorHandler('No envelope found for SAML Logout Request');
			return;
		}

		const serviceProvider = new SAMLServiceProvider(service);
		await serviceProvider.validateLogoutRequest(envelope, async (err, result) => {
			if (err) {
				errorHandler(err);
			}

			if (!result?.nameID || !result?.idpSession) {
				throw new ClientSafeError('Unable to process Logout Request: missing request data.');
			}

			let timeoutHandler: NodeJS.Timeout | undefined = undefined;
			const redirect = (url?: string): void => {
				if (!timeoutHandler) {
					// If the handler is null, then we already ended the response;
					return;
				}

				clearTimeout(timeoutHandler);
				timeoutHandler = undefined;

				res.writeHead(302, {
					Location: url || `${getWorkspaceURL()}/`,
				});
				res.end();
			};

			// Add a timeout to end the server response
			timeoutHandler = setTimeout(() => {
				// If we couldn't get a valid IdP url, let's redirect the user to our home so the browser doesn't hang on them.
				redirect();
			}, 5000);

			try {
				// limit 2: only need to know whether the match is missing, unique, or ambiguous
				const loggedOutUsers = await Users.findBySAMLNameIdOrIdpSession(result.nameID, result.idpSession, {
					projection: { _id: 1 },
					limit: 2,
				}).toArray();
				if (loggedOutUsers.length > 1) {
					throw new ClientSafeError('Found multiple users matching SAML session');
				}

				if (loggedOutUsers.length === 0) {
					throw new ClientSafeError('Invalid logout request: no user associated with session.');
				}

				await this._logoutRemoveTokens(loggedOutUsers[0]._id);

				const { response } = serviceProvider.generateLogoutResponse({
					nameID: result.nameID || '',
					sessionIndex: result.idpSession || '',
					inResponseToId: result.id || '',
				});

				serviceProvider.logoutResponseToUrl(response, envelope.relayState, (err, url) => {
					if (err) {
						SystemLogger.error({ err });
						return redirect();
					}

					redirect(url);
				});
			} catch (err: any) {
				SystemLogger.error({ err });
				redirect();
			}
		});
	}

	private static async processLogoutResponse(req: IIncomingMessage, res: ServerResponse, service: IServiceProviderOptions): Promise<void> {
		const envelope = await getSAMLEnvelope(req, 'SAMLResponse', 'HTTP-Redirect');
		if (!envelope) {
			SAMLUtils.error({ msg: 'Invalid LogoutResponse received: missing SAMLResponse parameter.', query: req.query });
			throw new Error('Invalid LogoutResponse received.');
		}

		const serviceProvider = new SAMLServiceProvider(service);
		await serviceProvider.validateLogoutResponse(envelope, async (err, inResponseTo) => {
			if (err) {
				throw new Error('Logout Response Validation failed');
			}

			if (!inResponseTo) {
				throw new ClientSafeError('Invalid logout request: no inResponseTo value.');
			}

			const logOutUser = async (inResponseTo: string): Promise<void> => {
				SAMLUtils.log({ msg: 'Processing logout for inResponseTo', inResponseTo });

				// limit 2: only need to know whether the match is missing, unique, or ambiguous
				const loggedOutUsers = await Users.findBySAMLInResponseTo(inResponseTo, { projection: { _id: 1 }, limit: 2 }).toArray();
				if (loggedOutUsers.length > 1) {
					throw new ClientSafeError('Found multiple users matching SAML inResponseTo fields');
				}

				if (loggedOutUsers.length === 0) {
					throw new ClientSafeError('Invalid logout request: no user associated with inResponseTo.');
				}

				await this._logoutRemoveTokens(loggedOutUsers[0]._id);
			};

			try {
				await logOutUser(inResponseTo);
			} finally {
				res.writeHead(302, {
					Location: `${getWorkspaceURL()}/`,
				});
				res.end();
			}
		});
	}

	private static processSLORedirectAction(req: IIncomingMessage, res: ServerResponse, service: IServiceProviderOptions): void {
		const { idpSLORedirectURL } = service;
		const userRedirect = req.query.redirect as string;

		if (!idpSLORedirectURL) {
			res.writeHead(500);
			res.end('SLO redirect not configured');
			return;
		}

		if (!userRedirect || typeof userRedirect !== 'string') {
			res.writeHead(400);
			res.end('Missing redirect parameter');
			return;
		}

		let configuredURL: URL;
		let requestURL: URL;

		try {
			configuredURL = new URL(idpSLORedirectURL);
			requestURL = new URL(userRedirect);
		} catch {
			res.writeHead(400);
			res.end('Invalid URL format');
			return;
		}

		if (configuredURL.origin !== requestURL.origin) {
			res.writeHead(403);
			res.end('Unauthorized redirect origin');
			return;
		}

		const normalizePath = (p: string): string => p.replace(/\/+$/, '') || '/';
		if (normalizePath(configuredURL.pathname) !== normalizePath(requestURL.pathname)) {
			res.writeHead(403);
			res.end('Unauthorized redirect path');
			return;
		}

		res.writeHead(302, {
			Location: requestURL.toString(),
		});

		res.end();
	}

	private static async processAuthorizeAction(
		req: IIncomingMessage,
		res: ServerResponse,
		service: IServiceProviderOptions,
		samlObject: ISAMLAction,
	): Promise<void> {
		const serviceProvider = new SAMLServiceProvider(service);
		let url: string | undefined;
		const loginClient = SAMLUtils.isSupportedLoginClient(req.query.loginClient) ? req.query.loginClient : undefined;

		try {
			url = await serviceProvider.getAuthorizeUrl(samlObject.credentialToken, loginClient);
		} catch (err: any) {
			SAMLUtils.error({ err, msg: 'Unable to generate authorize url' });
			url = `${getWorkspaceURL()}/`;
		}

		res.writeHead(302, {
			Location: url,
		});
		res.end();
	}

	private static async processValidateAction(
		req: IIncomingMessage,
		res: ServerResponse,
		service: IServiceProviderOptions,
		_samlObject: ISAMLAction,
	): Promise<void> {
		const redirect = (url?: string) => {
			res.writeHead(302, {
				Location: url ?? `${getWorkspaceURL()}/`,
			});
			res.end();
		};

		const envelope = await getSAMLEnvelope(req, 'SAMLResponse', 'HTTP-POST').catch((err) => SAMLUtils.error(err));

		if (!envelope) {
			SAMLUtils.error({ msg: 'No envelope found for SAML Response' });
			return redirect();
		}

		const serviceProvider = new SAMLServiceProvider(service);
		const { provider, loginClient } = SAMLUtils.decodeAuthorizeRelayState(envelope.relayState);
		// Keep exposing the provider as the relay state for downstream profile mapping.
		SAMLUtils.relayState = provider ?? null;
		serviceProvider.validateResponse(envelope, async (err, profile /* , loggedOut*/) => {
			try {
				if (err) {
					SAMLUtils.error(err);
					throw new Error('Unable to validate response url');
				}

				if (!profile) {
					throw new Error('No user data collected from IdP response.');
				}

				const baseExpireAt = profile.expireAt instanceof Date ? profile.expireAt : new Date(Date.now() + 300000);

				const safeExpireAt = new Date(baseExpireAt.getTime() + (service.allowedClockDrift || 0));

				if (!profile.assertionId || !profile.issuer) {
					SAMLUtils.error({ msg: 'Invalid SAML response: missing Assertion ID or Issuer', profile });
					throw new Error('Invalid SAML response: missing Assertion ID or Issuer.');
				}

				if (!(await SamlUsedAssertions.markUsed(profile.assertionId, profile.issuer, safeExpireAt))) {
					SAMLUtils.warn({ msg: 'SAML assertion replay detected', issuer: profile.issuer, assertionId: profile.assertionId });
					throw new Error('An assertion with the same ID cannot be used more than once.');
				}

				// create a random token to store the login result
				// to test an IdP initiated login on localhost, use the following URL (assuming SimpleSAMLPHP on localhost:8080):
				// http://localhost:8080/simplesaml/saml2/idp/SSOService.php?spentityid=http://localhost:3000/_saml/metadata/test-sp
				const credentialToken = Random.id();

				const loginResult = {
					profile,
				};

				await this.storeCredential(credentialToken, loginResult);

				let redirectPath = SAMLUtils.getValidationActionRedirectPath(credentialToken);
				if (loginClient) {
					redirectPath += `&loginClient=${loginClient}`;
				}

				const url = getWorkspaceURL(redirectPath);
				redirect(url);
			} catch (err) {
				SAMLUtils.error({ err });
				redirect();
			}
		});
	}

	private static async findUser(username: string | undefined, emailRegex: RegExp): Promise<IUser | undefined | null> {
		const { globalSettings } = SAMLUtils;

		if (globalSettings.immutableProperty === 'Username') {
			if (username) {
				return Users.findOne({
					username,
				});
			}

			return;
		}

		return Users.findOne({
			'emails.address': emailRegex,
		});
	}

	private static guessNameFromUsername(username: string): string {
		return username
			.replace(/\W/g, ' ')
			.replace(/\s(.)/g, (u) => u.toUpperCase())
			.replace(/^(.)/, (u) => u.toLowerCase())
			.replace(/^\w/, (u) => u.toUpperCase());
	}

	private static async subscribeToSAMLChannels(channels: Array<string>, user: IUser): Promise<void> {
		const { includePrivateChannelsInUpdate } = SAMLUtils.globalSettings;
		try {
			for (let roomName of channels) {
				roomName = roomName.trim();
				if (!roomName) {
					continue;
				}

				const privRoom = await Rooms.findOneByNameAndType(roomName, 'p', {});

				if (privRoom && includePrivateChannelsInUpdate === true) {
					await addUserToRoom(privRoom._id, user);
					continue;
				}

				const room = await Rooms.findOneByNameAndType(roomName, 'c', {});
				if (room) {
					await addUserToRoom(room._id, user);
					continue;
				}

				if (!room && !privRoom) {
					// If the user doesn't have an username yet, we can't create new rooms for them
					if (user.username) {
						await createRoom('c', roomName, user);
					}
				}
			}
		} catch (err: any) {
			SystemLogger.error({ err });
		}
	}
}
