import { ClientSafeError } from '@rocket.chat/core-services';
import type { ISetting, ISettingColor, LoginServiceConfiguration, OAuthConfiguration } from '@rocket.chat/core-typings';
import { isActionSettingWithEndpoint, isSettingAction, isSettingColor } from '@rocket.chat/core-typings';
import { LoginServiceConfiguration as LoginServiceConfigurationModel, Settings } from '@rocket.chat/models';
import {
	ajv,
	isSettingsBulkProps,
	isSettingsGetParams,
	isSettingsPublicWithPaginationProps,
	isSettingsUpdatePropDefault,
	isSettingsUpdatePropsActions,
	isSettingsUpdatePropsColor,
	paginatedResponseProperties,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import { Meteor } from 'meteor/meteor';
import type { FindOptions } from 'mongodb';
import _ from 'underscore';

import { hasPermissionAsync } from '../../lib/authorization/hasPermission';
import { notifyOnSettingChanged, notifyOnSettingChangedById } from '../../lib/notifyListener';
import { refreshLoginServices } from '../../lib/refreshLoginServices';
import { SettingValidationError, validateSettingRules } from '../../lib/settingValidationRules';
import { disableCustomScripts } from '../../lib/shared/disableCustomScripts';
import { addOAuthServiceMethod } from '../../meteor-methods/auth/addOAuthService';
import { removeCustomOAuthSettings } from '../../meteor-methods/auth/removeOAuthService';
import { SettingsEvents, settings } from '../../settings';
import { checkSettingValueBounds } from '../../settings/checkSettingValueBonds';
import { updateAuditedByUser } from '../../settings/lib/auditedSettingUpdates';
import { saveSettingsBulk } from '../../settings/lib/saveSettingsBulk';
import { setValue } from '../../settings/raw';
import type { FetchedSetting } from '../../settings/SettingsRegistry';
import { API } from '../api';
import { getPaginationItems } from '../lib/getPaginationItems';

async function fetchSettings(
	query: Parameters<typeof Settings.find>[0],
	sort: FindOptions<ISetting>['sort'],
	offset: FindOptions<ISetting>['skip'],
	count: FindOptions<ISetting>['limit'],
	fields: FindOptions<ISetting>['projection'],
): Promise<{ settings: FetchedSetting[]; totalCount: number }> {
	const { cursor, totalCount } = Settings.findPaginated(query || {}, {
		sort: sort || { _id: 1 },
		skip: offset,
		limit: count,
		projection: { _id: 1, value: 1, enterprise: 1, invalidValue: 1, modules: 1, ...fields },
	});

	const [settingsList, total] = await Promise.all([cursor.toArray(), totalCount]);

	SettingsEvents.emit('fetch-settings', settingsList);
	return { settings: settingsList, totalCount: total };
}

const settingsPublicResponseSchema = ajv.compile<{ settings: FetchedSetting[]; count: number; offset: number; total: number }>({
	type: 'object',
	properties: {
		settings: { type: 'array', items: { type: 'object' } },
		...paginatedResponseProperties,
		success: { type: 'boolean', enum: [true] },
	},
	required: ['settings', 'count', 'offset', 'total', 'success'],
	additionalProperties: false,
});

const settingsOAuthResponseSchema = ajv.compile<{ services: Partial<LoginServiceConfiguration>[] }>({
	type: 'object',
	properties: {
		services: { type: 'array', items: { type: 'object' } },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['services', 'success'],
	additionalProperties: false,
});

const addCustomOAuthBodySchema = ajv.compile<{ name: string }>({
	type: 'object',
	properties: { name: { type: 'string' } },
	required: ['name'],
	additionalProperties: false,
});

const settingsListResponseSchema = ajv.compile<{ settings: FetchedSetting[]; count: number; offset: number; total: number }>({
	type: 'object',
	properties: {
		settings: { type: 'array', items: { type: 'object' } },
		...paginatedResponseProperties,
		success: { type: 'boolean', enum: [true] },
	},
	required: ['settings', 'count', 'offset', 'total', 'success'],
	additionalProperties: false,
});

const settingByIdGetResponseSchema = ajv.compile<Pick<ISetting, '_id' | 'value'>>({
	type: 'object',
	properties: {
		_id: { type: 'string' },
		value: {},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['_id', 'value', 'success'],
	additionalProperties: false,
});

const settingByIdPostResponseSchema = ajv.compile<void>({
	type: 'object',
	properties: { success: { type: 'boolean', enum: [true] } },
	required: ['success'],
	additionalProperties: false,
});

const settingsUpdateBodySchema = ajv.compile<{ value?: unknown; execute?: boolean; editor?: string }>({
	type: 'object',
	properties: {
		value: {},
		execute: { type: 'boolean' },
		editor: { type: 'string' },
	},
	additionalProperties: true,
});

const serviceConfigurationsResponseSchema = ajv.compile<{ configurations: LoginServiceConfiguration[] }>({
	type: 'object',
	properties: {
		configurations: { type: 'array', items: { type: 'object' } },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['configurations', 'success'],
	additionalProperties: false,
});

API.v1.get(
	'settings.public',
	{
		summary: 'Get Public Settings',
		tags: ['Settings'],
		description: `List all public settings. Learn how this can be used in configuring your workspace in this <a href="https://docs.rocket.chat/docs/manage-settings-using-environmental-variables" target="_blank">guide</a>.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|9.0.0            | Removed the \`fields\` and \`query\` parameters.       |
|7.0.0            | Added the \`_id\` query parameter for filtering.|`,
		examples: {
			query: {
				offset: 50,
				count: 50,
				_id: 'Site_Url, LDAP_Enable',
			},
			response: {
				200: {
					'Success Example': {
						value: {
							settings: [
								{
									_id: 'API_Embed',
									value: true,
								},
							],
							count: 1,
							offset: 0,
							total: 1,
							success: true,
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
			_id: 'Filter by the `_id` of the settings.',
			sort: `Sort the settings in ascending or descending order. By default, settings are sorted by setting ID in ascending order. The sort options are:
 * \`createdAt\`: Sort by creation date. \`sort={"createdAt": 1}\` or \`sort={"createdAt": -1}\`
 * \`_id\`: Sort by setting ID. \`sort={"_id": 1}\` or \`sort={"_id": -1}\``,
		},
		authRequired: false,
		query: isSettingsPublicWithPaginationProps,
		response: {
			200: settingsPublicResponseSchema,
		},
	},
	async function action() {
		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort, fields } = await this.parseJsonQuery();
		const { _id } = this.queryParams;

		const parsedQueryId = typeof _id === 'string' && _id ? { _id: { $in: _id.split(',').map((id) => id.trim()) } } : {};

		const ourQuery = {
			...parsedQueryId,
			hidden: { $ne: true },
			public: true,
		};

		const { settings: settingsList, totalCount: total } = await fetchSettings(ourQuery, sort, offset, count, fields);

		return API.v1.success({
			settings: settingsList,
			count: settingsList.length,
			offset,
			total,
		});
	},
);

API.v1.get(
	'settings.oauth',
	{
		summary: 'Get OAuth Settings',
		tags: ['Settings'],
		description: `Lists the <a href="https://docs.rocket.chat/docs/oauth" target="_blank">login service</a> configurations available to login clients. This public endpoint does not require authentication.

For SAML, the response contains the stored service configuration but excludes the \`secret\` object. \`hideButtonOnMobile\` is \`true\` for SAML: mobile and desktop apps can open SAML authentication in the system browser and receive the credential through the \`rocketchat://auth\` link.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|8.8.0            | Updated \`hideButtonOnMobile\` for the SAML system-browser login flow. |
|0.64.0            | Renamed field \`appId\` to \`clientId\` and added flag \`custom\` to indicate whether the OAuth service is customized and fix \`id\` inconsistence (set all cases to \`_id\`)       |
|0.63.0            | Added       |`,
		examples: {
			response: {
				200: {
					'Success Example': {
						value: {
							services: [
								{
									_id: 'iJeY7x4wxnh2p3pLr',
									name: 'github',
									clientId: 'test',
									buttonLabelText: '',
									buttonColor: '',
									buttonLabelColor: '',
									custom: false,
								},
								{
									_id: '5RQ4SBL3NuZKsqxaF',
									service: 'test',
									clientId: 'test',
									custom: true,
									serverURL: '/test/test',
									tokenPath: '/oauth/token',
									identityPath: '/me',
									authorizePath: '/oauth/authorize',
									scope: 'openid',
									buttonLabelText: 'test',
									buttonLabelColor: '#FFFFFF',
									loginStyle: 'popup',
									buttonColor: '#13679A',
									tokenSentVia: 'payload',
									identityTokenSentVia: 'default',
									usernameField: 'dfsgdfgdfgdfgsd',
									mergeUsers: true,
								},
								{
									_id: '8kEcbW7Yz3zJnHgqL',
									service: 'saml',
									buttonLabelText: 'Sign in with SAML',
									buttonColor: '#13679A',
									buttonLabelColor: '#FFFFFF',
									clientConfig: {
										provider: 'my-saml-provider',
									},
									entryPoint: 'https://idp.example.com/sso/saml',
									idpSLORedirectURL: 'https://idp.example.com/slo/saml',
									issuer: 'https://chat.example.com/_saml/metadata/my-saml-provider',
									userDataFieldMap: '{"username":"username","email":"email","name":"cn"}',
									hideButtonOnMobile: true,
								},
							],
							success: true,
						},
					},
				},
			},
		},
		authRequired: false,
		response: {
			200: settingsOAuthResponseSchema,
		},
	},
	async function action() {
		const oAuthServicesEnabled = await LoginServiceConfigurationModel.find({}, { projection: { secret: 0 } }).toArray();

		return API.v1.success({
			services: oAuthServicesEnabled.map((service) => {
				if (!service) {
					return service;
				}

				//	CAUTION: Never hide sign-in with apple button from mobile app.
				if (service.service && ['apple'].includes(service.service)) {
					return { ...service, hideButtonOnMobile: false };
				}

				if (service.service && ['cas', 'ldap'].includes(service.service)) {
					return { ...service, hideButtonOnMobile: false };
				}

				//	Older mobile app versions only support the legacy Meteor OAuth flow, so they must hide these buttons.
				if ((service as OAuthConfiguration).custom || service.service === 'saml') {
					return { ...service, hideButtonOnMobile: true };
				}

				return {
					_id: service._id,
					name: service.service,
					clientId: (service as OAuthConfiguration).clientId,
					buttonLabelText: service.buttonLabelText || '',
					buttonColor: service.buttonColor || '',
					buttonLabelColor: service.buttonLabelColor || '',
					custom: false,
					hideButtonOnMobile: true,
				};
			}),
		});
	},
);

API.v1.post(
	'settings.addCustomOAuth',
	{
		summary: 'Add Custom OAuth',
		tags: ['Settings'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Add a <a href="https://docs.rocket.chat/docs/oauth#add-custom-oauth" target="_blank">custom OAuth integration</a> to your workspace. Two-factor authentication is required.

From Rocket.Chat 9.0.0, Custom OAuth is available on Starter workspaces and on all premium plans (Commercial, Government, and Defense). It is not available on Community workspaces, where this endpoint returns \`error-action-not-allowed\`. See <a href="https://docs.rocket.chat/docs/our-plans" target="_blank">Our Plans</a> for details.

**Permission required**:
- \`add-oauth-service\`

### Changelog
| Version | Description |
| ------- | ----------- |
|9.0.0            | Added premium plan availability details.       |`,
		examples: {
			response: {
				400: {
					'Missing name param': {
						value: {
							success: false,
							error: 'The parameter "name" is required [error-name-param-not-provided]',
							errorType: 'error-name-param-not-provided',
						},
					},
					'Not available on Community workspaces': {
						value: {
							success: false,
							error: 'This is an enterprise feature [error-action-not-allowed]',
							errorType: 'error-action-not-allowed',
						},
					},
				},
			},
		},
		authRequired: true,
		twoFactorRequired: true,
		license: ['oauth-enterprise'],
		permissionsRequired: {
			POST: { permissions: ['add-oauth-service'], operation: 'hasAll' },
		},
		body: addCustomOAuthBodySchema,
		response: {
			200: ajv.compile<void>({
				type: 'object',
				properties: { success: { type: 'boolean', enum: [true] } },
				required: ['success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { name } = this.bodyParams;
		if (!name?.trim()) {
			throw new ClientSafeError('error-name-param-not-provided', 'The parameter "name" is required');
		}

		await addOAuthServiceMethod(this.userId, name);

		return API.v1.success();
	},
);

API.v1.post(
	'settings.removeCustomOAuth',
	{
		summary: 'Remove Custom OAuth',
		tags: ['Settings'],
		description: `Remove a <a href=" https://docs.rocket.chat/docs/oauth#add-custom-oauth" target="_blank">custom OAuth integration</a> from your workspace. All the \`Accounts_OAuth_Custom-<Name>-*\` settings of the named service are deleted. This endpoint requires 2FA.

It replaces the \`removeOAuthService\` real-time method, which was removed in 9.0.0.

**Permission required**:
- \`add-oauth-service\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|8.8.0            | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						name: 'myProvider',
					},
				},
			},
			response: {
				400: {
					'Missing name param': {
						value: {
							success: false,
							error: 'The parameter "name" is required [error-name-param-not-provided]',
							errorType: 'error-name-param-not-provided',
						},
					},
				},
			},
		},
		authRequired: true,
		twoFactorRequired: true,
		permissionsRequired: {
			POST: { permissions: ['add-oauth-service'], operation: 'hasAll' },
		},
		body: addCustomOAuthBodySchema,
		response: {
			200: ajv.compile<void>({
				type: 'object',
				properties: { success: { type: 'boolean', enum: [true] } },
				required: ['success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { name } = this.bodyParams;
		if (!name?.trim()) {
			throw new ClientSafeError('error-name-param-not-provided', 'The parameter "name" is required');
		}

		await removeCustomOAuthSettings(name);

		return API.v1.success();
	},
);

API.v1.post(
	'settings.refreshOAuthServices',
	{
		summary: 'Refresh OAuth Services',
		tags: ['Settings'],
		description: `Reload the workspace <a href=" https://docs.rocket.chat/docs/oauth" target="_blank">OAuth service</a> configurations from the current settings. Use it after adding or removing a custom OAuth service so that the login services are rebuilt. This endpoint takes no body and requires 2FA.

It replaces the \`refreshOAuthService\` real-time method, which was removed in 9.0.0.

**Permission required**:
- \`add-oauth-service\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|8.8.0            | Added       |`,
		authRequired: true,
		twoFactorRequired: true,
		permissionsRequired: {
			POST: { permissions: ['add-oauth-service'], operation: 'hasAll' },
		},
		response: {
			200: ajv.compile<void>({
				type: 'object',
				properties: { success: { type: 'boolean', enum: [true] } },
				required: ['success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		await refreshLoginServices();
		return API.v1.success();
	},
);

API.v1.get(
	'settings',
	{
		summary: 'Get Private Settings',
		tags: ['Settings'],
		description: `List all private settings. Learn how this can be used in configuring your server in this <a href="https://docs.rocket.chat/docs/deployment-environment-variables" target="_blank">guide</a>.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|9.0.0            | Removed the \`fields\` and \`query\` parameters.       |`,
		examples: {
			query: {
				offset: 50,
				count: 50,
			},
			response: {
				200: {
					'Success Example': {
						value: {
							settings: [
								{
									_id: 'API_Allow_Infinite_Count',
									value: true,
								},
								{
									_id: 'API_CORS_Origin',
									value: '*',
								},
							],
							count: 50,
							offset: 0,
							total: 299,
							success: true,
						},
					},
					'success example with query parameter': {
						value: {
							settings: [
								{
									_id: 'API_Allow_Infinite_Count',
									value: true,
									packageValue: true,
									enterprise: false,
								},
								{
									_id: 'API_Apply_permission_view-outside-room_on_users-list',
									value: false,
									packageValue: false,
									enterprise: false,
								},
								{
									_id: 'API_CORS_Origin',
									value: '*',
									packageValue: '*',
									enterprise: false,
								},
							],
							count: 3,
							offset: 0,
							total: 10,
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			sort: 'JSON object of fields to order by, with 1 for ascending and -1 for descending, for example `{"_id": 1}`.',
			includeDefaults: 'When set to true, it fetches both the current value and the default value (packageValue) of the settings',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			count:
				'How many items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		authRequired: true,
		query: isSettingsGetParams,
		response: {
			200: settingsListResponseSchema,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { includeDefaults } = this.queryParams;
		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort, fields } = await this.parseJsonQuery();

		const ourQuery: Parameters<typeof Settings.find>[0] = {
			hidden: { $ne: true },
		};

		if (!(await hasPermissionAsync(this.user, 'view-privileged-setting'))) {
			ourQuery.public = true;
		}

		if (includeDefaults) {
			fields.packageValue = 1;
		}

		const { settings: settingsList, totalCount: total } = await fetchSettings(ourQuery, sort, offset, count, fields);

		return API.v1.success({
			settings: settingsList,
			count: settingsList.length,
			offset,
			total,
		});
	},
);

API.v1.get(
	'settings/:_id',
	{
		summary: 'Get Setting',
		tags: ['Settings'],
		description: `Get details of a setting by ID.
Permission required: \`view-privileged-setting\`
### Changelog
| Version      | Description |
| ---------------- | ------------|
|0.42.0            | Added       |`,
		examples: {
			response: {
				200: {
					'Success Example': {
						value: {
							_id: 'Livechat_enabled',
							value: false,
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			_id: 'The unique ID of the setting that you want to update or fetch.',
		},
		authRequired: true,
		permissionsRequired: {
			GET: { permissions: ['view-privileged-setting'], operation: 'hasAll' },
		},
		response: {
			200: settingByIdGetResponseSchema,
			400: ajv.compile({
				type: 'object',
				properties: { success: { type: 'boolean', enum: [false] } },
				required: ['success'],
				additionalProperties: true,
			}),
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { _id } = this.urlParams;
		const setting = await Settings.findOneNotHiddenById(_id);
		if (!setting) {
			return API.v1.failure();
		}
		return API.v1.success(_.pick(setting, '_id', 'value'));
	},
);

API.v1.post(
	'settings/:_id',
	{
		summary: 'Update Setting',
		tags: ['Settings'],
		description: `Permission required: \`edit-privileged-setting\`

The \`_id\` of a setting is the first argument of the \`RocketChat.settings.add\` method used in \`Rocket.Chat/packages/rocketchat-lib/server/startup/settings.js\` (among other files).

For example, the following code in \`settings.js\` file:
  \`\`\`json
  this.add('Accounts_AllowAnonymousRead', false, {
    type: 'boolean',
    public: true  });
  \`\`\`
  This means that the setting labeled \`Allow anonymous read\` in the section \`Accounts\` has \`_id\` equal to \`Accounts_AllowAnonymousRead\`. The second argument is the default value (false). The third argument specifies the variable's type and whether it is public, hidden, and so on.

  To set a color, you can send:
  \`\`\`json
  { value: '<color-code>',
    editor: 'color' }
  \`\`\`

  And also to trigger a action-button, use:
  \`\`\`json
  { execute: true }
  \`\`\`
  ### Changelog
  | Version      | Description |
  | ---------------- | ------------|
  |0.65.0            | Added option to set a color and trigger an action       |
  |0.42.0            | Added       |`,
		parameterDescriptions: {
			_id: 'The unique ID of the setting that you want to update or fetch.',
		},
		authRequired: true,
		permissionsRequired: {
			POST: { permissions: ['edit-privileged-setting'], operation: 'hasAll' },
		},
		twoFactorRequired: true,
		body: settingsUpdateBodySchema,
		response: {
			200: settingByIdPostResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { _id } = this.urlParams;
		if (typeof _id !== 'string') {
			throw new ClientSafeError('error-id-param-not-provided', 'The parameter "id" is required');
		}

		if (disableCustomScripts() && /^Custom_Script_/.test(_id)) {
			return API.v1.forbidden('Custom scripts are disabled');
		}

		const setting = await Settings.findOneNotHiddenById(_id);

		if (!setting) {
			return API.v1.failure();
		}

		const { bodyParams } = this;

		if (
			isSettingAction(setting) &&
			isSettingsUpdatePropsActions(bodyParams) &&
			bodyParams.execute &&
			!isActionSettingWithEndpoint(setting.value)
		) {
			await Meteor.callAsync(setting.value);
			return API.v1.success();
		}

		const auditSettingOperation = updateAuditedByUser({
			_id: this.userId,
			username: this.user.username,
			ip: this.requestIp ?? '',
			useragent: this.request.headers.get('user-agent') ?? '',
		});

		if (isSettingColor(setting) && isSettingsUpdatePropsColor(bodyParams)) {
			const updateOptionsPromise = Settings.updateOptionsById<ISettingColor>(_id, { editor: bodyParams.editor });
			const updateValuePromise = auditSettingOperation(Settings.updateValueNotHiddenById, _id, bodyParams.value);

			const [updateOptionsResult, updateValueResult] = await Promise.all([updateOptionsPromise, updateValuePromise]);

			if (updateOptionsResult.modifiedCount || updateValueResult.modifiedCount) {
				await notifyOnSettingChangedById(_id);
			}

			return API.v1.success();
		}

		if (isSettingsUpdatePropDefault(bodyParams)) {
			// TODO(next major): unify both validations into one function with a common API error response
			checkSettingValueBounds(setting, bodyParams.value);

			try {
				validateSettingRules([{ _id, value: bodyParams.value }]);
			} catch (error) {
				if (error instanceof SettingValidationError) {
					return API.v1.failure(error.message, 'error-setting-validation-failed');
				}
				throw error;
			}

			const { matchedCount } = await auditSettingOperation(Settings.updateValueNotHiddenById, _id, bodyParams.value);

			if (!matchedCount) {
				return API.v1.failure();
			}

			const s = await Settings.findOneNotHiddenById(_id);
			if (!s) {
				return API.v1.failure();
			}

			settings.set(s);
			setValue(_id, bodyParams.value);

			await notifyOnSettingChanged(s);

			return API.v1.success();
		}

		return API.v1.failure();
	},
);

API.v1.post(
	'settings',
	{
		summary: 'Update Settings in Bulk',
		tags: ['Settings'],
		description: `Updates multiple private workspace settings in a single request.

Permission required: \`edit-privileged-setting\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|9.1.0            | Added cron expression validation for cron-based settings. Invalid expressions return \`error-setting-validation-failed\`. |
|8.6.0            | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						settings: [
							{
								_id: 'API_Allow_Infinite_Count',
								value: false,
							},
							{
								_id: 'API_CORS_Origin',
								value: 'https://example.com',
							},
						],
					},
				},
			},
			response: {
				400: {
					'Invalid Params': {
						value: {
							success: false,
							error: "must have required property 'settings' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
					'Invalid Cron Expression': {
						value: {
							success: false,
							error: 'LDAP_Background_Sync_Avatars_Interval_Invalid',
							errorType: 'error-setting-validation-failed',
						},
					},
				},
				403: {
					'Permission Error': {
						value: {
							success: false,
							error: 'Editing settings is not allowed [error-action-not-allowed]',
							errorType: 'error-action-not-allowed',
							details: {
								method: 'saveSettings',
								settingIds: ['API_Allow_Infinite_Count', 'API_CORS_Origin'],
							},
						},
					},
				},
			},
		},
		authRequired: true,
		twoFactorRequired: true,
		twoFactorOptions: { disableRememberMe: true },
		body: isSettingsBulkProps,
		response: {
			200: settingByIdPostResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		try {
			await saveSettingsBulk(this.userId, this.bodyParams.settings, {
				username: this.user.username ?? '',
				ip: this.requestIp ?? '',
				useragent: this.request.headers.get('user-agent') ?? '',
			});
		} catch (error) {
			if (error instanceof SettingValidationError) {
				return API.v1.failure(error.message, 'error-setting-validation-failed');
			}
			throw error;
		}

		return API.v1.success();
	},
);

API.v1.get(
	'service.configurations',
	{
		summary: 'Get OAuth Service Configuration',
		tags: ['Settings'],
		description: 'List out all the active OAuth services configured with details.',
		examples: {
			response: {
				200: {
					'Success Example': {
						value: {
							configurations: [
								{
									_id: 'Hq5ahzz9MWWCdeDJ8',
									service: 'google',
									clientId: 'xxxxx',
								},
								{
									_id: '57kavS22achLH33PE',
									service: 'apple',
									clientId: 'xxxxxx',
								},
							],
							success: true,
						},
					},
				},
			},
		},
		authRequired: false,
		response: {
			200: serviceConfigurationsResponseSchema,
		},
	},
	async function action() {
		return API.v1.success({
			configurations: await LoginServiceConfigurationModel.find({}, { projection: { secret: 0 } }).toArray(),
		});
	},
);
