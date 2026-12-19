import type { Cloud, LicenseDiagnostics, LicenseInfo } from '@rocket.chat/core-typings';
import { License } from '@rocket.chat/license';
import { Settings, Users } from '@rocket.chat/models';
import {
	ajv,
	isLicensesAddProps,
	isLicensesInfoProps,
	isLicensesValidateProps,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';

import { Info } from '../../../rocketchat.info';
import type { ExtractRoutesFromAPI } from '../../../server/api/ApiClass';
import { API } from '../../../server/api/api';
import { hasPermissionAsync } from '../../../server/lib/authorization/hasPermission';
import { retrieveRegistrationStatus } from '../../../server/lib/cloud/retrieveRegistrationStatus';
import { notifyOnSettingChangedById } from '../../../server/lib/notifyListener';
import { settings } from '../../../server/settings';
import { updateAuditedByUser } from '../../../server/settings/lib/auditedSettingUpdates';
import { buildDiagnosticsSummary, type DiagnosticsCloud } from '../lib/license/buildDiagnosticsSummary';

// LicenseInfo is a large, loosely-matching shape (branded LicenseModule names, partial `limits`,
// a nested ILicenseV3) that a strict typia $ref can't validate without fighting the type, so the
// license/announcement payloads are validated as open objects (same relaxation as omnichannel config).
const licensesInfoResponseSchema = ajv.compile<{ license: LicenseInfo; cloudSyncAnnouncement?: Cloud.ICloudSyncAnnouncement }>({
	type: 'object',
	properties: {
		license: { type: 'object' },
		cloudSyncAnnouncement: { type: 'object' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['license', 'success'],
	additionalProperties: false,
});

const successResponseSchema = ajv.compile<void>({
	type: 'object',
	properties: { success: { type: 'boolean', enum: [true] } },
	required: ['success'],
	additionalProperties: false,
});

const licensesValidateErrorSchema = ajv.compile<{
	success: false;
	error?: string;
	errorType?: string;
	stack?: string;
	reasons?: unknown[];
}>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [false] },
		error: { type: 'string' },
		errorType: { type: 'string' },
		stack: { type: 'string' },
		reasons: { type: 'array' },
	},
	required: ['success'],
	additionalProperties: false,
});

