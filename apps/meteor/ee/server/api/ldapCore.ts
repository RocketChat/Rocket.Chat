import { LDAP, isClientSafeError } from '@rocket.chat/core-services';
import {
	ajv,
	isLdapTestSearch,
	validateBadRequestErrorResponse,
	validateUnauthorizedErrorResponse,
	validateForbiddenErrorResponse,
} from '@rocket.chat/rest-typings';

import { API } from '../../../server/api/api';
import { SystemLogger } from '../../../server/lib/logger/system';
import { settings } from '../../../server/settings';
import { getLdapErrorReason } from '../lib/ldap/getLdapErrorReason';

const messageResponseSchema = {
	type: 'object' as const,
	properties: {
		message: { type: 'string' as const },
		success: {
			type: 'boolean' as const,
			enum: [true] as const,
		},
	},
	required: ['message', 'success'] as const,
	additionalProperties: false,
};

API.v1.post(
	'ldap.testConnection',
	{
		summary: 'Test LDAP Connection',
		tags: ['LDAP'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Test if Rocket.Chat can connect to the specified LDAP server using the port and host provided in the Rocket.Chat settings.
Make sure LDAP is enabled before using this endpoint.

Permission required: \`test-admin-options\`.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.0.0   | Moved to premium plans. |
| 9.0.0   | Added the \`LDAP_Bind_failed\` and \`LDAP_Connection_failed_reason\` errors. Removed the \`Connection_failed\` error. |`,
		examples: {
			response: {
				200: {
					'Success Example': {
						value: {
							message: 'LDAP_Connection_successful',
							success: true,
						},
					},
				},
				400: {
					'Bind Failed': {
						summary: 'LDAP bind failed',
						description:
							"Rocket.Chat reached the LDAP server, but the server rejected the bind with the configured `LDAP_Authentication_UserDN` and `LDAP_Authentication_Password`. `details.error` contains the LDAP server's error, for example `Invalid Credentials`.",
						value: {
							success: false,
							error: 'LDAP_Bind_failed',
							details: {
								error: 'Invalid Credentials',
							},
						},
					},
					'Connection Failed': {
						summary: "Can't connect to the LDAP server",
						description:
							"Rocket.Chat couldn't reach the LDAP server at the configured `LDAP_Host` and `LDAP_Port`. `details.reason` contains the connection error, for example `Timeout`, `connectRefused`, or `getaddrinfo ENOTFOUND`.",
						value: {
							success: false,
							error: 'LDAP_Connection_failed_reason',
							errorType: 'error-ldap-connection-failed',
							details: {
								reason: 'Timeout',
							},
						},
					},
					'License Required': {
						summary: 'Premium license required',
						description: "The workspace doesn't have a premium license with the `ldap-enterprise` module.",
						value: {
							success: false,
							error: 'This is an enterprise feature [error-action-not-allowed]',
							errorType: 'error-action-not-allowed',
						},
					},
					'LDAP Disabled': {
						summary: 'LDAP is disabled',
						description: 'LDAP is not enabled in the workspace (`LDAP_Enable` is off).',
						value: {
							success: false,
							error: 'LDAP_disabled',
						},
					},
				},
				403: {
					'Permission Error': {
						summary: 'Missing permission',
						description: "The user doesn't have the `test-admin-options` permission.",
						value: {
							success: false,
							error: 'User does not have the permissions required for this action [error-unauthorized]',
						},
					},
				},
			},
		},
		authRequired: true,
		permissionsRequired: ['test-admin-options'],
		license: ['ldap-enterprise'],
		response: {
			200: ajv.compile<{ message: string; success: true }>(messageResponseSchema),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		if (!this.userId) {
			throw new Error('error-unauthenticated');
		}

		if (settings.get<boolean>('LDAP_Enable') !== true) {
			throw new Error('LDAP_disabled');
		}

		try {
			await LDAP.testConnection();
		} catch (err) {
			SystemLogger.error({ err });
			if (isClientSafeError(err)) {
				return API.v1.failure({ error: String(err.error), details: err.details });
			}

			return API.v1.failure({
				error: 'LDAP_Connection_failed_reason',
				errorType: 'error-ldap-connection-failed',
				details: { reason: getLdapErrorReason(err) },
			});
		}

		return API.v1.success({
			message: 'LDAP_Connection_successful' as const,
		});
	},
);

API.v1.post(
	'ldap.testSearch',
	{
		summary: 'Test LDAP User Search',
		tags: ['LDAP'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Test if a given username can be found in the LDAP server using the authentication and filter <a href='https://docs.rocket.chat/docs/configure-ldap-connection' target='_blank'>settings</a> provided to Rocket.Chat.
Make sure LDAP is enabled in **Settings** > **LDAP** > **Enable** before using this endpoint.

Permission required: \`test-admin-options\`.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.0.0   | Moved to premium plans. Requires a license with the \`ldap-enterprise\` module. |
| 9.0.0   | Added the \`LDAP_Bind_failed\`, \`LDAP_User_not_found\`, and \`LDAP_Multiple_users_found\` errors. |`,
		examples: {
			body: {
				'Example 1': {
					value: {
						username: 'bob',
					},
				},
			},
			response: {
				200: {
					'Success Example': {
						value: {
							message: 'LDAP_User_Found',
							success: true,
						},
					},
				},
				400: {
					'Missing Username': {
						summary: 'Username missing',
						description: "The request body doesn't include `username`.",
						value: {
							success: false,
							error: "must have required property 'username'",
							errorType: 'error-invalid-params',
						},
					},
					'Bind Failed': {
						summary: 'LDAP bind failed',
						description:
							"Rocket.Chat couldn't bind to the LDAP server with the authentication user DN and password. `details.error` contains the LDAP server's error.",
						value: {
							success: false,
							error: 'LDAP_Bind_failed',
							details: {
								error: 'Invalid Credentials',
							},
						},
					},
					'User Not Found': {
						summary: 'User not found',
						description:
							'No LDAP user matches the username. Wildcard characters in `username` are not expanded, so a search for `*` also returns this error.',
						value: {
							success: false,
							error: 'LDAP_User_not_found',
						},
					},
					'Multiple Users Found': {
						summary: 'More than one user found',
						description: 'More than one LDAP user matches the username. `details.total` contains the number of matches.',
						value: {
							success: false,
							error: 'LDAP_Multiple_users_found',
							details: {
								total: '2',
							},
						},
					},
					'License Required': {
						summary: 'Premium license required',
						description: "The workspace doesn't have a premium license with the `ldap-enterprise` module.",
						value: {
							success: false,
							error: 'This is an enterprise feature [error-action-not-allowed]',
							errorType: 'error-action-not-allowed',
						},
					},
					'Search Failed': {
						summary: 'Search failed',
						description:
							"The search failed for another reason, for example the LDAP server is unreachable, the base DN doesn't exist, the search filter is invalid, or `username` is empty.",
						value: {
							success: false,
							error: 'LDAP_search_failed',
						},
					},
					'LDAP Disabled': {
						summary: 'LDAP is disabled',
						description: 'LDAP is not enabled in the workspace (`LDAP_Enable` is off).',
						value: {
							success: false,
							error: 'LDAP_disabled',
						},
					},
				},
				403: {
					'Permission Error': {
						summary: 'Missing permission',
						description: "The user doesn't have the `test-admin-options` permission.",
						value: {
							success: false,
							error: 'User does not have the permissions required for this action [error-unauthorized]',
						},
					},
				},
			},
		},
		authRequired: true,
		permissionsRequired: ['test-admin-options'],
		license: ['ldap-enterprise'],
		body: isLdapTestSearch,
		response: {
			200: ajv.compile<{ message: string; success: true }>(messageResponseSchema),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		if (!this.userId) {
			throw new Error('error-unauthenticated');
		}

		if (settings.get<boolean>('LDAP_Enable') !== true) {
			throw new Error('LDAP_disabled');
		}

		try {
			await LDAP.testSearch(this.bodyParams.username);
		} catch (err) {
			SystemLogger.error({ err });
			if (isClientSafeError(err)) {
				return API.v1.failure({ error: String(err.error), details: err.details });
			}

			return API.v1.failure('LDAP_search_failed');
		}

		return API.v1.success({
			message: 'LDAP_User_Found' as const,
		});
	},
);
