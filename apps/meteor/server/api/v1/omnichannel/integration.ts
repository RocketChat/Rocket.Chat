import { Settings } from '@rocket.chat/models';
import {
	isPOSTomnichannelIntegrations,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
	validateSuccessResponse,
} from '@rocket.chat/rest-typings';

import { API } from '../..';
import { trim } from '../../../../lib/utils/stringUtils';
import { notifyOnSettingChangedById } from '../../../lib/notifyListener';
import { updateAuditedByUser } from '../../../settings/lib/auditedSettingUpdates';
import type { ExtractRoutesFromAPI } from '../../ApiClass';

const omnichannelIntegrationsEndpoints = API.v1.post(
	'omnichannel/integrations',
	{
		summary: 'Set up Omnichannel webhook',
		tags: ['Omnichannel Webhooks'],
		description:
			'Set up a [webhook](https://docs.rocket.chat/docs/webhooks) to easily integrate Omnichannel with your CRM. Permission required: `view-livechat-manager`.',
		examples: {
			body: {
				WebhookData: {
					value: {
						LivechatWebhookUrl: 'https://webhook/d548683u3-7f38ow-48ba-ieooefa-oejiduiw',
						LivechatSecretToken: '',
						LivechatHttpTimeout: 5000,
						LivechatWebhookOnStart: true,
						LivechatWebhookOnClose: true,
						LivechatWebhookOnChatTaken: true,
						LivechatWebhookOnChatQueued: false,
						LivechatWebhookOnForward: false,
						LivechatWebhookOnOfflineMsg: true,
						LivechatWebhookOnVisitorMessage: true,
						LivechatWebhookOnAgentMessage: true,
					},
				},
			},
		},
		authRequired: true,
		permissionsRequired: ['view-livechat-manager'],
		body: isPOSTomnichannelIntegrations,
		response: {
			200: validateSuccessResponse,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const {
			LivechatWebhookUrl,
			LivechatSecretToken,
			LivechatHttpTimeout,
			LivechatWebhookOnStart,
			LivechatWebhookOnClose,
			LivechatWebhookOnChatTaken,
			LivechatWebhookOnChatQueued,
			LivechatWebhookOnForward,
			LivechatWebhookOnOfflineMsg,
			LivechatWebhookOnVisitorMessage,
			LivechatWebhookOnAgentMessage,
		} = this.bodyParams;

		const settingsIds = [
			typeof LivechatWebhookUrl !== 'undefined' && {
				_id: 'Livechat_webhookUrl',
				value: trim(String(LivechatWebhookUrl ?? '')),
			},
			typeof LivechatSecretToken !== 'undefined' && {
				_id: 'Livechat_secret_token',
				value: trim(String(LivechatSecretToken ?? '')),
			},
			typeof LivechatHttpTimeout !== 'undefined' && {
				_id: 'Livechat_http_timeout',
				value: Number(LivechatHttpTimeout ?? 0),
			},
			typeof LivechatWebhookOnStart !== 'undefined' && { _id: 'Livechat_webhook_on_start', value: !!LivechatWebhookOnStart },
			typeof LivechatWebhookOnClose !== 'undefined' && { _id: 'Livechat_webhook_on_close', value: !!LivechatWebhookOnClose },
			typeof LivechatWebhookOnChatTaken !== 'undefined' && { _id: 'Livechat_webhook_on_chat_taken', value: !!LivechatWebhookOnChatTaken },
			typeof LivechatWebhookOnChatQueued !== 'undefined' && {
				_id: 'Livechat_webhook_on_chat_queued',
				value: !!LivechatWebhookOnChatQueued,
			},
			typeof LivechatWebhookOnForward !== 'undefined' && { _id: 'Livechat_webhook_on_forward', value: !!LivechatWebhookOnForward },
			typeof LivechatWebhookOnOfflineMsg !== 'undefined' && {
				_id: 'Livechat_webhook_on_offline_msg',
				value: !!LivechatWebhookOnOfflineMsg,
			},
			typeof LivechatWebhookOnVisitorMessage !== 'undefined' && {
				_id: 'Livechat_webhook_on_visitor_message',
				value: !!LivechatWebhookOnVisitorMessage,
			},
			typeof LivechatWebhookOnAgentMessage !== 'undefined' && {
				_id: 'Livechat_webhook_on_agent_message',
				value: !!LivechatWebhookOnAgentMessage,
			},
		].filter(Boolean) as unknown as { _id: string; value: any }[];

		const auditSettingOperation = updateAuditedByUser({
			_id: this.userId,
			username: this.user.username,
			ip: this.requestIp as string,
			useragent: this.request.headers.get('user-agent') || '',
		});

		const promises = settingsIds.map((setting) => auditSettingOperation(Settings.updateValueNotBlockedById, setting._id, setting.value));

		(await Promise.all(promises)).forEach((value, index) => {
			if (value?.modifiedCount) {
				void notifyOnSettingChangedById(settingsIds[index]._id);
			}
		});

		return API.v1.success();
	},
);

type OmnichannelIntegrationsEndpoints = ExtractRoutesFromAPI<typeof omnichannelIntegrationsEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends OmnichannelIntegrationsEndpoints {}
}
