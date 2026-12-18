import type { IMessage, ISupportedLanguage } from '@rocket.chat/core-typings';
import { Messages, Rooms } from '@rocket.chat/models';
import {
	ajv,
	validateUnauthorizedErrorResponse,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	isAutotranslateSaveSettingsParamsPOST,
	isAutotranslateGetSupportedLanguagesParamsGET,
} from '@rocket.chat/rest-typings';

import { canAccessRoomAsync } from '../../lib/authorization';
import { TranslationProviderRegistry } from '../../lib/autotranslate/autotranslate';
import { getSupportedLanguages } from '../../lib/autotranslate/functions/getSupportedLanguages';
import { saveAutoTranslateSettings } from '../../lib/autotranslate/functions/saveSettings';
import { translateMessage } from '../../lib/autotranslate/functions/translateMessage';
import { settings } from '../../settings';
import { API } from '../api';
import type { ExtractRoutesFromAPI } from '../ApiClass';

type AutotranslateTranslateMessageParamsPOST = {
	messageId: string;
	targetLanguage?: string;
};

const AutotranslateTranslateMessageParamsPostSchema = {
	type: 'object',
	properties: {
		messageId: {
			type: 'string',
		},
		targetLanguage: {
			type: 'string',
			nullable: true,
		},
	},
	required: ['messageId'],
	additionalProperties: false,
};

const isAutotranslateTranslateMessageParamsPOST = ajv.compile<AutotranslateTranslateMessageParamsPOST>(
	AutotranslateTranslateMessageParamsPostSchema,
);

type AutotranslateProviderUiMetadata = { name: string; displayName: string };

