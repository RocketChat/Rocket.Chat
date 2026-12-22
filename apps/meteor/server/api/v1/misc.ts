import crypto from 'node:crypto';

import { ClientSafeError } from '@rocket.chat/core-services';
import type { IDirectoryChannelResult, IDirectoryUserResult, IRoom, IUser } from '@rocket.chat/core-typings';
import { UserStatus } from '@rocket.chat/core-typings';
import { Settings, Users, WorkspaceCredentials } from '@rocket.chat/models';
import {
	ajv,
	isDirectoryProps,
	isFingerprintProps,
	isMeteorCall,
	isShieldSvgProps,
	isSpotlightProps,
	meSuccessResponseSchema,
	paginatedResponseProperties,
	parseSpotlightType,
	parseSpotlightUsernames,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import type { MeApiSuccessResponse } from '@rocket.chat/rest-typings';
import { escapeHTML } from '@rocket.chat/tools';
import EJSON from 'ejson';
import { Meteor } from 'meteor/meteor';

import { passwordPolicy } from '../../lib/auth/passwordPolicy';
import { i18n } from '../../lib/i18n';
import { notifyOnSettingChangedById } from '../../lib/notifyListener';
import { checkDdpRateLimit } from '../../lib/utils/checkDdpRateLimit';
import { getBaseUserFields } from '../../lib/utils/functions/getBaseUserFields';
import { isSMTPConfigured } from '../../lib/utils/functions/isSMTPConfigured';
import { getURL } from '../../lib/utils/getURL';
import { browseChannelsMethod } from '../../meteor-methods/rooms/browseChannels';
import { spotlightMethod } from '../../publications/spotlight';
import { settings } from '../../settings';
import { resetAuditedSettingByUser, updateAuditedByUser } from '../../settings/lib/auditedSettingUpdates';
import { API } from '../api';
import { getPaginationItems } from '../lib/getPaginationItems';
import { getUserFromParams } from '../lib/getUserFromParams';
import { getUserInfo } from '../lib/getUserInfo';
import { logMethodCallError } from '../lib/logMethodCallError';

/**
 * @openapi
 *  /api/v1/me:
 *    get:
 *      description: Gets user data of the authenticated user
 *      security:
 *        - authenticated: []
 *      responses:
 *        200:
 *          description: The user data of the authenticated user
 *          content:
 *            application/json:
 *              schema:
 *                allOf:
 *                  - $ref: '#/components/schemas/ApiSuccessV1'
 *                  - type: object
 *                    properties:
 *                      name:
 *                        type: string
 *                      username:
 *                        type: string
 *                      nickname:
 *                        type: string
 *                      emails:
 *                        type: array
 *                        items:
 *                          type: object
 *                          properties:
 *                            address:
 *                              type: string
 *                            verified:
 *                              type: boolean
 *                      email:
 *                        type: string
 *                      status:
 *                        $ref: '#/components/schemas/UserStatus'
 *                      statusDefault:
 *                        $ref: '#/components/schemas/UserStatus'
 *                      statusText:
 *                        $ref: '#/components/schemas/UserStatus'
 *                      statusConnection:
 *                        $ref: '#/components/schemas/UserStatus'
 *                      bio:
 *                        type: string
 *                      avatarOrigin:
 *                        type: string
 *                        enum: [none, local, upload, url]
 *                      utcOffset:
 *                        type: number
 *                      language:
 *                        type: string
 *                      settings:
 *                        type: object
 *                        properties:
 *                          preferences:
 *                            type: object
 *                      enableAutoAway:
 *                        type: boolean
 *                      idleTimeLimit:
 *                        type: number
 *                      roles:
 *                        type: array
 *                      active:
 *                        type: boolean
 *                      defaultRoom:
 *                        type: string
 *                      customFields:
 *                        type: array
 *                      requirePasswordChange:
 *                        type: boolean
 *                      requirePasswordChangeReason:
 *                        type: string
 *                      services:
 *                        type: object
 *                        properties:
 *                          github:
 *                            type: object
 *                          gitlab:
 *                            type: object
 *                          password:
 *                            type: object
 *                            properties:
 *                              exists:
 *                                type: boolean
 *                          totp:
 *                            type: object
 *                            properties:
 *                              enabled:
 *                                type: boolean
 *                          email2fa:
 *                            type: object
 *                            properties:
 *                              enabled:
 *                                type: boolean
 *                      statusLivechat:
 *                        type: string
 *                        enum: [available, 'not-available']
 *                      banners:
 *                        type: array
 *                        items:
 *                          type: object
 *                          properties:
 *                            id:
 *                              type: string
 *                            title:
 *                              type: string
 *                            text:
 *                              type: string
 *                            textArguments:
 *                              type: array
 *                              items: {}
 *                            modifiers:
 *                              type: array
 *                              items:
 *                                type: string
 *                            infoUrl:
 *                              type: string
 *                      oauth:
 *                        type: object
 *                        properties:
 *                          authorizedClients:
 *                            type: array
 *                            items:
 *                              type: string
 *                      _updatedAt:
 *                        type: string
 *                        format: date-time
 *                      avatarETag:
 *                        type: string
 *        default:
 *          description: Unexpected error
 *          content:
 *            application/json:
 *              schema:
 *                $ref: '#/components/schemas/ApiFailureV1'
 */
API.v1.get(
	'me',
	{
		summary: 'Get Profile Information',
		tags: ['Authentication'],
		description: `Quick information about the authenticated user.
### Changelog
 | Version      | Description | 
 | ---------------- | ------------|
 |1.0.0            | Added \`avatarUrl\` property to response       |
 |0.68.0            | Added \`customFields\` property.      |
 |0.48.0            | Added      |`,
		examples: {
			response: {
				200: {
					'User profile': {
						value: {
							_id: 'aobEdbYhXfu5hkeqG',
							name: 'Example User',
							emails: [
								{
									address: 'example@example.com',
									verified: true,
								},
							],
							status: 'offline',
							statusConnection: 'offline',
							username: 'example',
							utcOffset: 0,
							active: true,
							roles: ['user', 'admin'],
							settings: {
								preferences: {
									enableAutoAway: false,
									idleTimeoutLimit: 300,
									desktopNotificationDuration: 0,
									audioNotifications: 'mentions',
									desktopNotifications: 'mentions',
									mobileNotifications: 'mentions',
									unreadAlert: true,
									useEmojis: true,
									convertAsciiEmoji: true,
									autoImageLoad: true,
									saveMobileBandwidth: true,
									collapseMediaByDefault: false,
									hideUsernames: false,
									hideRoles: false,
									hideFlexTab: false,
									hideAvatars: false,
									roomsListExhibitionMode: 'category',
									sidebarViewMode: 'medium',
									sidebarHideAvatar: false,
									sidebarShowUnread: false,
									sidebarShowFavorites: true,
									sendOnEnter: 'normal',
									messageViewMode: 0,
									emailNotificationMode: 'all',
									roomCounterSidebar: false,
									newRoomNotification: 'door',
									newMessageNotification: 'chime',
									muteFocusedConversations: true,
									notificationsSoundVolume: 100,
								},
							},
							customFields: {
								twitter: '@userstwi',
							},
							avatarUrl: 'http://localhost:3000/avatar/test',
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		userWithoutUsername: true,
		response: {
			200: ajv.compile<MeApiSuccessResponse>(meSuccessResponseSchema),
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const userFields = { ...getBaseUserFields(), services: 1 };
		const user = (await Users.findOneById(this.userId, { projection: userFields })) as IUser;

		return API.v1.success(await getUserInfo(user));
	},
);

let onlineCache = 0;
let onlineCacheDate = 0;
const cacheInvalid = 60000; // 1 minute

const shieldSvgResponseSchema = ajv.compile<string>({
	type: 'string',
	description: 'SVG image markup',
});

API.v1.get(
	'shield.svg',
	{
		summary: 'Shield SVG',
		tags: ['Miscellaneous'],
		description: `A simple method, requires no authentication, that returns the shield svg(badge) to add in your website. It must have \`API_Enable_Shields\` enabled.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|0.55.0        | Added       |`,
		examples: {
			query: {
				type: 'online',
				icon: 'false',
				channel: 'general',
				name: 'Rocket.Chat',
			},
			response: {
				200: {
					Example: {
						value:
							'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="141" height="20"> <linearGradient id="b" x2="0" y2="100%"> <stop offset="0" stop-color="#bbb" stop-opacity=".1"/> <stop offset="1" stop-opacity=".1"/> </linearGradient> <mask id="a"> <rect width="141" height="20" rx="3" fill="#fff"/> </mask> <g mask="url(#a)"> <path fill="#555" d="M0 0h67v20H0z"/> <path fill="#4c1" d="M67 0h74v20H67z"/> <path fill="url(#b)" d="M0 0h141v20H0z"/> </g> <image x="5" y="3" width="14" height="14" xlink:href="/assets/favicon.svg"/> <g fill="#fff" font-family="DejaVu Sans,Verdana,Geneva,sans-serif" font-size="11"> <text x="24" y="15" fill="#010101" fill-opacity=".3">Rocket</text> <text x="24" y="14">Rocket</text> <text x="74" y="15" fill="#010101" fill-opacity=".3">JOIN CHAT</text> <text x="74" y="14">JOIN CHAT</text> </g> </svg>',
					},
				},
			},
		},
		parameterDescriptions: {
			icon: 'Set to `false` to hide the icon; `name` must then be non-empty.',
			type: 'Can either be `online`, `user`, `channel`',
			channel: 'Name of the channel',
			name: 'Name to show',
		},
		authRequired: false,
		rateLimiterOptions: {
			numRequestsAllowed: 60,
			intervalTimeInMS: 60000,
		},
		query: isShieldSvgProps,
		response: {
			200: shieldSvgResponseSchema,
			400: validateBadRequestErrorResponse,
		},
	},
	async function action() {
		const { type, icon } = this.queryParams;
		const { channel } = this.queryParams;
		let { name } = this.queryParams;
		if (!settings.get('API_Enable_Shields')) {
			throw new ClientSafeError('error-endpoint-disabled', 'This endpoint is disabled', {
				route: '/api/v1/shield.svg',
			});
		}

		const types = settings.get<string>('API_Shield_Types');
		if (
			type &&
			types !== '*' &&
			!types
				.split(',')
				.map((t: string) => t.trim())
				.includes(type)
		) {
			throw new ClientSafeError('error-shield-disabled', 'This shield type is disabled', {
				route: '/api/v1/shield.svg',
			});
		}
		const hideIcon = icon === 'false';
		if (hideIcon && !name?.trim()) {
			return API.v1.failure('Name cannot be empty when icon is hidden');
		}

		let text;
		let backgroundColor = '#4c1';
		switch (type) {
			case 'online':
				if (Date.now() - onlineCacheDate > cacheInvalid) {
					onlineCache = await Users.countUsersNotOffline();
					onlineCacheDate = Date.now();
				}

				text = `${onlineCache} ${i18n.t('Online')}`;
				break;
			case 'channel':
				if (!channel) {
					return API.v1.failure('Shield channel is required for type "channel"');
				}

				text = `#${channel}`;
				break;
			case 'user': {
				if (settings.get('API_Shield_user_require_auth') && !this.user) {
					return API.v1.failure('You must be logged in to do this.');
				}
				const user = await getUserFromParams(this.queryParams);

				// Respect the server's choice for using their real names or not
				if (user.name && settings.get('UI_Use_Real_Name')) {
					text = `${user.name}`;
				} else {
					text = `@${user.username}`;
				}

				switch (user.status) {
					case UserStatus.ONLINE:
						backgroundColor = '#1fb31f';
						break;
					case UserStatus.AWAY:
						backgroundColor = '#dc9b01';
						break;
					case UserStatus.BUSY:
						backgroundColor = '#bc2031';
						break;
					case UserStatus.OFFLINE:
						backgroundColor = '#a5a1a1';
				}
				break;
			}
			default:
				text = i18n.t('Join_Chat').toUpperCase();
		}

		const iconSize = hideIcon ? 7 : 24;
		const leftSize = name ? name.length * 6 + 7 + iconSize : iconSize;
		const rightSize = text.length * 6 + 20;
		const width = leftSize + rightSize;
		const height = 20;

		text = escapeHTML(text);
		name = escapeHTML(name);

		const svgBody = `
				<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}">
					<linearGradient id="b" x2="0" y2="100%">
						<stop offset="0" stop-color="#bbb" stop-opacity=".1"/>
						<stop offset="1" stop-opacity=".1"/>
					</linearGradient>
					<mask id="a">
						<rect width="${width}" height="${height}" rx="3" fill="#fff"/>
					</mask>
					<g mask="url(#a)">
						<path fill="#555" d="M0 0h${leftSize}v${height}H0z"/>
						<path fill="${backgroundColor}" d="M${leftSize} 0h${rightSize}v${height}H${leftSize}z"/>
						<path fill="url(#b)" d="M0 0h${width}v${height}H0z"/>
					</g>
						${hideIcon ? '' : `<image x="5" y="3" width="14" height="14" xlink:href="${getURL('/assets/favicon.svg', { full: true })}"/>`}
					<g fill="#fff" font-family="DejaVu Sans,Verdana,Geneva,sans-serif" font-size="11">
						${
							name
								? `<text x="${iconSize}" y="15" fill="#010101" fill-opacity=".3">${name}</text>
						<text x="${iconSize}" y="14">${name}</text>`
								: ''
						}
						<text x="${leftSize + 7}" y="15" fill="#010101" fill-opacity=".3">${text}</text>
						<text x="${leftSize + 7}" y="14">${text}</text>
					</g>
				</svg>
			`
			.trim()
			.replace(/>[\s]+</gm, '><');

		return {
			statusCode: 200 as const,
			body: svgBody,
			headers: { 'Content-Type': 'image/svg+xml;charset=utf-8' },
		};
	},
);

const spotlightResponseSchema = ajv.compile<{
	users: (Pick<IUser, 'name' | '_id' | 'username'> &
		Partial<Pick<IUser, 'status' | 'statusText' | 'avatarETag'>> & {
			nickname?: string;
			outside?: boolean;
		})[];
	rooms: Pick<IRoom, 't' | 'name' | 'lastMessage' | '_id'>[];
}>({
	type: 'object',
	properties: {
		users: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					_id: { type: 'string' },
					name: { type: 'string' },
					username: { type: 'string' },
					status: { type: 'string' },
					statusText: { type: 'string' },
					avatarETag: { type: 'string' },
				},
				required: ['_id', 'name', 'username'],
				additionalProperties: true,
			},
		},
		rooms: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					_id: { type: 'string' },
					t: { type: 'string' },
					name: { type: 'string' },
					lastMessage: { $ref: '#/components/schemas/IMessage' },
				},
				required: ['_id', 't', 'name'],
				additionalProperties: true,
			},
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['users', 'rooms', 'success'],
	additionalProperties: false,
});

API.v1.get(
	'spotlight',
	{
		summary: 'Spotlight',
		tags: ['Miscellaneous'],
		description: `Searches for users or rooms that are visible to the user. It will only return rooms that user didn't join yet.

If the  <a href="https://docs.rocket.chat/docs/accounts" target="_blank">\`Allow Anonymous Read\` setting</a> is enabled, anonymous callers can use this endpoint to resolve public channels through the navbar search.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|8.9.0       | Changed the rate limit to 100 requests every 100 seconds per client IP address. |
|8.6.0       | Added \`usernames\`, \`type\`, and \`rid\` query parameters, and allowed anonymous read when \`Allow Anonymous Read\` is enabled. |
|0.64.0       | Added support to '#' and '@' searches, for channels and users respectively.       |
|0.61.0      | Added       |`,
		examples: {
			query: {
				query: 'john',
				usernames: 'rocket.cat,john.doe',
				type: 'users',
				rid: 'GENERAL',
			},
			response: {
				200: {
					Success: {
						value: {
							users: [
								{
									_id: 'rocket.cat',
									name: 'Rocket.Cat',
									username: 'rocket.cat',
									status: 'online',
									avatarETag: '5BB9B5ny5DkKdrwkq',
								},
							],
							rooms: [],
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			query: "The term to be searched. Supports '#' for channels and '@' for users",
			usernames: 'Comma-separated list of usernames to exclude from the user results.',
			type: 'Restricts the search to a single result type. Accepts `users` or `rooms`.',
			rid: 'The room ID to scope the user search to a specific room.',
		},
		// DDP `spotlight` accepts anonymous calls (Accounts_AllowAnonymousRead).
		// Keep parity so anonymous-user / embedded-layout flows can still
		// resolve a public channel through the navbar search.
		authRequired: false,
		rateLimiterOptions: { numRequestsAllowed: 100, intervalTimeInMS: 100000 },
		query: isSpotlightProps,
		response: {
			200: spotlightResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { query, usernames, type, rid } = this.queryParams;

		const result = await spotlightMethod({
			text: query,
			userId: this.userId,
			usernames: parseSpotlightUsernames(usernames),
			type: parseSpotlightType(type),
			rid,
		});

		return API.v1.success(result);
	},
);

const directoryResponseSchema = ajv.compile<{
	result: (IDirectoryUserResult | IDirectoryChannelResult)[];
	count: number;
	offset: number;
	total: number;
}>({
	type: 'object',
	properties: {
		result: {
			type: 'array',
			items: {
				oneOf: [{ $ref: '#/components/schemas/IDirectoryUserResult' }, { $ref: '#/components/schemas/IDirectoryChannelResult' }],
			},
		},
		...paginatedResponseProperties,
		success: { type: 'boolean', enum: [true] },
	},
	required: ['result', 'count', 'offset', 'total', 'success'],
	additionalProperties: false,
});

API.v1.get(
	'directory',
	{
		summary: 'Directory',
		tags: ['Directory'],
		description: `Search workspace directory for users, channels and teams. 

### Changelog
| Version | Description |
| ------- | ----------- |
|9.0.0   | Removed the \`query\` parameter.       |
| 8.9.0   | Changed the rate limit to 100 requests every 100 seconds per client IP addres. |
| 7.0.0   | Added \`type\`, \`workspace\` and \`text\` query parameters |
| 1.0.0   | Added workspace query param |
| 0.65.0  | Added Pagination fields: count, total, offset |
| 0.64.0  | Added |`,
		examples: {
			query: {
				text: 'rocket',
				type: 'users',
				workspace: 'local',
				offset: 50,
				count: 50,
			},
			response: {
				200: {
					Success: {
						value: {
							result: [
								{
									_id: 'jRca8kibJx8NkLJxt',
									createdAt: '2018-04-13T12:46:26.517Z',
									emails: [
										{
											address: 'user.test.1523623548558@rocket.chat',
											verified: false,
										},
									],
									name: 'EditedRealNameuser.test.1523623548558',
									username: 'editedusernameuser.test.1523623548558',
									avatarETag: '6YbLtc4v9b4conXon',
								},
							],
							count: 1,
							offset: 0,
							total: 1,
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			text: 'The search term to be filtered',
			type: `It can be \`channels\` or \`users\`.
When \`type\` is users you can send an additional workspace field, that can be local (default) or all. Workspace=all will work only if <a href="https://docs.rocket.chat/use-rocket.chat/rocket.chat-federation" target="_blank">federation</a> is enabled.`,
			workspace: 'It can be `local` or `all`( if federation is enabled). It is `local` by default.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			count:
				'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		authRequired: true,
		rateLimiterOptions: { numRequestsAllowed: 100, intervalTimeInMS: 100000 },
		query: isDirectoryProps,
		response: {
			200: directoryResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort } = await this.parseJsonQuery();
		const { text, type, workspace = 'local' } = this.queryParams;

		const filter = {
			...(text ? { text } : {}),
			...(type ? { type } : {}),
			...(workspace ? { workspace } : {}),
		};

		if (sort && Object.keys(sort).length > 1) {
			return API.v1.failure('This method support only one "sort" parameter');
		}
		const sortBy = sort ? Object.keys(sort)[0] : undefined;
		const sortDirection = sort && Object.values(sort)[0] === 1 ? 'asc' : 'desc';

		const user = await Users.findOneById(this.userId, { projection: { __rooms: 1, roles: 1 } });
		const result = await browseChannelsMethod(
			{
				...filter,
				sortBy,
				sortDirection,
				offset: Math.max(0, offset),
				limit: Math.max(0, count),
			},
			user,
		);

		if (!result) {
			return API.v1.failure('Please verify the parameters');
		}
		return API.v1.success({
			result: result.results as (IDirectoryUserResult | IDirectoryChannelResult)[],
			count: result.results.length,
			offset,
			total: result.total,
		});
	},
);

const pwGetPolicyResponseSchema = ajv.compile<{ enabled: boolean; policy: [string, Record<string, number | boolean>?][] }>({
	type: 'object',
	properties: {
		enabled: { type: 'boolean' },
		policy: { type: 'array', items: { type: 'array', items: {} } },
	},
	additionalProperties: true,
});

API.v1.get(
	'pw.getPolicy',
	{
		summary: 'Get Password Policy',
		tags: ['Password policy'],
		description: `Get the current [password policy](https://docs.rocket.chat/v1/docs/accounts#password-policy) for users in your workspace.
The \`pw.getPolicyReset\` endpoint has been removed from 7.0. Use this endpoint instead.`,
		examples: {
			response: {
				200: {
					Success: {
						value: {
							enabled: true,
							policy: [
								[
									'get-password-policy-minLength',
									{
										minLength: 7,
									},
								],
								['get-password-policy-forbidRepeatingCharacters'],
								[
									'get-password-policy-forbidRepeatingCharactersCount',
									{
										forbidRepeatingCharactersCount: 3,
									},
								],
								['get-password-policy-mustContainAtLeastOneLowercase'],
								['get-password-policy-mustContainAtLeastOneUppercase'],
								['get-password-policy-mustContainAtLeastOneNumber'],
								['get-password-policy-mustContainAtLeastOneSpecialCharacter'],
							],
							success: true,
						},
					},
				},
			},
		},
		authRequired: false,
		response: {
			200: pwGetPolicyResponseSchema,
		},
	},
	function action() {
		return API.v1.success(passwordPolicy.getPasswordPolicy());
	},
);

/**
 * @openapi
 *  /api/v1/stdout.queue:
 *    get:
 *      description: Retrieves last 1000 lines of server logs
 *      security:
 *        - authenticated: ['view-logs']
 *      responses:
 *        200:
 *          description: The user data of the authenticated user
 *          content:
 *            application/json:
 *              schema:
 *                allOf:
 *                  - $ref: '#/components/schemas/ApiSuccessV1'
 *                  - type: object
 *                    properties:
 *                      queue:
 *                        type: array
 *                        items:
 *                          type: object
 *                          properties:
 *                            id:
 *                              type: string
 *                            string:
 *                              type: string
 *                            ts:
 *                              type: string
 *                              format: date-time
 *        default:
 *          description: Unexpected error
 *          content:
 *            application/json:
 *              schema:
 *                $ref: '#/components/schemas/ApiFailureV1'
 */

declare module '@rocket.chat/rest-typings' {
	interface Endpoints {
		'method.call/:method': {
			POST: (params: { method: string; args: any[] }) => any;
		};
		'method.callAnon/:method': {
			POST: (params: { method: string; args: any[] }) => any;
		};
	}
}

const methodCallResponseSchema = ajv.compile<{ message: string }>({
	type: 'object',
	properties: { message: { type: 'string' }, success: { type: 'boolean', enum: [true] } },
	required: ['message'],
	additionalProperties: false,
});

const methodCallErrorResponseSchema = ajv.compile<{ message: string }>({
	type: 'object',
	oneOf: [
		{
			properties: {
				message: { type: 'string' },
				success: { type: 'boolean', enum: [false] },
			},
			required: ['message', 'success'],
			additionalProperties: false,
		},
		{
			properties: {
				success: { type: 'boolean', enum: [false] },
				error: { type: 'string' },
				errorType: { type: 'string' },
				stack: { type: 'string' },
				details: { anyOf: [{ type: 'string' }, { type: 'object' }] },
			},
			required: ['success'],
			additionalProperties: false,
		},
	],
});

const mountResult = ({
	id,
	error,
	result,
}: {
	id: string;
	error?: unknown;
	result?: unknown;
}): {
	message: string;
} => ({
	message: EJSON.stringify({
		msg: 'result',
		id,
		error: error as any,
		result: result as any,
	}),
});

// had to create two different endpoints for authenticated and non-authenticated calls
// because restivus does not provide 'this.userId' if 'authRequired: false'
API.v1.post(
	'method.call/:method',
	{
		summary: 'Call a Server Method',
		tags: ['Miscellaneous'],
		parameterDescriptions: {
			method: 'Name of the server method; the method actually invoked is the one in the `message` body.',
		},
		authRequired: true,
		userWithoutUsername: true,
		rateLimiterOptions: false,
		body: isMeteorCall,
		applyMeteorContext: true,
		response: {
			200: methodCallResponseSchema,
			400: methodCallErrorResponseSchema,
			401: validateUnauthorizedErrorResponse,
			429: ajv.compile({
				type: 'object',
				properties: { success: { type: 'boolean', enum: [false] }, error: { type: 'string' } },
				required: ['success'],
				additionalProperties: true,
			}),
		},
	},
	async function action() {
		const data = EJSON.parse(this.bodyParams.message);

		const { method, params, id } = data;

		const connectionId =
			this.token ||
			crypto
				.createHash('sha256')
				.update((this.requestIp ?? '') + this.user._id)
				.digest('hex');

		const rateLimiterInput = {
			userId: this.userId,
			clientAddress: this.requestIp,
			type: 'method',
			name: method,
			connectionId,
		};

		try {
			checkDdpRateLimit(rateLimiterInput);

			return API.v1.success(mountResult({ id, result: await Meteor.callAsync(method, ...params) }));
		} catch (err) {
			logMethodCallError(method, err);

			return API.v1.failure(mountResult({ id, error: err }));
		}
	},
);

API.v1.post(
	'method.callAnon/:method',
	{
		summary: 'Call a Server Method Anonymously',
		tags: ['Miscellaneous'],
		parameterDescriptions: {
			method: 'Name of the server method; the method actually invoked is the one in the `message` body.',
		},
		authRequired: false,
		userWithoutUsername: true,
		rateLimiterOptions: false,
		body: isMeteorCall,
		applyMeteorContext: true,
		response: {
			200: methodCallResponseSchema,
			400: methodCallErrorResponseSchema,
		},
	},
	async function action() {
		const data = EJSON.parse(this.bodyParams.message);

		const { method, params, id } = data;

		const connectionId =
			this.token ||
			crypto
				.createHash('sha256')
				.update(this.requestIp ?? '')
				.digest('hex');

		const rateLimiterInput = {
			userId: this.userId || undefined,
			clientAddress: this.requestIp,
			type: 'method',
			name: method,
			connectionId,
		};

		try {
			checkDdpRateLimit(rateLimiterInput);

			return API.v1.success(mountResult({ id, result: await Meteor.callAsync(method, ...params) }));
		} catch (err) {
			logMethodCallError(method, err);

			return API.v1.failure(mountResult({ id, error: err }));
		}
	},
);

const smtpCheckResponseSchema = ajv.compile<{ isSMTPConfigured: boolean }>({
	type: 'object',
	properties: {
		isSMTPConfigured: { type: 'boolean' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['isSMTPConfigured', 'success'],
	additionalProperties: false,
});

API.v1.get(
	'smtp.check',
	{
		summary: 'Check SMTP',
		tags: ['Mailer'],
		description: 'Use this endpoint to verify whether or not SMTP has been configured in the workspace.',
		examples: {
			response: {
				200: {
					'Example 1': {
						value: {
							isSMTPConfigured: true,
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		response: {
			200: smtpCheckResponseSchema,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		return API.v1.success({ isSMTPConfigured: isSMTPConfigured() });
	},
);

const fingerprintResponseSchema = ajv.compile<void>({
	type: 'object',
	properties: { success: { type: 'boolean', enum: [true] } },
	required: ['success'],
	additionalProperties: false,
});

/**
 * @openapi
 *  /api/v1/fingerprint:
 *    post:
 *      description: Update Fingerprint definition as a new workspace or update of configuration
 *      security:
 *        $ref: '#/security/authenticated'
 *      requestBody:
 *        content:
 *          application/json:
 *            schema:
 *              type: object
 *              properties:
 *                setDeploymentAs:
 *                  type: string
 *            example: |
 *              {
 *                 "setDeploymentAs": "new-workspace"
 *              }
 *      responses:
 *        200:
 *          description: Workspace successfully configured
 *          content:
 *            application/json:
 *              schema:
 *                $ref: '#/components/schemas/ApiSuccessV1'
 *        default:
 *          description: Unexpected error
 *          content:
 *            application/json:
 *              schema:
 *                $ref: '#/components/schemas/ApiFailureV1'
 */
API.v1.post(
	'fingerprint',
	{
		summary: 'Update Fingerprint',
		tags: ['Cloud'],
		description: `Confirms how the workspace deployment should be handled after Rocket.Chat detects a change to its deployment fingerprint.

On startup, Rocket.Chat generates a deployment fingerprint based on the configured Site_Url and MongoDB connection string. If the generated fingerprint differs from the stored value, Rocket.Chat assumes the workspace may have been duplicated, migrated, or reconfigured.

Use this endpoint to confirm how the deployment should be treated:

- \`new-workspace\`: Treats the deployment as a new workspace. This clears the existing Rocket.Chat Cloud registration data and related credentials so the workspace can register again as a new instance. Use this option for cloned environments, staging instances created from production backups, or other duplicated deployments.

- \`updated-configuration\`: Confirms that the deployment is the same workspace and that only its configuration has changed. This preserves the existing Rocket.Chat Cloud registration and is intended for legitimate migrations, infrastructure changes, or Site_Url updates.

After processing either option, Rocket.Chat marks the deployment fingerprint as verified and dismisses the fingerprint verification prompt.

Permission required: \`manage-cloud\`
  
### Changelog
| Version | Description | 
| ------- | ----------- | 
|9.0.0   | The \`403\` response returns \`errorType: error-forbidden\`.       |
| 8.6.0 | Added an authorization check. Callers without the \`manage-cloud\` permission now receive a \`403\` error instead of a successful response. |`,
		examples: {
			body: {
				Example: {
					value: {
						setDeploymentAs: 'new-workspace',
					},
				},
			},
			response: {
				400: {
					'Invalid Parameter': {
						value: {
							success: false,
							error: 'Invalid body params',
							errorType: 'error-invalid-body-params',
						},
					},
				},
				403: {
					'Permission Error': {
						value: {
							success: false,
							error: 'User does not have the permissions required for this action',
							errorType: 'error-forbidden',
						},
					},
				},
			},
		},
		authRequired: true,
		permissionsRequired: ['manage-cloud'],
		body: isFingerprintProps,
		response: {
			200: fingerprintResponseSchema,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
			400: validateBadRequestErrorResponse,
		},
	},
	async function action() {
		const settingsIds: string[] = [];

		if (this.bodyParams.setDeploymentAs === 'new-workspace') {
			await WorkspaceCredentials.removeAllCredentials();

			settingsIds.push(
				'Cloud_Service_Agree_PrivacyTerms',
				'Cloud_Workspace_Id',
				'Cloud_Workspace_Name',
				'Cloud_Workspace_Client_Id',
				'Cloud_Workspace_Client_Secret',
				'Cloud_Workspace_Client_Secret_Expires_At',
				'Cloud_Workspace_Registration_Client_Uri',
				'Cloud_Workspace_PublicKey',
				'Cloud_Workspace_License',
				'Cloud_Workspace_Had_Trial',
				'uniqueID',
			);
		}

		settingsIds.push('Deployment_FingerPrint_Verified');

		const auditSettingOperation = updateAuditedByUser({
			_id: this.userId,
			username: this.user.username ?? '',
			ip: this.requestIp ?? '',
			useragent: this.request.headers.get('user-agent') ?? '',
		});

		const promises = settingsIds.map((settingId) => {
			if (settingId === 'uniqueID') {
				return auditSettingOperation(Settings.resetValueById, 'uniqueID', process.env.DEPLOYMENT_ID || crypto.randomUUID());
			}

			if (settingId === 'Cloud_Workspace_Access_Token_Expires_At') {
				return auditSettingOperation(Settings.resetValueById, 'Cloud_Workspace_Access_Token_Expires_At', new Date(0));
			}

			if (settingId === 'Deployment_FingerPrint_Verified') {
				return auditSettingOperation(Settings.updateValueById, 'Deployment_FingerPrint_Verified', true);
			}

			return resetAuditedSettingByUser({
				_id: this.userId,
				username: this.user.username ?? '',
				ip: this.requestIp ?? '',
				useragent: this.request.headers.get('user-agent') ?? '',
			})(Settings.resetValueById, settingId);
		});

		(await Promise.all(promises)).forEach((value, index) => {
			if (value?.modifiedCount) {
				void notifyOnSettingChangedById(settingsIds[index]);
			}
		});

		return API.v1.success();
	},
);