const licensesMaxActiveUsersResponseSchema = ajv.compile<{ maxActiveUsers: number | null; activeUsers: number }>({
	type: 'object',
	properties: {
		maxActiveUsers: { type: ['number', 'null'] },
		activeUsers: { type: 'number' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['maxActiveUsers', 'activeUsers', 'success'],
	additionalProperties: false,
});

API.v1.get(
	'licenses.info',
	{
		summary: 'Get Licenses',
		tags: ['Licenses'],
		parameterDescriptions: {
			loadValues:
				'When truthy, includes the current values of the license limits; only honored for callers with the `view-privileged-setting` permission.',
		},
		description: `Retrieves a list of all registered licenses and the details in the workspace.

Permission required: \`view-privileged-setting\`.

The \`licenses.isEnterprise\` and \`licenses.get\` endpoints have been removed from 7.0. Use this endpoint instead.`,
		examples: {
			response: {
				200: {
					'Success Example': {
						value: {
							license: {
								license: {
									version: '3.0',
									information: {
										id: '6569155ab286e50001b78ec1',
										autoRenew: true,
										createdAt: '2024-03-17T00:51:43.529361607Z',
										visualExpiration: '2024-03-10T00:00:00Z',
										notifyAdminsAt: '2024-03-10T00:00:00Z',
										notifyUsersAt: '2024-03-10T00:00:00Z',
										trial: true,
										cancellable: true,
										offline: false,
										grantedBy: {},
										grantedTo: {},
										tags: [
											{
												name: 'Enterprise trial',
												color: '#F3BE08',
											},
										],
									},
									validation: {
										serverUrls: [
											{
												value: 'testspace.rocket.chat',
												type: 'url',
											},
										],
										cloudWorkspaceId: '64df890111e1f20001d201b4',
										serverUniqueId: 'tgxSuzXmWe68S3kWR',
										validPeriods: [
											{
												validUntil: '2024-03-24T00:00:00Z',
												invalidBehavior: 'invalidate_license',
											},
										],
										legalTextAgreement: {
											type: 'required',
											acceptedVia: 'cloud',
										},
										statisticsReport: {
											required: true,
											allowedStaleInDays: 2,
										},
									},
									grantedModules: [
										{
											module: 'auditing',
										},
										{
											module: 'canned-responses',
										},
										{
											module: 'ldap-enterprise',
										},
										{
											module: 'livechat-enterprise',
										},
										{
											module: 'voip-enterprise',
										},
										{
											module: 'omnichannel-mobile-enterprise',
										},
										{
											module: 'engagement-dashboard',
										},
										{
											module: 'push-privacy',
										},
										{
											module: 'scalability',
										},
										{
											module: 'teams-mention',
										},
										{
											module: 'saml-enterprise',
										},
										{
											module: 'oauth-enterprise',
										},
										{
											module: 'device-management',
										},
										{
											module: 'federation',
										},
										{
											module: 'videoconference-enterprise',
										},
										{
											module: 'message-read-receipt',
										},
										{
											module: 'outlook-calendar',
										},
										{
											module: 'hide-watermark',
										},
										{
											module: 'custom-roles',
										},
										{
											module: 'accessibility-certification',
										},
									],
									limits: {
										guestUsers: [
											{
												max: 235,
												behavior: 'start_fair_policy',
											},
											{
												max: 235,
												behavior: 'prevent_action',
											},
										],
										roomsPerGuest: [
											{
												max: 1,
												behavior: 'start_fair_policy',
											},
											{
												max: 1,
												behavior: 'prevent_action',
											},
										],
										monthlyActiveContacts: [
											{
												max: -1,
												behavior: 'start_fair_policy',
											},
											{
												max: -1,
												behavior: 'prevent_action',
											},
										],
									},
									cloudMeta: {},
								},
								activeModules: [
									'auditing',
									'canned-responses',
									'ldap-enterprise',
									'livechat-enterprise',
									'voip-enterprise',
									'omnichannel-mobile-enterprise',
									'engagement-dashboard',
									'push-privacy',
									'scalability',
									'teams-mention',
									'saml-enterprise',
									'oauth-enterprise',
									'device-management',
									'federation',
									'videoconference-enterprise',
									'message-read-receipt',
									'outlook-calendar',
									'hide-watermark',
									'custom-roles',
									'accessibility-certification',
								],
								preventedActions: {
									activeUsers: false,
									guestUsers: false,
									roomsPerGuest: false,
									privateApps: false,
									marketplaceApps: false,
									monthlyActiveContacts: false,
								},
								limits: {
									activeUsers: {
										max: -1,
									},
									guestUsers: {
										max: 235,
									},
									privateApps: {
										max: -1,
									},
									marketplaceApps: {
										max: -1,
									},
									monthlyActiveContacts: {
										max: -1,
									},
								},
								tags: [
									{
										name: 'Enterprise trial',
										color: '#F3BE08',
									},
								],
								trial: true,
							},
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		query: isLicensesInfoProps,
		response: {
			200: licensesInfoResponseSchema,
			401: validateUnauthorizedErrorResponse,
			400: validateBadRequestErrorResponse,
		},
	},
	async function action() {
		const unrestrictedAccess = await hasPermissionAsync(this.user, 'view-privileged-setting');
		const loadCurrentValues = unrestrictedAccess && Boolean(this.queryParams.loadValues);

		const license = await License.getInfo({
			limits: unrestrictedAccess,
			license: unrestrictedAccess,
			currentValues: loadCurrentValues,
		});

		let cloudSyncAnnouncement;
		try {
			// TODO: Remove this logic after setting type object is implemented.
			cloudSyncAnnouncement = JSON.parse(settings.get('Cloud_Sync_Announcement_Payload') ?? null);
		} catch (error) {
			console.error('Unable to parse Cloud_Sync_Announcement_Payload');
		}

		const canManageCloud = await hasPermissionAsync(this.user, 'manage-cloud');
		return API.v1.success({
			license,
			...(canManageCloud && cloudSyncAnnouncement && { cloudSyncAnnouncement }),
		});
	},
);

API.v1.post(
	'licenses.add',
	{
		summary: 'Add License',
		tags: ['Licenses'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

You may want to <a href="https://docs.rocket.chat/docs/rocketchat-air-gapped-deployment" target="_blank">deploy your workspace in an air-gapped environment</a>. Since the server has no internet to communicate with the cloud, we provide a license for your subscribed plan that you can apply manually to upgrade your workspace.

Permission required: \`edit-privileged-setting\`.
### Changelog
| Version      | Description |
| ---------------- | ------------|
|3.10.0         | Added       |

A successful response only means the license provided follows the accepted format. Check your <a href="https://docs.rocket.chat/docs/subscription" target="_blank">workspace subscription</a> to confirm if the license is valid and was applied to your workspace. Alternatively, you can check <b><a href="https://docs.rocket.chat/apidocs/get-licenses-1" target="_blank">Get Licenses</a></b> endpoint.`,
		examples: {
			body: {
				Example: {
					value: {
						license:
							'VFJ0vHf3Jm9AR0minB342MLaHRlZdc3Du5nf0E5Sv0QJ4SUkEIaU2boCYaDsxQ2N1UL4uhLjCF9M7iCZ/yxafJjxbHvOu1D5rOfdgO4RKlAGE9tGHDidJR9crJyXVb16jPHHvLSkUFzb7HoIq/nUXxU8gEgT3uJ9u2+Dw5ukDLX3SG2AFq1hLoPSZqsP6g2AQo=',
					},
				},
			},
			response: {
				400: {
					'Missing Parameter': {
						value: {
							success: false,
							errorType: 'error-invalid-params',
							error: "must have required property 'license'",
						},
					},
				},
			},
		},
		authRequired: true,
		permissionsRequired: ['edit-privileged-setting'],
		body: isLicensesAddProps,
		response: {
			200: successResponseSchema,
			401: validateUnauthorizedErrorResponse,
			400: validateBadRequestErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { license } = this.bodyParams;
		if (!(await License.validateFormat(license))) {
			return API.v1.failure('Invalid license');
		}

		const auditSettingOperation = updateAuditedByUser({
			_id: this.userId,
			username: this.user.username ?? '',
			ip: this.requestIp ?? '',
			useragent: this.request.headers.get('user-agent') || '',
		});

		if ((await auditSettingOperation(Settings.updateValueById, 'Enterprise_License', license)).modifiedCount) {
			void notifyOnSettingChangedById('Enterprise_License');
		}

		return API.v1.success();
	},
);

API.v1.post(
	'licenses.validate',
	{
		summary: 'Validate License',
		tags: ['Licenses'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Validates a Rocket.Chat license against the current workspace without applying it. Use this endpoint to preview a license before applying it with the <b><a href="https://docs.rocket.chat/apidocs/add-license" target="_blank">Add License</a></b> endpoint. It accepts both V2 and V3 (JWT) license formats.

A valid license returns a success response. An invalid license returns a failure response with the validation behaviors that rejected it listed in the \`reasons\` array.

Permission required: \`edit-privileged-setting\`.
### Changelog
| Version      | Description |
| ---------------- | ------------|
|8.7.0         | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						license:
							'VFJ0vHf3Jm9AR0minB342MLaHRlZdc3Du5nf0E5Sv0QJ4SUkEIaU2boCYaDsxQ2N1UL4uhLjCF9M7iCZ/yxafJjxbHvOu1D5rOfdgO4RKlAGE9tGHDidJR9crJyXVb16jPHHvLSkUFzb7HoIq/nUXxU8gEgT3uJ9u2+Dw5ukDLX3SG2AFq1hLoPSZqsP6g2AQo=',
					},
				},
			},
			response: {
				400: {
					'Invalid License': {
						value: {
							success: false,
							error: 'license-invalid',
							reasons: [
								{
									behavior: 'invalidate_license',
									reason: 'url',
								},
							],
						},
					},
				},
			},
		},
		authRequired: true,
		permissionsRequired: ['edit-privileged-setting'],
		body: isLicensesValidateProps,
		response: {
			200: successResponseSchema,
			401: validateUnauthorizedErrorResponse,
			400: licensesValidateErrorSchema,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { license } = this.bodyParams;

		const result = await License.validateLicenseForPreview(license);

		if (!result.valid) {
			return API.v1.failure({ error: 'license-invalid', reasons: result.reasons });
		}

		return API.v1.success();
	},
);

API.v1.get(
	'licenses.maxActiveUsers',
	{
		summary: 'Get Maximum Active User',
		tags: ['Licenses'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Retrieves a list of the maximum active users.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|4.0.0         | Added       |`,
		examples: {
			response: {
				200: {
					'Success Example': {
						value: {
							maxActiveUsers: 25,
							activeUsers: 0,
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		response: {
			200: licensesMaxActiveUsersResponseSchema,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const maxActiveUsers = License.getMaxActiveUsers();
		const activeUsers = await Users.getActiveLocalUserCount();

		return API.v1.success({ maxActiveUsers: maxActiveUsers > 0 ? maxActiveUsers : null, activeUsers });
	},
);

type LicensesDiagnosticsResponse = Omit<LicenseDiagnostics, 'workspace'> & {
	workspace: LicenseDiagnostics['workspace'] & { siteUrl: string };
	overwrittenByEnv: boolean;
	summaryText: string;
	cloud?: DiagnosticsCloud;
};

const licensesDiagnosticsResponseSchema = ajv.compile<LicensesDiagnosticsResponse>({
	type: 'object',
	properties: {
		status: { type: 'string', enum: ['valid', 'invalid', 'none'] },
		ready: { type: 'boolean' },
		workspace: { type: 'object' },
		diagnosed: { type: 'string', enum: ['setting', 'environment'] },
		candidates: { type: 'array', items: { type: 'object' } },
		pending: { type: 'boolean' },
		needsReapply: { type: 'boolean' },
		overwrittenByEnv: { type: 'boolean' },
		summaryText: { type: 'string' },
		cloud: { type: 'object' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['status', 'ready', 'workspace', 'candidates', 'pending', 'needsReapply', 'overwrittenByEnv', 'summaryText', 'success'],
	additionalProperties: false,
});

const getCloudDiagnostics = async (): Promise<DiagnosticsCloud> => {
	const { workspaceRegistered, workspaceId } = await retrieveRegistrationStatus();

	return {
		registered: workspaceRegistered,
		workspaceId: workspaceId || null,
		restrictionDays: settings.get<number>('Cloud_Workspace_AirGapped_Restrictions_Remaining_Days'),
	};
};

const licensesDiagnosticsEndpoints = API.v1.get(
	'licenses.diagnostics',
	{
		authRequired: true,
		permissionsRequired: ['view-privileged-setting'],
		response: {
			200: licensesDiagnosticsResponseSchema,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const diagnostics = await License.getDiagnostics({
			candidates: [
				{ source: 'setting', token: settings.get<string>('Enterprise_License') ?? '' },
				{ source: 'environment', token: process.env.ROCKETCHAT_LICENSE ?? '' },
			],
		});
		const siteUrl = settings.get<string>('Site_Url');
		const overwrittenByEnv = settings.getSetting('Enterprise_License')?.valueSource === 'processEnvValue';
		const cloud = (await hasPermissionAsync(this.user, 'manage-cloud')) ? await getCloudDiagnostics() : undefined;

		return API.v1.success({
			...diagnostics,
			workspace: { ...diagnostics.workspace, siteUrl },
			overwrittenByEnv,
			...(cloud && { cloud }),
			summaryText: buildDiagnosticsSummary({ diagnostics, siteUrl, overwrittenByEnv, cloud, version: Info.version, now: new Date() }),
		});
	},
);

export type LicensesDiagnosticsEndpoints = ExtractRoutesFromAPI<typeof licensesDiagnosticsEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line @typescript-eslint/no-empty-interface, @typescript-eslint/no-empty-object-type
	interface Endpoints extends LicensesDiagnosticsEndpoints {}
}