const autotranslateGetProviderUiMetadataResponseSchema = ajv.compile<{ providers: Record<string, AutotranslateProviderUiMetadata> }>({
	type: 'object',
	properties: {
		providers: {
			type: 'object',
			additionalProperties: {
				type: 'object',
				properties: {
					name: { type: 'string' },
					displayName: { type: 'string' },
				},
				required: ['name', 'displayName'],
				additionalProperties: false,
			},
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['providers', 'success'],
	additionalProperties: false,
});

const autotranslateEndpoints = API.v1
	.get(
		'autotranslate.getProviderUiMetadata',
		{
			summary: 'Get Translation Providers',
			tags: ['Auto-Translate'],
			description: `Lists the auto-translate providers registered in the workspace.

This endpoint replaces the \`autoTranslate.getProviderUiMetadata\` Realtime API method, which was removed in 9.0.0.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.9.0   | Added       |`,
			examples: {
				response: {
					200: {
						'Success Example': {
							value: {
								providers: {
									'google-translate': {
										name: 'google-translate',
										displayName: 'Google',
									},
									'deepl-translate': {
										name: 'deepl-translate',
										displayName: 'DeepL',
									},
									'microsoft-translate': {
										name: 'microsoft-translate',
										displayName: 'Microsoft',
									},
									'libre-translate': {
										name: 'libre-translate',
										displayName: 'LibreTranslate',
									},
								},
								success: true,
							},
						},
					},
				},
			},
			authRequired: true,
			response: {
				200: autotranslateGetProviderUiMetadataResponseSchema,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const providers = Object.fromEntries(
				TranslationProviderRegistry.getProviders().map((provider) => {
					const { name, displayName } = provider._getProviderMetadata();
					return [name, { name, displayName }];
				}),
			);

			return API.v1.success({ providers });
		},
	)
	.get(
		'autotranslate.getSupportedLanguages',
		{
			summary: 'Get Supported Languages',
			tags: ['Auto-Translate'],
			description: `Get the list of languages supported by the translation service provider.
Make sure that the auto-translate feature is configured in your workspace. For details, see the <a href="https://docs.rocket.chat/v1/docs/auto-translate-messages" target="_blank">Auto-Translate</a> user guide.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|1.3.0          | Added       |`,
			examples: {
				query: {
					targetLanguage: 'en',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								languages: [
									{
										name: 'Arabic',
										supports_formality: false,
										language: 'ar',
									},
									{
										name: 'Bulgarian',
										supports_formality: false,
										language: 'bg',
									},
									{
										name: 'Czech',
										supports_formality: false,
										language: 'cs',
									},
									{
										name: 'German',
										supports_formality: true,
										language: 'de',
									},
									{
										name: 'Spanish (Latin American)',
										supports_formality: true,
										language: 'es-419',
									},
									{
										name: 'Estonian',
										supports_formality: false,
										language: 'et',
									},
									{
										name: 'Indonesian',
										supports_formality: false,
										language: 'id',
									},
									{
										name: 'Korean',
										supports_formality: false,
										language: 'ko',
									},
									{
										name: 'Lithuanian',
										supports_formality: false,
										language: 'lt',
									},
									{
										name: 'Portuguese (Brazilian)',
										supports_formality: true,
										language: 'pt-BR',
									},
									{
										name: 'Thai',
										supports_formality: false,
										language: 'th',
									},
									{
										name: 'Vietnamese',
										supports_formality: false,
										language: 'vi',
									},
									{
										name: 'Chinese (simplified)',
										supports_formality: false,
										language: 'zh',
									},
								],
								success: true,
							},
						},
					},
					400: {
						'Target Language Required': {
							value: {
								success: false,
								error: "must have required property 'targetLanguage' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				targetLanguage: 'Language in which the language names will be returned.',
			},
			authRequired: true,
			query: isAutotranslateGetSupportedLanguagesParamsGET,
			response: {
				200: ajv.compile<{ languages: ISupportedLanguage[] }>({
					type: 'object',
					properties: {
						languages: { type: 'array', items: { type: 'object' } },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['languages', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			if (!settings.get('AutoTranslate_Enabled')) {
				return API.v1.failure('AutoTranslate is disabled.');
			}
			const { targetLanguage } = this.queryParams;
			const languages = await getSupportedLanguages(this.userId, targetLanguage);

			return API.v1.success({ languages: languages || [] });
		},
	)
	.post(
		'autotranslate.saveSettings',
		{
			summary: 'Save Auto-Translate  Settings',
			tags: ['Auto-Translate'],
			description: `Saves autotranslate settings for a room.
### Changelog
| Version      | Description |
| ---------------- | ------------|
|1.3.0          | Added       |`,
			examples: {
				body: {
					Example: {
						value: {
							roomId: '7aDSXtjMA3KPLxLjt',
							field: 'autoTranslate',
							value: true,
							defaultLanguage: 'en',
						},
					},
				},
			},
			authRequired: true,
			body: isAutotranslateSaveSettingsParamsPOST,
			response: {
				200: ajv.compile<void>({
					type: 'object',
					properties: { success: { type: 'boolean', enum: [true] } },
					required: ['success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const { roomId, field, value, defaultLanguage } = this.bodyParams;
			if (!settings.get('AutoTranslate_Enabled')) {
				return API.v1.failure('AutoTranslate is disabled.');
			}

			// ajv 2020-12 with coerceTypes coerces booleans to strings, so check for both
			if (field === 'autoTranslate' && value !== true && value !== 'true' && value !== false && value !== 'false') {
				return API.v1.failure('The bodyParam "autoTranslate" must be a boolean.');
			}

			if (field === 'autoTranslateLanguage' && (typeof value !== 'string' || !Number.isNaN(Number.parseInt(value)))) {
				return API.v1.failure('The bodyParam "autoTranslateLanguage" must be a string.');
			}

			await saveAutoTranslateSettings(this.userId, roomId, field, value === true || value === 'true' ? '1' : String(value), {
				defaultLanguage: defaultLanguage || '',
			});

			return API.v1.success();
		},
	)
	.post(
		'autotranslate.translateMessage',
		{
			summary: 'Translate Message',
			tags: ['Auto-Translate'],
			description: `Auto-translates the provided message.

The caller must have access to the room that contains the message.
If the caller is not a room member (or otherwise cannot access it), the endpoint returns \`403 Forbidden\` and no translation is performed.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|1.3.0          | Added       |
|8.5.0          | Added room-access check. |`,
			examples: {
				body: {
					Example: {
						value: {
							messageId: 'Fq7sQNSnDEfzj8qoS',
							targetLanguage: 'en',
						},
					},
				},
				response: {
					200: {
						Success: {
							value: {
								message: {
									_id: 'Fq7sQNSnDEfzj8qoS',
									rid: 'GENERAL',
									msg: 'Isso é um teste',
									ts: '2019-06-27T15:35:20.753Z',
									u: {
										_id: 'pC6Z2N2ijivxdsYSu',
										username: 'marcos',
										name: 'marcos',
									},
									_updatedAt: '2019-06-27T15:47:01.486Z',
									mentions: [],
									channels: [],
									translations: {
										en: 'This is a test',
									},
								},
								success: true,
							},
						},
					},
					400: {
						'Invalid Params': {
							value: {
								success: false,
								error: 'Invalid request body. [error-invalid-params]',
								errorType: 'error-invalid-params',
							},
						},
						'Message Not Found': {
							value: {
								success: false,
								error: 'Message not found.',
							},
						},
					},
					403: {
						'Permission Error': {
							value: {
								success: false,
								error: 'forbidden',
							},
						},
					},
				},
			},
			authRequired: true,
			body: isAutotranslateTranslateMessageParamsPOST,
			response: {
				200: ajv.compile<{ message: IMessage }>({
					type: 'object',
					properties: {
						message: { $ref: '#/components/schemas/IMessage' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['message', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { messageId, targetLanguage } = this.bodyParams;
			if (!settings.get('AutoTranslate_Enabled')) {
				return API.v1.failure('AutoTranslate is disabled.');
			}
			if (!messageId) {
				return API.v1.failure('The bodyParam "messageId" is required.');
			}
			const message = await Messages.findOneById(messageId);
			if (!message) {
				return API.v1.failure('Message not found.');
			}

			const room = await Rooms.findOneById(message.rid);
			if (!room || !(await canAccessRoomAsync(room, { _id: this.userId }))) {
				return API.v1.forbidden();
			}

			const translatedMessage = await translateMessage(targetLanguage, message);

			if (!translatedMessage) {
				return API.v1.failure('Failed to translate message.');
			}

			return API.v1.success({ message: translatedMessage });
		},
	);

type AutotranslateEndpoints = ExtractRoutesFromAPI<typeof autotranslateEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends AutotranslateEndpoints {}
}
