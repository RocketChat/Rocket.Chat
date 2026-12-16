import { getExchangeProvider, isExchangeError, isServerSyncEnabled, logger, syncCalendarForUser } from '@rocket.chat/exchange';
import type { ExchangeErrorCode } from '@rocket.chat/exchange';
import {
	validateBadRequestErrorResponse,
	ajv,
	validateForbiddenErrorResponse,
	validateInternalErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';

import { API } from '../../../server/api/api';
import { settings } from '../../../server/settings';
import { syncContactsForUser } from '../lib/exchange/sync/contacts/syncContactsForUser';

const ERROR_MESSAGES: Record<ExchangeErrorCode, string> = {
	'not-configured': 'Exchange_Test_Connection_not_configured',
	'authentication-failed': 'Exchange_Test_Connection_authentication_failed',
	'authorization-failed': 'Exchange_Test_Connection_authorization_failed',
	'mailbox-not-found': 'Exchange_Test_Connection_mailbox_not_found',
	'email-not-verified': 'Exchange_Sync_email_not_verified',
	'connection-failed': 'Exchange_Test_Connection_connection_failed',
	'host-not-allowed': 'Exchange_Test_Connection_host_not_allowed',
	'ntlm-unavailable': 'Exchange_Test_Connection_ntlm_unavailable',
	'endpoint-not-recognized': 'Exchange_Test_Connection_endpoint_not_recognized',
	'rate-limited': 'Exchange_Test_Connection_rate_limited',
	'mailbox-rate-limited': 'Exchange_Test_Connection_rate_limited',
	'sync-in-progress': 'Exchange_Sync_in_progress',
	'unexpected-response': 'Exchange_Test_Connection_unexpected_response',
	'sync-state-invalid': 'Exchange_Test_Connection_sync_state_invalid',
};

const TEST_CONNECTION_SERVER_FAULTS: ReadonlySet<ExchangeErrorCode> = new Set(['unexpected-response', 'sync-state-invalid']);

API.v1.post(
	'exchange.testConnection',
	{
		summary: 'Test Exchange Connection',
		tags: ['Exchange'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Test whether Rocket.Chat can connect to Microsoft Exchange with the workspace <a href='https://docs.rocket.chat/docs/microsoft-exchange-integration' target='_blank'>Microsoft Exchange</a> server-to-server settings.

Requires the \`outlook-calendar\` license module and the \`test-admin-options\` permission. Server-to-server sync must be enabled (\`Outlook_Calendar_Enabled\` on and Integration mode set to server-to-server).

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.1.0   | Added |`,
		examples: {
			response: {
				200: {
					'Example 1': {
						value: {
							provider: 'ews',
							message: 'Exchange_Test_Connection_successful',
							success: true,
						},
					},
				},
				400: {
					'Server Sync Disabled': {
						value: {
							success: false,
							error: 'Exchange_Server_Sync_Disabled',
						},
					},
					'Not Configured': {
						value: {
							success: false,
							error: 'Exchange_Test_Connection_not_configured',
						},
					},
					'Authentication Failed': {
						value: {
							success: false,
							error: 'Exchange_Test_Connection_authentication_failed',
						},
					},
					'Authorization Failed': {
						value: {
							success: false,
							error: 'Exchange_Test_Connection_authorization_failed',
						},
					},
					'Mailbox Not Found': {
						value: {
							success: false,
							error: 'Exchange_Test_Connection_mailbox_not_found',
						},
					},
					'Connection Failed': {
						value: {
							success: false,
							error: 'Exchange_Test_Connection_connection_failed',
						},
					},
					'Host Not Allowed': {
						value: {
							success: false,
							error: 'Exchange_Test_Connection_host_not_allowed',
						},
					},
					'NTLM Unavailable': {
						value: {
							success: false,
							error: 'Exchange_Test_Connection_ntlm_unavailable',
						},
					},
					'Endpoint Not Recognized': {
						value: {
							success: false,
							error: 'Exchange_Test_Connection_endpoint_not_recognized',
						},
					},
					'Rate Limited': {
						value: {
							success: false,
							error: 'Exchange_Test_Connection_rate_limited',
						},
					},
					'License Required': {
						value: {
							success: false,
							error: 'This is an enterprise feature [error-action-not-allowed]',
							errorType: 'error-action-not-allowed',
						},
					},
				},
				403: {
					'Permission Error': {
						value: {
							success: false,
							error: 'User does not have the permissions required for this action [error-unauthorized]',
						},
					},
				},
				500: {
					'Unexpected Response': {
						value: {
							success: false,
							error: 'Exchange_Test_Connection_unexpected_response',
						},
					},
					'Sync State Invalid': {
						value: {
							success: false,
							error: 'Exchange_Test_Connection_sync_state_invalid',
						},
					},
				},
			},
		},
		authRequired: true,
		permissionsRequired: ['test-admin-options'],
		license: ['outlook-calendar'],
		response: {
			200: ajv.compile<{ provider: string; message: string; success: true }>({
				type: 'object',
				properties: {
					provider: { type: 'string' },
					message: { type: 'string' },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['provider', 'message', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
			500: validateInternalErrorResponse,
		},
	},
	async function action() {
		if (!isServerSyncEnabled()) {
			return API.v1.failure('Exchange_Server_Sync_Disabled');
		}

		const provider = getExchangeProvider();

		try {
			await provider.testConnection();
		} catch (err) {
			logger.error({ msg: 'Exchange test connection failed', provider: provider.id, err });

			if (!isExchangeError(err)) {
				return API.v1.internalError('Exchange_Test_Connection_failed');
			}

			return TEST_CONNECTION_SERVER_FAULTS.has(err.code)
				? API.v1.internalError(ERROR_MESSAGES[err.code])
				: API.v1.failure(ERROR_MESSAGES[err.code]);
		}

		return API.v1.success({
			provider: provider.id,
			message: 'Exchange_Test_Connection_successful',
		});
	},
);

const USER_FIXABLE_SYNC_ERRORS: ReadonlySet<ExchangeErrorCode> = new Set([
	'email-not-verified',
	'mailbox-not-found',
	'rate-limited',
	'mailbox-rate-limited',
	'sync-in-progress',
]);

API.v1.post(
	'exchange.syncMyCalendar',
	{
		summary: 'Sync My Exchange Calendar',
		tags: ['Exchange'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Sync the authenticated user's Outlook calendar into Rocket.Chat through the <a href='https://docs.rocket.chat/docs/microsoft-exchange-integration' target='_blank'>Microsoft Exchange</a> server-to-server integration.

Requires the \`outlook-calendar\` license module. Server-to-server sync must be enabled. Rate limited to 5 requests per minute per user.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.1.0   | Added |`,
		examples: {
			response: {
				200: {
					'Example 1': {
						value: {
							upserted: 2,
							modified: 1,
							deleted: 0,
							success: true,
						},
					},
				},
				400: {
					'Server Sync Disabled': {
						value: {
							success: false,
							error: 'Exchange_Server_Sync_Disabled',
						},
					},
					'Email Not Verified': {
						value: {
							success: false,
							error: 'Exchange_Sync_email_not_verified',
						},
					},
					'Mailbox Not Found': {
						value: {
							success: false,
							error: 'Exchange_Test_Connection_mailbox_not_found',
						},
					},
					'Rate Limited': {
						value: {
							success: false,
							error: 'Exchange_Test_Connection_rate_limited',
						},
					},
					'Sync In Progress': {
						value: {
							success: false,
							error: 'Exchange_Sync_in_progress',
						},
					},
					'License Required': {
						value: {
							success: false,
							error: 'This is an enterprise feature [error-action-not-allowed]',
							errorType: 'error-action-not-allowed',
						},
					},
				},
				500: {
					'Sync Failed': {
						value: {
							success: false,
							error: 'Outlook_Sync_Failed',
						},
					},
				},
			},
		},
		authRequired: true,
		license: ['outlook-calendar'],
		// Every call is a full window fetch against the tenant, so this is deliberately tighter than a read
		rateLimiterOptions: { numRequestsAllowed: 5, intervalTimeInMS: 60000 },
		response: {
			200: ajv.compile<{
				upserted: number;
				modified: number;
				deleted: number;
				success: true;
			}>({
				type: 'object',
				properties: {
					upserted: { type: 'integer' },
					modified: { type: 'integer' },
					deleted: { type: 'integer' },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['upserted', 'modified', 'deleted', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
			500: validateInternalErrorResponse,
		},
	},
	async function action() {
		if (!isServerSyncEnabled()) {
			return API.v1.failure('Exchange_Server_Sync_Disabled');
		}

		try {
			const { upserted, modified, deleted } = await syncCalendarForUser(this.userId);

			return API.v1.success({ upserted, modified, deleted });
		} catch (err) {
			logger.error({ msg: 'On-demand Exchange calendar sync failed', uid: this.userId, err });

			if (!isExchangeError(err)) {
				return API.v1.internalError('Outlook_Sync_Failed');
			}

			return USER_FIXABLE_SYNC_ERRORS.has(err.code)
				? API.v1.failure(ERROR_MESSAGES[err.code])
				: API.v1.internalError(ERROR_MESSAGES[err.code]);
		}
	},
);

API.v1.post(
	'exchange.syncMyContacts',
	{
		summary: 'Sync My Exchange Contacts',
		tags: ['Exchange'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Sync the authenticated user's Outlook contacts into Rocket.Chat through the <a href='https://docs.rocket.chat/docs/microsoft-exchange-integration' target='_blank'>Microsoft Exchange</a> server-to-server integration.

Requires the \`outlook-calendar\` license module. Server-to-server sync and contact sync must both be enabled (\`Exchange_Contacts_Sync_Enabled\`). Rate limited to 3 requests per minute per user.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.1.0   | Added |`,
		examples: {
			response: {
				200: {
					'Example 1': {
						value: {
							folders: 1,
							upserted: 12,
							modified: 3,
							deleted: 1,
							pruned: 0,
							success: true,
						},
					},
				},
				400: {
					'Server Sync Disabled': {
						value: {
							success: false,
							error: 'Exchange_Server_Sync_Disabled',
						},
					},
					'Contacts Sync Disabled': {
						value: {
							success: false,
							error: 'Exchange_Contacts_Sync_Disabled',
						},
					},
					'Email Not Verified': {
						value: {
							success: false,
							error: 'Exchange_Sync_email_not_verified',
						},
					},
					'Sync In Progress': {
						value: {
							success: false,
							error: 'Exchange_Sync_in_progress',
						},
					},
					'License Required': {
						value: {
							success: false,
							error: 'This is an enterprise feature [error-action-not-allowed]',
							errorType: 'error-action-not-allowed',
						},
					},
				},
				500: {
					'Sync Failed': {
						value: {
							success: false,
							error: 'Outlook_contact_sync_failed',
						},
					},
				},
			},
		},
		authRequired: true,
		license: ['outlook-calendar'],
		rateLimiterOptions: { numRequestsAllowed: 3, intervalTimeInMS: 60000 },
		response: {
			200: ajv.compile<{
				folders: number;
				upserted: number;
				modified: number;
				deleted: number;
				pruned: number;
				success: true;
			}>({
				type: 'object',
				properties: {
					folders: { type: 'integer' },
					upserted: { type: 'integer' },
					modified: { type: 'integer' },
					deleted: { type: 'integer' },
					pruned: { type: 'integer' },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['folders', 'upserted', 'modified', 'deleted', 'pruned', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
			500: validateInternalErrorResponse,
		},
	},
	async function action() {
		if (!isServerSyncEnabled()) {
			return API.v1.failure('Exchange_Server_Sync_Disabled');
		}

		if (!settings.get<boolean>('Exchange_Contacts_Sync_Enabled')) {
			return API.v1.failure('Exchange_Contacts_Sync_Disabled');
		}

		try {
			const { folders, upserted, modified, deleted, pruned } = await syncContactsForUser(this.userId);

			return API.v1.success({ folders, upserted, modified, deleted, pruned });
		} catch (err) {
			logger.error({ msg: 'On-demand Exchange contact sync failed', uid: this.userId, err });

			if (!isExchangeError(err)) {
				return API.v1.internalError('Outlook_contact_sync_failed');
			}

			return USER_FIXABLE_SYNC_ERRORS.has(err.code)
				? API.v1.failure(ERROR_MESSAGES[err.code])
				: API.v1.internalError(ERROR_MESSAGES[err.code]);
		}
	},
);
