import { Settings } from '@rocket.chat/models';
import {
	ajv,
	isPOSTomnichannelIntegrations,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';

import { API } from '../..';
import { trim } from '../../../../lib/utils/stringUtils';
import { notifyOnSettingChangedById } from '../../../lib/notifyListener';
import { updateAuditedByUser } from '../../../settings/lib/auditedSettingUpdates';
import type { ExtractRoutesFromAPI } from '../../ApiClass';

const successResponseSchema = ajv.compile<void>({
	type: 'object',
	properties: { success: { type: 'boolean', enum: [true] } },
	required: ['success'],
	additionalProperties: false,
});

const omnichannelIntegrationsEndpoints = API.v1.post(
	'omnichannel/integrations',
	{
		authRequired: true,
		permissionsRequired: ['view-livechat-manager'],
		body: isPOSTomnichannelIntegrations,
		response: {
			200: successResponseSchema,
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

		const promises = settingsIds.map((setting) => auditSettingOperation(Settings.updateValueById, setting._id, setting.value));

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
