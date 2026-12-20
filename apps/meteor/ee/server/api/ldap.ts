import { LDAPEnterprise } from '@rocket.chat/core-services';
import { License } from '@rocket.chat/license';
import { ajv, validateBadRequestErrorResponse, validateUnauthorizedErrorResponse } from '@rocket.chat/rest-typings';

import { API } from '../../../server/api/api';
import { hasPermissionAsync } from '../../../server/lib/authorization/hasPermission';
import { settings } from '../../../server/settings';

const ldapSyncNowResponseSchema = ajv.compile<{ message: string }>({
	type: 'object',
	properties: {
		message: { type: 'string' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['message', 'success'],
	additionalProperties: false,
});

API.v1.post(
	'ldap.syncNow',
	{
		summary: 'LDAP Sync',
		tags: ['LDAP'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Syncs your <a href="https://docs.rocket.chat/use-rocket.chat/authentication/ldap" target="_blank">LDAP data</a> based on the <a href="https://docs.rocket.chat/use-rocket.chat/authentication/ldap/ldap-data-sync-settings" target="_blank">data sync configurations</a>. This endpoint requires 2FA.

Make sure LDAP is enabled before using this endpoint.

Permission required: \`sync-auth-services-users\`.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|9.0.0            | Moved to premium plans. Added the \`LDAP_Background_Sync_disabled\` and \`LDAP_Sync_failed\` errors. |
|5.2.0            | Include \`syncAvatars\`       |
|4.0.0            | Added       |`,
		examples: {
			response: {
				200: {
					'Success Example': {
						value: {
							message: 'Sync_in_progress',
							success: true,
						},
					},
				},
				400: {
					'2FA Required': {
						summary: '2FA code missing',
						description: 'The request has no valid `x-2fa-code` and `x-2fa-method` headers. `details.method` shows the 2FA method to use.',
						value: {
							success: false,
							error: 'TOTP Required [totp-required]',
							errorType: 'totp-required',
							details: {
								method: 'totp',
								codeGenerated: false,
								availableMethods: ['totp'],
							},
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
					'Not Authorized': {
						summary: 'Missing permission',
						description: "The user doesn't have the `sync-auth-services-users` permission.",
						value: {
							success: false,
							error: 'error-not-authorized',
						},
					},
					'Background Sync Disabled': {
						summary: 'Background sync is disabled',
						description:
							'None of the background sync settings is enabled (`LDAP_Background_Sync`, `LDAP_Background_Sync_Avatars`, or `LDAP_Background_Sync_ABAC_Attributes` with ABAC enabled).',
						value: {
							success: false,
							error: 'LDAP_Background_Sync_disabled',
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
					'Sync Failed': {
						summary: 'Sync could not run',
						description:
							'The sync could not run, for example because the LDAP server is unreachable. `details.error` contains the cause, for example `Timeout`.',
						value: {
							success: false,
							error: 'LDAP_Sync_failed',
							details: {
								error: 'Timeout',
							},
						},
					},
				},
			},
		},
		authRequired: true,
		forceTwoFactorAuthenticationForNonEnterprise: true,
		twoFactorRequired: true,
		license: ['ldap-enterprise'],
		response: {
			200: ldapSyncNowResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		if (!this.userId) {
			throw new Error('error-unauthenticated');
		}

		if (!(await hasPermissionAsync(this.user, 'sync-auth-services-users'))) {
			throw new Error('error-not-authorized');
		}

		if (settings.get('LDAP_Enable') !== true) {
			throw new Error('LDAP_disabled');
		}

		if (
			settings.get('LDAP_Background_Sync') !== true &&
			settings.get('LDAP_Background_Sync_Avatars') !== true &&
			!(settings.get('LDAP_Background_Sync_ABAC_Attributes') === true && License.hasModule('abac') && settings.get('ABAC_Enabled') === true)
		) {
			throw new Error('LDAP_Background_Sync_disabled');
		}

		try {
			await LDAPEnterprise.sync();
			await LDAPEnterprise.syncAvatarAndAbacAttributes();
		} catch (err) {
			return API.v1.failure({ error: 'LDAP_Sync_failed', details: { error: err instanceof Error ? err.message : String(err) } });
		}

		return API.v1.success({
			message: 'Sync_in_progress' as const,
		});
	},
);
