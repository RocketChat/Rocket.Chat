import { hashLoginToken } from '@rocket.chat/account-utils';
import { ClientSafeError, Presence, Team, isClientSafeError } from '@rocket.chat/core-services';
import type { IExportOperation, ILoginToken, IPersonalAccessToken, IUser } from '@rocket.chat/core-typings';
import { UserStatus } from '@rocket.chat/core-typings';
import { Users, Subscriptions, Sessions, OAuthAccessTokens, OAuthRefreshTokens, OAuthAuthCodes } from '@rocket.chat/models';
import type { DefaultUserInfo, PaginatedResult } from '@rocket.chat/rest-typings';
import {
	ajv,
	ajvQuery,
	isUserCreateParamsPOST,
	isUserDeactivateIdleParamsPOST,
	isUserLogoutParamsPOST,
	isUserRegisterParamsPOST,
	isUsersAutocompleteProps,
	isUsersCheckUsernameAvailabilityParamsGET,
	isUserSetActiveStatusParamsPOST,
	isUsersGetPresenceParamsGET,
	isUsersGetStatusParamsGET,
	isUsersInfoParamsGetProps,
	isUsersListParamsGET,
	isUsersListStatusProps,
	isUsersListStatusVisibilityParamsGET,
	isUsersListTeamsProps,
	isUsersPresenceParamsGET,
	isUsersRequestDataDownloadParamsGET,
	isUsersSendConfirmationEmailParamsPOST,
	isUsersSendWelcomeEmailProps,
	isUsersSetAvatarProps,
	isUsersSetPreferencesParamsPOST,
	isUsersUpdateOwnBasicInfoParamsPOST,
	isUsersUpdateParamsPOST,
	paginatedResponseProperties,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateInternalErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import { isHiddenFor } from '@rocket.chat/streamer';
import { escapeRegExp, getLoginExpirationInMs } from '@rocket.chat/tools';
import type { Filter } from 'mongodb';

import { generatePersonalAccessTokenOfUser } from '../../../imports/personal-access-tokens/server/api/methods/generateToken';
import { regeneratePersonalAccessTokenOfUser } from '../../../imports/personal-access-tokens/server/api/methods/regenerateToken';
import { removePersonalAccessTokenOfUser } from '../../../imports/personal-access-tokens/server/api/methods/removeToken';
import { runUserLogoutCleanUp } from '../../hooks/userLogoutCleanUp';
import { getUserForCheck, emailCheck } from '../../lib/2fa/code';
import { resetTOTP } from '../../lib/2fa/functions/resetTOTP';
import { codesRemainingTotp, disableTotp, enableTotp, regenerateTotpCodes, validateTotpTempToken } from '../../lib/2fa/functions/totp';
import { UserChangedAuditStore } from '../../lib/auditServerEvents/userChanged';
import { triggerPostUserCreated } from '../../lib/auth/triggerPostUserCreated';
import { hasAllPermissionAsync, hasPermissionAsync } from '../../lib/authorization/hasPermission';
import { i18n } from '../../lib/i18n';
import { SystemLogger } from '../../lib/logger/system';
import { notifyOnUserChange, notifyOnUserChangeAsync } from '../../lib/notifyListener';
import { resetUserE2EEncriptionKey } from '../../lib/resetUserE2EKey';
import { validateNameChars } from '../../lib/shared/validateNameChars';
import { excludingHiddenFilter } from '../../lib/statusVisibility/effectiveStatus';
import { getUsersHiddenFrom, filterHiddenUsers, redactHiddenUser, redactHiddenUsers } from '../../lib/statusVisibility/hiddenUsers';
import { resolveUsersByIds } from '../../lib/statusVisibility/resolveUsers';
import { isAdminHidingAllowed, isUserHidingAllowed } from '../../lib/statusVisibility/settings';
import { checkEmailAvailability } from '../../lib/users/checkEmailAvailability';
import { checkUsernameAvailability, checkUsernameAvailabilityWithValidation } from '../../lib/users/checkUsernameAvailability';
import { deleteUser } from '../../lib/users/deleteUser';
import { getAvatarSuggestionForUser } from '../../lib/users/getAvatarSuggestionForUser';
import { getFullUserDataByUniqueSearchTerm, defaultFields, fullFields } from '../../lib/users/getFullUserData';
import { generateUsernameSuggestion } from '../../lib/users/getUsernameSuggestion';
import { saveCustomFields } from '../../lib/users/saveCustomFields';
import { saveCustomFieldsWithoutValidation } from '../../lib/users/saveCustomFieldsWithoutValidation';
import { saveUser } from '../../lib/users/saveUser';
import { sendWelcomeEmail } from '../../lib/users/saveUser/sendUserEmail';
import { canEditExtension } from '../../lib/users/saveUser/validateUserEditing';
import { setUserAvatar } from '../../lib/users/setUserAvatar';
import { setUsernameWithValidation } from '../../lib/users/setUsername';
import { validateCustomFields } from '../../lib/users/validateCustomFields';
import { validateUsername } from '../../lib/users/validateUsername';
import { verifyEmail } from '../../lib/users/verifyEmail';
import { isSMTPConfigured } from '../../lib/utils/functions/isSMTPConfigured';
import { getURL } from '../../lib/utils/getURL';
import { generateAccessToken } from '../../meteor-methods/auth/createToken';
import { sendConfirmationEmail } from '../../meteor-methods/auth/sendConfirmationEmail';
import { sendForgotPasswordEmail } from '../../meteor-methods/auth/sendForgotPasswordEmail';
import { requestDataDownload } from '../../meteor-methods/platform/requestDataDownload';
import { deleteUserOwnAccount } from '../../meteor-methods/users/deleteUserOwnAccount';
import { registerUser } from '../../meteor-methods/users/registerUser';
import { resetAvatar } from '../../meteor-methods/users/resetAvatar';
import { saveUserPreferences } from '../../meteor-methods/users/saveUserPreferences';
import { executeSaveUserProfile } from '../../meteor-methods/users/saveUserProfile';
import { executeSetUserActiveStatus } from '../../meteor-methods/users/setUserActiveStatus';
import { settings } from '../../settings';
import { API } from '../api';
import type { ExtractRoutesFromAPI } from '../ApiClass';
import { getPaginationItems } from '../lib/getPaginationItems';
import { getUploadFormData } from '../lib/getUploadFormData';
import { getUserFromParams } from '../lib/getUserFromParams';
import { getUserInfo } from '../lib/getUserInfo';
import { isUserFromParams } from '../lib/isUserFromParams';
import { isValidQuery } from '../lib/isValidQuery';
import { queryFiltersStatus } from '../lib/queryFiltersStatus';
import { findPaginatedUsersByStatus, findUsersToAutocomplete, getInclusiveFields, getNonEmptyFields, getNonEmptyQuery } from '../lib/users';

const voidSuccessResponse = ajv.compile<void>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
	},
	required: ['success'],
	additionalProperties: false,
});

