import type { CloudRegistrationIntentData, CloudConfirmationPollData, CloudRegistrationStatus } from '@rocket.chat/core-typings';
import { AirGappedRestriction } from '@rocket.chat/license';
import {
	isCloudConfirmationPollProps,
	isCloudConnectWorkspaceProps,
	isCloudCreateRegistrationIntentProps,
	isCloudManualRegisterProps,
	ajv,
	validateUnauthorizedErrorResponse,
	validateForbiddenErrorResponse,
	validateBadRequestErrorResponse,
} from '@rocket.chat/rest-typings';

import { CloudOfflineLicenseError } from '../../../lib/errors/CloudOfflineLicenseError';
import { CloudWorkspaceRegistrationError } from '../../../lib/errors/CloudWorkspaceRegistrationError';
import { buildWorkspaceRegistrationData } from '../../lib/cloud/buildRegistrationData';
import { connectWorkspace } from '../../lib/cloud/connectWorkspace';
import { getCheckoutUrl } from '../../lib/cloud/getCheckoutUrl';
import { getConfirmationPoll } from '../../lib/cloud/getConfirmationPoll';
import { CloudWorkspaceAccessTokenEmptyError, CloudWorkspaceAccessTokenError } from '../../lib/cloud/getWorkspaceAccessToken';
import { registerPreIntentWorkspaceWizard } from '../../lib/cloud/registerPreIntentWorkspaceWizard';
import { removeLicense } from '../../lib/cloud/removeLicense';
import { retrieveRegistrationStatus } from '../../lib/cloud/retrieveRegistrationStatus';
import { saveRegistrationData, saveRegistrationDataManual } from '../../lib/cloud/saveRegistrationData';
import { startRegisterWorkspaceSetupWizard } from '../../lib/cloud/startRegisterWorkspaceSetupWizard';
import { syncWorkspace } from '../../lib/cloud/syncWorkspace';
import { SystemLogger } from '../../lib/logger/system';
import { settings } from '../../settings';
import { API } from '../api';

const successResponseSchema = ajv.compile<void>({
	type: 'object',
	properties: { success: { type: 'boolean', enum: [true] } },
	required: ['success'],
	additionalProperties: false,
});

const manualRegisterResponseSchema = ajv.compile<void>({
	type: 'object',
	properties: { success: { type: 'boolean', enum: [true] } },
	required: ['success'],
	additionalProperties: false,
});

