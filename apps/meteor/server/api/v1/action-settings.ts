import { ClientSafeError } from '@rocket.chat/core-services';
import { Rooms, Settings } from '@rocket.chat/models';
import {
	ajv,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';

import { startIrcBridge } from '../../bridges/irc/startIrcBridge';
import { executeClearOEmbedCache } from '../../cron/oembed';
import * as Mailer from '../../lib/notifications/email/api';
import { notifyOnSettingChangedById } from '../../lib/notifyListener';
import { settings } from '../../settings';
import { updateAuditedByUser } from '../../settings/lib/auditedSettingUpdates';
import { API } from '../api';
import type { ExtractRoutesFromAPI } from '../ApiClass';

const emptyBodySchema = ajv.compile<undefined>({ type: 'object', additionalProperties: false });

const actionResultSchema = ajv.compile<{ message: string; params: unknown[] }>({
	type: 'object',
	properties: {
		message: { type: 'string' },
		params: { type: 'array' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['message', 'params', 'success'],
	additionalProperties: false,
});

const smtpTestEndpoints = API.v1.post(
	'smtp.test',
	{
		summary: 'Send a test email',
		tags: ['Mailer'],
		description: `Sends a test email to the email address of the caller, through the SMTP server configured in the workspace. One request is allowed every 1000 milliseconds.

**Permission required**:
- \`test-admin-options\`

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.2.0   | Added. Replaces the \`sendSMTPTestEmail\` method. |`,
		authRequired: true,
		permissionsRequired: ['test-admin-options'],
		rateLimiterOptions: {
			numRequestsAllowed: 1,
			intervalTimeInMS: 1000,
		},
		body: emptyBodySchema,
		response: {
			200: actionResultSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const address = this.user.emails?.[0]?.address;
		if (!address) {
			throw new ClientSafeError('error-invalid-email', 'Invalid email');
		}

		try {
			await Mailer.send({
				to: address,
				from: settings.get('From_Email'),
				subject: 'SMTP Test Email',
				html: '<p>You have successfully sent an email</p>',
			});
		} catch ({ message }: any) {
			throw new ClientSafeError('error-email-send-failed', `Error trying to send email: ${message}`);
		}

		return API.v1.success({ message: 'Sending_your_mail_to_s', params: [address] });
	},
);

const serverRestartEndpoints = API.v1.post(
	'server.restart',
	{
		summary: 'Restart the server',
		tags: ['Instances'],
		description: `Stops the server process two seconds after responding, so the process manager running it starts it again.

**Permission required**:
- \`restart-server\`

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.2.0   | Added. Replaces the \`restart_server\` method. |`,
		authRequired: true,
		permissionsRequired: ['restart-server'],
		body: emptyBodySchema,
		response: {
			200: actionResultSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		setTimeout(() => {
			setTimeout(() => {
				console.warn('Call to process.exit() timed out, aborting.');
				process.abort();
			}, 1000);
			process.exit(1);
		}, 1000);

		return API.v1.success({ message: 'The_server_will_restart_in_s_seconds', params: [2] });
	},
);

const oembedCacheClearEndpoints = API.v1.post(
	'oembedCache.clear',
	{
		summary: 'Clear the OEmbed cache',
		tags: ['Miscellaneous'],
		description: `Removes the cached link previews older than the number of days set in **Embed Cache Expiration Days**.

**Permission required**:
- \`clear-oembed-cache\`

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.2.0   | Added. Replaces the \`OEmbedCacheCleanup\` method. |`,
		authRequired: true,
		permissionsRequired: ['clear-oembed-cache'],
		body: emptyBodySchema,
		response: {
			200: actionResultSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		await executeClearOEmbedCache();
		return API.v1.success({ message: 'cache_cleared', params: [] });
	},
);

const ircConnectionResetEndpoints = API.v1.post(
	'ircConnection.reset',
	{
		summary: 'Reset the IRC connection',
		tags: ['Integration'],
		description: `Resets the connection of the IRC bridge. While the IRC bridge is disabled, it only resets the stored connection state.

**Permission required**:
- \`edit-privileged-setting\`

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.2.0   | Added. Replaces the \`resetIrcConnection\` method. |`,
		authRequired: true,
		permissionsRequired: ['edit-privileged-setting'],
		body: emptyBodySchema,
		response: {
			200: actionResultSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const auditSettingOperation = updateAuditedByUser({
			_id: this.userId,
			username: this.user.username ?? '',
			ip: this.requestIp ?? '',
			useragent: this.request.headers.get('user-agent') ?? '',
		});

		const updatedLastPingValue = await auditSettingOperation(Settings.updateValueById, 'IRC_Bridge_Last_Ping', new Date(0), {
			upsert: true,
		});
		if (updatedLastPingValue.modifiedCount || updatedLastPingValue.upsertedCount) {
			void notifyOnSettingChangedById('IRC_Bridge_Last_Ping');
		}

		const updatedResetTimeValue = await auditSettingOperation(Settings.updateValueById, 'IRC_Bridge_Reset_Time', new Date(), {
			upsert: true,
		});
		if (updatedResetTimeValue.modifiedCount || updatedResetTimeValue.upsertedCount) {
			void notifyOnSettingChangedById('IRC_Bridge_Reset_Time');
		}

		if (settings.get('IRC_Enabled') !== true) {
			return API.v1.success({ message: 'Connection_Closed', params: [] });
		}

		setTimeout(() => void startIrcBridge(), 300);

		return API.v1.success({ message: 'Connection_Reset', params: [] });
	},
);

const slackbridgeChannelLinksRemoveEndpoints = API.v1.post(
	'slackbridgeChannelLinks.remove',
	{
		summary: 'Remove the SlackBridge channel links',
		tags: ['Integration'],
		description: `Removes the links between Rocket.Chat rooms and the Slack channels they were imported from. Fails while SlackBridge is disabled.

**Permission required**:
- \`remove-slackbridge-links\`

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.2.0   | Added. Replaces the \`removeSlackBridgeChannelLinks\` method. |`,
		authRequired: true,
		permissionsRequired: ['remove-slackbridge-links'],
		body: emptyBodySchema,
		response: {
			200: actionResultSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		if (settings.get('SlackBridge_Enabled') !== true) {
			throw new ClientSafeError('SlackBridge_disabled');
		}

		await Rooms.unsetAllImportIds();

		return API.v1.success({ message: 'Slackbridge_channel_links_removed_successfully', params: [] });
	},
);

type ActionSettingsEndpoints = ExtractRoutesFromAPI<typeof smtpTestEndpoints> &
	ExtractRoutesFromAPI<typeof serverRestartEndpoints> &
	ExtractRoutesFromAPI<typeof oembedCacheClearEndpoints> &
	ExtractRoutesFromAPI<typeof ircConnectionResetEndpoints> &
	ExtractRoutesFromAPI<typeof slackbridgeChannelLinksRemoveEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends ActionSettingsEndpoints {}
}
