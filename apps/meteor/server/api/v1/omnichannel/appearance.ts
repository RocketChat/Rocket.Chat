import type { ISetting, ISettingSelectOption } from '@rocket.chat/core-typings';
import { Settings } from '@rocket.chat/models';
import {
	ajv,
	isPOSTLivechatAppearanceParams,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
	validateSuccessResponse,
} from '@rocket.chat/rest-typings';
import { isTruthy } from '@rocket.chat/tools';

import { API } from '../..';
import { notifyOnSettingChangedById } from '../../../lib/notifyListener';
import { updateAuditedByUser } from '../../../settings/lib/auditedSettingUpdates';
import type { ExtractRoutesFromAPI } from '../../ApiClass';
import { findAppearance } from './lib/appearance';

const livechatAppearanceEndpoints = API.v1
	.get(
		'livechat/appearance',
		{
			summary: 'Get Livechat Appearance',
			tags: ['Livechat Appearance'],
			description: `Get the settings about the widget appearance.
Permission required: \`view-livechat-manager\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|6.4.0             | Added       |`,
			examples: {
				response: {
					200: {
						'Example 1': {
							value: {
								appearance: [
									{
										_id: 'Livechat_conversation_finished_message',
										type: 'string',
										group: 'Omnichannel',
										public: true,
										i18nLabel: 'Conversation_finished_message',
										packageValue: '',
										valueSource: 'packageValue',
										hidden: false,
										blocked: false,
										sorter: 16,
										i18nDescription: 'Livechat_conversation_finished_message_Description',
										autocomplete: true,
										ts: '2021-12-03T16:21:59.851Z',
										_updatedAt: '2021-12-03T16:21:59.851Z',
										createdAt: '2021-12-03T16:21:59.851Z',
										value: 'CLOSE!!!',
										secret: false,
										section: 'Livechat',
										enterprise: false,
										requiredOnWizard: false,
										env: false,
										enableQuery: '{"_id":"Livechat_enabled","value":true}',
									},
									{
										_id: 'Livechat_conversation_finished_text',
										_updatedAt: '2023-02-06T17:25:35.940Z',
										autocomplete: true,
										blocked: false,
										createdAt: '2021-12-03T16:21:59.861Z',
										group: 'Omnichannel',
										hidden: false,
										i18nDescription: 'Livechat_conversation_finished_text_Description',
										i18nLabel: 'Conversation_finished_text',
										multiline: true,
										packageValue: '',
										public: true,
										secret: false,
										sorter: 17,
										ts: '2021-12-03T16:21:59.861Z',
										type: 'string',
										value: 'BYE!!!',
										valueSource: 'packageValue',
										section: 'Livechat',
										enterprise: false,
										requiredOnWizard: false,
										env: false,
										enableQuery: '{"_id":"Livechat_enabled","value":true}',
									},
									{
										_id: 'Livechat_display_offline_form',
										type: 'boolean',
										group: 'Omnichannel',
										public: true,
										section: 'Livechat',
										i18nLabel: 'Display_offline_form',
										packageValue: true,
										valueSource: 'packageValue',
										hidden: false,
										blocked: false,
										sorter: 4,
										i18nDescription: 'Livechat_display_offline_form_Description',
										ts: '2021-10-27T22:25:42.892Z',
										_updatedAt: '2021-10-27T22:25:42.892Z',
										createdAt: '2021-10-27T22:25:42.892Z',
										value: true,
										autocomplete: true,
										secret: false,
										enterprise: false,
										requiredOnWizard: false,
										env: false,
										enableQuery: '{"_id":"Livechat_enabled","value":true}',
									},
									{
										_id: 'Livechat_email_field_registration_form',
										type: 'boolean',
										group: 'Omnichannel',
										public: true,
										i18nLabel: 'Show_email_field',
										packageValue: true,
										valueSource: 'packageValue',
										hidden: false,
										blocked: false,
										sorter: 20,
										i18nDescription: 'Livechat_email_field_registration_form_Description',
										autocomplete: true,
										ts: '2021-12-03T16:21:59.926Z',
										_updatedAt: '2021-12-03T16:21:59.926Z',
										createdAt: '2021-12-03T16:21:59.926Z',
										value: true,
										secret: false,
										section: 'Livechat',
										enterprise: false,
										requiredOnWizard: false,
										env: false,
										enableQuery: '{"_id":"Livechat_enabled","value":true}',
									},
									{
										_id: 'Livechat_show_agent_info',
										_updatedAt: '2023-08-10T13:27:26.422Z',
										autocomplete: true,
										blocked: false,
										createdAt: '2021-12-03T16:21:59.833Z',
										group: 'Omnichannel',
										hidden: false,
										i18nDescription: 'Livechat_show_agent_info_Description',
										i18nLabel: 'Show_agent_info',
										packageValue: true,
										public: true,
										secret: false,
										sorter: 14,
										ts: '2021-12-03T16:21:59.833Z',
										type: 'boolean',
										value: false,
										valueSource: 'packageValue',
										section: 'Livechat',
										enterprise: false,
										requiredOnWizard: false,
										env: false,
										enableQuery: '{"_id":"Livechat_enabled","value":true}',
									},
									{
										_id: 'Livechat_title',
										type: 'string',
										group: 'Omnichannel',
										public: true,
										packageValue: 'Rocket.Chat',
										valueSource: 'packageValue',
										hidden: false,
										blocked: false,
										sorter: 0,
										i18nLabel: 'Livechat_title',
										i18nDescription: 'Livechat_title_Description',
										ts: '2021-10-27T22:25:42.874Z',
										_updatedAt: '2023-09-01T17:17:39.628Z',
										createdAt: '2021-10-27T22:25:42.874Z',
										value: 'Hello',
										autocomplete: true,
										secret: false,
										section: 'Livechat',
										enterprise: false,
										requiredOnWizard: false,
										env: false,
										enableQuery: '{"_id":"Livechat_enabled","value":true}',
									},
									{
										_id: 'Livechat_title_color',
										type: 'color',
										group: 'Omnichannel',
										public: true,
										packageValue: '#C1272D',
										valueSource: 'packageValue',
										hidden: false,
										blocked: false,
										sorter: 1,
										i18nLabel: 'Livechat_title_color',
										i18nDescription: 'Livechat_title_color_Description',
										ts: '2021-10-27T22:25:42.882Z',
										_updatedAt: '2023-03-30T12:19:01.124Z',
										createdAt: '2021-10-27T22:25:42.882Z',
										value: '#b427be',
										autocomplete: true,
										editor: 'color',
										secret: false,
										section: 'Livechat',
										enterprise: false,
										requiredOnWizard: false,
										env: false,
										packageEditor: 'color',
										enableQuery: '{"_id":"Livechat_enabled","value":true}',
									},
								],
								success: true,
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			response: {
				200: ajv.compile<{ appearance: ISetting[] }>({
					type: 'object',
					properties: {
						appearance: { type: 'array', items: { type: 'object' } },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['appearance', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { appearance } = await findAppearance();

			return API.v1.success({
				appearance,
			});
		},
	)
	.post(
		'livechat/appearance',
		{
			summary: 'Set Livechat Appearance',
			tags: ['Livechat Appearance'],
			description: `Update the <a href="https://docs.rocket.chat/docs/livechat-widget-appearance" target="_blank">livechat widget appearance</a> settings.
Permission required: \`view-livechat-manager\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|6.4.0           | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: [
							{
								_id: 'Livechat_title',
								value: 'Hello',
							},
							{
								_id: 'Livechat_show_agent_email',
								value: 'false',
							},
							{
								_id: 'Livechat_show_agent_info',
								value: true,
							},
							{
								_id: 'Livechat_title_color',
								value: '#b427bed',
							},
						],
					},
				},
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'must be array [error-invalid-params]',
								errorType: 'error-invalid-params',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: 'invalid-setting',
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['view-livechat-manager'],
			body: isPOSTLivechatAppearanceParams,
			response: {
				200: validateSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const settings = this.bodyParams;

			const validSettingList = [
				'Livechat_title',
				'Livechat_title_color',
				'Livechat_enable_message_character_limit',
				'Livechat_message_character_limit',
				'Livechat_show_agent_info',
				'Livechat_show_agent_email',
				'Livechat_display_offline_form',
				'Livechat_offline_form_unavailable',
				'Livechat_offline_message',
				'Livechat_offline_success_message',
				'Livechat_offline_title',
				'Livechat_offline_title_color',
				'Livechat_offline_email',
				'Livechat_conversation_finished_message',
				'Livechat_conversation_finished_text',
				'Livechat_registration_form',
				'Livechat_name_field_registration_form',
				'Livechat_email_field_registration_form',
				'Livechat_registration_form_message',
				'Livechat_hide_watermark',
				'Livechat_background',
				'Livechat_widget_position',
				'Livechat_hide_system_messages',
				'Omnichannel_allow_visitors_to_close_conversation',
				'Livechat_hide_expand_chat',
			];

			const valid = settings.every((setting) => validSettingList.includes(setting._id));

			if (!valid) {
				throw new Error('invalid-setting');
			}

			const dbSettings = await Settings.findByIds(validSettingList, { projection: { _id: 1, value: 1, type: 1, values: 1 } })
				.map((dbSetting) => {
					const setting = settings.find(({ _id }) => _id === dbSetting._id);
					if (!setting || dbSetting.value === setting.value) {
						return;
					}

					if (dbSetting.type === 'multiSelect' && (!Array.isArray(setting.value) || !validateValues(setting.value, dbSetting.values))) {
						return;
					}

					switch (dbSetting?.type) {
						case 'boolean':
							return {
								_id: dbSetting._id,
								value: setting.value === 'true' || setting.value === true,
							};
						case 'int':
							return {
								_id: dbSetting._id,
								value: coerceInt(setting.value),
							};
						default:
							return {
								_id: dbSetting._id,
								value: setting?.value,
							};
					}
				})
				.toArray();

			const eligibleSettings = dbSettings.filter(isTruthy);

			const auditSettingOperation = updateAuditedByUser({
				_id: this.userId,
				username: this.user.username,
				ip: this.requestIp as string,
				useragent: this.request.headers.get('user-agent') || '',
			});

			const promises = eligibleSettings.map(({ _id, value }) => auditSettingOperation(Settings.updateValueNotBlockedById, _id, value));
			(await Promise.all(promises)).forEach((value, index) => {
				if (value?.modifiedCount) {
					void notifyOnSettingChangedById(eligibleSettings[index]._id);
				}
			});

			return API.v1.success();
		},
	);

type LivechatAppearanceEndpoints = ExtractRoutesFromAPI<typeof livechatAppearanceEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatAppearanceEndpoints {}
}

function validateValues(values: string[], allowedValues: ISettingSelectOption[] = []): boolean {
	return values.every((value) => allowedValues.some((allowedValue) => allowedValue.key === value));
}

function coerceInt(value: string | number | boolean | string[]): number {
	if (typeof value === 'number') {
		return value;
	}

	if (typeof value === 'boolean') {
		return 0;
	}

	if (Array.isArray(value)) {
		return 0;
	}

	const parsedValue = parseInt(value, 10);
	if (Number.isNaN(parsedValue)) {
		return 0;
	}

	return parsedValue;
}