const createRegistrationIntentResponseSchema = ajv.compile<{ intentData: CloudRegistrationIntentData }>({
	type: 'object',
	properties: {
		intentData: { $ref: '#/components/schemas/CloudRegistrationIntentData' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['intentData', 'success'],
	additionalProperties: false,
});

const registerPreIntentResponseSchema = ajv.compile<{ offline: boolean }>({
	type: 'object',
	properties: {
		offline: { type: 'boolean' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['offline', 'success'],
	additionalProperties: false,
});

const confirmationPollResponseSchema = ajv.compile<{ pollData: CloudConfirmationPollData }>({
	type: 'object',
	properties: {
		pollData: {
			oneOf: [
				{ $ref: '#/components/schemas/CloudConfirmationPollDataPending' },
				{ $ref: '#/components/schemas/CloudConfirmationPollDataSuccess' },
			],
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['pollData', 'success'],
	additionalProperties: false,
});

const registrationStatusResponseSchema = ajv.compile<{ registrationStatus: CloudRegistrationStatus }>({
	type: 'object',
	properties: {
		registrationStatus: { $ref: '#/components/schemas/CloudRegistrationStatus' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['registrationStatus', 'success'],
	additionalProperties: false,
});

const workspaceRegisterDataResponseSchema = ajv.compile<{ registerData: string }>({
	type: 'object',
	properties: {
		registerData: { type: 'string' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['registerData', 'success'],
	additionalProperties: false,
});

const checkoutUrlResponseSchema = ajv.compile<{ url: string }>({
	type: 'object',
	properties: {
		url: { type: 'string' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['url', 'success'],
	additionalProperties: false,
});

API.v1.post(
	'cloud.manualRegister',
	{
		summary: 'Manual Cloud Register',
		tags: ['Cloud'],
		description: `Manually register a workspace on <a href="https://docs.rocket.chat/docs/rocketchat-cloud" target="_blank">Rocket.Chat Cloud</a>.
Permission required: \`register-on-cloud\`.`,
		examples: {
			body: {
				Example: {
					value: {
						cloudBlob: 'jfiscsm38urc3ujd',
					},
				},
			},
			response: {
				400: {
					'Example': {
						value: {
							success: false,
							error: 'Workspace is already registered',
						},
					},
					'Example 2': {
						value: {
							success: false,
							error: "Match error: Missing key 'cloudBlob'",
						},
					},
				},
			},
		},
		authRequired: true,
		permissionsRequired: ['register-on-cloud'],
		body: isCloudManualRegisterProps,
		response: {
			200: manualRegisterResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const registrationInfo = await retrieveRegistrationStatus();

		if (registrationInfo.workspaceRegistered) {
			return API.v1.failure('Workspace is already registered');
		}

		const settingsData = JSON.parse(Buffer.from(this.bodyParams.cloudBlob, 'base64').toString());

		await saveRegistrationDataManual(settingsData);

		return API.v1.success();
	},
);

API.v1.post(
	'cloud.createRegistrationIntent',
	{
		summary: 'Create a Cloud Registration Intent',
		tags: ['Cloud'],
		authRequired: true,
		permissionsRequired: ['manage-cloud'],
		body: isCloudCreateRegistrationIntentProps,
		response: {
			200: createRegistrationIntentResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const intentData = await startRegisterWorkspaceSetupWizard(this.bodyParams.resend, this.bodyParams.email);

		if (intentData) {
			return API.v1.success({ intentData });
		}

		return API.v1.failure('Invalid query');
	},
);

API.v1.post(
	'cloud.registerPreIntent',
	{
		summary: 'Register a Cloud Pre-Intent',
		tags: ['Cloud'],
		authRequired: true,
		permissionsRequired: ['manage-cloud'],
		response: {
			200: registerPreIntentResponseSchema,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		return API.v1.success({ offline: !(await registerPreIntentWorkspaceWizard()) });
	},
);

API.v1.get(
	'cloud.confirmationPoll',
	{
		summary: 'Poll Cloud Registration Confirmation',
		tags: ['Cloud'],
		parameterDescriptions: {
			deviceCode: 'Device code returned when the workspace registration was started, used to poll its confirmation.',
		},
		authRequired: true,
		permissionsRequired: ['manage-cloud'],
		query: isCloudConfirmationPollProps,
		response: {
			200: confirmationPollResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { deviceCode } = this.queryParams;

		const pollData = await getConfirmationPoll(deviceCode);
		if (pollData) {
			if ('successful' in pollData && pollData.successful) {
				await saveRegistrationData(pollData.payload);
			}
			return API.v1.success({ pollData });
		}

		return API.v1.failure('Invalid query');
	},
);

API.v1.get(
	'cloud.registrationStatus',
	{
		summary: 'Get Workspace Registration Status',
		tags: ['Cloud'],
		description: `Returns the workspace's current Rocket.Chat Cloud registration status. 

Permission required: \`manage-cloud\`.`,
		examples: {
			response: {
				200: {
					Example: {
						value: {
							registrationStatus: {
								workspaceRegistered: true,
								workspaceId: 'abc123-workspace-id',
								uniqueId: 'xyz789-unique-id',
								token: '',
								email: 'admin@example.com',
							},
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		permissionsRequired: ['manage-cloud'],
		response: {
			200: registrationStatusResponseSchema,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const registrationStatus = await retrieveRegistrationStatus();

		return API.v1.success({ registrationStatus });
	},
);

API.v1.get(
	'cloud.workspaceRegisterData',
	{
		summary: 'Get Workspace Registration Data',
		tags: ['Cloud'],
		description: `Returns the workspace registration payload used to register the workspace with Rocket.Chat Cloud offline. The \`registerData\` value is a base64-encoded JSON string.

Permission required: \`manage-cloud\`.

This endpoint replaces the \`cloud:getWorkspaceRegisterData\` Realtime API method, which was removed in 9.0.0.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.9.0   | Added       |`,
		examples: {
			response: {
				200: {
					'Success Example': {
						value: {
							registerData:
								'eyJ1bmlxdWVJZCI6Ilp4N3FXbTNLcDlSdlQ0eUxiIiwid29ya3NwYWNlSWQiOiIiLCJhZGRyZXNzIjoiaHR0cHM6Ly9jaGF0LmV4YW1wbGUuY29tIn0=',
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		permissionsRequired: ['manage-cloud'],
		response: {
			200: workspaceRegisterDataResponseSchema,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const registrationData = await buildWorkspaceRegistrationData(undefined);

		return API.v1.success({ registerData: Buffer.from(JSON.stringify(registrationData)).toString('base64') });
	},
);

API.v1.post(
	'cloud.syncWorkspace',
	{
		summary: 'Sync Workspace with Cloud',
		tags: ['Cloud'],
		authRequired: true,
		permissionsRequired: ['manage-cloud'],
		rateLimiterOptions: { numRequestsAllowed: 2, intervalTimeInMS: 60000 },
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		try {
			await syncWorkspace({ ignoreOfflineLicense: true });

			return API.v1.success();
		} catch (error) {
			if (error instanceof CloudOfflineLicenseError) {
				return API.v1.failure('error-cloud-sync-airgapped');
			}

			if (AirGappedRestriction.isWarningPeriod(settings.get<number>('Cloud_Workspace_AirGapped_Restrictions_Remaining_Days'))) {
				return API.v1.failure('Cloud_Sync_Error_Air_Gapped');
			}

			return API.v1.failure('Error during workspace sync');
		}
	},
);

API.v1.post(
	'cloud.removeLicense',
	{
		summary: 'Remove Workspace License',
		tags: ['Cloud'],
		authRequired: true,
		permissionsRequired: ['manage-cloud'],
		rateLimiterOptions: { numRequestsAllowed: 2, intervalTimeInMS: 60000 },
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		try {
			await removeLicense();
			return API.v1.success();
		} catch (error) {
			switch (true) {
				case error instanceof CloudWorkspaceRegistrationError:
				case error instanceof CloudWorkspaceAccessTokenEmptyError:
				case error instanceof CloudWorkspaceAccessTokenError: {
					SystemLogger.info({
						msg: 'Manual license removal failed',
						endpoint: 'cloud.removeLicense',
						error,
					});
					break;
				}
				default: {
					SystemLogger.error({
						msg: 'Manual license removal failed',
						endpoint: 'cloud.removeLicense',
						error,
					});
					break;
				}
			}
			return API.v1.failure('License removal failed');
		}
	},
);

/**
 * Declaring endpoint here because we don't want this available to the sdk client
 */
declare module '@rocket.chat/rest-typings' {
	interface Endpoints {
		'/v1/cloud.checkoutUrl': {
			GET: () => { url: string };
		};
	}
}

API.v1.post(
	'cloud.connectWorkspace',
	{
		summary: 'Connect Workspace to Cloud',
		tags: ['Cloud'],
		description: `Connect the workspace to <a href="https://docs.rocket.chat/docs/rocketchat-cloud" target="_blank">Rocket.Chat Cloud</a> using a registration token. To get a registration token, refer to [Registration via Token](https://docs.rocket.chat/docs/register-your-workspace#how-to-get-a-token).

Permission required: \`manage-cloud\`.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|8.7.0            | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						token: '5f03461b-9073-41e5-986d-e70f4d6ecbd1',
					},
				},
			},
			response: {
				400: {
					'Invalid Parameter': {
						value: {
							success: false,
							error: "must have required property 'token' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
					'Failed to Connect': {
						value: {
							success: false,
							error: 'Failed to connect the workspace with Rocket.Chat Cloud',
						},
					},
				},
			},
		},
		authRequired: true,
		permissionsRequired: ['manage-cloud'],
		body: isCloudConnectWorkspaceProps,
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const connected = await connectWorkspace(this.bodyParams.token);
		if (!connected) {
			return API.v1.failure('Failed to connect the workspace with Rocket.Chat Cloud');
		}
		return API.v1.success();
	},
);

API.v1.get(
	'cloud.checkoutUrl',
	{
		summary: 'Get Cloud Checkout URL',
		tags: ['Cloud'],
		authRequired: true,
		permissionsRequired: ['manage-cloud'],
		response: {
			200: checkoutUrlResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const checkoutUrl = await getCheckoutUrl();

		if (!checkoutUrl.url) {
			return API.v1.failure();
		}

		return API.v1.success({ url: checkoutUrl.url });
	},
);
