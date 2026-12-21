import { ajv, GETLivechatConfigRouting, isGETLivechatConfigParams, validateBadRequestErrorResponse } from '@rocket.chat/rest-typings';
import mem from 'mem';

import { API } from '../..';
import { RoutingManager } from '../../../lib/omnichannel/RoutingManager';
import { online } from '../../../lib/omnichannel/service-status';
import { settings as serverSettings } from '../../../settings';
import type { ExtractRoutesFromAPI } from '../../ApiClass';
import { settings, findOpenRoom, getExtraConfigInfo, findAgent, findGuestWithoutActivity } from './lib/livechat';

const cachedSettings = mem(settings, {
	maxAge: process.env.TEST_MODE === 'true' || process.env.TEST_MODE === 'api' ? 1 : 1000,
	cacheKey: JSON.stringify,
});

API.v1.get(
	'livechat/config',
	{
		summary: 'Get Livechat Configurations',
		tags: ['Livechat'],
		description: `Get Livechat widget configuration information and additional visitor data.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|0.70.0             | Added       |`,
		examples: {
			response: {
				200: {
					'Success Example': {
						value: {
							config: {
								enabled: true,
								settings: {
									registrationForm: true,
									allowSwitchingDepartments: false,
									nameFieldRegistrationForm: true,
									emailFieldRegistrationForm: true,
									displayOfflineForm: true,
									videoCall: false,
									fileUpload: true,
									language: '',
									transcript: false,
									historyMonitorType: 'url',
									forceAcceptDataProcessingConsent: false,
									showConnecting: true,
									agentHiddenInfo: false,
									clearLocalStorageWhenChatEnded: false,
									limitTextLength: false,
								},
								theme: {
									title: 'Rocket.Chat',
									color: '#C1272D',
									offlineTitle: 'Leave a message',
									offlineColor: '#666666',
									actionLinks: [
										{
											icon: 'icon-videocam',
											i18nLabel: 'Accept',
											method_id: 'createLivechatCall',
											params: '',
										},
										{
											icon: 'icon-cancel',
											i18nLabel: 'Decline',
											method_id: 'denyLivechatCall',
											params: '',
										},
									],
								},
								messages: {
									offlineMessage: '',
									offlineSuccessMessage: '',
									offlineUnavailableMessage: '',
									conversationFinishedMessage: '',
									transcriptMessage: '',
								},
								survey: {
									items: ['satisfaction', 'agentKnowledge', 'agentResposiveness', 'agentFriendliness'],
									values: ['1', '2', '3', '4', '5'],
								},
								departments: [
									{
										_id: '652882d8a2f73c7460e18dc4',
										name: 'Support',
										showOnRegistration: false,
										showOnOfflineForm: false,
										departmentsAllowedToForward: [],
									},
									{
										_id: '64181a0728384134ed600dcc',
										name: 'Lost',
										showOnRegistration: false,
										showOnOfflineForm: false,
										departmentsAllowedToForward: [],
									},
								],
								online: true,
								guest: {
									_id: '2KNu66RPCwxA4ncy7',
									username: 'guest-3',
									token: 'iNKE8a6k6cjbqWhWd',
									name: 'Livechat Visitor',
								},
								room: {
									_id: 'zRAeTszXor8CCPceB',
									servedBy: {
										_id: '7Gm3PoFCJWTCJ68XR',
										username: 'livechat.agent',
									},
									open: true,
								},
								agent: {
									_id: '7Gm3PoFCJWTCJ68XR',
									emails: [
										{
											address: 'agent@rocket.chat',
											verified: true,
										},
									],
									name: 'Livechat Agent',
									username: 'livechat.agent',
								},
							},
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			businessUnit: 'ID of the business unit whose Livechat settings are returned.',
			token: 'The visitor token.',
			department: "The visitor's department.",
		},
		query: isGETLivechatConfigParams,
		response: {
			200: ajv.compile<{ config: Record<string, unknown> }>({
				type: 'object',
				properties: {
					config: { type: 'object', additionalProperties: true },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['config', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
		},
	},
	async function action() {
		const enabled = serverSettings.get<boolean>('Livechat_enabled');

		if (!enabled) {
			return API.v1.success({ config: { enabled: false } });
		}

		const { token, department, businessUnit } = this.queryParams;
		const [config, status, guest] = await Promise.all([
			cachedSettings({ businessUnit }),
			online(department),
			token ? findGuestWithoutActivity(token) : null,
		]);

		const room = guest ? await findOpenRoom(guest.token, undefined, this.userId) : undefined;
		const agentPromise = room?.servedBy ? findAgent(room.servedBy._id) : null;
		const extraInfoPromise = getExtraConfigInfo({ room });

		const [agent, extraInfo] = await Promise.all([agentPromise, extraInfoPromise]);

		return API.v1.success({
			config: { ...config, online: status, ...extraInfo, ...(guest && { guest }), ...(room && { room }), ...(agent && { agent }) },
		});
	},
);

const livechatConfigEndpoints = API.v1.get(
	'livechat/config/routing',
	{
		summary: 'Get Livechat Routing Configuration',
		tags: ['Livechat'],
		description: `This endpoint returns the livechat routing configuration. It is called automatically when logging into the application to make the Omnichannel/livechat features available in the client.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|7.11.0            | Added       |`,
		examples: {
			response: {
				200: {
					'Example 1': {
						value: {
							config: {
								previewRoom: false,
								showConnecting: false,
								showQueue: false,
								showQueueLink: true,
								returnQueue: false,
								enableTriggerAction: true,
								autoAssignAgent: true,
							},
							success: true,
						},
					},
				},
			},
		},
		response: {
			200: GETLivechatConfigRouting,
		},
		authRequired: true,
	},
	async function action() {
		const config = RoutingManager.getConfig();

		return API.v1.success({ config });
	},
);

type LivechatConfigEndpoints = ExtractRoutesFromAPI<typeof livechatConfigEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatConfigEndpoints {}
}