// user shape varies by projection and permissions — use $ref when IUser is available in typia
const userObjectResponse = ajv.compile<{ user: object }>({
	type: 'object',
	properties: {
		user: { type: 'object' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['user', 'success'],
	additionalProperties: false,
});

API.v1.post(
	'users.update',
	{
		summary: 'Update User Details',
		tags: ['Users'],
		description: `Use this endpoint to update the details of an existing user. This endpoint requires 2FA.

**Permissions required**:
- \`edit-other-user-password\`: Permission to modify other user's passwords
- \`edit-other-user-info_description\`: Permission to change other user's name, username or email address
- \`edit-other-user-active-status\`: Permission to enable or disable other accounts

### Changelog
| Version      | Description | 
| ---------------- | ------------|
|9.0.0            | Renamed \`freeSwitchExtension\` to \`sipExtension\`. Added the \`phones\` field.       |
|7.0.0             | Removed upsert behaviour and stopped allowing \`joinDefaultChannels\` param|
|0.48.0            | Renamed to \`users.update\`       |
|0.35.0            | Added       |`,
		examples: {
			response: {
				200: {
					Example: {
						value: {
							user: {
								_id: 'PMGoujw82oETsaw9828rQh2oXM',
								createdAt: '2026-02-24T23:22:54.986Z',
								username: 'agent2',
								emails: [
									{
										address: 'agent2@agent.com',
										verified: false,
									},
								],
								type: 'user',
								roles: ['user', 'livechat-agent'],
								status: 'offline',
								active: true,
								inactiveReason: null,
								name: 'Agent 2 Updated',
								_updatedAt: '2026-02-25T14:25:59.157Z',
								__rooms: ['GENERAL'],
								requirePasswordChange: false,
								settings: {},
								statusText: '',
								livechatStatusSystemModified: false,
								statusLivechat: 'not-available',
							},
							success: true,
						},
					},
				},
				400: {
					'Example 1': {
						value: {
							success: false,
							error: 'Editing user is not allowed [error-action-not-allowed]',
							errorType: 'error-action-not-allowed',
							details: {
								method: 'insertOrUpdateUser',
								action: 'Editing_user',
							},
						},
					},
					'user-last-owner': {
						value: {
							success: false,
							error: '[user-last-owner]',
							errorType: 'user-last-owner',
							details: {
								shouldBeRemoved: ['cascade-test-group'],
								shouldChangeOwner: [],
							},
						},
					},
				},
			},
		},
		authRequired: true,
		twoFactorRequired: true,
		body: isUsersUpdateParamsPOST,
		response: {
			200: userObjectResponse,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const userData = { _id: this.bodyParams.userId, ...this.bodyParams.data };

		if (userData.name && !validateNameChars(userData.name)) {
			return API.v1.failure('Name contains invalid characters');
		}
		const auditStore = new UserChangedAuditStore({
			_id: this.user._id,
			ip: this.requestIp || '',
			useragent: this.request.headers.get('user-agent') || '',
			username: this.user.username,
		});

		await saveUser(this.userId, userData, { auditStore });

		if (typeof this.bodyParams.data.active !== 'undefined') {
			const {
				userId,
				data: { active },
				confirmRelinquish,
			} = this.bodyParams;
			await executeSetUserActiveStatus(this.userId, userId, active, Boolean(confirmRelinquish));
		}

		const { fields } = await this.parseJsonQuery();

		const user = await Users.findOneById(this.bodyParams.userId, { projection: fields });
		if (!user) {
			return API.v1.failure('User not found');
		}

		return API.v1.success({ user });
	},
);

API.v1
	.post(
		'users.updateOwnBasicInfo',
		{
			summary: 'Update Own Basic Information',
			tags: ['Users'],
			description: `Update your account information using this endpoint.
* To change your email or password, you must confirm it using TOTP. If you don't have 2FA enabled in your account (token code or email), TOTP will require the current password method. Note that if 2FA is not enabled in the workspace, the 2FA headers are not required.
* If you add the \`currentPassword\` encrypted in SHA256 to the request body, the request won't require TOTP again.

Requests are limited to 5 per minute per client IP address. Users with the \`api-bypass-rate-limit\` permission are not rate limited.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|9.1.0            | Rate limit raised to 5/min. \`newPassword\` limited to 256 characters. |
|9.0.0            | Added the \`phones\` field.       |
|6.4.0            | Add \`bio\` and \`statusType\` parameters.       |
|0.62.2            | Added       |`,
			examples: {
				response: {
					200: {
						'Success Example': {
							value: {
								user: {
									_id: 'rbAXPnMktTFbNpwtJ',
									createdAt: '2023-02-20T13:42:07.119Z',
									services: {
										password: {
											bcrypt: '$2b$10$E9ppW3T2itbMEcDvOdWBR.NXiW3YbifRHwBhjVkt26r1XS8yNhh6u',
										},
										email2fa: {
											enabled: true,
											changedAt: '2023-02-20T13:42:07.118Z',
										},
										resume: {
											loginTokens: [
												{
													when: '2023-09-16T09:27:10.959Z',
													hashedToken: 'A1jmsVCHHH2SkXHrEJDfumN+VtUP3tcuJ/OGseGrRbA=',
													twoFactorAuthorizedHash: '3067196228a830eacd6181a6977fe86a',
													twoFactorAuthorizedUntil: '2023-09-19T16:40:58.767Z',
												},
												{
													when: '2023-09-18T10:37:58.218Z',
													hashedToken: 'RLdxvu9dDnk6QRwFdaK3my1AoPeGaR5lTkK+zEhTuPk=',
												},
												{
													when: '2023-09-18T10:41:25.814Z',
													hashedToken: 'zWZ8wW9PNlVuI2Q65vK/9vytaONk1BXxaWcNld4qvEc=',
												},
											],
										},
										email: {
											verificationTokens: [
												{
													token: 'lHq_4L8Orgxu2p5NhfVb0V9kA7kO1VaBXA5GmaJiuX3',
													address: 'test@test.com',
													when: '2023-05-23T18:47:07.142Z',
												},
											],
										},
										totp: {
											enabled: false,
										},
										passwordHistory: [
											'$2b$10$n1.FV8S2mxz7GzXA392V5OaDa5X0WR1DQ4eGGFKI/wpdhS9sVIC6S',
											'$2b$10$4I68O5mlR.C8dRhtZ4Mj6us6EMwRHNIUqEWQe/nOhISs4e8RtOliW',
											'$2b$10$AU9Ncfd8bO5TpE.5iLMjyujdd6RVJaoeKckVqo3MMO9Ngc3oyMAs2',
										],
									},
									username: 'roxie',
									emails: [
										{
											address: 'test@test.com',
											verified: true,
										},
									],
									type: 'user',
									status: 'offline',
									active: true,
									_updatedAt: '2023-09-19T16:10:58.873Z',
									__rooms: ['GENERAL', 'siyr2oWQJBjQjhLwr', '6GFJ3tbmHiyHbahmC', '64f0f82c2c26843a68c1f7ba'],
									roles: ['user', 'admin', 'livechat-agent', 'livechat-manager'],
									name: 'test test',
									settings: {
										preferences: {
											themeAppearence: 'light',
										},
										profile: {},
									},
									lastLogin: '2023-09-19T16:00:19.657Z',
									statusConnection: 'away',
									utcOffset: 1,
									banners: {
										'versionUpdate-6_0_0': {
											id: 'versionUpdate-6_0_0',
											priority: 10,
											title: 'Update_your_RocketChat',
											text: 'New_version_available_(s)',
											textArguments: ['6.0.0'],
											link: 'https://github.com/RocketChat/Rocket.Chat/releases/tag/6.0.0',
											modifiers: [],
											read: true,
										},
										'versionUpdate-6_2_8': {
											id: 'versionUpdate-6_2_8',
											priority: 10,
											title: 'Update_your_RocketChat',
											text: 'New_version_available_(s)',
											textArguments: ['6.2.8'],
											link: 'https://github.com/RocketChat/Rocket.Chat/releases/tag/6.2.8',
											modifiers: [],
										},
									},
									statusDefault: 'offline',
									statusText: 'On a vacation',
									operator: true,
									livechatStatusSystemModified: false,
									statusLivechat: 'available',
									livechatCount: 8,
									livechat: {
										maxNumberSimultaneousChat: '',
									},
									bio: 'Engineer',
									nickname: '',
								},
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'data' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			authRequired: true,
			userWithoutUsername: true,
			body: isUsersUpdateOwnBasicInfoParamsPOST,
			rateLimiterOptions: {
				numRequestsAllowed: 5,
				intervalTimeInMS: 60000,
			},
			response: {
				200: userObjectResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const userData = {
				email: this.bodyParams.data.email,
				realname: this.bodyParams.data.name,
				username: this.bodyParams.data.username,
				nickname: this.bodyParams.data.nickname,
				bio: this.bodyParams.data.bio,
				statusText: this.bodyParams.data.statusText,
				statusType: this.bodyParams.data.statusType,
				newPassword: this.bodyParams.data.newPassword,
				typedPassword: this.bodyParams.data.currentPassword,
				phones: this.bodyParams.data.phones,
			};

			if (userData.realname && !validateNameChars(userData.realname)) {
				return API.v1.failure('Name contains invalid characters');
			}

			// saveUserProfile now uses the default two factor authentication procedures, so we need to provide that
			const twoFactorOptions = !userData.typedPassword
				? null
				: {
						twoFactorCode: userData.typedPassword,
						twoFactorMethod: 'password',
					};

			await executeSaveUserProfile.call(this, this.user, userData, this.bodyParams.customFields, twoFactorOptions);

			return API.v1.success({
				user: await getUserInfo((await Users.findOneById(this.userId, { projection: API.v1.defaultFieldsToExclude })) as IUser, false),
			});
		},
	)
	.post(
		'users.setPreferences',
		{
			summary: 'Set User Preferences',
			tags: ['Users'],
			description: `Set preferences for your account. If you want to edit another user's preferences, you need the permission \`edit-other-user-info\`.

Use \`statusVisibilityDenied\` to specify the usernames of people who cannot see your presence and status message. Send an empty array to clear the list. Status hiding takes effect only when the Premium **User status hiding** setting (\`Accounts_StatusVisibility_Enabled\`) is enabled. You can change only your own list; if \`userId\` identifies another user, this preference is ignored.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|8.9.0            | Added the \`sidebarCategories\` preference. |
|8.8.0            | Added the \`statusVisibilityDenied\` preference. |
|8.6.0            | Added \`utcOffset\` property.       |
|2.3.0            | Added \`desktopNotificationRequireInteraction\` property.       |`,
			examples: {
				body: {
					Example: {
						value: {
							userId: 'rbAXPnMktTFbNpwtJ',
							data: {
								language: 'en',
								newRoomNotification: 'door',
								newMessageNotification: 'chime',
								muteFocusedConversations: true,
								clockMode: 0,
								useEmojis: true,
								convertAsciiEmoji: true,
								saveMobileBandwidth: true,
								collapseMediaByDefault: true,
								autoImageLoad: true,
								emailNotificationMode: 'mentions',
								unreadAlert: true,
								notificationsSoundVolume: 0,
								desktopNotifications: 'mentions',
								pushNotifications: 'mentions',
								enableAutoAway: true,
								highlights: ['["deploy", "docker"]'],
								messageViewMode: 0,
								hideUsernames: true,
								hideRoles: true,
								displayAvatars: true,
								hideFlexTab: true,
								sendOnEnter: 'string',
								idleTimeLimit: 300,
								sidebarShowFavorites: true,
								sidebarShowUnread: true,
								statusVisibilityDenied: ['bob', 'rocket.cat'],
								sidebarSortby: 'string',
								sidebarViewMode: 'string',
								sidebarDisplayAvatar: true,
								sidebarGroupByType: true,
								sidebarCategories: [
									{
										_id: 'Favorites',
										name: 'Favorites',
										default: true,
									},
									{
										_id: 'qT7bXk2mZ9wLpR4sD',
										name: 'Project Apollo',
										showUnreads: true,
										keepUnreadsOnTop: false,
									},
									{
										_id: 'Channels',
										name: 'Channels',
										default: true,
									},
								],
								dontAskAgainList: [{}],
								notifyCalendarEvents: false,
								themeAppearence: 'auto',
							},
						},
					},
				},
				response: {
					200: {
						'Success Example': {
							value: {
								user: {
									_id: 'rbAXPnMktTFbNpwtJ',
									settings: {
										preferences: {
											statusVisibilityDenied: ['bob', 'rocket.cat'],
											language: 'en',
										},
									},
								},
								success: true,
							},
						},
					},
					400: {
						'Invalid Parameter': {
							value: {
								success: false,
								error: "must have required property 'data' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			authRequired: true,
			body: isUsersSetPreferencesParamsPOST,
			response: {
				200: userObjectResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			if (
				this.bodyParams.userId &&
				this.bodyParams.userId !== this.userId &&
				!(await hasPermissionAsync(this.user, 'edit-other-user-info'))
			) {
				throw new ClientSafeError('error-action-not-allowed', 'Editing user is not allowed');
			}
			const userId = this.bodyParams.userId ? this.bodyParams.userId : this.userId;
			if (!(await Users.findOneById(userId))) {
				throw new ClientSafeError('error-invalid-user', 'The optional "userId" param provided does not match any users');
			}

			const { statusVisibilityDenied: _ownBlockList, ...preferences } = this.bodyParams.data;

			await saveUserPreferences(userId === this.userId ? this.bodyParams.data : preferences, userId);
			const user = await Users.findOneById(userId, {
				projection: {
					'settings.preferences': 1,
					'language': 1,
				},
			});

			if (!user) {
				return API.v1.failure('User not found');
			}

			const { statusVisibilityDenied, ...savedPreferences } = user.settings?.preferences ?? {};

			return API.v1.success({
				user: {
					_id: user._id,
					settings: {
						preferences: {
							...savedPreferences,
							...(userId === this.userId &&
								isUserHidingAllowed() &&
								statusVisibilityDenied?.length && {
									statusVisibilityDenied: (await resolveUsersByIds(statusVisibilityDenied)).usernames,
								}),
							language: user.language,
						},
					},
				},
			});
		},
	)
	.post(
		'users.setAvatar',
		{
			summary: 'Set User Avatar',
			tags: ['Users'],
			description: `Use this endpoint to change your or another user's avatar. You can change avatars only if the \`AllowUserAvatarChange\` setting under **Accounts** is enabled. To change another user's avatar, you need the permission: \`edit-other-user-avatar\`.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|8.7.0             | Added optional \`service\` multipart field (stored as \`avatarOrigin\`)       |
|0.56.0            | Add support for \`username\` argument.       |
|0.48.0            | Set other users avatars if the callee has permission.       |
|0.46.0            | Added       |`,
			examples: {
				body: {
					Example: {
						value: {
							avatarUrl: 'http://domain.tld/to/my/own/avatar.jpg',
						},
					},
				},
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'Missing Content-Type',
							},
						},
					},
				},
			},
			authRequired: true,
			body: isUsersSetAvatarProps,
			response: {
				200: voidSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const canEditOtherUserAvatar = await hasPermissionAsync(this.user, 'edit-other-user-avatar');

			if (!settings.get('Accounts_AllowUserAvatarChange') && !canEditOtherUserAvatar) {
				throw new ClientSafeError('error-not-allowed', 'Change avatar is not allowed', {
					method: 'users.setAvatar',
				});
			}

			let user = await (async (): Promise<Pick<IUser, '_id' | 'username'> | undefined | null> => {
				if (isUserFromParams(this.bodyParams, this.userId, this.user)) {
					return Users.findOneById(this.userId);
				}
				if (canEditOtherUserAvatar) {
					return getUserFromParams(this.bodyParams);
				}
			})();

			if (!user) {
				return API.v1.forbidden();
			}

			if (this.bodyParams.avatarUrl) {
				await setUserAvatar(user, this.bodyParams.avatarUrl, '', 'url');
				return API.v1.success();
			}

			const image = await getUploadFormData(
				{
					request: this.request,
				},
				{ field: 'image', sizeLimit: settings.get('FileUpload_MaxFileSize') },
			);

			if (!image) {
				return API.v1.failure("The 'image' param is required");
			}

			const { fields, fileBuffer, mimetype } = image;

			const sentTheUserByFormData = fields.userId || fields.username;
			if (sentTheUserByFormData) {
				if (fields.userId) {
					user = await Users.findOneById<Pick<IUser, '_id' | 'username'>>(fields.userId, { projection: { username: 1 } });
				} else if (fields.username) {
					user = await Users.findOneByUsernameIgnoringCase<Pick<IUser, '_id' | 'username'>>(fields.username, {
						projection: { username: 1 },
					});
				}

				if (!user) {
					throw new ClientSafeError('error-invalid-user', 'The optional "userId" or "username" param provided does not match any users');
				}

				const isAnotherUser = this.userId !== user._id;
				if (isAnotherUser && !(await hasPermissionAsync(this.user, 'edit-other-user-avatar'))) {
					throw new ClientSafeError('error-not-allowed', 'Not allowed');
				}
			}

			// an avatar coming from an OAuth service suggestion carries the provider data URI (a string) in the
			// image field; setUserAvatar parses it and records the provider name as the avatar origin. A regular
			// upload has no service and is stored from the binary buffer.
			if (typeof fields.service === 'string' && fields.service.length > 0) {
				await setUserAvatar(user, fileBuffer.toString('utf8'), mimetype, fields.service);
				return API.v1.success();
			}

			await setUserAvatar(user, fileBuffer, mimetype, 'rest');

			return API.v1.success();
		},
	)
	.post(
		'users.create',
		{
			summary: 'Create User',
			tags: ['Users'],
			description: `Create a new user in your workspace. This endpoint is typically used by admins to create user accounts in the workspace.

Permissions required:
- \`create-user\`: Permission to create users
- \`edit-other-user-active-status\`: Permission to enable or disable other accounts


### Changelog
| Version      | Description | 
| ---------------- | ------------|
|9.0.0            | Renamed \`freeSwitchExtension\` to \`sipExtension\`. Added the \`phones\` field.       |
|0.48.0            | \`role\` property is now \`roles\` which is an array of strings for the roles to create the user with.       |
|0.45.0            | Users created via this now join the default channels.       |
|0.40.0            | Added       |`,
			examples: {
				response: {
					200: {
						'Success Example': {
							value: {
								user: {
									_id: 'BsNr28znDkG8aeo7W',
									createdAt: '2016-09-13T14:57:56.037Z',
									services: {
										password: {
											bcrypt: '$2a$i7BFS55uFYRf5TE4ErSUH8HymMNAbpMAvsOcl2C',
										},
									},
									username: 'uniqueusername',
									emails: [
										{
											address: 'email@user.tld',
											verified: false,
										},
									],
									type: 'user',
									status: 'offline',
									active: true,
									roles: ['user'],
									_updatedAt: '2016-09-13T14:57:56.175Z',
									name: 'name',
									settings: {},
								},
								success: true,
							},
						},
					},
					400: {
						'Permission Error': {
							value: {
								success: false,
								error: 'Adding user is not allowed [error-action-not-allowed]',
								errorType: 'error-action-not-allowed',
								details: {
									method: 'insertOrUpdateUser',
									action: 'Adding_user',
								},
							},
						},
					},
				},
			},
			authRequired: true,
			body: isUserCreateParamsPOST,
			response: {
				200: userObjectResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			// New change made by pull request #5152
			if (typeof this.bodyParams.joinDefaultChannels === 'undefined') {
				this.bodyParams.joinDefaultChannels = true;
			}

			if (this.bodyParams.name && !validateNameChars(this.bodyParams.name)) {
				return API.v1.failure('Name contains invalid characters');
			}

			if (this.bodyParams.customFields) {
				validateCustomFields(this.bodyParams.customFields);
			}

			if (this.bodyParams.sipExtension && !(await canEditExtension(this.bodyParams.sipExtension))) {
				return API.v1.failure('Setting user voice call extension is not allowed', 'error-action-not-allowed');
			}

			const newUserId = await saveUser(this.userId, this.bodyParams);
			const userId = typeof newUserId !== 'string' ? this.userId : newUserId;

			try {
				if (this.bodyParams.customFields) {
					await saveCustomFieldsWithoutValidation(userId, this.bodyParams.customFields);
				}

				if (typeof this.bodyParams.active !== 'undefined') {
					await executeSetUserActiveStatus(this.userId, userId, this.bodyParams.active);
				}
			} finally {
				if (typeof newUserId === 'string') {
					void triggerPostUserCreated(newUserId, this.user);
				}
			}

			const { fields } = await this.parseJsonQuery();

			const user = await Users.findOneById(userId, { projection: fields });
			if (!user) {
				return API.v1.failure('User not found');
			}

			return API.v1.success({ user });
		},
	);

API.v1.post(
	'users.delete',
	{
		summary: 'Delete User',
		tags: ['Users'],
		description: `Permanently deletes an existing user from your workspace. Permission required: \`delete-user\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|3.7.0            | Added \`confirmRelinquish\` to the payload.       |
|0.35.0            | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						userId: 'BsNr28znDkG8aeo7W',
						confirmRelinquish: true,
					},
				},
			},
			response: {
				200: {
					Example: {
						value: {
							success: true,
							deletedRooms: [],
						},
					},
				},
				400: {
					Example: {
						value: {
							success: false,
							error: 'The required "userId" or "username" param was not provided [error-user-param-not-provided]',
							errorType: 'error-user-param-not-provided',
						},
					},
				},
				403: {
					'Permission Error': {
						value: {
							success: false,
							error: 'forbidden',
						},
					},
				},
			},
		},
		authRequired: true,
		permissionsRequired: ['delete-user'],
		body: ajv.compile<{ userId?: string; username?: string; user?: string; confirmRelinquish?: boolean }>({
			type: 'object',
			properties: {
				userId: { type: 'string' },
				username: { type: 'string' },
				user: { type: 'string' },
				confirmRelinquish: { type: 'boolean', nullable: true },
			},
			anyOf: [{ required: ['userId'] }, { required: ['username'] }, { required: ['user'] }],
			additionalProperties: false,
		}),
		response: {
			200: ajv.compile<{ deletedRooms: string[] }>({
				type: 'object',
				properties: {
					deletedRooms: { type: 'array', items: { type: 'string' } },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['deletedRooms', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const user = await getUserFromParams(this.bodyParams);
		const { confirmRelinquish = false } = this.bodyParams;

		const { deletedRooms } = await deleteUser(user._id, confirmRelinquish, this.userId);

		return API.v1.success({ deletedRooms });
	},
);

API.v1.post(
	'users.deleteOwnAccount',
	{
		summary: 'Delete Own Account',
		tags: ['Users'],
		description: `Deletes your own user account. Requires the \`Allow Users to Delete Own Account\` setting enabled. Access this setting from **Manage** > **Workspace** > **Settings** > **Accounts**.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|3.7.0            | Added \`confirmRelinquish\` to the payload.       |
|0.67.0            | Added       |`,
		examples: {
			body: {
				'Example 1': {
					value: {
						password: '8f0e2f76e22b43e2855189877e7dc1e1e7d98c226c95db247cd1d547928334a9',
						confirmRelinquish: false,
					},
				},
			},
			response: {
				400: {
					'Example 1': {
						value: {
							success: false,
							error: 'Body parameter "password" is required.',
						},
					},
				},
			},
		},
		authRequired: true,
		body: ajv.compile<{ password: string; confirmRelinquish?: boolean }>({
			type: 'object',
			properties: {
				password: { type: 'string' },
				confirmRelinquish: { type: 'boolean', nullable: true },
			},
			required: ['password'],
			additionalProperties: false,
		}),
		response: {
			200: ajv.compile<void>({
				type: 'object',
				properties: {
					success: { type: 'boolean', enum: [true] },
				},
				required: ['success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		if (!settings.get('Accounts_AllowDeleteOwnAccount')) {
			throw new ClientSafeError('error-not-allowed', 'Not allowed');
		}

		const { confirmRelinquish = false } = this.bodyParams;

		await deleteUserOwnAccount(this.userId, this.bodyParams.password, confirmRelinquish);

		return API.v1.success();
	},
);

API.v1.post(
	'users.setActiveStatus',
	{
		summary: "Set User's Status Active",
		tags: ['Users'],
		description: `Activate or deactivate a user in the workspace.

Any one of the following permissions is required:
* \`edit-other-user-active-status\`: Change another user's active status.
* \`manage-moderation-actions\`: Manage moderation actions on reported users.

When a user is deactivated (\`activeStatus=false\`), Rocket.Chat revokes all of the user's login tokens and OAuth access tokens, refresh tokens, and authorization codes. The user can no longer call the REST API with previously issued OAuth credentials.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|8.5.0            | Added OAuth access token, refresh token, and authorization code revocation on deactivation. |
|3.7.0            | Added \`confirmRelinquish\` to the payload.       |
|0.75.0            | Added       |`,
		examples: {
			response: {
				200: {
					'Success Example': {
						value: {
							user: {
								_id: 'jJNyu4BQFqdgEcqnR',
								active: false,
							},
							success: true,
						},
					},
				},
				400: {
					'Example 1': {
						value: {
							success: false,
							error: `must have required property 'activeStatus'
[error-invalid-params]`,
							errorType: 'error-invalid-params',
						},
					},
					'user-last-owner': {
						value: {
							success: false,
							error: '[user-last-owner]',
							errorType: 'user-last-owner',
							details: {
								shouldBeRemoved: ['cascade-test-group'],
								shouldChangeOwner: [],
							},
						},
					},
				},
			},
		},
		authRequired: true,
		body: isUserSetActiveStatusParamsPOST,
		permissionsRequired: {
			POST: { permissions: ['edit-other-user-active-status', 'manage-moderation-actions'], operation: 'hasAny' },
		},
		response: {
			200: ajv.compile<{ user: Pick<IUser, '_id' | 'active'> }>({
				type: 'object',
				properties: {
					user: {
						type: 'object',
						properties: {
							_id: { type: 'string' },
							active: { type: 'boolean' },
						},
						required: ['_id', 'active'],
						additionalProperties: false,
					},
					success: { type: 'boolean', enum: [true] },
				},
				required: ['user', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { userId, activeStatus, confirmRelinquish = false } = this.bodyParams;
		await executeSetUserActiveStatus(this.userId, userId, activeStatus, confirmRelinquish);

		const user = await Users.findOneById(this.bodyParams.userId, { projection: { active: 1 } });
		if (!user) {
			return API.v1.failure('User not found');
		}
		return API.v1.success({
			user,
		});
	},
);

API.v1.post(
	'users.deactivateIdle',
	{
		summary: 'Deactivate Idle Users',
		tags: ['Users'],
		description: `Automatically deactivate idle users in your workspace based on the number of days and roles.

For every user that this endpoint deactivates, Rocket.Chat clears the user's login tokens and revokes their OAuth access tokens, refresh tokens, and authorization codes. Deactivated users can no longer call the REST API with previously issued OAuth credentials.

Permission required: \`edit-other-user-active-status\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|8.5.0            | Added login and OAuth token revocation for users deactivated by this endpoint. |
|3.1.0            | Added       |`,
		examples: {
			body: {
				'Example 1': {
					value: {
						daysIdle: 2,
						role: 'user',
					},
				},
			},
			response: {
				200: {
					'Success Example': {
						value: {
							count: 1,
							success: true,
						},
					},
				},
				400: {
					'Example 1': {
						value: {
							success: false,
							error: "must have required property 'daysIdle' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
				},
				403: {
					'Permission Error': {
						value: {
							success: false,
							error: 'forbidden',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isUserDeactivateIdleParamsPOST,
		permissionsRequired: ['edit-other-user-active-status'],
		response: {
			200: ajv.compile<{ count: number }>({
				type: 'object',
				properties: {
					count: { type: 'number' },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['count', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { daysIdle, role = 'user' } = this.bodyParams;

		const lastLoggedIn = new Date();
		lastLoggedIn.setDate(lastLoggedIn.getDate() - daysIdle);

		const ids = await Users.findActiveNotLoggedInAfterWithRole(lastLoggedIn, role, { projection: { _id: 1 } })
			.map(({ _id }: { _id: string }) => _id)
			.toArray();

		const { modifiedCount: count } = await Users.setActiveNotLoggedInAfterWithRole(lastLoggedIn, role, false);

		await Promise.all([
			OAuthAccessTokens.deleteByUserIds(ids),
			OAuthRefreshTokens.deleteByUserIds(ids),
			OAuthAuthCodes.deleteByUserIds(ids),
		]);

		ids.forEach((_id) => {
			void notifyOnUserChange({
				clientAction: 'updated',
				id: _id,
				diff: { 'services.resume.loginTokens': [], 'active': false },
			});
		});

		return API.v1.success({
			count,
		});
	},
);

API.v1.get(
	'users.info',
	{
		summary: "Get User's Info",
		tags: ['Users'],
		description: `Retrieves information about a user, limited to the details the caller is allowed to view. Look up the user by \`userId\`, \`username\`, \`importId\`, \`email\`, or \`sipExtension\`. Provide exactly one of these parameters per request.

This endpoint doesn't support the \`fields\` parameter. Use \`includeUserRooms\` instead.

When the Premium **User status hiding** feature is enabled and the requested user has hidden their status from the caller, the response shows the user as \`offline\` and omits \`statusText\`, \`statusSource\`, \`statusExpiresAt\`, \`statusDefault\`, and \`statusConnection\`. This restriction also applies to administrators. Users always see their own status.


### Changelog
| Version      | Description |
| ---------------- | ------------|
|9.0.0            | Renamed \`freeSwitchExtension\` to \`sipExtension\`. Added the \`phones\` field.       |
|8.8.0             | Added status visibility filtering |
|8.5.0             | Added \`freeSwitchExtension\` query parameter for user lookup |
|8.4.0             | Added \`email\` query parameter for user lookup |
|7.0.0             | Removed the \`fields\` query parameter       |
|3.4.0             | Added \`unread\` property inside \`rooms\` object       |
|0.70.0            | Added \`rooms\` property to response if the user request it and has the \`view-other-user-channels\` permission       |
|0.49.0            | Updated to support \`userId\` or \`username\`       |
|0.48.0            | Renamed to \`users.info\`       |
|0.35.0            | Added       |`,
		examples: {
			query: {
				userId: 'W7NHuX5ri2e3mu2Fc',
				email: 'john@example.com',
				sipExtension: '1234',
			},
			response: {
				200: {
					'Success Example': {
						value: {
							user: {
								_id: '5fRTXMt7DMJbpPJfh',
								createdAt: '2023-07-10T16:44:58.548Z',
								services: {
									password: true,
									email2fa: {
										enabled: true,
										changedAt: '2023-07-10T16:44:58.546Z',
									},
									resume: {
										loginTokens: [
											{
												when: '2023-10-05T18:55:02.996Z',
												hashedToken: '...',
											},
											{
												when: '2023-10-05T19:09:30.415Z',
												hashedToken: '....',
											},
											{
												when: '2023-10-10T23:40:46.098Z',
												hashedToken: '....',
											},
										],
									},
								},
								username: 'test.john',
								emails: [
									{
										address: 'test.john@test.com',
										verified: true,
									},
								],
								type: 'user',
								status: 'offline',
								active: true,
								roles: ['user', 'admin'],
								name: 'Test John',
								requirePasswordChange: false,
								lastLogin: '2023-10-10T23:40:46.093Z',
								statusConnection: 'offline',
								utcOffset: 1,
								statusText: '',
								avatarETag: 'GFoEi6wv3uAxnzDcD',
								nickname: 'tesuser2',
								sipExtension: '1234',
								phones: [
									{
										number: '+15551234567',
										label: 'Work',
									},
								],
								canViewAllInfo: true,
								rooms: [
									{
										_id: '651667dda2f73c7460e18cce',
										unread: 1,
										rid: 'JKa7R9zu2DinBhBN9',
										name: 'Livestream',
										t: 'c',
									},
									{
										_id: '64ac358a79f5c6e276cfe718',
										unread: 0,
										rid: 'GENERAL',
										name: 'general',
										t: 'c',
									},
									{
										_id: '64aca0e5aa5ad4273bfbfdb8',
										unread: 0,
										rid: '6GFJ3tbmHiyHbahmC',
										name: 'test-audit',
										t: 'c',
									},
									{
										_id: '64adb09baa5ad4273bfc0cc0',
										unread: 0,
										rid: '64adb09baa5ad4273bfc0cbf',
										name: 'test-room',
										t: 'c',
										roles: ['owner'],
									},
									{
										_id: '64fd791c2c26843a68c1f7e5',
										unread: 0,
										rid: 'siyr2oWQJBjQjhLwr',
										name: 'try',
										t: 'c',
										roles: [],
									},
									{
										_id: 'g5xHGWAGLA7vZXwW8',
										rid: '5fRTXMt7DMJbpPJfhrbAXPnMktTFbNpwtJ',
										name: 'roxie',
										t: 'd',
										unread: 2,
									},
									{
										_id: '64ef8a982c26843a68c1f7ae',
										unread: 0,
										rid: 'WDuJLFkjwk6L7LdFC',
										name: 'new',
										t: 'p',
										roles: ['leader'],
									},
								],
							},
							success: true,
						},
					},
				},
				400: {
					'Missing / invalid lookup': {
						value: {
							success: false,
							error: `must have required property 'userId'
 must have required property 'username'
 must have required property 'importId'
 must match a schema in anyOf [error-invalid-params]`,
							errorType: 'error-invalid-params',
						},
					},
					'User not found': {
						value: {
							success: false,
							error: 'User not found.',
						},
					},
				},
			},
		},
		parameterDescriptions: {
			userId:
				'The `userId` of the user. Alternatively, you can use `username`, `importId`, `email`, or `sipExtension` to retrieve user information.',
			username:
				'The username of the user. Alternatively, you can use `userId`, `importId`, `email`, or `sipExtension` to retrieve user information.',
			importId:
				'The import ID of the user. Alternatively, you can use `userId`, `username`, `email`, or `sipExtension` to retrieve user information.',
			includeUserRooms: 'Whether to include the list of rooms the user is a member of.',
			email:
				"Filter the results by entering the user's email. Alternatively, you can use `userId`, `username`, `importId`, or `sipExtension` to retrieve user information.",
			sipExtension:
				'The SIP extension assigned to the user (formerly `freeSwitchExtension`). Alternatively, you can use `userId`, `username`, `importId`, or `email` to retrieve user information.',
		},
		authRequired: true,
		query: isUsersInfoParamsGetProps,
		response: {
			// user shape varies by projection, permissions, and includeUserRooms
			200: userObjectResponse,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const searchTerms: [string, 'id' | 'username' | 'importId' | 'email' | 'sipExtension'] | false =
			('userId' in this.queryParams && !!this.queryParams.userId && [this.queryParams.userId, 'id']) ||
			('username' in this.queryParams && !!this.queryParams.username && [this.queryParams.username, 'username']) ||
			('importId' in this.queryParams && !!this.queryParams.importId && [this.queryParams.importId, 'importId']) ||
			('email' in this.queryParams && !!this.queryParams.email && [this.queryParams.email, 'email']) ||
			('sipExtension' in this.queryParams && !!this.queryParams.sipExtension && [this.queryParams.sipExtension, 'sipExtension']);

		if (!searchTerms) {
			return API.v1.failure('Invalid search query.');
		}

		const user = await getFullUserDataByUniqueSearchTerm(this.userId, ...searchTerms);

		if (!user) {
			return API.v1.failure('User not found.');
		}

		const myself = user._id === this.userId;

		if (this.queryParams.includeUserRooms === 'true' && (myself || (await hasPermissionAsync(this.user, 'view-other-user-channels')))) {
			return API.v1.success({
				user: {
					...user,
					rooms: await Subscriptions.findByUserId(user._id, {
						projection: {
							rid: 1,
							name: 1,
							t: 1,
							roles: 1,
							unread: 1,
							federated: 1,
						},
						sort: {
							t: 1,
							name: 1,
						},
					}).toArray(),
				},
			});
		}

		return API.v1.success({
			user,
		});
	},
);

API.v1.get(
	'users.listByStatus',
	{
		summary: 'List Users by Status',
		tags: ['Users'],
		description: `Returns users filtered by activation status, whether they have logged in, user type, role, search term, or inactive reason.

When the Premium **User status hiding** feature is enabled, users who have hidden their status from the caller remain in the response but appear as \`offline\`, and their detailed status fields are omitted.

**Permissions required**:
- \`view-d-room\`: View direct messages.
- \`view-outside-room\`: View users outside the caller's rooms when \`Apply_permission_view-outside-room\` is enabled under **Settings** > **General** > **REST API**.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|8.8.0            | Added status visibility filtering. |
|6.8.0            | Added       |`,
		examples: {
			query: {
				'offset': 50,
				'count': 50,
				'status': 'active',
				'hasLoggedIn': true,
				'type': 'user',
				'roles[]': 'bot',
				'searchTerm': 'test',
				'inactiveReason[]': 'deactivated',
			},
			response: {
				200: {
					Success: {
						value: {
							users: [
								{
									_id: 'W7MRNgkYLXKKAGNvW',
									username: 'agent1',
									emails: [
										{
											address: 'agent1@agent.com',
											verified: false,
										},
									],
									type: 'user',
									roles: ['user', 'livechat-agent'],
									status: 'offline',
									active: true,
									name: 'Agent 1',
									lastLogin: '2024-04-24T17:47:50.485Z',
								},
								{
									_id: 'Tf44Q5AaYDehtJLzA',
									username: 'agent2',
									emails: [
										{
											address: 'agent2@agent.com',
											verified: false,
										},
									],
									type: 'user',
									roles: ['user', 'livechat-agent'],
									status: 'offline',
									active: true,
									name: 'Agent 2',
									lastLogin: '2024-04-29T16:38:56.809Z',
								},
								{
									_id: 'JwATAtGzrzHYHCXFy',
									username: 'agent3',
									emails: [
										{
											address: 'agent3@agent.com',
											verified: false,
										},
									],
									type: 'user',
									roles: ['user', 'livechat-agent'],
									status: 'online',
									active: true,
									name: 'Agent3',
									lastLogin: '2024-04-30T16:59:21.879Z',
								},
								{
									_id: 'u6C62WdHKNk5X8Rzr',
									username: 'guy',
									emails: [
										{
											address: 'guy@guy.com',
											verified: false,
										},
									],
									type: 'user',
									roles: ['user'],
									status: 'offline',
									active: true,
									name: 'guy',
								},
								{
									_id: 'rocket.cat',
									name: 'Rocket.Cat',
									username: 'rocket.cat',
									status: 'online',
									active: true,
									type: 'bot',
									roles: ['bot'],
									avatarETag: 'MEhPLkenJqs3jTJP5',
								},
							],
							count: 5,
							offset: 0,
							total: 5,
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			'inactiveReason': 'Only returns users whose inactive reason is one of `deactivated`, `pending_approval` or `idle_too_long`.',
			'roles': 'Only returns users that have the given roles.',
			'statusManagement':
				'`managed` only returns users whose presence or status visibility is managed by an administrator, `default` excludes them; requires admin permissions.',
			'offset':
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			'sort':
				'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			'count':
				'How many items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			'status': 'Filter users based on their activation status. It can either  be `active` or `deactivated`',
			'hasLoggedIn': 'Filter the users who have logged into their accounts for the first time.',
			'type': "Filter the type of users to be returned. For example, 'bot', 'user', 'app', etc.",
			'roles[]': 'Filter the users returned based on a list of roles.',
			'searchTerm': 'Filter the list of users returned based on a search term',
			'inactiveReason[]':
				'Filter the users based on the reason for inactive status. The options are: `idle_too_long`, `deactivated`, and `pending_approval`.',
		},
		authRequired: true,
		query: isUsersListStatusProps,
		permissionsRequired: ['view-d-room'],
		response: {
			200: ajv.compile<{ users: IUser[]; count: number; offset: number; total: number }>({
				type: 'object',
				properties: {
					// user shape varies by projection and permissions
					users: { type: 'array', items: {} },
					...paginatedResponseProperties,
					success: { type: 'boolean', enum: [true] },
				},
				required: ['users', 'count', 'offset', 'total', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		if (
			settings.get('API_Apply_permission_view-outside-room_on_users-list') &&
			!(await hasPermissionAsync(this.user, 'view-outside-room'))
		) {
			return API.v1.forbidden();
		}

		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort } = await this.parseJsonQuery();
		const { status, hasLoggedIn, type, roles, searchTerm, inactiveReason, statusManagement } = this.queryParams;

		if (
			statusManagement &&
			!(isAdminHidingAllowed() && (await hasAllPermissionAsync(this.userId, ['edit-other-user-info', 'view-full-other-user-info'])))
		) {
			return API.v1.forbidden();
		}

		const result = await findPaginatedUsersByStatus({
			uid: this.userId,
			offset,
			count,
			sort,
			status,
			roles,
			searchTerm,
			hasLoggedIn,
			type,
			inactiveReason,
			statusManagement,
		});

		const hidden = await getUsersHiddenFrom(this.userId);

		return API.v1.success({
			...result,
			users: redactHiddenUsers(result.users, hidden),
		});
	},
);

API.v1.get(
	'users.listStatusVisibility',
	{
		summary: 'List Users with Admin-Managed Presence',
		tags: ['Users'],
		parameterDescriptions: {
			count: 'Maximum number of users to return.',
			offset: 'Number of users to skip before returning results.',
			searchTerm: 'Case-insensitive text matched against the username and name of the users.',
		},
		authRequired: true,
		permissionsRequired: ['edit-other-user-info', 'view-full-other-user-info'],
		query: isUsersListStatusVisibilityParamsGET,
		response: {
			200: ajv.compile<{ users: object[]; count: number; offset: number; total: number }>({
				type: 'object',
				properties: {
					users: { type: 'array' },
					count: { type: 'number' },
					offset: { type: 'number' },
					total: { type: 'number' },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['users', 'count', 'offset', 'total', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { offset, count } = await getPaginationItems(this.queryParams);
		const { searchTerm } = this.queryParams;

		if (!isAdminHidingAllowed()) {
			return API.v1.success({ users: [], count: 0, offset, total: 0 });
		}

		const { cursor, totalCount } = Users.findPaginatedManagedPresenceUsers(searchTerm, {
			projection: {
				username: 1,
				name: 1,
				status: 1,
				statusText: 1,
				presenceDisabledByAdmin: 1,
				statusVisibilityDeniedByAdmin: 1,
			},
			sort: { username: 1 },
			skip: offset,
			limit: count,
		});

		const [rows, total] = await Promise.all([cursor.toArray(), totalCount]);

		const hidden = await getUsersHiddenFrom(this.userId);
		const visible = redactHiddenUsers(rows, hidden);

		const everyId = [...new Set(visible.flatMap((user) => user.statusVisibilityDeniedByAdmin ?? []))];
		const resolved = await resolveUsersByIds(everyId);
		const usernameById = new Map(resolved.ids.map((id, index) => [id, resolved.usernames[index]]));

		return API.v1.success({
			users: visible.map((user) => ({
				_id: user._id,
				username: user.username,
				name: user.name,
				status: user.status,
				statusText: user.statusText,
				presenceDisabledByAdmin: user.presenceDisabledByAdmin === true,
				statusVisibilityDeniedByAdmin: (user.statusVisibilityDeniedByAdmin ?? []).map((id) => usernameById.get(id)).filter(Boolean),
			})),
			count: visible.length,
			offset,
			total,
		});
	},
);

API.v1.post(
	'users.sendWelcomeEmail',
	{
		summary: 'Send Welcome Email to User',
		tags: ['Users'],
		description: `Ensure that you have configured the <a href='https://docs.rocket.chat/docs/email' target='_blank'>email settings</a> in your workspace to send emails. 

Permission required: \`send-mail\`

### Changelog
| Version      | Description |
| ------------ | ------------|
|6.8.0         | Added       |`,
		examples: {
			body: {
				'Example 1': {
					value: {
						email: 'test@email.com',
					},
				},
			},
			response: {
				400: {
					'SMPT not configured': {
						value: {
							success: false,
							error: 'SMTP is not configured [error-email-send-failed]',
							errorType: 'error-email-send-failed',
							details: {
								method: 'sendWelcomeEmail',
							},
						},
					},
				},
			},
		},
		authRequired: true,
		body: isUsersSendWelcomeEmailProps,
		permissionsRequired: ['send-mail'],
		response: {
			200: ajv.compile<void>({
				type: 'object',
				properties: {
					success: { type: 'boolean', enum: [true] },
				},
				required: ['success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { email } = this.bodyParams;

		if (!isSMTPConfigured()) {
			throw new ClientSafeError('error-email-send-failed', 'SMTP is not configured', {
				method: 'sendWelcomeEmail',
			});
		}

		const user = await Users.findOneByEmailAddress(email.trim(), { projection: { name: 1 } });

		if (!user) {
			throw new ClientSafeError('error-invalid-user', 'Invalid user', {
				method: 'sendWelcomeEmail',
			});
		}

		await sendWelcomeEmail({ ...user, email });

		return API.v1.success();
	},
);

API.v1.post(
	'users.register',
	{
		summary: 'Register User',
		tags: ['Users'],
		description: `* An external member can use this endpoint to create an account on the workspace.
* The number of requests you can make and the interval between each request depends on the workspace's rate limiter settings. You can find the settings from **Manage** > **Workspace** > **Settings** > **Rate Limiter** > **API Rate Limiter**.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|0.50.0            | Added       |`,
		examples: {
			response: {
				200: {
					'Success Example': {
						value: {
							user: {
								_id: 'nSYqWzZ4GsKTX4dyK',
								type: 'user',
								status: 'offline',
								active: true,
								name: 'Example User',
								utcOffset: 0,
								username: 'example',
							},
							success: true,
						},
					},
				},
				400: {
					'Example 1': {
						value: {
							success: false,
							error: "must have required property 'pass' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
				},
			},
		},
		authRequired: false,
		rateLimiterOptions: {
			numRequestsAllowed: settings.get('Rate_Limiter_Limit_RegisterUser') ?? 1,
			intervalTimeInMS: settings.get('API_Enable_Rate_Limiter_Limit_Time_Default') ?? 60000,
		},
		body: isUserRegisterParamsPOST,
		response: {
			200: userObjectResponse,
			400: validateBadRequestErrorResponse,
		},
	},
	async function action() {
		const { secret: secretURL, ...params } = this.bodyParams;

		if (this.userId) {
			return API.v1.failure('Logged in users can not register again.');
		}

		if (params.name && !validateNameChars(params.name)) {
			return API.v1.failure('Name contains invalid characters');
		}

		if (!validateUsername(this.bodyParams.username)) {
			return API.v1.failure(`The username provided is not valid`);
		}

		if (!(await checkUsernameAvailability(this.bodyParams.username))) {
			return API.v1.failure('Username is already in use');
		}
		if (!(await checkEmailAvailability(this.bodyParams.email))) {
			return API.v1.failure('Email already exists');
		}
		if (this.bodyParams.customFields) {
			try {
				validateCustomFields(this.bodyParams.customFields);
			} catch (e) {
				if (isClientSafeError(e)) {
					const { isClientSafe, errorType, error, reason, message, details } = e;
					return API.v1.failure({ isClientSafe, errorType, error, reason, message, details });
				}
				return API.v1.failure(e);
			}
		}

		// Register the user
		const userId = await registerUser({
			...params,
			...(secretURL && { secretURL }),
		});

		if (typeof userId !== 'string') {
			return API.v1.failure('Error creating user');
		}

		try {
			// Now set their username
			const { fields } = await this.parseJsonQuery();
			await setUsernameWithValidation(userId, this.bodyParams.username);

			const user = await Users.findOneById(userId, { projection: fields });
			if (!user) {
				return API.v1.failure('User not found');
			}

			if (this.bodyParams.customFields) {
				await saveCustomFields(userId, this.bodyParams.customFields);
			}

			return API.v1.success({ user });
		} finally {
			void triggerPostUserCreated(userId);
		}
	},
);

API.v1.post(
	'users.resetAvatar',
	{
		summary: 'Reset Avatar',
		tags: ['Users'],
		description: `Reset a user's avatar to the default icon. By default, icons contain the user's initials.
Permissions required, if the setting \`AllowUserAvatarChange\` is enabled: 
  * \`edit-other-user-avatar\`: Permission to change other user's avatar
  * \`manage-moderation-actions\`: Permission to manage moderation actions, perform actions on reported users
  
  ### Changelog
  | Version      | Description |
  | ---------------- | ------------|
  |9.0.0            | Returns \`403\` with \`errorType: error-forbidden\` instead of \`400\` when the request is refused.       |
  |0.55.0            | Added       |`,
		examples: {
			body: {
				'Example 1': {
					value: {
						userId: 'BsNr28znDkG8aeo7W',
					},
				},
			},
			response: {
				400: {
					'Example 1': {
						value: {
							success: false,
							error: 'The required "userId" or "username" param was not provided [error-user-param-not-provided]',
							errorType: 'error-user-param-not-provided',
						},
					},
				},
				403: {
					'Example 2': {
						value: {
							success: false,
							error: 'Reset avatar is not allowed [error-not-allowed]',
							errorType: 'error-forbidden',
						},
					},
				},
			},
		},
		authRequired: true,
		body: ajv.compile<{ userId?: string; username?: string; user?: string }>({
			type: 'object',
			properties: {
				userId: { type: 'string' },
				username: { type: 'string' },
				user: { type: 'string' },
			},
			additionalProperties: false,
		}),
		response: {
			200: voidSuccessResponse,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const user = await getUserFromParams(this.bodyParams);

		if (settings.get('Accounts_AllowUserAvatarChange') && user._id === this.userId) {
			await resetAvatar(this.userId, this.userId);
		} else if (
			(await hasPermissionAsync(this.user, 'edit-other-user-avatar')) ||
			(await hasPermissionAsync(this.user, 'manage-moderation-actions'))
		) {
			await resetAvatar(this.userId, user._id);
		} else {
			throw new ClientSafeError('error-not-allowed', 'Reset avatar is not allowed', {
				method: 'users.resetAvatar',
			});
		}

		return API.v1.success();
	},
);

const userReadErrors = { 400: validateBadRequestErrorResponse, 401: validateUnauthorizedErrorResponse, 429: validateInternalErrorResponse };
const avatarQuery = ajvQuery.compile<{ userId?: string; username?: string; user?: string }>({
	type: 'object',
	properties: { userId: { type: 'string' }, username: { type: 'string' }, user: { type: 'string' } },
});
const avatarRedirectResponse = ajv.compile<string>({ type: 'string' });
const usersListResponse = ajv.compile<PaginatedResult<{ users: (DefaultUserInfo & Pick<Partial<IUser>, 'customFields'>)[] }>>({
	type: 'object',
	properties: { success: { const: true }, users: { type: 'array', items: { type: 'object' } }, ...paginatedResponseProperties },
	required: ['success', 'users', 'count', 'offset', 'total'],
	additionalProperties: false,
});

const usersEndpoints = API.v1
	.get(
		'users.getAvatar',
		{
			summary: 'Get User Avatar',
			tags: ['Users'],
			description: `View a user's avatar.

### Changelog
| Version      | Description |
| ------------ | ------------|
|0.50.0        | Added       |`,
			examples: {
				query: {
					userId: 'BsNr28znDkG8aeo7W',
				},
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'The required "userId" or "username" param was not provided [error-user-param-not-provided]',
								errorType: 'error-user-param-not-provided',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				user: 'Username of the user; an alternative to `userId` and `username`.',
				username: 'Username of the user; an alternative to `userId`.',
				userId: 'The user ID. Alternatively, you can enter the `username` parameter.',
			},
			authRequired: true,
			query: avatarQuery,
			response: { 307: avatarRedirectResponse, ...userReadErrors },
			responseHeaders: { 307: { Location: { schema: { type: 'string', format: 'uri' } } } },
		},
		async function action() {
			const user = await getUserFromParams(this.queryParams);

			const url = getURL(`/avatar/${user.username}`, { cdn: false, full: true });
			this.response.headers.set('Location', url);

			return {
				statusCode: 307,
				body: url,
			};
		},
	)
	.get(
		'users.list',
		{
			summary: 'Get Users List',
			tags: ['Users'],
			description: `Retrieves workspace users and the information the caller is allowed to view.
Filter by \`username\`, \`email\`, or custom field values to locate a user and obtain their \`userId\` for the \`users.info\` endpoint.

The response only contains the default user fields. To read \`customFields\`, set \`includeCustomFields\` to \`true\`. Other fields, such as \`utcOffset\`, \`nickname\`, \`bio\`, and \`statusText\`, are not returned by this endpoint. Use the \`users.info\` endpoint instead.

When the Premium **User status hiding** feature is enabled, users who have hidden their status from the caller appear as \`offline\`, and their detailed status fields are omitted.

**Permissions required**:
- \`view-d-room\`: View direct messages.
- \`view-full-other-user-info\`: View complete user details, such as account creation and last login. Also required to use the \`customFields\` and \`includeCustomFields\` parameters.
- \`view-outside-room\`: View users outside the caller's rooms when \`Apply_permission_view-outside-room\` is enabled under **Settings** > **General** > **REST API**.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|9.0.0            | Removed the \`query\` and \`fields\` parameters. Requests that include them return a \`400\` error. Added the \`username\`, \`customFields\`, and \`includeCustomFields\` query parameters.       |
|8.8.0             | Added status visibility filtering |
|8.4.0             | Added \`email\` query parameter for filtering |
|0.49.0            | \`Count\` and \`offset\` query parameters supported.       |
|0.35.0            | Added       |`,
			examples: {
				query: {
					offset: 50,
					count: 50,
					email: 'user@example.com',
					username: 'john',
					customFields: {
						department: 'Sales',
					},
					includeCustomFields: true,
				},
				response: {
					200: {
						'Success Example': {
							value: {
								users: [
									{
										_id: 'DGsmi2J4WjizYn7jc',
										username: 'uniqueusername',
										emails: [
											{
												address: 'email@user.tld',
												verified: false,
											},
										],
										type: 'user',
										status: 'offline',
										active: true,
										roles: ['bot', 'user'],
										name: 'name',
										nameInsensitive: 'name',
									},
									{
										_id: 'uZ5JvvioeHK8Coyqe',
										active: true,
										type: 'user',
										status: 'offline',
										roles: ['user'],
										lastLogin: '2023-05-16T20:50:33.579Z',
										username: 'user-0',
										nameInsensitive: '',
									},
									{
										_id: 'aspKK7FHe7iQgzexX',
										active: true,
										type: 'user',
										status: 'offline',
										roles: ['user'],
										lastLogin: '2023-05-12T10:44:46.703Z',
										username: 'user-00',
										name: 'User 00',
										emails: [
											{
												address: 'user00@mail.cm',
												verified: false,
											},
										],
										nameInsensitive: 'user 00',
									},
								],
								count: 3,
								offset: 0,
								total: 3,
								success: true,
							},
						},
					},
					400: {
						'Removed or unknown parameter': {
							value: {
								success: false,
								error: 'must NOT have additional properties',
								errorType: 'error-invalid-params',
							},
						},
						'Empty username': {
							value: {
								success: false,
								error: 'must NOT have fewer than 1 characters',
								errorType: 'error-invalid-params',
							},
						},
						'customFields sent as a JSON string': {
							value: {
								success: false,
								error: 'must be object',
								errorType: 'error-invalid-params',
							},
						},
						'Invalid includeCustomFields value': {
							value: {
								success: false,
								error: 'must be boolean',
								errorType: 'error-invalid-params',
							},
						},
					},
					403: {
						'Permission Error': {
							value: {
								success: false,
								error: 'forbidden',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'How many items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				sort: 'Sort the users in ascending (`1`) or descending (`-1`) order. The value must be entered as a JSON string. The options are as follows: * `status`: Sort by users\' status. For example, `sort={"status":1}` (this maps to the `active` status). * `createdAt`: Sort by the time of user creation. For example, `sort={"createdAt":-1}` * `name`: Sort by user name. For example, `sort={"name":1}`',
				email: 'Filter users by email address. Minimum length: 1 character.',
				username:
					'Filter users whose username contains this value. The match is not case-sensitive and checks the username only, not the display name. Regular expression characters are matched literally. Minimum length: 1 character. An empty value returns a `400` error.',
				customFields:
					'Filter users by exact custom field values, in the format `customFields[<key>]=<value>`. For example, `customFields[department]=Sales`. The value match is case-sensitive. When you send more than one key, a user must match all of them. The filter works without `includeCustomFields`. Sending the parameter as a JSON string, such as `customFields={"department":"Sales"}`, returns a `400` error. Requires the `view-full-other-user-info` permission.',
				includeCustomFields:
					"Whether to include each user's full `customFields` object in the response. Users without custom fields are returned without the `customFields` key. The value must be `true` or `false`; other values return a `400` error. Requires the `view-full-other-user-info` permission. Defaults to `false`.",
			},
			authRequired: true,
			query: isUsersListParamsGET,
			permissionsRequired: ['view-d-room'],
			response: { 200: usersListResponse, ...userReadErrors, 403: validateForbiddenErrorResponse },
		},
		async function action() {
			if (
				settings.get('API_Apply_permission_view-outside-room_on_users-list') &&
				!(await hasPermissionAsync(this.user, 'view-outside-room'))
			) {
				return API.v1.forbidden();
			}
			const canViewFullOtherUserInfo = await hasPermissionAsync(this.user, 'view-full-other-user-info');
			const { customFields, includeCustomFields } = this.queryParams;

			if ((customFields || includeCustomFields) && !canViewFullOtherUserInfo) {
				return API.v1.forbidden();
			}

			const { offset, count } = await getPaginationItems(this.queryParams);
			const { sort, fields } = await this.parseJsonQuery();

			const nonEmptyFields = getNonEmptyFields(fields);

			const inclusiveFields = getInclusiveFields(nonEmptyFields);

			const nonEmptyQuery = getNonEmptyQuery(canViewFullOtherUserInfo);

			if ('email' in this.queryParams && this.queryParams.email) {
				if (!canViewFullOtherUserInfo) {
					return API.v1.forbidden();
				}
				const escapedEmail = escapeRegExp(this.queryParams.email);
				nonEmptyQuery['emails.address'] = {
					$regex: `^${escapedEmail}$`,
					$options: 'i',
				};
			}

			if (customFields) {
				for (const [key, value] of Object.entries(customFields)) {
					nonEmptyQuery[`customFields.${key}`] = value;
				}
			}

			if ('username' in this.queryParams && this.queryParams.username) {
				nonEmptyQuery.username = { $regex: escapeRegExp(this.queryParams.username), $options: 'i' };
			}

			const hidden = await getUsersHiddenFrom(this.userId);

			const actualSort: Record<string, 1 | -1> = sort ? { ...sort } : { username: 1 };

			if (sort?.status) {
				actualSort.active = sort.status;
				delete actualSort.status;
			}

			if (sort?.name) {
				actualSort.nameInsensitive = sort.name;
			}

			const {
				sortedResults: users,
				totalCount: [{ total } = { total: 0 }],
			} = await Users.findPaginatedWithCaseInsensitiveName(
				nonEmptyQuery,
				{ ...inclusiveFields, ...(includeCustomFields && { customFields: 1 }) },
				actualSort,
				offset,
				count,
			);

			return API.v1.success({
				users: redactHiddenUsers(users, hidden),
				count: users.length,
				offset,
				total,
			});
		},
	)
	.post(
		'users.createToken',
		{
			summary: 'Create Users Token',
			tags: ['Users'],
			description: `As a workspace admin, you can create temporary authentication tokens for users. This is the same type of session authentication token a user gets via <a href="https://docs.rocket.chat/apidocs/login-with-username-and-password" target="_blank">login</a> and expires the same way.
* To use this endpoint, you must set a secret with the \`CREATE_TOKENS_FOR_USERS_SECRET\` <a href="https://docs.rocket.chat/docs/deployment-environment-variables" target="_blank">environment variable</a> in your deployment configuration. This secret will be used to authorize all requests made to this endpoint.
* For SaaS workspaces, <a href="https://desk.rocket.chat/portal/en/signin" target="_blank">contact</a> support to set this variable.
* Permission required: \`user-generate-access-token\`. This permission is required only when you generate a token for another user; it is not required when you generate a token for your own account.
* The maximum number of login tokens per user is 50. See this <a href='https://github.com/RocketChat/Rocket.Chat/pull/32216' target='_blank'>GitHub PR</a> for details.
  
### Changelog
  | Version      | Description |
  | ---------------- | ------------|
  |9.0.0            | Returns \`403\` with \`errorType: error-forbidden\` instead of \`400\` when the request is refused.       |
  |8.7.0             | Enforced the \`user-generate-access-token\` permission when generating a token for another user.|
  |8.0.0             | Added \`CREATE_TOKENS_FOR_USERS_SECRET\` <a href="https://docs.rocket.chat/docs/deployment-environment-variables" target="_blank">environment variable</a> to define a shared secret that will be used to authorize this endpoint.|
  |2.1.0            | Added ENV VAR to be able to use this endpoint (process.env.CREATE_TOKENS_FOR_USERS).       |
  |0.56.0            | Added       |`,
			examples: {
				body: {
					'Create token for a user': {
						value: {
							userId: 'BsNr28znDkG8aeo7W',
							secret: 'pass123',
						},
					},
				},
				response: {
					200: {
						'Token created': {
							value: {
								data: {
									userId: 'BsNr28znDkG8aeo7W',
									authToken: '2jdk99wuSjXPO201XlAks9sjDjAhSJmskAKW301mSuj9Sk',
								},
								success: true,
							},
						},
					},
					400: {
						'Invalid user': {
							value: {
								success: false,
								error: 'The required "userId" or "username" param was not provided [error-user-param-not-provided]',
								errorType: 'error-user-param-not-provided',
							},
						},
					},
					403: {
						'Invalid secret': {
							value: {
								success: false,
								error: 'Not authorized [error-not-authorized]',
								errorType: 'error-forbidden',
							},
						},
						'Missing permission': {
							value: {
								success: false,
								error: 'Not authorized [error-not-authorized]',
								errorType: 'error-forbidden',
							},
						},
					},
				},
			},
			authRequired: true,
			body: ajv.compile<{ userId: string; secret: string }>({
				type: 'object',
				properties: {
					userId: {
						type: 'string',
						minLength: 1,
					},
					secret: {
						type: 'string',
						minLength: 1,
					},
				},
				required: ['userId', 'secret'],
				additionalProperties: false,
			}),
			response: {
				200: ajv.compile<{ data: { userId: string; authToken: string } }>({
					type: 'object',
					properties: {
						data: {
							type: 'object',
							properties: {
								userId: {
									type: 'string',
									minLength: 1,
								},
								authToken: {
									type: 'string',
									minLength: 1,
								},
							},
							required: ['userId', 'authToken'],
							additionalProperties: false,
						},
						success: {
							type: 'boolean',
							enum: [true],
						},
					},
					required: ['data', 'success'],
					additionalProperties: false,
				}),
				400: ajv.compile({
					type: 'object',
					properties: {
						success: { type: 'boolean', enum: [false] },
						error: { type: 'string' },
						errorType: { type: 'string' },
					},
					required: ['success'],
					additionalProperties: false,
				}),
			},
		},
		async function action() {
			const user = await getUserFromParams(this.bodyParams);

			const data = await generateAccessToken(user._id, this.bodyParams.secret, this.user);

			return API.v1.success({ data });
		},
	)
	.get(
		'users.getAvatarSuggestion',
		{
			summary: 'Get Avatar Suggestion',
			tags: ['Users'],
			description: `Use this endpoint to get avatar suggestions for the user from their connected OAuth services. The response is empty if no suggestions are found.

### Changelog
| Version | Description |
| ------- | ----------- |
|9.0.0            | Removed Gravatar suggestions.       |`,
			examples: {
				response: {
					200: {
						'Example 1': {
							value: {
								suggestions: {
									google: {
										service: 'google',
										url: 'https://lh3.googleusercontent.com/a/example',
										blob: 'data:image/png;base64,...',
										contentType: 'image/png',
									},
								},
								success: true,
							},
						},
					},
				},
			},
			authRequired: true,
			response: {
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				200: ajv.compile<{
					suggestions: Record<
						string,
						{
							blob: string;
							contentType: string;
							service: string;
							url: string;
						}
					>;
				}>({
					type: 'object',
					properties: {
						success: {
							type: 'boolean',
							enum: [true],
						},
						suggestions: {
							type: 'object',
							additionalProperties: {
								type: 'object',
								properties: {
									blob: {
										type: 'string',
									},
									contentType: {
										type: 'string',
									},
									service: {
										type: 'string',
									},
									url: {
										type: 'string',
										format: 'uri',
									},
								},
								required: ['blob', 'contentType', 'service', 'url'],
								additionalProperties: false,
							},
						},
					},
					required: ['success', 'suggestions'],
					additionalProperties: false,
				}),
			},
		},
		async function action() {
			const suggestions = await getAvatarSuggestionForUser(this.user);

			return API.v1.success({ suggestions });
		},
	);

API.v1.get(
	'users.getPreferences',
	{
		summary: "Get User's Preferences",
		tags: ['Users'],
		description: 'Gets all the preferences of the authenticated user in the workspace.',
		examples: {
			response: {
				200: {
					'Success Example': {
						value: {
							preferences: {
								newRoomNotification: 'door',
								newMessageNotification: 'chime',
								muteFocusedConversations: true,
								useEmojis: true,
								convertAsciiEmoji: true,
								saveMobileBandwidth: true,
								collapseMediaByDefault: false,
								autoImageLoad: true,
								emailNotificationMode: 'all',
								roomsListExhibitionMode: 'category',
								unreadAlert: true,
								notificationsSoundVolume: 100,
								desktopNotifications: 'default',
								mobileNotifications: 'default',
								enableAutoAway: true,
								highlights: [],
								desktopNotificationDuration: 0,
								viewMode: 0,
								hideUsernames: false,
								hideRoles: false,
								hideAvatars: false,
								hideFlexTab: false,
								sendOnEnter: 'normal',
								roomCounterSidebar: false,
							},
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		response: {
			200: ajv.compile<{ preferences: Record<string, unknown> }>({
				type: 'object',
				properties: {
					// preferences is a dynamic key-value object that varies per user
					preferences: { type: 'object' },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['preferences', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const user = await Users.findOneById(this.userId);
		if (user?.settings) {
			const { preferences = {} } = user.settings;
			preferences.language = user?.language;

			return API.v1.success({
				preferences,
			});
		}
		return API.v1.failure(i18n.t('Accounts_Default_User_Preferences_not_available').toUpperCase());
	},
);

API.v1
	.post(
		'users.forgotPassword',
		{
			summary: 'Forgot Password',
			tags: ['Users'],
			description: `Send an email to reset your password. Ensure that you have completed the configuration of the email; otherwise, your users will not receive the mail normally. Access this from **Manage** > **Workspace** > **Settings** > **Email**.

To use this endpoint, the \`PasswordReset\` setting must be enabled in **Settings** > **Accounts** > **Registration** > **Password Reset**.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|0.64.0            | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							email: 'email@rocket.cat',
						},
					},
				},
				response: {
					200: {
						'Success Example': {
							value: {
								status: 'success',
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "The 'email' param is required",
							},
						},
					},
				},
			},
			authRequired: false,
			body: ajv.compile<{ email: string }>({
				type: 'object',
				properties: {
					email: { type: 'string' },
				},
				required: ['email'],
				additionalProperties: false,
			}),
			response: {
				200: ajv.compile<void>({
					type: 'object',
					properties: {
						success: { type: 'boolean', enum: [true] },
					},
					required: ['success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
			},
		},
		async function action() {
			const isPasswordResetEnabled = settings.get('Accounts_PasswordReset');

			if (!isPasswordResetEnabled) {
				return API.v1.failure('Password reset is not enabled');
			}

			await sendForgotPasswordEmail(this.bodyParams.email.toLowerCase());
			return API.v1.success();
		},
	)
	.get(
		'users.getUsernameSuggestion',
		{
			summary: 'Get Username Suggestion',
			tags: ['Users'],
			description: `Get a username suggestion for the authenticated user.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|0.65.0            | Added       |`,
			examples: {
				response: {
					200: {
						'Example 1': {
							value: {
								result: 'rocket.mic',
								success: true,
							},
						},
					},
				},
			},
			authRequired: true,
			userWithoutUsername: true,
			response: {
				200: ajv.compile<{ result: string }>({
					type: 'object',
					properties: {
						result: { type: 'string' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['result', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const result = await generateUsernameSuggestion(this.user);

			if (!result) {
				return API.v1.failure('No username suggestion found');
			}

			return API.v1.success({ result });
		},
	);

const tokenNameBodySchema = ajv.compile<{ tokenName: string; bypassTwoFactor?: boolean }>({
	type: 'object',
	properties: {
		tokenName: { type: 'string' },
		bypassTwoFactor: { type: 'boolean', nullable: true },
	},
	required: ['tokenName'],
	additionalProperties: false,
});

const tokenResponseSchema = ajv.compile<{ token: string }>({
	type: 'object',
	properties: {
		token: { type: 'string' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['token', 'success'],
	additionalProperties: false,
});

API.v1
	.get(
		'users.checkUsernameAvailability',
		{
			summary: 'Check Username Availability',
			tags: ['Users'],
			description: 'Check if the username is available or used by another user',
			examples: {
				query: {
					username: 'johnDoe',
				},
				response: {
					200: {
						'Example 1': {
							value: {
								result: true,
								success: true,
							},
						},
						'Example 2': {
							value: {
								result: false,
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'username' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: "system is blocked and can't be used! [error-blocked-username]",
								errorType: 'error-blocked-username',
								details: {
									method: 'checkUsernameAvailability',
									field: 'system',
								},
							},
						},
					},
				},
			},
			parameterDescriptions: {
				username: 'The username to check for availability',
			},
			authRequired: true,
			query: isUsersCheckUsernameAvailabilityParamsGET,
			response: {
				200: ajv.compile<{ result: boolean }>({
					type: 'object',
					properties: {
						result: { type: 'boolean' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['result', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const { username } = this.queryParams;

			const result = await checkUsernameAvailabilityWithValidation(this.userId, username);

			return API.v1.success({ result });
		},
	)
	.post(
		'users.generatePersonalAccessToken',
		{
			summary: 'Generate Personal Access Token',
			tags: ['Users'],
			description: `Permission required: \`create-personal-access-tokens\`. 

* This endpoint requires <a href="https://docs.rocket.chat/apidocs/two-factor-authentication-api" target="_blank">two-factor authentication</a>.

* Note that the generated access tokens are irrecoverable, so storing them safely is essential. If a token is lost or forgotten, it can be regenerated or deleted.
* When making calls to the API that mandate authentication, include the generated token in the \`X-Auth-Token\` header and your user ID in the \`X-User-Id\` header to authenticate the requests.
Visit the <a href="https://docs.rocket.chat/docs/manage-personal-access-tokens" target="_blank"> Personal Access Token user guide</a> for more details.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|9.0.0            | Returns \`403\` with \`errorType: error-forbidden\` instead of \`400\` when the request is refused.       |
|3.1.0            | Added \`bypassTwoFactor\` param       |
|0.69.0            | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							tokenName: 'mypersonaltoken',
							bypassTwoFactor: false,
						},
					},
				},
				response: {
					200: {
						'Success Example': {
							value: {
								token: '2jdk99wuSjXPO201XlAks9sjDjAhSJmskAKW301mSuj9Sk',
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'TOTP Required [totp-required]',
								errorType: 'totp-required',
								details: {
									method: 'password',
									codeGenerated: false,
									availableMethods: [],
								},
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: "The 'tokenName' param is required",
							},
						},
					},
					403: {
						'Example 3': {
							value: {
								success: false,
								error: 'Not Authorized [not-authorized]',
								errorType: 'error-forbidden',
							},
						},
					},
				},
			},
			authRequired: true,
			twoFactorRequired: true,
			body: tokenNameBodySchema,
			response: {
				200: tokenResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const { tokenName, bypassTwoFactor = false } = this.bodyParams;
			const token = await generatePersonalAccessTokenOfUser({ tokenName, userId: this.userId, bypassTwoFactor });

			return API.v1.success({ token });
		},
	)
	.post(
		'users.regeneratePersonalAccessToken',
		{
			summary: 'Regenerate Personal Access Token',
			tags: ['Users'],
			description: `Permission required: \`create-personal-access-tokens\`.
This endpoint requires 2FA.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|9.0.0            | Returns \`403\` with \`errorType: error-forbidden\` instead of \`400\` when the request is refused.       |
|0.69.0            | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							tokenName: 'mypersonaltoken',
						},
					},
				},
				response: {
					200: {
						'Success Example': {
							value: {
								token: '2jdk99wuSjXPO201XlAks9sjDjAhSJmskAKW301mSuj9Sk',
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'TOTP Required [totp-required]',
								errorType: 'totp-required',
								details: {
									method: 'password',
									codeGenerated: false,
									availableMethods: [],
								},
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: "The 'tokenName' param is required",
							},
						},
					},
					403: {
						'Example 3': {
							value: {
								success: false,
								error: 'Not Authorized [not-authorized]',
								errorType: 'error-forbidden',
							},
						},
					},
				},
			},
			authRequired: true,
			twoFactorRequired: true,
			body: ajv.compile<{ tokenName: string }>({
				type: 'object',
				properties: {
					tokenName: { type: 'string' },
				},
				required: ['tokenName'],
				additionalProperties: false,
			}),
			response: {
				200: tokenResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const { tokenName } = this.bodyParams;
			const token = await regeneratePersonalAccessTokenOfUser(tokenName, this.userId);

			return API.v1.success({ token });
		},
	)
	.get(
		'users.getPersonalAccessTokens',
		{
			summary: 'Get Personal Access Tokens',
			tags: ['Users'],
			description: `Permission required: \`create-personal-access-tokens\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|9.0.0            | Returns \`403\` with \`errorType: error-forbidden\` instead of \`400\` when the request is refused.       |
|0.69.0            | Added       |`,
			examples: {
				response: {
					200: {
						'Success Example': {
							value: {
								tokens: [
									{
										name: 'myToken',
										createdAt: '2018-08-01T17:17:48.068Z',
										lastTokenPart: 'R8Agh3',
									},
								],
								success: true,
							},
						},
					},
					403: {
						'Example 1': {
							value: {
								success: false,
								error: 'User does not have the permissions required for this action',
								errorType: 'error-forbidden',
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['create-personal-access-tokens'],
			response: {
				200: ajv.compile<{ tokens: { name: string; createdAt: string; lastTokenPart: string; bypassTwoFactor: boolean }[] }>({
					type: 'object',
					properties: {
						tokens: {
							type: 'array',
							items: {
								type: 'object',
								properties: {
									name: { type: 'string' },
									createdAt: { type: 'string' },
									lastTokenPart: { type: 'string' },
									bypassTwoFactor: { type: 'boolean' },
								},
								required: ['name', 'createdAt', 'lastTokenPart', 'bypassTwoFactor'],
								additionalProperties: false,
							},
						},
						success: { type: 'boolean', enum: [true] },
					},
					required: ['tokens', 'success'],
					additionalProperties: false,
				}),
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const user = (await Users.getLoginTokensByUserId(this.userId).toArray())[0] as unknown as IUser | undefined;

			const isPersonalAccessToken = (loginToken: ILoginToken | IPersonalAccessToken): loginToken is IPersonalAccessToken =>
				'type' in loginToken && loginToken.type === 'personalAccessToken';

			return API.v1.success({
				tokens:
					user?.services?.resume?.loginTokens?.filter(isPersonalAccessToken).map((loginToken) => ({
						name: loginToken.name,
						createdAt: loginToken.createdAt.toISOString(),
						lastTokenPart: loginToken.lastTokenPart,
						bypassTwoFactor: Boolean(loginToken.bypassTwoFactor),
					})) || [],
			});
		},
	)
	.post(
		'users.removePersonalAccessToken',
		{
			summary: 'Remove Personal Access Token',
			tags: ['Users'],
			description: `This endpoint requires 2FA and the \`create-personal-access-tokens\` permission.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|0.69.0            | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							tokenName: 'mytoken',
						},
					},
				},
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'TOTP Required [totp-required]',
								errorType: 'totp-required',
								details: {
									method: 'password',
									codeGenerated: false,
									availableMethods: [],
								},
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: "The 'tokenName' param is required",
							},
						},
					},
				},
			},
			authRequired: true,
			twoFactorRequired: true,
			body: ajv.compile<{ tokenName: string }>({
				type: 'object',
				properties: {
					tokenName: { type: 'string' },
				},
				required: ['tokenName'],
				additionalProperties: false,
			}),
			response: {
				200: voidSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			await removePersonalAccessTokenOfUser(this.bodyParams.tokenName, this.userId);

			return API.v1.success();
		},
	);

API.v1
	.post(
		'users.2fa.enableEmail',
		{
			summary: 'Enable 2FA via Email',
			tags: ['Two-Factor Authentication'],
			description:
				'Enable email two-factor authentication for your account. This endpoint only works if the user has at least one verified email.',
			authRequired: true,
			response: {
				200: voidSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const hasUnverifiedEmail = this.user.emails?.some((email) => !email.verified);
			if (hasUnverifiedEmail) {
				throw new ClientSafeError('error-invalid-user', 'You need to verify your emails before setting up 2FA');
			}

			await Users.enableEmail2FAByUserId(this.userId);

			// When 2FA is enable we logout all other clients
			const xAuthToken = this.request.headers.get('x-auth-token') as string;
			if (!xAuthToken) {
				return API.v1.success();
			}

			const hashedToken = hashLoginToken(xAuthToken);

			if (!(await Users.removeNonPATLoginTokensExcept(this.userId, hashedToken))) {
				throw new ClientSafeError('error-logging-out-other-clients', 'Error logging out other clients');
			}

			// TODO this can be optmized so places that care about loginTokens being removed are invoked directly
			// instead of having to listen to every watch.users event
			void notifyOnUserChangeAsync(async () => {
				const user = await Users.findOneById(this.userId, { projection: { 'services.resume.loginTokens': 1, 'services.email2fa': 1 } });
				if (!user) {
					return;
				}

				return {
					clientAction: 'updated',
					id: this.user._id,
					diff: { 'services.resume.loginTokens': user.services?.resume?.loginTokens, 'services.email2fa': user.services?.email2fa },
				};
			});

			return API.v1.success();
		},
	)
	.post(
		'users.2fa.disableEmail',
		{
			summary: 'Disable 2FA via Email',
			tags: ['Two-Factor Authentication'],
			description: 'Disable two-factor authentication via email. The 2FA code is required.',
			examples: {
				response: {
					400: {
						'TOTP Required': {
							value: {
								success: false,
								error: 'TOTP Required [totp-required]',
								errorType: 'totp-required',
								details: {
									method: 'password',
									codeGenerated: false,
									availableMethods: [],
								},
							},
						},
					},
				},
			},
			authRequired: true,
			twoFactorRequired: true,
			twoFactorOptions: { disableRememberMe: true },
			response: {
				200: voidSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			await Users.disableEmail2FAByUserId(this.userId);

			void notifyOnUserChangeAsync(async () => {
				const user = await Users.findOneById(this.userId, { projection: { 'services.email2fa': 1 } });
				if (!user) {
					return;
				}

				return {
					clientAction: 'updated',
					id: this.user._id,
					diff: { 'services.email2fa': user.services?.email2fa },
				};
			});

			return API.v1.success();
		},
	)
	.post(
		'users.2fa.sendEmailCode',
		{
			summary: 'Send 2FA Email Code',
			tags: ['Two-Factor Authentication'],
			examples: {
				body: {
					'Example 1': {
						value: {
							emailOrUsername: 'test@email.com',
						},
					},
				},
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'emailOrUsername is required [error-parameter-required]',
								errorType: 'error-parameter-required',
							},
						},
					},
				},
			},
			body: ajv.compile<{ emailOrUsername: string }>({
				type: 'object',
				properties: {
					emailOrUsername: { type: 'string' },
				},
				required: ['emailOrUsername'],
				additionalProperties: false,
			}),
			rateLimiterOptions: {
				numRequestsAllowed: 5,
				intervalTimeInMS: 60000,
			},
			response: {
				200: voidSuccessResponse,
				400: validateBadRequestErrorResponse,
			},
		},
		async function action() {
			const { emailOrUsername } = this.bodyParams;

			const method = emailOrUsername.includes('@') ? 'findOneByEmailAddress' : 'findOneByUsername';
			const userId = this.userId || (await Users[method](emailOrUsername, { projection: { _id: 1 } }))?._id;

			if (!userId) {
				// this.logger.error('[2fa] User was not found when requesting 2fa email code');
				return API.v1.success();
			}
			const user = await getUserForCheck(userId);
			if (!user) {
				// this.logger.error('[2fa] User was not found when requesting 2fa email code');
				return API.v1.success();
			}

			await emailCheck.sendEmailCode(user);

			return API.v1.success();
		},
	);

API.v1.post(
	'users.sendConfirmationEmail',
	{
		summary: 'Send Email Verification',
		tags: ['Users'],
		description: `Send an email to verify a user's email address. The user receives the email and they must click the confirmation button to confirm their email address. Rate limit applies: One request can be sent every 60000ms. This endpoint does not require authentication. An unverified user can call it from the login screen to resend their own verification email.

### Changelog
 | Version    | Description                            |
 | ---------- | -------------------------------------- |
 | 8.6.0 | Authentication is no longer required.  |`,
		examples: {
			body: {
				Example: {
					value: {
						email: 'example@example.com',
					},
				},
			},
			response: {
				400: {
					'Missing parameter': {
						value: {
							success: false,
							error: "must have required property 'email' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
				},
			},
		},
		authRequired: false,
		body: isUsersSendConfirmationEmailParamsPOST,
		rateLimiterOptions: {
			numRequestsAllowed: 1,
			intervalTimeInMS: 60000,
		},
		response: {
			200: voidSuccessResponse,
			400: validateBadRequestErrorResponse,
		},
	},
	async function action() {
		void sendConfirmationEmail(this.bodyParams.email).catch((err) => SystemLogger.error({ msg: 'sendConfirmationEmail failed', err }));
		return API.v1.success();
	},
);

API.v1.get(
	'users.presence',
	{
		summary: 'Get Users Presence',
		tags: ['Users'],
		description: `Get presence of multiple workspace users. You can filter by date and user IDs.

If the \`Presence_broadcast_disabled\` setting is true, the endpoint returns an empty array. You can find this setting under **Manage** > **Workspace** > **Settings** > **Troubleshoot**.

When the Premium **User status hiding** feature is enabled, users who have hidden their status from the caller are omitted from the response. This applies to full results and requests filtered by \`from\` or \`ids\`.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|8.8.0            | Added status visibility filtering. |
|8.6.0            | Added \`statusSource\` and \`statusExpiresAt\` to returned user objects. |
|8.5.0            | Restored comma-separated \`ids\` query parameter support.       |
|1.1.0            | Added       |`,
		examples: {
			query: {
				from: '2019-05-22T12:11:45.392Z',
				ids: 'J4sWseCgs8eEnWvhE,BsNr28znDkG8aeo7W',
			},
			response: {
				200: {
					'Success Example': {
						value: {
							users: [
								{
									_id: 'rocket.cat',
									name: 'Rocket.Cat',
									username: 'rocket.cat',
									status: 'online',
									utcOffset: 0,
									statusText: 'In a call',
									statusSource: 'internal',
									avatarETag: '5BB9B5ny5DkKdrwkq',
								},
								{
									_id: 'rocketchat.internal.admin.test',
									name: 'RocketChat Internal Admin Test',
									username: 'rocketchat.internal.admin.test',
									status: 'online',
									utcOffset: -2,
									statusText: 'Focus time',
									statusSource: 'manual',
									statusExpiresAt: '2026-06-22T18:00:00.000Z',
									avatarETag: 'iEbEm4bTT327NJjXt',
								},
							],
							full: true,
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			from: "The last date when the status was changed. Format: ISO 8601 datetime. Timezone, milliseconds and seconds are optional. If you don't pass `from` parameter, you'll get a list of all users' presence and the result will have a `full` field with value `true` .",
			ids: 'The IDs of the users whose presence you want. Provide one ID as `?ids=userId1`, multiple comma-separated IDs as `?ids=userId1,userId2`, or repeat the parameter as `?ids=userId1&ids=userId2`.',
		},
		authRequired: true,
		query: isUsersPresenceParamsGET,
		response: {
			200: ajv.compile<{ users: object[]; full: boolean }>({
				type: 'object',
				properties: {
					// user shape varies by projection and permissions
					users: { type: 'array', items: {} },
					full: { type: 'boolean' },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['users', 'full', 'success'],
				additionalProperties: false,
			}),
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		// if presence broadcast is disabled, return an empty array (all users are "offline")
		if (settings.get('Presence_broadcast_disabled')) {
			return API.v1.success({
				users: [],
				full: true,
			});
		}

		const { from, ids } = this.queryParams;

		const options = {
			projection: {
				username: 1,
				name: 1,
				status: 1,
				utcOffset: 1,
				statusText: 1,
				statusSource: 1,
				statusExpiresAt: 1,
				avatarETag: 1,
			},
		};

		const hidden = await getUsersHiddenFrom(this.userId);

		if (ids) {
			const requested = Array.isArray(ids) ? ids : ids.split(',');
			const users = await Users.findPresenceUsersByIds(requested, options).toArray();

			return API.v1.success({
				users: filterHiddenUsers(users, hidden),
				full: false,
			});
		}

		if (from) {
			const ts = new Date(from);
			const diff = (Date.now() - Number(ts)) / 1000 / 60;

			if (diff < 10) {
				const users = await Users.findNotIdUpdatedFrom(this.userId, ts, options).toArray();

				return API.v1.success({
					users: filterHiddenUsers(users, hidden),
					full: false,
				});
			}
		}

		const users = await Users.findUsersNotOffline(options).toArray();

		return API.v1.success({
			users: filterHiddenUsers(users, hidden),
			full: true,
		});
	},
);

API.v1
	.get(
		'users.requestDataDownload',
		{
			summary: 'Request Data Download',
			tags: ['Users'],
			description: `Request download of your personal data using this endpoint. The <a href='https://docs.rocket.chat/v1/docs/user-data-download' target='_blank'>User Data Download</a> feature must be configured in the workspace by the admin. The exported file is available in the configured directory.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|1.2.0            | Added as \`users.requestDataDownload\`       |`,
			examples: {
				response: {
					200: {
						'Success Example': {
							value: {
								requested: false,
								exportOperation: {
									_id: 'uDSuaW7vGd9B7j8qD',
									createdAt: '2019-06-07T23:02:13.359Z',
									userId: 'hjwGZafNqExtFNmN7',
									roomList: [
										{
											roomId: 'GENERAL',
											roomName: 'general',
											userId: null,
											exportedCount: 8,
											status: 'completed',
											targetFile: 'general.html',
											type: 'c',
										},
									],
									status: 'uploading',
									exportPath: '/tmp/userData/hjwGZafNqExtFNmN7/partial',
									assetsPath: '/tmp/userData/hjwGZafNqExtFNmN7/partial/assets',
									fileList: [],
									generatedFile: '/tmp/zipFiles/hjwGZafNqExtFNmN7.zip',
									fullExport: false,
									_updatedAt: '2019-06-07T23:15:00.326Z',
								},
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				fullExport: 'Whether you want a full export or not. By default, the value is false.',
			},
			authRequired: true,
			query: isUsersRequestDataDownloadParamsGET,
			response: {
				200: ajv.compile<{
					requested: boolean;
					exportOperation: IExportOperation;
					url: string | null;
					pendingOperationsBeforeMyRequest: number;
				}>({
					type: 'object',
					properties: {
						requested: { type: 'boolean' },
						// IExportOperation has complex/dynamic shape not yet in typia
						exportOperation: { type: 'object' },
						url: { type: 'string', nullable: true },
						pendingOperationsBeforeMyRequest: { type: 'number' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['requested', 'exportOperation', 'pendingOperationsBeforeMyRequest', 'success'],
					additionalProperties: false,
				}),
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const { fullExport = false } = this.queryParams;
			const result = await requestDataDownload({ userData: this.user, fullExport: fullExport === 'true' });

			return API.v1.success({
				requested: Boolean(result.requested),
				exportOperation: result.exportOperation,
				url: result.url,
				pendingOperationsBeforeMyRequest: result.pendingOperationsBeforeMyRequest,
			});
		},
	)
	.post(
		'users.logoutOtherClients',
		{
			summary: 'Logout Other Clients',
			tags: ['Users'],
			description:
				'Logs out of user sessions in other clients while keeping the current session active. The response the current token and its expiration date. Requires the `LoginExpiration` settings enabled in **Accounts** > **Login Expiration in Days** which defines how long a login token remains valid before expiration.',
			examples: {
				response: {
					200: {
						'Success Example': {
							value: {
								token: 'SnS70r0VkngGFrSbxVK-pdwFMEzhefcjQgdnXaPeAaq',
								tokenExpires: '2021-12-27T14:33:09.851Z',
								success: true,
							},
						},
					},
				},
			},
			authRequired: true,
			response: {
				200: ajv.compile<{ token: string; tokenExpires: string }>({
					type: 'object',
					properties: {
						token: { type: 'string' },
						tokenExpires: { type: 'string' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['token', 'tokenExpires', 'success'],
					additionalProperties: false,
				}),
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const xAuthToken = this.request.headers.get('x-auth-token') as string;

			if (!xAuthToken) {
				throw new ClientSafeError('error-parameter-required', 'x-auth-token is required');
			}
			const hashedToken = hashLoginToken(xAuthToken);

			if (!(await Users.removeNonPATLoginTokensExcept(this.userId, hashedToken))) {
				throw new ClientSafeError('error-invalid-user-id', 'Invalid user id');
			}

			const me = (await Users.findOneById(this.userId, { projection: { 'services.resume.loginTokens': 1 } })) as Pick<IUser, 'services'>;

			void notifyOnUserChange({
				clientAction: 'updated',
				id: this.userId,
				diff: { 'services.resume.loginTokens': me.services?.resume?.loginTokens },
			});

			const token = me.services?.resume?.loginTokens?.find((token) => token.hashedToken === hashedToken);

			const loginExp = settings.get<number>('Accounts_LoginExpiration');

			const tokenExpires = (token && 'when' in token && new Date(token.when.getTime() + getLoginExpirationInMs(loginExp))) || undefined;

			return API.v1.success({
				token: xAuthToken,
				tokenExpires: tokenExpires?.toISOString() || '',
			});
		},
	);

API.v1.get(
	'users.autocomplete',
	{
		summary: 'Autocomplete User',
		tags: ['Users'],
		description: 'List the users whose names match a given pattern.',
		examples: {
			query: {
				selector: {
					exceptions: ['john.doe'],
					conditions: {
						status: 'offline',
					},
					term: 'user',
					$or: [
						{
							type: 'user',
						},
						{
							roles: ['bot'],
						},
					],
				},
			},
			response: {
				200: {
					'Success Example': {
						value: {
							items: [
								{
									_id: '6esQ6cpqSQYvoLTvC',
									username: 'Aaron.altamirano',
									status: 'offline',
									name: 'Aaron Altamirano',
									nickname: 'aaron.altamirano@rocket.chat',
								},
								{
									_id: 'AySWYsyzToxy3239z',
									username: 'Balazs.Nemethi',
									status: 'offline',
									name: 'Balázs Némethi',
								},
								{
									_id: 'gxcJTYapi5mPxuAme',
									username: 'Bruno.Solis',
									status: 'offline',
									name: 'Bruno Solis',
									avatarETag: 'ZAHMxLQ6bW426Knwm',
								},
								{
									_id: 'kvqbntLso8y2dEx7C',
									username: 'Ivan.Belousov',
									status: 'offline',
									name: 'Ivan',
								},
								{
									_id: 'AkFjhgJFHAhNK3e6o',
									status: 'offline',
									name: 'Karina Monarkh',
									username: 'Karina',
								},
								{
									_id: 'M3ajjGeyg8SfKXopd',
									username: 'Rucks_guest2',
									status: 'offline',
									name: 'Rucks_guest2',
									nickname: 'anonymous3',
								},
							],
							success: true,
						},
					},
				},
				400: {
					'Example 1': {
						value: {
							success: false,
							error: "must have required property 'selector' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
				},
			},
		},
		parameterDescriptions: {
			selector: 'Filter the response with the parameters.',
		},
		authRequired: true,
		query: isUsersAutocompleteProps,
		response: {
			200: ajv.compile<{ items: object[] }>({
				type: 'object',
				properties: {
					// autocomplete items shape varies by permissions
					items: { type: 'array', items: {} },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['items', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { selector: selectorRaw } = this.queryParams;

		const selector: { exceptions: Required<IUser>['username'][]; conditions: Filter<IUser>; term: string } = JSON.parse(selectorRaw);

		try {
			if (selector?.conditions) {
				const canViewFullInfo = await hasPermissionAsync(this.user, 'view-full-other-user-info');
				const allowedFields = canViewFullInfo ? [...Object.keys(defaultFields), ...Object.keys(fullFields)] : Object.keys(defaultFields);

				if (!isValidQuery(selector.conditions, allowedFields, ['$and', '$ne', '$exists'])) {
					throw new Error('error-invalid-query');
				}
			}
		} catch (e) {
			return API.v1.failure(e);
		}

		const hidden = await getUsersHiddenFrom(this.userId);

		if (queryFiltersStatus(selector.conditions)) {
			selector.conditions = { $and: [selector.conditions, excludingHiddenFilter(hidden)] };
		}

		const { items } = await findUsersToAutocomplete({ uid: this.userId, selector });

		return API.v1.success({ items: redactHiddenUsers(items, hidden) });
	},
);

API.v1
	.post(
		'users.removeOtherTokens',
		{
			summary: 'Remove Other Tokens',
			tags: ['Users'],
			description: `Remove user's login tokens. This endpoint is primarily used when a user changes their password and they need to log in to the workspace again on other devices.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|3.1.0            | Added       |`,
			authRequired: true,
			response: {
				200: voidSuccessResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			await Users.removeNonLoginTokensExcept(this.userId, this.token);
			return API.v1.success();
		},
	)
	.post(
		'users.resetE2EKey',
		{
			summary: 'Reset Users E2E Key',
			tags: ['Users'],
			description: `<a href="https://docs.rocket.chat/docs/manage-your-account-settings#endtoend-encryption" target="_blank">Reset the E2E key</a> for your account or another user in the workspace.
* To reset other users' E2EE key, you need the \`edit-other-user-e2ee\` permission.
* This endpoint requires 2FA, if 2FA is enabled and configured on your workspace.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|9.0.0            | Returns \`403\` with \`errorType: error-forbidden\` instead of \`400\` when the request is refused.       |
|3.6.0            | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							userId: 'GonjPyg3gB3Z9ur9s',
						},
					},
				},
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'TOTP Required [totp-required]',
								errorType: 'totp-required',
								details: {
									method: 'password',
									codeGenerated: false,
									availableMethods: [],
								},
							},
						},
						'Example 3': {
							value: {
								success: false,
								error: 'The required "userId" or "username" param provided does not match any users [error-invalid-user]',
								errorType: 'error-invalid-user',
							},
						},
					},
					403: {
						'Example 2': {
							value: {
								success: false,
								error: 'Not allowed [error-not-allowed]',
								errorType: 'error-forbidden',
							},
						},
					},
				},
			},
			authRequired: true,
			twoFactorRequired: true,
			twoFactorOptions: { disableRememberMe: true },
			body: ajv.compile<{ userId?: string; username?: string; user?: string }>({
				type: 'object',
				properties: {
					userId: { type: 'string' },
					username: { type: 'string' },
					user: { type: 'string' },
				},
				additionalProperties: false,
			}),
			response: {
				200: voidSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			if ('userId' in this.bodyParams || 'username' in this.bodyParams || 'user' in this.bodyParams) {
				const user = await getUserFromParams(this.bodyParams);
				if (!user) {
					throw new ClientSafeError('error-invalid-user-id', 'Invalid user id');
				}

				if (!(await hasPermissionAsync(this.user, 'edit-other-user-e2ee'))) {
					throw new ClientSafeError('error-not-allowed', 'Not allowed');
				}

				if (!(await resetUserE2EEncriptionKey(user._id, true))) {
					return API.v1.failure();
				}

				return API.v1.success();
			}
			await resetUserE2EEncriptionKey(this.userId, false);
			return API.v1.success();
		},
	)
	.post(
		'users.resetTOTP',
		{
			summary: 'Reset Users TOTP',
			tags: ['Users'],
			description: `Reset 2FA via TOTP for a user in the workspace. Make sure that the \`Enable Two Factor Authentication\` setting is enabled under **Manage** > **Workspace** > **Settings** > **Accounts** > **Two Factor Authentication**.
* Permission required: \`edit-other-user-totp\`.
* It requires two-factor authentication, if 2FA is enabled and configured in your workspace.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|9.0.0            | Returns \`403\` with \`errorType: error-forbidden\` instead of \`400\` when the request is refused.       |
|3.6.0            | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							userId: 'GonjPyg3gB3Z9ur9s',
						},
					},
				},
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'TOTP Required [totp-required]',
								errorType: 'totp-required',
								details: {
									method: 'password',
									codeGenerated: false,
									availableMethods: [],
								},
							},
						},
						'Example 3': {
							value: {
								success: false,
								error: 'The required "userId" or "username" param provided does not match any users [error-invalid-user]',
								errorType: 'error-invalid-user',
							},
						},
					},
					403: {
						'Example 2': {
							value: {
								success: false,
								error: 'Not allowed [error-not-allowed]',
								errorType: 'error-forbidden',
							},
						},
					},
				},
			},
			authRequired: true,
			twoFactorRequired: true,
			twoFactorOptions: { disableRememberMe: true },
			body: ajv.compile<{ userId?: string; username?: string; user?: string }>({
				type: 'object',
				properties: {
					userId: { type: 'string' },
					username: { type: 'string' },
					user: { type: 'string' },
				},
				additionalProperties: false,
			}),
			response: {
				200: voidSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			if ('userId' in this.bodyParams || 'username' in this.bodyParams || 'user' in this.bodyParams) {
				if (!(await hasPermissionAsync(this.user, 'edit-other-user-totp'))) {
					throw new ClientSafeError('error-not-allowed', 'Not allowed');
				}

				if (!settings.get('Accounts_TwoFactorAuthentication_Enabled')) {
					throw new ClientSafeError('error-two-factor-not-enabled', 'Two factor authentication is not enabled');
				}

				const user = await getUserFromParams(this.bodyParams);
				if (!user) {
					throw new ClientSafeError('error-invalid-user-id', 'Invalid user id');
				}

				await resetTOTP(user._id, true);

				return API.v1.success();
			}
			await resetTOTP(this.userId, false);
			return API.v1.success();
		},
	);

API.v1
	.get(
		'users.listTeams',
		{
			summary: "List User's Teams",
			tags: ['Users'],
			description:
				'Get the list of teams that a specific user is a member of. The teams returned by the endpoint depend on your permissions. To view all teams, you need the `view-all-teams` permission.',
			examples: {
				query: {
					userId: 'rbAXPnMktTFbNpwtJ',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								teams: [
									{
										_id: '612b8ae982d286c3',
										name: 'documentation-team',
										type: 0,
										createdAt: '2021-08-29T13:26:01.750Z',
										createdBy: {
											_id: 'JxemcN9PDCdfzJe',
											username: 'renato.b',
										},
										_updatedAt: '2021-08-29T13:26:01.762Z',
										roomId: 'GwktYAajqw4RiWiBK',
										isOwner: true,
									},
								],
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'userId' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				userId: 'The `userId` of the user.',
			},
			authRequired: true,
			query: isUsersListTeamsProps,
			response: {
				200: ajv.compile<{ teams: unknown[] }>({
					type: 'object',
					properties: {
						teams: { type: 'array', items: {} },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['teams', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const { userId } = this.queryParams;

			// If the caller has permission to view all teams, there's no need to filter the teams
			const adminId = (await hasPermissionAsync(this.user, 'view-all-teams')) ? undefined : this.userId;

			const teams = await Team.findBySubscribedUserIds(userId, adminId);

			return API.v1.success({
				teams,
			});
		},
	)
	.post(
		'users.logout',
		{
			summary: 'Logout User',
			tags: ['Users'],
			description:
				"Log out of your account. You can also log out of another user's session. You will need the `logout-other-user` permission.",
			examples: {
				response: {
					200: {
						'Success Example': {
							value: {
								message: 'User JxemcN9PDCdfzJeZr has been logged out!',
								success: true,
							},
						},
					},
				},
			},
			authRequired: true,
			body: isUserLogoutParamsPOST,
			response: {
				200: ajv.compile<{ message: string }>({
					type: 'object',
					properties: {
						message: { type: 'string' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['message', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const userId = this.bodyParams.userId || this.userId;

			if (userId !== this.userId && !(await hasPermissionAsync(this.user, 'logout-other-user'))) {
				return API.v1.forbidden();
			}

			const user = await Users.findOneById(userId);

			// this method logs the user out automatically, if successful returns 1, otherwise 0
			if (!(await Users.unsetLoginTokens(userId))) {
				throw new ClientSafeError('error-invalid-user-id', 'Invalid user id');
			}

			await Sessions.logoutAllByUserId(userId, this.userId);

			void notifyOnUserChange({ clientAction: 'updated', id: userId, diff: { 'services.resume.loginTokens': [] } });

			if (user) {
				await runUserLogoutCleanUp(user);
			}

			return API.v1.success({
				message: `User ${userId} has been logged out!`,
			});
		},
	);

const statusType = { type: 'string', enum: ['online', 'offline', 'away', 'busy'] } as const;

API.v1
	.get(
		'users.getPresence',
		{
			summary: "Get Specific User's Presence",
			tags: ['Users'],
			description: `Get a user's presence in the workspace (offline, busy, active, or away).

### Changelog
| Version      | Description |
| ---------------- | ------------|
|0.49.0            | Updated to support \`userId\` or \`username\`       |
|0.48.0            | Renamed to \`users.getPresence\`       |
|0.35.0            | Added       |`,
			examples: {
				query: {
					userId: 'BsNr28znDkG8aeo7W',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								presence: 'offline',
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				user: 'Username of the user; an alternative to `userId` and `username`.',
				username: 'Username of the user; an alternative to `userId`.',
				userId:
					'The user ID. Alternatively, you can enter the `username` parameter. If not provided, the user who sending the request is retrieved.',
			},
			authRequired: true,
			query: isUsersGetPresenceParamsGET,
			response: {
				200: ajv.compile<{ presence: UserStatus; connectionStatus?: string; lastLogin?: Date }>({
					type: 'object',
					properties: {
						presence: statusType,
						connectionStatus: { type: 'string', nullable: true },
						lastLogin: { type: 'string', nullable: true },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['presence', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			if (isUserFromParams(this.queryParams, this.userId, this.user)) {
				const user = await Users.findOneById(this.userId);
				return API.v1.success({
					presence: (user?.status || 'offline') as UserStatus,
					connectionStatus: user?.statusConnection || 'offline',
					...(user?.lastLogin && { lastLogin: user?.lastLogin }),
				});
			}

			const user = await getUserFromParams(this.queryParams);
			const hidden = await getUsersHiddenFrom(this.userId);

			return API.v1.success({
				presence: (isHiddenFor(hidden, user._id) ? 'offline' : user.status || 'offline') as UserStatus,
			});
		},
	)
	.post(
		'users.setStatus',
		{
			summary: 'Set User Status',
			tags: ['Users'],
			description: `* You can set the status for yourself or another user. The \`AllowUserStatusMessageChange\` setting must be enabled in the \`Accounts\` workspace settings.
* To change another user's status, you must have the \`edit-other-user-info\` permission.
* According to your workspace settings (under **Accounts**), you will only be able to set the invisible or \`offline\` status if the \`Allow Invisible status option\` setting is enabled.
  
  ### Changelog
  | Version      | Description |
  | ---------------- | ------------|
  |9.1.0            | Unknown top-level body fields return \`400\`. Validation error messages changed. |
  |8.6.0            | Added \`expiresAt\` request parameter for timed status expiration. |
  |1.2.0            | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							message: 'My status update',
							status: 'online',
							expiresAt: '2026-06-22T18:00:00.000Z',
							userId: 'zXuq7SvPKYbzYmfpo',
							username: 'bob',
						},
					},
				},
				response: {
					400: {
						'Missing status or message parameter': {
							value: {
								success: false,
								error: "The 'status' or 'message' param is required",
							},
						},
						'Unknown Body Property': {
							value: {
								success: false,
								error: 'must NOT have additional properties [error-invalid-params]',
								errorType: 'error-invalid-params',
							},
						},
						'Invalid expiresAt date': {
							value: {
								success: false,
								error: 'expiresAt must be a future date [error-invalid-date]',
								errorType: 'error-invalid-date',
							},
						},
					},
				},
			},
			authRequired: true,
			rateLimiterOptions: {
				numRequestsAllowed: 5,
				intervalTimeInMS: 60000,
			},
			body: ajv.compile<{
				status?: Exclude<UserStatus, UserStatus.DISABLED>;
				message?: string;
				expiresAt?: string;
				userId?: string;
				username?: string;
				user?: string;
			}>({
				type: 'object',
				properties: {
					status: { type: 'string', enum: ['online', 'away', 'offline', 'busy'] },
					message: { type: 'string', nullable: true },
					expiresAt: { type: 'string', nullable: true },
					userId: { type: 'string' },
					username: { type: 'string' },
					user: { type: 'string' },
				},
				additionalProperties: false,
			}),
			response: {
				200: voidSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			if (typeof this.bodyParams.status !== 'string' && typeof this.bodyParams.message !== 'string') {
				return API.v1.failure("The 'status' or 'message' param is required");
			}

			const user = await (async () => {
				if (isUserFromParams(this.bodyParams, this.userId, this.user)) {
					return Users.findOneById(this.userId);
				}
				if (await hasPermissionAsync(this.user, 'edit-other-user-info')) {
					return getUserFromParams(this.bodyParams);
				}
			})();

			if (!user) {
				return API.v1.forbidden();
			}

			const { status, message, expiresAt } = this.bodyParams;

			if (message && !settings.get('Accounts_AllowUserStatusMessageChange')) {
				throw new ClientSafeError('error-not-allowed', 'Change status is not allowed', {
					method: 'users.setStatus',
				});
			}

			const statusExpiresAt = expiresAt ? new Date(expiresAt) : undefined;
			if (statusExpiresAt && Number.isNaN(statusExpiresAt.getTime())) {
				throw new ClientSafeError('error-invalid-date', 'Invalid expiresAt date string', {
					method: 'users.setStatus',
				});
			}

			if (statusExpiresAt && statusExpiresAt.getTime() <= Date.now()) {
				throw new ClientSafeError('error-invalid-date', 'expiresAt must be a future date', {
					method: 'users.setStatus',
				});
			}

			// If status is missing (message-only update), keep the user's chosen status (statusDefault),
			// not the computed status — otherwise a transient auto-away/offline gets pinned as a manual claim.
			const effectiveStatus = status || user.statusDefault || UserStatus.ONLINE;

			if (effectiveStatus === UserStatus.OFFLINE && !settings.get('Accounts_AllowInvisibleStatusOption')) {
				throw new ClientSafeError('error-status-not-allowed', 'Invisible status is disabled', {
					method: 'users.setStatus',
				});
			}

			await Presence.setStatus(user._id, effectiveStatus, message, statusExpiresAt);

			return API.v1.success();
		},
	)
	.get(
		'users.getStatus',
		{
			summary: 'Get Status',
			tags: ['Users'],
			description: `Gets a user's status in your workspace.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|8.6.0            | Added \`statusSource\` and \`statusExpiresAt\` response fields. |
|1.2.0            | Added       |`,
			examples: {
				query: {
					userId: 'W7NHuX5ri2e3mu2Fc',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								_id: 'W7NHuX5ri2e3mu2Fc',
								connectionStatus: 'online',
								status: 'online',
								statusSource: 'manual',
								statusExpiresAt: '2026-06-22T18:00:00.000Z',
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				user: 'Username of the user; an alternative to `userId` and `username`.',
				username: 'Username of the user; an alternative to `userId`.',
				userId:
					'The `userId` of the user. Alternatively, you can use the `username` property and value. If the value is not provided, the authenticated user is used.',
			},
			authRequired: true,
			query: isUsersGetStatusParamsGET,
			response: {
				200: ajv.compile<{ _id: string; status: string; connectionStatus?: string; statusSource?: string; statusExpiresAt?: string }>({
					type: 'object',
					properties: {
						_id: { type: 'string' },
						status: statusType,
						connectionStatus: { type: 'string', nullable: true },
						statusSource: { type: 'string', nullable: true },
						statusExpiresAt: { type: 'string', nullable: true },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['_id', 'status', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			if (isUserFromParams(this.queryParams, this.userId, this.user)) {
				return API.v1.success({
					_id: this.userId,
					connectionStatus: (this.user.statusConnection || 'offline') as 'online' | 'offline' | 'away' | 'busy',
					status: (this.user.status || 'offline') as 'online' | 'offline' | 'away' | 'busy',
					...(this.user.statusSource && { statusSource: this.user.statusSource }),
					...(this.user.statusExpiresAt && { statusExpiresAt: this.user.statusExpiresAt.toISOString() }),
				});
			}

			const user = await getUserFromParams(this.queryParams);
			const hidden = await getUsersHiddenFrom(this.userId);
			const visible = redactHiddenUser(user, hidden);

			return API.v1.success({
				_id: visible._id,
				status: (visible.status || 'offline') as 'online' | 'offline' | 'away' | 'busy',
				...(visible.statusSource && { statusSource: visible.statusSource }),
				...(visible.statusExpiresAt && { statusExpiresAt: visible.statusExpiresAt.toISOString() }),
			});
		},
	);

API.v1.post(
	'users.checkRegistrationSecret',
	{
		summary: 'Check a Registration Secret',
		tags: ['Users'],
		description: `Tells whether \`secret\` is the secret of the registration URL, set in **Registration form secret URL**. The registration page uses it when **Registration Form** is set to **Secret URL**. Ten requests are allowed per minute.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.2.0   | Added. Replaces the \`checkRegistrationSecretURL\` method. |`,
		examples: {
			body: {
				Example: {
					value: {
						secret: 'hf5Wf4Kj9R3mR7cQ2',
					},
				},
			},
			response: {
				200: {
					'Valid secret': {
						value: {
							valid: true,
							success: true,
						},
					},
				},
			},
		},
		authRequired: false,
		rateLimiterOptions: {
			numRequestsAllowed: 10,
			intervalTimeInMS: 60000,
		},
		body: ajv.compile<{ secret: string }>({
			type: 'object',
			properties: {
				secret: { type: 'string', minLength: 1 },
			},
			required: ['secret'],
			additionalProperties: false,
		}),
		response: {
			200: ajv.compile<{ valid: boolean }>({
				type: 'object',
				properties: {
					valid: { type: 'boolean' },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['valid', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
		},
	},
	async function action() {
		return API.v1.success({ valid: this.bodyParams.secret === settings.get('Accounts_RegistrationForm_SecretURL') });
	},
);

API.v1.post(
	'users.verifyEmail',
	{
		summary: 'Verify User Email',
		tags: ['Users'],
		description: `Verifies a user's email address using the token embedded in the verification sent to their email.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|9.0.0            | Removed the \`anonymous\` role swap on verification.       |
|8.7.0            | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						token: 'hf5Wf4Kj9R3mR7cQ2xkPd',
					},
				},
			},
			response: {
				400: {
					'Missing token': {
						value: {
							success: false,
							error: "must have required property 'token' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
					'Verification link expired': {
						value: {
							success: false,
							error: 'Verify email link expired',
						},
					},
				},
			},
		},
		authRequired: false,
		body: ajv.compile<{ token: string }>({
			type: 'object',
			properties: {
				token: { type: 'string', minLength: 1 },
			},
			required: ['token'],
			additionalProperties: false,
		}),
		response: {
			200: voidSuccessResponse,
			400: validateBadRequestErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { token } = this.bodyParams;

		const user = await Users.findOneByEmailVerificationToken<Pick<IUser, '_id' | 'services' | 'emails'>>(token);
		if (!user) {
			return API.v1.forbidden('Verify email link expired');
		}

		await verifyEmail(user, token);

		return API.v1.success();
	},
);
API.v1
	.post(
		'users.enableTotp',
		{
			summary: 'Enable TOTP 2FA',
			tags: ['Two-Factor Authentication'],
			description: `Starts the TOTP enrollment for your own account and returns the shared \`secret\` and the \`url\` to render as a QR code in an authenticator app. Call \`users.validateTotp\` with a code from the app to finish the enrollment.

This endpoint requires two-factor verification, so the account owner confirms their identity with an existing second factor before a new authenticator is registered. Requests are limited to five per minute.

This endpoint replaces the \`2fa:enable\` real-time method, which was removed in 9.0.0.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.8.0   | Added       |`,
			examples: {
				response: {
					200: {
						'Success Example': {
							value: {
								secret: 'KZ3EAT7RJVHUYQ2C',
								url: 'otpauth://totp/Rocket.Chat:dana.reyes?secret=KZ3EAT7RJVHUYQ2C&issuer=Rocket.Chat',
								success: true,
							},
						},
					},
					400: {
						'TOTP Required': {
							value: {
								success: false,
								error: 'TOTP Required [totp-required]',
								errorType: 'totp-required',
								details: {
									method: 'password',
									codeGenerated: false,
									availableMethods: [],
								},
							},
						},
					},
				},
			},
			authRequired: true,
			twoFactorRequired: true,
			twoFactorOptions: { disableRememberMe: true },
			rateLimiterOptions: {
				numRequestsAllowed: 5,
				intervalTimeInMS: 60000,
			},
			response: {
				200: ajv.compile<{ secret: string; url: string }>({
					type: 'object',
					properties: {
						secret: { type: 'string' },
						url: { type: 'string' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['secret', 'url', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			return API.v1.success(await enableTotp(this.userId));
		},
	)
	.post(
		'users.disableTotp',
		{
			summary: 'Disable TOTP 2FA',
			tags: ['Two-Factor Authentication'],
			description: `Disables the authenticator app (TOTP) two-factor authentication of your own account. The code from the authenticator app is required in the body. Requests are limited to five per minute.

This endpoint replaces the \`2fa:disable\` real-time method, which was removed in 9.0.0.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.8.0   | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							code: '482913',
						},
					},
				},
				response: {
					200: {
						'Success Example': {
							value: {
								disabled: true,
								success: true,
							},
						},
					},
				},
			},
			authRequired: true,
			rateLimiterOptions: {
				numRequestsAllowed: 5,
				intervalTimeInMS: 60000,
			},
			body: ajv.compile<{ code: string }>({
				type: 'object',
				properties: { code: { type: 'string', minLength: 1 } },
				required: ['code'],
				additionalProperties: false,
			}),
			response: {
				200: ajv.compile<{ disabled: boolean }>({
					type: 'object',
					properties: {
						disabled: { type: 'boolean' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['disabled', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const disabled = await disableTotp(this.userId, this.bodyParams.code);
			return API.v1.success({ disabled });
		},
	)
	.post(
		'users.validateTotp',
		{
			summary: 'Validate TOTP Code',
			tags: ['Two-Factor Authentication'],
			description: `Finishes the TOTP enrollment started with \`users.enableTotp\` by validating a code from the authenticator app, and returns the backup \`codes\` for the account. The other login tokens of the account are rotated, except personal access tokens.

This endpoint requires two-factor verification. Requests are limited to five per minute.

This endpoint replaces the \`2fa:validateTempToken\` real-time method, which was removed in 9.0.0.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.8.0   | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							code: '482913',
						},
					},
				},
				response: {
					200: {
						'Success Example': {
							value: {
								codes: ['3f7a1c9d', '90b2e4a6'],
								success: true,
							},
						},
					},
					400: {
						'Invalid code': {
							value: {
								success: false,
								error: '[invalid-totp]',
								errorType: 'invalid-totp',
							},
						},
					},
				},
			},
			authRequired: true,
			twoFactorRequired: true,
			twoFactorOptions: { disableRememberMe: true },
			rateLimiterOptions: {
				numRequestsAllowed: 5,
				intervalTimeInMS: 60000,
			},
			body: ajv.compile<{ code: string }>({
				type: 'object',
				properties: { code: { type: 'string', minLength: 1 } },
				required: ['code'],
				additionalProperties: false,
			}),
			response: {
				200: ajv.compile<{ codes: string[] }>({
					type: 'object',
					properties: {
						codes: { type: 'array', items: { type: 'string' } },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['codes', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const result = await validateTotpTempToken(this.userId, this.bodyParams.code, this.request.headers.get('x-auth-token') ?? undefined);
			return API.v1.success(result);
		},
	)
	.post(
		'users.regenerateTotpCodes',
		{
			summary: 'Regenerate TOTP Backup Codes',
			tags: ['Two-Factor Authentication'],
			description: `Generates a new set of backup codes for the authenticator app (TOTP) two-factor authentication of your own account and returns them. The previous backup codes stop working. The code from the authenticator app is required in the body. Requests are limited to five per minute.

This endpoint replaces the \`2fa:regenerateCodes\` real-time method, which was removed in 9.0.0.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.8.0   | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							code: '482913',
						},
					},
				},
				response: {
					200: {
						'Success Example': {
							value: {
								codes: ['5c1d8b02', 'e74a2f61'],
								success: true,
							},
						},
					},
					400: {
						'Invalid code': {
							value: {
								success: false,
								error: '[invalid-totp]',
								errorType: 'invalid-totp',
							},
						},
					},
				},
			},
			authRequired: true,
			rateLimiterOptions: {
				numRequestsAllowed: 5,
				intervalTimeInMS: 60000,
			},
			body: ajv.compile<{ code: string }>({
				type: 'object',
				properties: { code: { type: 'string', minLength: 1 } },
				required: ['code'],
				additionalProperties: false,
			}),
			response: {
				200: ajv.compile<{ codes: string[] }>({
					type: 'object',
					properties: {
						codes: { type: 'array', items: { type: 'string' } },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['codes', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const result = await regenerateTotpCodes(this.userId, this.bodyParams.code);
			if (!result) {
				return API.v1.failure('invalid-totp');
			}
			return API.v1.success(result);
		},
	)
	.get(
		'users.totpCodesRemaining',
		{
			summary: 'Get Remaining TOTP Codes',
			tags: ['Two-Factor Authentication'],
			description: `Returns how many backup codes are left for the authenticator app (TOTP) two-factor authentication of your own account. Requests are limited to five per minute.

This endpoint replaces the \`2fa:checkCodesRemaining\` real-time method, which was removed in 9.0.0.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.8.0   | Added       |`,
			examples: {
				response: {
					200: {
						'Success Example': {
							value: {
								remaining: 8,
								success: true,
							},
						},
					},
					400: {
						'TOTP not enabled': {
							value: {
								success: false,
								error: '[invalid-totp]',
								errorType: 'invalid-totp',
							},
						},
					},
				},
			},
			authRequired: true,
			rateLimiterOptions: {
				numRequestsAllowed: 5,
				intervalTimeInMS: 60000,
			},
			response: {
				200: ajv.compile<{ remaining: number }>({
					type: 'object',
					properties: {
						remaining: { type: 'number' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['remaining', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			return API.v1.success(await codesRemainingTotp(this.userId));
		},
	);

settings.watch<number>('Rate_Limiter_Limit_RegisterUser', (value) => {
	const userRegisterRoute = '/api/v1/users.registerpost';

	API.v1.updateRateLimiterDictionaryForRoute(userRegisterRoute, value);
});

type UsersEndpoints = ExtractRoutesFromAPI<typeof usersEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends UsersEndpoints {}
}
