import { Message, ClientSafeError } from '@rocket.chat/core-services';
import type { IMessage, IThreadMainMessage, MessageUrl } from '@rocket.chat/core-typings';
import { MessageTypes } from '@rocket.chat/message-types';
import { Messages, Users, Rooms, Subscriptions } from '@rocket.chat/models';
import {
	ajv,
	isChatDeleteProps,
	isChatGetDeletedMessagesProps,
	isChatGetDiscussionsProps,
	isChatGetMentionedMessagesProps,
	isChatGetMessageProps,
	isChatGetMessagesProps,
	isChatGetPinnedMessagesProps,
	isChatGetStarredMessagesProps,
	isChatGetThreadMessagesProps,
	isChatGetThreadsListProps,
	isChatGetURLPreviewProps,
	isChatIgnoreUserProps,
	isChatPostMessageProps,
	isChatReactProps,
	isChatReportMessageProps,
	isChatSearchProps,
	isChatSendMessageProps,
	isChatSyncMessagesProps,
	isChatSyncThreadMessagesProps,
	isChatSyncThreadsListProps,
	isChatUpdateProps,
	paginatedResponseProperties,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateNotFoundErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import { escapeRegExp } from '@rocket.chat/tools';

import { roomAccessAttributes } from '../../lib/authorization';
import { canAccessRoomAsync, canAccessRoomIdAsync, canAccessRoomIdsAsync } from '../../lib/authorization/canAccessRoom';
import { hasPermissionAsync } from '../../lib/authorization/hasPermission';
import { callbacks } from '../../lib/callbacks';
import { applyAirGappedRestrictionsValidation } from '../../lib/cloud/license/airGappedRestrictionsWrapper';
import { apiDeprecationLogger } from '../../lib/deprecationWarningLogger';
import { deleteMessageValidatingPermission } from '../../lib/messages/deleteMessage';
import { processWebhookMessage } from '../../lib/messages/processWebhookMessage';
import { pinMessage, unpinMessage } from '../../lib/messaging/pins/pinMessage';
import { executeSetReaction } from '../../lib/messaging/reactions/setReaction';
import { starMessage } from '../../lib/messaging/stars/starMessage';
import { readThread } from '../../lib/messaging/threads/functions';
import { reportMessage } from '../../lib/moderation/reportMessage';
import { normalizeMessagesForUser } from '../../lib/utils/lib/normalizeMessagesForUser';
import { followMessage } from '../../meteor-methods/messages/followMessage';
import { getSingleMessage } from '../../meteor-methods/messages/getSingleMessage';
import { messageSearch } from '../../meteor-methods/messages/messageSearch';
import { executeSendMessage } from '../../meteor-methods/messages/sendMessage';
import { unfollowMessage } from '../../meteor-methods/messages/unfollowMessage';
import { executeUpdateMessage } from '../../meteor-methods/messages/updateMessage';
import { ignoreUser } from '../../meteor-methods/users/ignoreUser';
import { getMessageHistory } from '../../publications/messages';
import { settings } from '../../settings';
import { API } from '../api';
import { applyBreakingChanges, type ExtractRoutesFromAPI } from '../ApiClass';
import { assertValidMessageBlocks } from '../lib/assertValidMessageBlocks';
import { getPaginationItems } from '../lib/getPaginationItems';
import { findDiscussionsFromRoom, findMentionedMessages, findStarredMessages } from '../lib/messages';
import { removeAttachmentMarkdown } from '../lib/removeAttachmentMarkdown';
import { splitSendMessageFields } from '../lib/splitSendMessageFields';

const MAX_REPORTED_UNSUPPORTED_FIELDS = 10;
const MAX_REPORTED_FIELD_NAME_LENGTH = 64;

type ChatStarMessageLocal = {
	messageId: IMessage['_id'];
};

type ChatUnstarMessageLocal = {
	messageId: IMessage['_id'];
};

const ChatStarMessageLocalSchema = {
	type: 'object',
	properties: {
		messageId: {
			type: 'string',
			minLength: 1,
		},
	},
	required: ['messageId'],
	additionalProperties: false,
};

const ChatUnstarMessageLocalSchema = {
	type: 'object',
	properties: {
		messageId: {
			type: 'string',
			minLength: 1,
		},
	},
	required: ['messageId'],
	additionalProperties: false,
};

type ChatFollowMessageLocal = {
	mid: string;
};

const ChatFollowMessageLocalSchema = {
	type: 'object',
	properties: {
		mid: {
			type: 'string',
			minLength: 1,
		},
	},
	required: ['mid'],
	additionalProperties: false,
};

type ChatUnfollowMessageLocal = {
	mid: string;
};

const ChatUnfollowMessageLocalSchema = {
	type: 'object',
	properties: {
		mid: {
			type: 'string',
			minLength: 1,
		},
	},
	required: ['mid'],
	additionalProperties: false,
};

const isChatStarMessageLocalProps = ajv.compile<ChatStarMessageLocal>(ChatStarMessageLocalSchema);

const isChatUnstarMessageLocalProps = ajv.compile<ChatUnstarMessageLocal>(ChatUnstarMessageLocalSchema);

const isChatFollowMessageLocalProps = ajv.compile<ChatFollowMessageLocal>(ChatFollowMessageLocalSchema);

const isChatUnfollowMessageLocalProps = ajv.compile<ChatUnfollowMessageLocal>(ChatUnfollowMessageLocalSchema);

type ChatPinMessage = {
	messageId: IMessage['_id'];
};

type ChatUnpinMessage = {
	messageId: IMessage['_id'];
};

const ChatPinMessageSchema = {
	type: 'object',
	properties: {
		messageId: {
			type: 'string',
			minLength: 1,
		},
	},
	required: ['messageId'],
	additionalProperties: false,
};

const ChatUnpinMessageSchema = {
	type: 'object',
	properties: {
		messageId: {
			type: 'string',
			minLength: 1,
		},
	},
	required: ['messageId'],
	additionalProperties: false,
};

const isChatPinMessageProps = ajv.compile<ChatPinMessage>(ChatPinMessageSchema);

const isChatUnpinMessageProps = ajv.compile<ChatUnpinMessage>(ChatUnpinMessageSchema);

type ChatReadThread = {
	tmid: IMessage['_id'];
};

const ChatReadThreadSchema = {
	type: 'object',
	properties: {
		tmid: {
			type: 'string',
			minLength: 1,
		},
	},
	required: ['tmid'],
	additionalProperties: false,
};

const isChatReadThreadProps = ajv.compile<ChatReadThread>(ChatReadThreadSchema);

const chatEndpoints = API.v1
	.post(
		'chat.pinMessage',
		{
			summary: 'Pin Message',
			tags: ['Chat'],
			description: `<a href='https://docs.rocket.chat/docs/message-actions#pin-messages' target='_blank'>Pin</a> a chat message to the channel.

### Changelog
| Version      | Description | 
| ------------ | ------------|
| 0.59.0       | Added       |`,
			examples: {
				body: {
					Example: {
						value: {
							messageId: '7aDSXtjMA3KPLxLjt',
						},
					},
				},
				response: {
					200: {
						'Example 1': {
							value: {
								message: {
									_id: '651f23c0a2f73c7460e18d1a',
									t: 'message_pinned',
									rid: '6GFJ3tbmHiyHbahmC',
									ts: '2023-10-05T20:59:44.503Z',
									msg: '',
									u: {
										_id: '5fRTXMt7DMJbpPJfh',
										username: 'test.test',
										name: 'Testtest',
									},
									groupable: false,
									attachments: [
										{
											text: 'hola',
											author_name: 'roxie',
											author_icon: '/avatar/roxie',
											ts: '2023-10-05T20:30:51.052Z',
											attachments: [],
										},
									],
									_updatedAt: '2023-10-05T20:59:44.521Z',
								},
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'The required "messageId" param is missing. [error-messageid-param-not-provided]',
								errorType: 'error-messageid-param-not-provided',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: 'The provided "messageId" does not match any existing message. [error-message-not-found]',
								errorType: 'error-message-not-found',
							},
						},
					},
				},
			},
			authRequired: true,
			body: isChatPinMessageProps,
			response: {
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				200: ajv.compile<{ message: IMessage }>({
					type: 'object',
					properties: {
						message: { $ref: '#/components/schemas/IMessage' },
						success: {
							type: 'boolean',
							enum: [true],
						},
					},
					required: ['message', 'success'],
					additionalProperties: false,
				}),
			},
		},
		async function action() {
			const msg = await Messages.findOneById(this.bodyParams.messageId);

			if (!msg) {
				throw new ClientSafeError('error-message-not-found', 'The provided "messageId" does not match any existing message.');
			}

			const pinnedMessage = await pinMessage(msg, this.userId);

			const [message] = await normalizeMessagesForUser([pinnedMessage], this.userId);

			return API.v1.success({
				message,
			});
		},
	)
	.post(
		'chat.unPinMessage',
		{
			summary: 'Unpin a message',
			tags: ['Chat'],
			description: `Remove a pinned message from the channel.

### Changelog
| Version      | Description | 
| -------------| ------------|
| 0.59.0       | Added       |`,
			examples: {
				body: {
					Example: {
						value: {
							messageId: '7aDSXtjMA3KPLxLjt',
						},
					},
				},
				response: {
					400: {
						'Missing Parameter': {
							value: {
								success: false,
								error: 'The required "messageId" param is missing. [error-messageid-param-not-provided]',
								errorType: 'error-messageid-param-not-provided',
							},
						},
						'Invalid Parameter': {
							value: {
								success: false,
								error: 'The provided "messageId" does not match any existing message. [error-message-not-found]',
								errorType: 'error-message-not-found',
							},
						},
					},
				},
			},
			authRequired: true,
			body: isChatUnpinMessageProps,
			response: {
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				200: ajv.compile<void>({
					type: 'object',
					properties: {
						success: {
							type: 'boolean',
							enum: [true],
						},
					},
					required: ['success'],
					additionalProperties: false,
				}),
			},
		},

		async function action() {
			const msg = await Messages.findOneById(this.bodyParams.messageId);

			if (!msg) {
				throw new ClientSafeError('error-message-not-found', 'The provided "messageId" does not match any existing message.');
			}

			await unpinMessage(this.userId, msg);

			return API.v1.success();
		},
	)
	.post(
		'chat.readThread',
		{
			summary: 'Mark Thread as Read',
			tags: ['Chat'],
			description: `Marks a single thread as read for the authenticated user and removes it from the unread thread list in the user's subscription.

Use this endpoint when you need to mark one thread as read. The \`subscriptions.read\` endpoint operates on an entire room and cannot identify a single thread.

This endpoint replaces the \`readThreads\` realtime method, which was removed in 9.0.0.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|9.0.0   | Returns \`403\` with \`errorType: error-forbidden\` instead of \`400\` when the request is refused.       |
|8.8.0            | Added       |`,
			examples: {
				body: {
					Example: {
						value: {
							tmid: '7aDSXtjMA3KPLxLjt',
						},
					},
				},
				response: {
					400: {
						'Invalid message': {
							value: {
								success: false,
								error: 'Invalid Message [error-invalid-message]',
								errorType: 'error-invalid-message',
							},
						},
						'Room not found': {
							value: {
								success: false,
								error: 'This room does not exist [error-room-does-not-exist]',
								errorType: 'error-room-does-not-exist',
							},
						},
					},
					403: {
						'Threads disabled': {
							value: {
								success: false,
								error: 'Threads Disabled [error-not-allowed]',
								errorType: 'error-forbidden',
							},
						},
						'Room access denied': {
							value: {
								success: false,
								error: 'Not Allowed [error-not-allowed]',
								errorType: 'error-forbidden',
							},
						},
					},
				},
			},
			authRequired: true,
			rateLimiterOptions: { numRequestsAllowed: 20, intervalTimeInMS: 10000 },
			body: isChatReadThreadProps,
			response: {
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				200: ajv.compile<void>({
					type: 'object',
					properties: {
						success: {
							type: 'boolean',
							enum: [true],
						},
					},
					required: ['success'],
					additionalProperties: false,
				}),
			},
		},
		async function action() {
			if (!settings.get<boolean>('Threads_enabled')) {
				throw new ClientSafeError('error-not-allowed', 'Threads Disabled');
			}

			const { tmid } = this.bodyParams;

			const thread = await Messages.findOneById(tmid, { projection: { rid: 1 } });
			if (!thread?.rid) {
				throw new ClientSafeError('error-invalid-message', 'Invalid Message');
			}

			const [user, room] = await Promise.all([
				Users.findOneById(this.userId),
				Rooms.findOneById(thread.rid, { projection: { ...roomAccessAttributes, t: 1, _id: 1 } }),
			]);

			if (!room) {
				throw new ClientSafeError('error-room-does-not-exist', 'This room does not exist');
			}

			if (!user || !(await canAccessRoomAsync(room, user))) {
				throw new ClientSafeError('error-not-allowed', 'Not Allowed');
			}

			await callbacks.run('beforeReadMessages', room._id, user._id);
			await readThread({ user, room, tmid });

			return API.v1.success();
		},
	)
	.post(
		'chat.update',
		{
			summary: 'Update Message',
			tags: ['Chat'],
			description: `Update a specific message.

### Changelog
| Version      | Description | 
| ---------------- | ------------|
| 6.12.0           | Fixed \`customFields\` not updating if \`text\` was unchanged |
| 6.4.0            | Add previewUrls param       |        
| 0.49.0           | Added       |`,
			examples: {
				body: {
					Example: {
						value: {
							roomId: '64f0f82c2c26843a68c1f7ba',
							msgId: 'vzGBzSwy6jJQDwtZe',
							text: 'Updated list of links! https://google.com https://hola.org/ https://www.usepayday.com/ https://www.getbumpa.com/ https://www.atlassian.com/software/jira http://localhost:3000/',
							previewUrls: ['https://google.com', 'http://localhost:3000/'],
						},
					},
				},
				response: {
					200: {
						Example: {
							value: {
								message: {
									_id: 'vzGBzSwy6jJQDwtZe',
									rid: '64f0f82c2c26843a68c1f7ba',
									msg: 'Updated list of links! https://google.com https://hola.org/ https://www.usepayday.com/ https://www.getbumpa.com/ https://www.atlassian.com/software/jira http://localhost:3000/',
									ts: '2023-09-20T17:27:59.945Z',
									u: {
										_id: 'rbAXPnMktTFbNpwtJ',
										username: 'roxie',
										name: 'test test',
									},
									_updatedAt: '2023-09-20T22:22:45.793Z',
									urls: [
										{
											url: 'https://google.com',
											meta: {},
										},
										{
											url: 'https://hola.org/',
											meta: {},
											ignoreParse: true,
										},
										{
											url: 'https://www.atlassian.com/software/jira',
											meta: {},
											ignoreParse: true,
										},
										{
											url: 'http://localhost:3000/',
											meta: {},
										},
									],
									mentions: [],
									channels: [],
									md: [
										{
											type: 'PARAGRAPH',
											value: [
												{
													type: 'PLAIN_TEXT',
													value: 'Updated list of links!',
												},
												{
													type: 'LINK',
													value: {
														src: {
															type: 'PLAIN_TEXT',
															value: 'https://google.com',
														},
														label: [
															{
																type: 'PLAIN_TEXT',
																value: 'https://google.com',
															},
														],
													},
												},
												{
													type: 'PLAIN_TEXT',
													value: '',
												},
												{
													type: 'LINK',
													value: {
														src: {
															type: 'PLAIN_TEXT',
															value: 'https://hola.org/',
														},
														label: [
															{
																type: 'PLAIN_TEXT',
																value: 'https://hola.org/',
															},
														],
													},
												},
												{
													type: 'PLAIN_TEXT',
													value: '',
												},
												{
													type: 'LINK',
													value: {
														src: {
															type: 'PLAIN_TEXT',
															value: 'https://www.atlassian.com/software/jira',
														},
														label: [
															{
																type: 'PLAIN_TEXT',
																value: 'https://www.atlassian.com/software/jira',
															},
														],
													},
												},
												{
													type: 'PLAIN_TEXT',
													value: '',
												},
												{
													type: 'LINK',
													value: {
														src: {
															type: 'PLAIN_TEXT',
															value: 'http://localhost:3000/',
														},
														label: [
															{
																type: 'PLAIN_TEXT',
																value: 'http://localhost:3000/',
															},
														],
													},
												},
											],
										},
									],
									editedAt: '2023-09-20T22:22:45.737Z',
									editedBy: {
										_id: 'rbAXPnMktTFbNpwtJ',
										username: 'roxie',
									},
								},
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'The required "messageId" param is missing. [error-messageid-param-not-provided]',
								errorType: 'error-messageid-param-not-provided',
							},
						},
					},
				},
			},
			authRequired: true,
			body: isChatUpdateProps,
			response: {
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				200: ajv.compile<{ message: IMessage }>({
					type: 'object',
					properties: {
						message: { $ref: '#/components/schemas/IMessage' },
						success: {
							type: 'boolean',
							enum: [true],
						},
					},
					required: ['message', 'success'],
					additionalProperties: false,
				}),
			},
		},
		async function action() {
			const { bodyParams } = this;

			const msg = await Messages.findOneById(bodyParams.msgId);

			// Ensure the message exists
			if (!msg) {
				return API.v1.failure(`No message found with the id of "${bodyParams.msgId}".`);
			}

			if (bodyParams.roomId !== msg.rid) {
				return API.v1.failure('The room id provided does not match where the message is from.');
			}

			const hasContent = 'content' in bodyParams;

			if (hasContent && msg.t !== 'e2e') {
				return API.v1.failure('Only encrypted messages can have content updated.');
			}

			const updateData: Parameters<typeof executeUpdateMessage> = [
				this.userId,
				hasContent
					? {
							_id: msg._id,
							rid: msg.rid,
							content: bodyParams.content,
							...(bodyParams.e2eMentions && { e2eMentions: bodyParams.e2eMentions }),
						}
					: {
							_id: msg._id,
							rid: msg.rid,
							msg: bodyParams.text,
							...(bodyParams.customFields && { customFields: bodyParams.customFields }),
						},
				'previewUrls' in bodyParams ? bodyParams.previewUrls : undefined,
			];

			// Permission checks are already done in the updateMessage method, so no need to duplicate them
			await applyAirGappedRestrictionsValidation(() => executeUpdateMessage(...updateData));

			const updatedMessage = await Messages.findOneById(msg._id);
			const [message] = await normalizeMessagesForUser(updatedMessage ? [updatedMessage] : [], this.userId);

			return API.v1.success({
				message,
			});
		},
	)
	.post(
		'chat.starMessage',
		{
			summary: 'Star Message',
			tags: ['Chat'],
			description: `<a href='https://docs.rocket.chat/docs/message-actions#star-messages' target='_blank'>Star</a> a message.

### Changelog
| Version      | Description | 
| ------------ | ------------|
| 0.59.0       | Added       |`,
			examples: {
				body: {
					Example: {
						value: {
							messageId: '7aDSXtjMA3KPLxLjt',
						},
					},
				},
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'The required "messageId" param is required. [error-messageid-param-not-provided]',
								errorType: 'error-messageid-param-not-provided',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: 'The provided "messageId" does not match any existing message. [error-message-not-found]',
								errorType: 'error-message-not-found',
							},
						},
					},
				},
			},
			authRequired: true,
			body: isChatStarMessageLocalProps,
			response: {
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				200: ajv.compile<void>({
					type: 'object',
					properties: {
						success: {
							type: 'boolean',
							enum: [true],
						},
					},
					required: ['success'],
					additionalProperties: false,
				}),
			},
		},
		async function action() {
			const msg = await Messages.findOneById(this.bodyParams.messageId);

			if (!msg) {
				throw new ClientSafeError('error-message-not-found', 'The provided "messageId" does not match any existing message.');
			}

			await starMessage(this.user, {
				_id: msg._id,
				rid: msg.rid,
				starred: true,
			});

			return API.v1.success();
		},
	)
	.post(
		'chat.unStarMessage',
		{
			summary: 'Unstar Message',
			tags: ['Chat'],
			description: `Unstar a message.

### Changelog
| Version      | Description | 
| ---------------- | ------------|
| 0.59.0           | Added       |`,
			examples: {
				body: {
					Example: {
						value: {
							messageId: '7aDSXtjMA3KPLxLjt',
						},
					},
				},
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'The required "messageId" param is required. [error-messageid-param-not-provided]',
								errorType: 'error-messageid-param-not-provided',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: 'The provided "messageId" does not match any existing message. [error-message-not-found]',
								errorType: 'error-message-not-found',
							},
						},
					},
				},
			},
			authRequired: true,
			body: isChatUnstarMessageLocalProps,
			response: {
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				200: ajv.compile<void>({
					type: 'object',
					properties: {
						success: {
							type: 'boolean',
							enum: [true],
						},
					},
					required: ['success'],
					additionalProperties: false,
				}),
			},
		},
		async function action() {
			const msg = await Messages.findOneById(this.bodyParams.messageId);

			if (!msg) {
				throw new ClientSafeError('error-message-not-found', 'The provided "messageId" does not match any existing message.');
			}

			await starMessage(this.user, {
				_id: msg._id,
				rid: msg.rid,
				starred: false,
			});

			return API.v1.success();
		},
	)
	.post(
		'chat.followMessage',
		{
			summary: 'Follow Message',
			tags: ['Chat'],
			description: `Follow a message to receive notifications.

### Changelog
| Version      | Description | 
| ---------------- | ------------|
| 8.9.0            | Changed the rate limit to 5 requests every 5 seconds per client IP address. |
| 1.0.0            | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							mid: '7aDSXtjMA3KPLxLjt',
						},
					},
				},
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								error: '[The required "mid" body param is missing.]',
								errorType: 'The required "mid" body param is missing.',
							},
						},
						'Invalid message ID': {
							value: {
								success: false,
								error: 'Invalid message [error-invalid-message]',
								errorType: 'error-invalid-message',
								details: {
									method: 'followMessage',
								},
							},
						},
					},
				},
			},
			authRequired: true,
			rateLimiterOptions: { numRequestsAllowed: 5, intervalTimeInMS: 5000 },
			body: isChatFollowMessageLocalProps,
			response: {
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				200: ajv.compile<void>({
					type: 'object',
					properties: {
						success: {
							type: 'boolean',
							enum: [true],
						},
					},
					required: ['success'],
					additionalProperties: false,
				}),
			},
		},
		async function action() {
			const { mid } = this.bodyParams;

			if (!mid) {
				throw new ClientSafeError('The required "mid" body param is missing.');
			}

			await followMessage(this.user, { mid });

			return API.v1.success();
		},
	)
	.post(
		'chat.unfollowMessage',
		{
			summary: 'Unfollow Message',
			tags: ['Chat'],
			description: `Unfollow a message.

### Changelog
| Version      | Description | 
| ---------------- | ------------|
| 8.9.0            | Changed the rate limit to 5 requests every 5 seconds per client IP address. |
| 1.0.0            | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							mid: '7aDSXtjMA3KPLxLjt',
						},
					},
				},
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								error: '[The required "mid" body param is missing.]',
								errorType: 'The required "mid" body param is missing.',
							},
						},
						'Invalid message ID': {
							value: {
								success: false,
								error: 'Invalid message [error-invalid-message]',
								errorType: 'error-invalid-message',
								details: {
									method: 'unfollowMessage',
								},
							},
						},
					},
				},
			},
			authRequired: true,
			rateLimiterOptions: { numRequestsAllowed: 5, intervalTimeInMS: 5000 },
			body: isChatUnfollowMessageLocalProps,
			response: {
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				200: ajv.compile<void>({
					type: 'object',
					properties: {
						success: {
							type: 'boolean',
							enum: [true],
						},
					},
					required: ['success'],
					additionalProperties: false,
				}),
			},
		},
		async function action() {
			const { mid } = this.bodyParams;

			if (!mid) {
				throw new ClientSafeError('The required "mid" body param is missing.');
			}

			await unfollowMessage(this.user, { mid });

			return API.v1.success();
		},
	)
	.post(
		'chat.react',
		{
			summary: 'React to Message',
			tags: ['Chat'],
			description: `React or unreact to a chat message.

### Changelog
| Version      | Description | 
| ---------------- | ------------|
|0.64.0            | Added parameter "shouldReact" to make endpoint work like a setter|
|0.63.0            | Emoji has to exist                                               |
|0.62.2            |Added                                                             |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							messageId: '7aDSXtjMA3KPLxLjt',
							emoji: 'smile',
							shouldReact: true,
						},
					},
				},
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'The required "messageId" param is missing. [error-messageid-param-not-provided]',
								errorType: 'error-messageid-param-not-provided',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: 'The provided "messageId" does not match any existing message. [error-message-not-found]',
								errorType: 'error-message-not-found',
							},
						},
					},
				},
			},
			authRequired: true,
			body: isChatReactProps,
			response: {
				200: ajv.compile<void>({
					type: 'object',
					properties: {
						success: {
							type: 'boolean',
							enum: [true],
						},
					},
					required: ['success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const msg = await Messages.findOneById(this.bodyParams.messageId);

			if (!msg) {
				throw new ClientSafeError('error-message-not-found', 'The provided "messageId" does not match any existing message.');
			}

			const emoji = 'emoji' in this.bodyParams ? this.bodyParams.emoji : (this.bodyParams as { reaction: string }).reaction;

			if (!emoji) {
				throw new ClientSafeError('error-emoji-param-not-provided', 'The required "emoji" param is missing.');
			}

			await executeSetReaction(this.userId, emoji, msg, this.bodyParams.shouldReact);

			return API.v1.success();
		},
	)
	.post(
		'chat.reportMessage',
		{
			summary: 'Report Message',
			tags: ['Chat'],
			description: `<a href='https://docs.rocket.chat/docs/message-actions#report-a-message-or-user' target='_blank'>Report</a> a specific message.

### Changelog
| Version      | Description | 
| ---------------- | ------------|
| 0.64.0           | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							messageId: '7aDSXtjMA3KPLxLjt',
							description: 'test',
						},
					},
				},
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'messageId' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: "must have required property 'description' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			authRequired: true,
			body: isChatReportMessageProps,
			response: {
				200: ajv.compile<void>({
					type: 'object',
					properties: {
						success: {
							type: 'boolean',
							enum: [true],
						},
					},
					required: ['success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const { messageId, description } = this.bodyParams;

			await reportMessage(messageId, description, this.userId);

			return API.v1.success();
		},
	)
	.post(
		'chat.delete',
		{
			summary: 'Delete Chat Message',
			tags: ['Chat'],
			description: `Delete a chat message. Users can delete messages only in the following cases:
  * The **Allow Message Deleting** setting is enabled in the workspace's **Message** settings.
  * If the **Block Message Deleting After (n) Minutes** message setting has a non-zero value, the \`bypass-time-limit-edit-and-delete\` permission is required to delete messages after the defined time limit.
  * In read-only rooms, the \`post-readonly\` permission is required to delete messages, or the user must be unmuted.
  * The \`delete-own-message\` permission is required to delete users' own messages.
  * The \`delete-message\` permission is required for users to delete messages from other users.

You can delete a message by its \`roomId\` and \`msgId\`, or delete a message by its \`fileId\` to remove the message that holds an uploaded file.

### Changelog
| Version      | Description |
| ---------------- | ------------|
| 8.6.0            | Added \`fileId\` to delete a message by the file it contains. |
| 0.48.0           | Added       |`,
			examples: {
				body: {
					'Delete by message': {
						value: {
							roomId: 'ByehQjC44FwMeiLbX',
							msgId: '7aDSXtjMA3KPLxLjt',
							asUser: false,
						},
					},
					'Delete by file': {
						value: {
							fileId: '9aFcj4XmgQ7eYpLbT',
						},
					},
				},
				response: {
					200: {
						Example: {
							value: {
								_id: 'jEnjsxuoDJamGjbH2',
								ts: '1696533809813',
								message: {
									_id: 'jEnjsxuoDJamGjbH2',
									rid: '6GFJ3tbmHiyHbahmC',
									u: {
										_id: '5fRTXMt7DMJbpPJfh',
										username: 'test.test',
										name: 'Testtest',
									},
								},
								success: true,
							},
						},
					},
					400: {
						'Invalid Message ID': {
							value: {
								success: false,
								error: 'No message found with the id of \\"MvHcX2WKSrmdArmktz\\".',
							},
						},
					},
				},
			},
			authRequired: true,
			body: isChatDeleteProps,
			response: {
				200: ajv.compile<{ _id?: string; ts?: string; message?: Pick<IMessage, '_id' | 'rid' | 'u'> }>({
					type: 'object',
					properties: {
						_id: { type: 'string' },
						ts: { type: 'string' },
						message: {
							type: 'object',
							properties: {
								_id: { type: 'string' },
								rid: { type: 'string' },
								u: { type: 'object' },
							},
							required: ['_id', 'rid', 'u'],
							additionalProperties: true,
						},
						success: { type: 'boolean', enum: [true] },
					},
					required: ['success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			// Deleting by fileId resolves the message that references the file and deletes it.
			// An orphan upload (a file with no associated message) is not deletable through this
			// endpoint and intentionally returns a failure below.
			const msg =
				'fileId' in this.bodyParams
					? await Messages.getMessageByFileId(this.bodyParams.fileId)
					: await Messages.findOneById(this.bodyParams.msgId, { projection: { u: 1, rid: 1 } });

			if (!msg) {
				if ('fileId' in this.bodyParams) {
					return API.v1.failure(`No message found with the file id: "${this.bodyParams.fileId}".`);
				}
				return API.v1.failure(`No message found with the id of "${this.bodyParams.msgId}".`);
			}

			if ('roomId' in this.bodyParams && this.bodyParams.roomId !== msg.rid) {
				return API.v1.failure('The room id provided does not match where the message is from.');
			}

			if (this.bodyParams.asUser && msg.u._id !== this.userId && !(await hasPermissionAsync(this.user, 'force-delete-message', msg.rid))) {
				return API.v1.forbidden('You must have the permission "force-delete-message" to delete other\'s message as them');
			}

			const userId = this.bodyParams.asUser ? msg.u._id : this.userId;
			const user = await Users.findOneById(userId, { projection: { _id: 1 } });

			if (!user) {
				return API.v1.failure('User not found');
			}

			await deleteMessageValidatingPermission(msg, user._id);

			return API.v1.success({
				_id: msg._id,
				ts: Date.now().toString(),
				message: { _id: msg._id, rid: msg.rid, u: msg.u },
			});
		},
	)
	.get(
		'chat.syncMessages',
		{
			summary: 'Sync Messages',
			tags: ['Chat'],
			description: `List updated and deleted messages in a room. Use \`lastUpdate\` to retrieve changes made after a specific date. To limit the results to messages originally sent at or after a specific date, use \`fromTs\` together with \`lastUpdate\`.

You can also paginate updated or deleted messages with the \`next\`, \`previous\`, and \`type\` parameters. This endpoint replaces the \`loadMissedMessages\` method, which was removed in 9.0.0.
### Changelog
| Version      | Description | 
| ------------ | ------------|
| 8.8.0        | Added the \`fromTs\` parameter. |
| 1.0.0        | Added       |`,
			examples: {
				query: {
					roomId: '6GFJ3tbmHiyHbahmC',
					count: 50,
					lastUpdate: '2019-04-16T18:30:46.669Z',
					fromTs: '2019-04-01T00:00:00.000Z',
				},
				response: {
					200: {
						Example: {
							value: {
								result: {
									updated: [
										{
											_id: 'ak3WdaLbf4P7ZW3wQ',
											rid: '5qW6ssMFyzWjJev69',
											u: {
												_id: 'FWfHnJmcudrCagGDX',
												username: '555192857993',
												name: '555192857993',
											},
											msg: 'teste',
											ts: '2021-09-24T19:19:47.911Z',
											_updatedAt: '2021-09-24T19:19:48.048Z',
											alias: 'mauricio pretto',
											token: 'do554ryecscmfrrxyxpvm',
											unread: true,
											urls: [],
											mentions: [],
											channels: [],
											md: [
												{
													type: 'PARAGRAPH',
													value: [
														{
															type: 'PLAIN_TEXT',
															value: 'teste',
														},
													],
												},
											],
										},
										{
											_id: '2ttrNPABcCKbsbEtB',
											t: 'livechat-started',
											msg: '',
											groupable: false,
											ts: '2021-09-24T19:19:46.523Z',
											u: {
												_id: 'FWfHnJmcudrCagGDX',
												username: '555192857993',
												name: '555192857993',
											},
											rid: '5qW6ssMFyzWjJev69',
											unread: true,
											_updatedAt: '2021-09-24T19:19:46.691Z',
											urls: [],
											mentions: [],
											channels: [],
										},
									],
									deleted: [],
								},
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'The required "roomId" query param is missing [error-param-required]',
								errorType: 'error-param-required',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: 'The "type" or "lastUpdate" parameters must be provided [error-param-required]',
								errorType: 'error-param-required',
							},
						},
						'Example 3': {
							value: {
								success: false,
								error: 'The "lastUpdate" query parameter must be a valid date [error-lastUpdate-param-invalid]',
								errorType: 'error-lastUpdate-param-invalid',
							},
						},
						'Example 4': {
							value: {
								success: false,
								error: 'The "fromTs" parameter can only be used together with "lastUpdate" [error-fromTs-requires-lastUpdate]',
								errorType: 'error-fromTs-requires-lastUpdate',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				roomId: 'The room ID.',
				count:
					'The number of items to return.  Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				lastUpdate: 'The date and time after which message updates and deletions should be returned.',
				fromTs:
					'The inclusive date and time boundary for the original message timestamp. Only messages originally sent at or after this date are considered. You must use this parameter together with `lastUpdate`.',
				next: 'The cursor returned in `result.cursor.next` to retrieve the next page. Use either `next` or `previous`.',
				previous: 'The cursor returned in `result.cursor.previous` to retrieve the previous page. Use either `next` or `previous`.',
				type: 'The message change type to retrieve when using cursor pagination. This parameter is required with `next` or `previous`.',
			},
			authRequired: true,
			query: isChatSyncMessagesProps,
			response: {
				200: ajv.compile<{
					result: {
						updated: IMessage[];
						deleted: { _id: string; _deletedAt: string }[];
						cursor?: { next: string | null; previous: string | null };
					};
				}>({
					type: 'object',
					properties: {
						result: {
							type: 'object',
							properties: {
								updated: { type: 'array', items: { $ref: '#/components/schemas/IMessage' } },
								deleted: {
									type: 'array',
									items: {
										type: 'object',
										properties: {
											_id: { type: 'string' },
											_deletedAt: { type: 'string', format: 'date-time' },
										},
										required: ['_id', '_deletedAt'],
										additionalProperties: false,
									},
								},
								cursor: {
									type: 'object',
									properties: {
										next: { type: ['string', 'null'] },
										previous: { type: ['string', 'null'] },
									},
								},
							},
							required: ['updated', 'deleted'],
							additionalProperties: false,
						},
						success: { type: 'boolean', enum: [true] },
					},
					required: ['result', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const { roomId, lastUpdate, fromTs, count, next, previous, type } = this.queryParams;

			if (!roomId) {
				throw new ClientSafeError('error-param-required', 'The required "roomId" query param is missing');
			}

			if (!lastUpdate && !type) {
				throw new ClientSafeError('error-param-required', 'The "type" or "lastUpdate" parameters must be provided');
			}

			if (lastUpdate && isNaN(Date.parse(lastUpdate))) {
				throw new ClientSafeError('error-lastUpdate-param-invalid', 'The "lastUpdate" query parameter must be a valid date');
			}

			const getMessagesQuery = {
				...(lastUpdate && { lastUpdate: new Date(lastUpdate) }),
				...(fromTs && { fromTs: new Date(fromTs) }),
				...(next && { next }),
				...(previous && { previous }),
				...(count && { count }),
				...(type && { type }),
			};

			const result = await getMessageHistory(roomId, this.userId, getMessagesQuery);

			if (!result) {
				return API.v1.failure();
			}

			return API.v1.success({
				result: {
					updated: 'updated' in result ? await normalizeMessagesForUser(result.updated, this.userId) : [],
					deleted:
						'deleted' in result
							? result.deleted.map((msg) => ({
									_id: msg._id,
									_deletedAt:
										'_deletedAt' in msg && msg._deletedAt instanceof Date ? msg._deletedAt.toISOString() : new Date().toISOString(),
								}))
							: [],
					cursor: 'cursor' in result ? result.cursor : undefined,
				},
			});
		},
	)
	.get(
		'chat.getMessage',
		{
			summary: 'Get Message',
			tags: ['Chat'],
			description: `Get a single chat message. You must have permission to access the room where the message resides.

### Changelog
| Version      | Description | 
| ------------ | ------------|
| 0.47.0       | Added       |`,
			examples: {
				query: {
					msgId: '7aDSXtjMA3KPLxLjt',
				},
				response: {
					200: {
						Success: {
							value: {
								message: {
									_id: 'CeXwh5eBbdrtvnqG6',
									rid: 'agh2Sucgb54RQ8dDo',
									msg: 's',
									ts: '2018-10-05T13:48:21.616Z',
									u: {
										_id: 'KPkEYwKKBKZnEEPpt',
										username: 'marc.pow',
										name: 'Marc Pow',
									},
									_updatedAt: '2018-10-05T13:48:49.535Z',
									reactions: {
										':frowning2:': {
											usernames: ['marcos.defendi'],
										},
									},
									mentions: [],
									channels: [],
									starred: {
										_id: 'KPkEYwKKBKZnEEPpt',
									},
								},
								count: 2,
								offset: 0,
								total: 2,
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'The "msgId" query parameter must be provided.',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				msgId: 'The message ID.',
			},
			authRequired: true,
			query: isChatGetMessageProps,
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
			},
		},
		async function action() {
			if (!this.queryParams.msgId) {
				return API.v1.failure('The "msgId" query parameter must be provided.');
			}

			const msg = await getSingleMessage(this.userId, this.queryParams.msgId);

			if (!msg) {
				return API.v1.failure();
			}

			const [message] = await normalizeMessagesForUser([msg], this.userId);

			return API.v1.success({
				message,
			});
		},
	)
	.post(
		'chat.postMessage',
		{
			summary: 'Post Message',
			tags: ['Chat'],
			description: `Send messages to channels or users on your workspace.

**Note**: You can only send the \`alias\` and \`avatar\` properties if your user has the \`message-impersonate\` (**Impersonate other users**) permission. By default, only the \`bot\` and \`app\` roles have this permission.

The server removes markdown trees (\`md\` and \`descriptionMd\`) from \`attachments\` before it saves the message. It does not generate a new \`md\` for the attachment.

The request body accepts only the top-level properties listed here. Any other property, such as \`blocks\` or a message field that only the server sets (for example \`pinned\`, \`u\`, or \`ts\`), fails. To send blocks, use \`chat.sendMessage\`.

### Change Log
| Version | Description |
| ------- |---------------------------------------------------------------------------- |
| 9.0.0   | Stripped \`md\` and \`descriptionMd\` from \`attachments\` before saving the message. |
| 6.8.0   | Added custom fields to messages.                                             |
| 6.2.0   | Rejected request body properties that are not listed.                        |
| 2.4.0   | Added validation on user's identity                                          |
| 0.49.0  | The \`channel\` can now be a room's id.                                        |
| 0.48.0  | Information about the sent message is now returned.                          |
| 0.17.0  | Messages aren't always processed as from BOT and urls are parsed by default. |
| 0.14.0  | Internally using \`processWebhookMessage\` which enabled more features.        |
| 0.13.0  | Added                                                                        |`,
			examples: {
				body: {
					Example: {
						value: {
							channel: '#general',
							emoji: ':smirk:',
							text: 'Sample message',
							attachments: [
								{
									audio_url: 'http://www.w3schools.com/tags/horse.mp3',
									author_icon: 'https://avatars.githubusercontent.com/u/850391?v=3',
									author_link: 'https://rocket.chat/',
									author_name: 'Bradley Hilton',
									collapsed: false,
									color: '#ff0000',
									fields: [
										{
											short: true,
											title: 'Test',
											value: 'Testing out something or other',
										},
										{
											short: true,
											title: 'Another Test',
											value: '[Link](https://google.com/) something and this and that.',
										},
									],
									image_url: 'http://res.guggy.com/logo_128.png',
									message_link: 'https://google.com',
									text: 'Yay for gruggy!',
									thumb_url: 'http://res.guggy.com/logo_128.png',
									title: 'Attachment Example',
									title_link: 'https://youtube.com',
									title_link_download: true,
									ts: '2016-12-09T16:53:06.761Z',
									video_url: 'http://www.w3schools.com/tags/movie.mp4',
								},
							],
						},
					},
				},
				response: {
					200: {
						Example: {
							value: {
								ts: 1793706003432,
								channel: '#general',
								message: {
									alias: '',
									msg: 'This is a test!',
									attachments: [],
									parseUrls: true,
									groupable: false,
									ts: '2026-11-03T11:40:03.388Z',
									u: {
										_id: 'y65tAmHs93aDChMWu',
										username: 'graywolf336',
										name: 'Gray Wolf',
									},
									rid: 'GENERAL',
									_id: 'jC9chsFddTvsbFQG7',
									_updatedAt: '2026-11-03T11:40:03.392Z',
									md: [
										{
											type: 'PARAGRAPH',
											value: [
												{
													type: 'PLAIN_TEXT',
													value: 'This is a test!',
												},
											],
										},
									],
									mentions: [],
									channels: [],
									urls: [],
								},
								success: true,
							},
						},
					},
					400: {
						'Invalid Room': {
							value: {
								success: false,
								error: '[invalid-channel]',
								errorType: 'invalid-channel',
							},
						},
						'Missing Room ID and Channel': {
							value: {
								success: false,
								error: `must have required property 'roomId'
 must have required property 'channel'
 must match exactly one schema in oneOf`,
								errorType: 'error-invalid-params',
							},
						},
						'Unsupported Properties': {
							value: {
								success: false,
								error: `must NOT have additional properties
 must have required property 'channel'
 must match exactly one schema in oneOf`,
								errorType: 'error-invalid-params',
							},
						},
						'Room ID and Channel Combined': {
							value: {
								success: false,
								error: `must NOT have additional properties
 must NOT have additional properties
 must match exactly one schema in oneOf`,
								errorType: 'error-invalid-params',
							},
						},
						'Missing Permission for Alias or Avatar': {
							value: {
								success: false,
								error: 'Not enough permission',
							},
						},
						'Invalid Attachment Field': {
							value: {
								success: false,
								error: 'Invalid attachment field, title and value is required',
							},
						},
						'Custom Fields Not Enabled': {
							value: {
								success: false,
								error: 'Custom fields not enabled',
							},
						},
						'Invalid Custom Fields': {
							value: {
								success: false,
								error: 'Invalid custom fields',
							},
						},
					},
				},
			},
			authRequired: true,
			body: isChatPostMessageProps,
			response: {
				200: ajv.compile<{ ts: number; channel: string; message: IMessage }>({
					type: 'object',
					properties: {
						ts: { type: 'number' },
						channel: { type: 'string' },
						message: { $ref: '#/components/schemas/IMessage' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['ts', 'channel', 'message', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const { text, attachments } = this.bodyParams;
			const maxAllowedSize = settings.get<number>('Message_MaxAllowedSize') ?? 0;

			if (text && text.length > maxAllowedSize) {
				return API.v1.failure('error-message-size-exceeded');
			}

			if (attachments && attachments.length > 0) {
				for (const attachment of attachments) {
					if (attachment.text && attachment.text.length > maxAllowedSize) {
						return API.v1.failure('error-message-size-exceeded');
					}
				}
			}

			const messageReturn = (
				await applyAirGappedRestrictionsValidation(() =>
					processWebhookMessage(
						attachments
							? { ...this.bodyParams, attachments: removeAttachmentMarkdown(attachments) as typeof attachments }
							: this.bodyParams,
						this.user,
					),
				)
			)[0];

			if (!messageReturn?.message) {
				return API.v1.failure('unknown-error');
			}

			const [message] = await normalizeMessagesForUser([messageReturn.message], this.userId);

			return API.v1.success({
				ts: Date.now(),
				channel: messageReturn.channel,
				message,
			});
		},
	)
	.get(
		'chat.search',
		{
			summary: 'Search Message',
			tags: ['Chat'],
			description: `Search for messages by room ID and text message. 

### Changelog
| Version      | Description | 
| -------------| ------------|
| 0.67.0       | Changed limit query parameter to count|
| 0.60.0       | Added       |`,
			examples: {
				query: {
					count: 50,
					offset: 50,
				},
				response: {
					200: {
						'Example 1': {
							value: {
								messages: [
									{
										_id: 'px9KLW9G2SfD5DKFt',
										rid: 'GENERAL',
										msg: 'this is a test',
										ts: '2018-03-27T14:44:00.549Z',
										u: {
											_id: 'RtMDEYc28fQ5aHpf4',
											username: 'marc.dev',
											name: 'Marc Dev',
										},
										mentions: [],
										channels: [],
										_updatedAt: '2018-03-27T14:44:00.550Z',
										score: 0.5833333333333334,
									},
								],
								success: true,
							},
						},
					},
					400: {
						'Missing roomId': {
							value: {
								success: false,
								error: 'The required "roomId" query param is missing. [error-roomId-param-not-provided]',
								errorType: 'error-roomId-param-not-provided',
							},
						},
						'Missing searchText': {
							value: {
								success: false,
								error: 'The required "searchText" query param is missing. [error-searchText-param-not-provided]',
								errorType: 'error-searchText-param-not-provided',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				count:
					'The number of items to return.  Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				roomId: 'The room ID.',
				searchText: 'The text to search for in messages.',
			},
			authRequired: true,
			query: isChatSearchProps,
			response: {
				200: ajv.compile<{ messages: IMessage[] }>({
					type: 'object',
					properties: {
						messages: { type: 'array', items: { $ref: '#/components/schemas/IMessage' } },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['messages', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const { roomId, searchText } = this.queryParams;
			const { offset, count } = await getPaginationItems(this.queryParams);

			if (!roomId) {
				throw new ClientSafeError('error-roomId-param-not-provided', 'The required "roomId" query param is missing.');
			}

			if (!searchText) {
				throw new ClientSafeError('error-searchText-param-not-provided', 'The required "searchText" query param is missing.');
			}

			const searchResult = await messageSearch(this.userId, searchText, roomId, count, offset);
			if (searchResult === false) {
				return API.v1.failure();
			}
			if (!searchResult.message) {
				return API.v1.failure();
			}
			const result = searchResult.message.docs;

			return API.v1.success({
				messages: await normalizeMessagesForUser(result, this.userId),
			});
		},
	)
	// The difference between `chat.postMessage` and `chat.sendMessage` is that `chat.sendMessage` allows
	// for passing a value for `_id` and the other one doesn't. Also, `chat.sendMessage` only sends it to
	// one channel whereas the other one allows for sending to more than one channel at a time.
	.post(
		'chat.sendMessage',
		{
			summary: 'Send Message',
			tags: ['Chat'],
			description: `Send a message to one room. Unlike \`chat.postMessage\`, this endpoint accepts \`_id\`, \`blocks\`, and \`tshow\`, but it can't send to more than one room.

**Note**: You can only send the \`alias\` and \`avatar\` properties if your user has the \`message-impersonate\` (**Impersonate other users**) permission. By default, only the \`bot\` and \`app\` roles have this permission.

The server removes markdown trees (\`md\` and \`descriptionMd\`) from \`attachments\` before it saves the message. It does not generate a new \`md\` for the attachment.

### Change Log
| Version | Description                         |
| ------- | ----------------------------------- |
| 9.0.0   | Rejected \`message\` fields that are not part of the request body, such as fields that only the server sets, and \`blocks\` with an invalid structure. Stripped \`md\` and \`descriptionMd\` from \`attachments\` before saving the message. |
| 6.8.0   | Added custom fields to messages.    |
| 6.4.0   | Added the \`previewUrls\` parameter.  |
| 2.4.0   | Added validation on user's identity |
| 0.60.0  | Added                               |`,
			examples: {
				body: {
					'Message with Attachments': {
						value: {
							message: {
								rid: 'Xnb2kLD2Pnhdwe3RH',
								msg: 'Sample message',
								emoji: ':smirk:',
								attachments: [
									{
										color: '#ff0000',
										text: 'Yay for gruggy!',
										ts: '2016-12-09T16:53:06.761Z',
										thumb_url: 'http://res.guggy.com/logo_128.png',
										message_link: 'https://google.com',
										collapsed: false,
										author_name: 'Bradley Hilton',
										author_link: 'https://rocket.chat/',
										author_icon: 'https://avatars.githubusercontent.com/u/850391?v=3',
										title: 'Attachment Example',
										title_link: 'https://youtube.com',
										title_link_download: true,
										image_url: 'http://res.guggy.com/logo_128.png',
										audio_url: 'http://www.w3schools.com/tags/horse.mp3',
										video_url: 'http://www.w3schools.com/tags/movie.mp4',
										fields: [
											{
												short: true,
												title: 'Test',
												value: 'Testing out something or other',
											},
											{
												short: true,
												title: 'Another Test',
												value: '[Link](https://google.com/) something and this and that.',
											},
										],
									},
								],
							},
						},
					},
					'Message with Blocks': {
						value: {
							message: {
								rid: 'GENERAL',
								blocks: [
									{
										type: 'section',
										text: {
											type: 'mrkdwn',
											text: '*Text example* Normal message `code` here',
										},
									},
									{
										type: 'divider',
									},
									{
										type: 'section',
										fields: [
											{
												type: 'mrkdwn',
												text: '*Field 1*',
											},
											{
												type: 'mrkdwn',
												text: 'Field 2',
											},
										],
									},
								],
							},
						},
					},
					'Message with PreviewURLs': {
						value: {
							message: {
								rid: '64f0f82c2c26843a68c1f7ba',
								msg: 'This is a list of links! https://google.com https://hola.org/ https://www.usepayday.com/ https://www.getbumpa.com/ https://www.atlassian.com/software/jira http://localhost:3000/',
							},
							previewUrls: [
								'https://google.com',
								'http://localhost:3000/',
								'https://hola.org/',
								'https://www.usepayday.com/',
								'https://www.getbumpa.com/',
								'https://www.atlassian.com/software/jira',
							],
						},
					},
				},
				response: {
					200: {
						Example: {
							value: {
								message: {
									rid: 'GENERAL',
									msg: 'Hello from the API',
									ts: '2026-11-03T13:57:54.003Z',
									u: {
										_id: 'i5FdM4ssFgAcQP62k',
										username: 'rocket.cat',
										name: 'Rocket.Cat',
									},
									_id: 'dy8Qx3XXH9wKR9AMP',
									_updatedAt: '2026-11-03T13:57:54.056Z',
									md: [
										{
											type: 'PARAGRAPH',
											value: [
												{
													type: 'PLAIN_TEXT',
													value: 'Hello from the API',
												},
											],
										},
									],
									mentions: [],
									channels: [],
									urls: [],
								},
								success: true,
							},
						},
					},
					400: {
						'Missing Message': {
							value: {
								success: false,
								error: "must have required property 'message'",
								errorType: 'error-invalid-params',
							},
						},
						'Thread Show Without Thread ID': {
							value: {
								success: false,
								error: 'tshow provided but missing tmid [invalid-params]',
								errorType: 'invalid-params',
								details: {
									method: 'sendMessage',
								},
							},
						},
						'Missing Room ID': {
							value: {
								success: false,
								error: "The 'rid' property on the message object is missing.",
							},
						},
						'Invalid Room': {
							value: {
								success: false,
								error: 'error-invalid-room',
							},
						},
						'Unsupported Message Fields': {
							value: {
								success: false,
								error: "The message fields cannot be set through 'chat.sendMessage': ts, u",
							},
						},
						'System Message Type': {
							value: {
								success: false,
								error: "Cannot send system messages using 'chat.sendMessage'",
							},
						},
						'Invalid Blocks': {
							value: {
								success: false,
								error: 'must be array',
								errorType: 'error-invalid-params',
							},
						},
						'Invalid Block Item': {
							value: {
								success: false,
								error: 'must be object',
								errorType: 'error-invalid-params',
							},
						},
						'Missing Input Element': {
							value: {
								success: false,
								error: "must have required property 'element'",
								errorType: 'error-invalid-params',
							},
						},
						'Linear Scale Not Numeric': {
							value: {
								success: false,
								error: 'Invalid blocks: blocks[0].elements[0] must have numeric minValue and maxValue',
							},
						},
						'Linear Scale Too Large': {
							value: {
								success: false,
								error: 'Invalid blocks: blocks[0].elements[0] cannot have more than 100 points',
							},
						},
						'Invalid App ID': {
							value: {
								success: false,
								error: 'Invalid blocks: blocks[0].appId must contain only letters, digits, "-" and "_"',
							},
						},
						'Blocks Nested Too Deeply': {
							value: {
								success: false,
								error: 'Invalid blocks: blocks[0].d.a.a.a.a.a.a.a.a.a.a is nested too deeply',
							},
						},
						'Message Not an Object': {
							value: {
								success: false,
								error: 'must be object',
								errorType: 'error-invalid-params',
							},
						},
						'Missing Permission for Alias or Avatar': {
							value: {
								success: false,
								error: 'Not enough permission',
							},
						},
						'Invalid Attachment Field': {
							value: {
								success: false,
								error: 'Invalid attachment field, title and value is required',
							},
						},
						'Custom Fields Not Enabled': {
							value: {
								success: false,
								error: 'Custom fields not enabled',
							},
						},
						'Invalid Custom Fields': {
							value: {
								success: false,
								error: 'Invalid custom fields',
							},
						},
					},
				},
			},
			authRequired: true,
			rateLimiterOptions: { numRequestsAllowed: 5, intervalTimeInMS: 1000, bypassPermissions: ['send-many-messages'] },
			body: isChatSendMessageProps,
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
			},
		},
		async function action() {
			const { supported: messageFields, unsupportedNames } = splitSendMessageFields(this.bodyParams.message);

			if (unsupportedNames.length) {
				const names = unsupportedNames
					.slice(0, MAX_REPORTED_UNSUPPORTED_FIELDS)
					.map((name) => name.slice(0, MAX_REPORTED_FIELD_NAME_LENGTH).replace(/[^\x20-\x7e]/g, '?'));

				if (applyBreakingChanges) {
					throw new Error(`The message fields cannot be set through 'chat.sendMessage': ${names.join(', ')}`);
				}

				apiDeprecationLogger.parameter(
					this.route,
					'message.<unsupported fields>',
					'9.0.0',
					this.response,
					({ endpoint, version }) =>
						`The message fields [${names.join(', ')}] sent to "${endpoint}" are ignored and will be rejected from version ${version}.`,
				);
			}

			assertValidMessageBlocks(messageFields.blocks);

			if (messageFields.attachments) {
				messageFields.attachments = removeAttachmentMarkdown(messageFields.attachments);
			}

			if (MessageTypes.isSystemMessage(messageFields)) {
				throw new Error("Cannot send system messages using 'chat.sendMessage'");
			}

			const sent = await applyAirGappedRestrictionsValidation(() =>
				executeSendMessage(this.user, messageFields as Pick<IMessage, 'rid'>, { previewUrls: this.bodyParams.previewUrls }),
			);
			const [message] = await normalizeMessagesForUser([sent], this.userId);

			return API.v1.success({
				message,
			});
		},
	)
	.get(
		'chat.ignoreUser',
		{
			summary: 'Ignore User',
			tags: ['Chat'],
			description: `Ignore or unignore a user in chat.


### Changelog
| Version      | Description | 
| ------------ | ------------|
| 0.64.0       | Added       |`,
			examples: {
				response: {
					400: {
						'Missing RoomId': {
							value: {
								success: false,
								error: 'The required "rid" param is missing. [error-room-id-param-not-provided]',
								errorType: 'error-room-id-param-not-provided',
							},
						},
						'Missing UserId': {
							value: {
								success: false,
								error: 'The required "userId" param is missing. [error-user-id-param-not-provided]',
								errorType: 'error-user-id-param-not-provided',
							},
						},
						'Invalid room or user ID': {
							value: {
								success: false,
								error: 'Invalid subscription [error-invalid-subscription]',
								errorType: 'error-invalid-subscription',
								details: {
									method: 'ignoreUser',
								},
							},
						},
					},
				},
			},
			parameterDescriptions: {
				rid: 'The room ID.',
				userId: 'The user ID.',
				ignore: 'If the user is to be ignored or not, default is true.',
			},
			authRequired: true,
			query: isChatIgnoreUserProps,
			response: {
				200: ajv.compile<void>({
					type: 'object',
					properties: {
						success: { type: 'boolean', enum: [true] },
					},
					required: ['success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const { rid, userId } = this.queryParams;
			let { ignore = true } = this.queryParams;

			ignore = typeof ignore === 'string' ? /true|1/.test(ignore) : ignore;

			if (!rid?.trim()) {
				throw new ClientSafeError('error-room-id-param-not-provided', 'The required "rid" param is missing.');
			}

			if (!userId?.trim()) {
				throw new ClientSafeError('error-user-id-param-not-provided', 'The required "userId" param is missing.');
			}

			await ignoreUser(this.userId, { rid, userId, ignore });

			return API.v1.success();
		},
	)
	.get(
		'chat.getDeletedMessages',
		{
			summary: 'Get Deleted Messages',
			tags: ['Chat'],
			description: `Get deleted messages from a specific date.

### Changelog
| Version      | Description | 
| ---------------- | ------------|
| 0.73.0           | Added       |`,
			examples: {
				query: {
					offset: 50,
					count: 50,
					since: '2018-12-12T00:11:22.345Z',
					roomId: '6GFJ3tbmHiyHbahmC',
				},
				response: {
					200: {
						'Example 1': {
							value: {
								messages: [
									{
										_id: 'wKBW2YwrPahpag4zA',
									},
									{
										_id: 'SJXYBbageAo8bo7rX',
									},
									{
										_id: 'jEnjsxuoDJamGjbH2',
									},
								],
								count: 3,
								offset: 0,
								total: 3,
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: '[The required "roomId" query param is missing.]',
								errorType: 'The required "roomId" query param is missing.',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: '[The required "since" query param is missing.]',
								errorType: 'The required "since" query param is missing.',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'The number of items to return.  Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, `{ "value": -1, "_id": 1 }`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				since: 'A valid ISO date format from which you want to search the deleted messages.',
				roomId: 'The room ID.',
			},
			authRequired: true,
			query: isChatGetDeletedMessagesProps,
			response: {
				200: ajv.compile<{ messages: Pick<IMessage, '_id'>[]; count: number; offset: number; total: number }>({
					type: 'object',
					properties: {
						messages: { type: 'array', items: { type: 'object' } }, // relaxed: only _id is projected,
						...paginatedResponseProperties,
						success: { type: 'boolean', enum: [true] },
					},
					required: ['messages', 'count', 'offset', 'total', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const { roomId, since } = this.queryParams;
			const { offset, count } = await getPaginationItems(this.queryParams);

			const { cursor, totalCount } = Messages.trashFindPaginatedDeletedAfter(
				new Date(since),
				{ rid: roomId },
				{
					skip: offset,
					limit: count,
					projection: { _id: 1 },
				},
			);

			const [messages, total] = await Promise.all([cursor.toArray(), totalCount]);

			return API.v1.success({
				messages,
				count: messages.length,
				offset,
				total,
			});
		},
	)
	.get(
		'chat.getPinnedMessages',
		{
			summary: 'Get Pinned Messages',
			tags: ['Chat'],
			description: `Get the <a href='https://docs.rocket.chat/docs/message-actions#pin-messages' target='_blank'>pinned messages</a> of a room. 

### Changelog
| Version      | Description | 
| ---------------- | ------------|
|9.0.0   | Returns \`403\` with \`errorType: error-forbidden\` instead of \`400\` when the request is refused.       |
| 2.0.0           | Added       |`,
			examples: {
				query: {
					roomId: '6GFJ3tbmHiyHbahmC',
					offset: 50,
					count: 50,
				},
				response: {
					200: {
						'Example 1': {
							value: {
								messages: [
									{
										_id: 'ycHhPqyoN2BZHt3Ag',
										rid: '6GFJ3tbmHiyHbahmC',
										msg: 'ekaara',
										ts: '2023-02-25T16:08:30.000Z',
										u: {
											_id: 'rbAXPnMktTFbNpwtJ',
											username: 'roxie',
											name: 'test test',
										},
										_updatedAt: '2023-10-16T23:30:58.917Z',
										urls: [],
										mentions: [],
										channels: [],
										md: [
											{
												type: 'PARAGRAPH',
												value: [
													{
														type: 'PLAIN_TEXT',
														value: 'ekaara',
													},
												],
											},
										],
										pinned: true,
										pinnedAt: '2023-10-16T23:30:58.917Z',
										pinnedBy: {
											_id: 'rbAXPnMktTFbNpwtJ',
											username: 'roxie',
										},
									},
									{
										_id: 'Ay9jYg48gzjfpy7pk',
										rid: '6GFJ3tbmHiyHbahmC',
										msg: 'wassup',
										ts: '2023-10-05T19:10:10.055Z',
										u: {
											_id: '5fRTXMt7DMJbpPJfh',
											username: 'test.john',
											name: 'Testtest',
										},
										_updatedAt: '2023-10-16T23:30:42.393Z',
										urls: [],
										mentions: [],
										channels: [],
										md: [
											{
												type: 'PARAGRAPH',
												value: [
													{
														type: 'PLAIN_TEXT',
														value: 'wassup',
													},
												],
											},
										],
										pinned: true,
										pinnedAt: '2023-10-16T23:30:42.393Z',
										pinnedBy: {
											_id: 'rbAXPnMktTFbNpwtJ',
											username: 'roxie',
										},
									},
									{
										_id: 'NZieMNQDEdMDmLLip',
										rid: '6GFJ3tbmHiyHbahmC',
										msg: 'hola',
										ts: '2023-10-05T20:30:51.052Z',
										u: {
											_id: 'rbAXPnMktTFbNpwtJ',
											username: 'roxie',
											name: 'test test',
										},
										_updatedAt: '2023-10-16T22:57:27.362Z',
										urls: [],
										mentions: [],
										channels: [],
										md: [
											{
												type: 'PARAGRAPH',
												value: [
													{
														type: 'PLAIN_TEXT',
														value: 'hola',
													},
												],
											},
										],
										reactions: {
											':smile:': {
												usernames: ['test.test'],
											},
										},
										starred: [],
										pinned: true,
										pinnedAt: '2023-10-05T20:59:44.433Z',
										pinnedBy: {
											_id: '5fRTXMt7DMJbpPJfh',
											username: 'test.test',
										},
										replies: ['rbAXPnMktTFbNpwtJ'],
										tcount: 2,
										tlm: '2023-10-16T22:57:27.158Z',
									},
								],
								count: 3,
								offset: 0,
								total: 3,
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'The required "roomId" query param is missing. [error-roomId-param-not-provided]',
								errorType: 'error-roomId-param-not-provided',
							},
						},
					},
					403: {
						'Incorrect room ID': {
							value: {
								success: false,
								error: 'Not allowed [error-not-allowed]',
								errorType: 'error-forbidden',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				roomId: 'The room ID.',
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'The number of items to return.  Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, `{ "value": -1, "_id": 1 }`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			},
			authRequired: true,
			query: isChatGetPinnedMessagesProps,
			response: {
				200: ajv.compile<{ messages: IMessage[]; count: number; offset: number; total: number }>({
					type: 'object',
					properties: {
						messages: { type: 'array', items: { $ref: '#/components/schemas/IMessage' } },
						...paginatedResponseProperties,
						success: { type: 'boolean', enum: [true] },
					},
					required: ['messages', 'count', 'offset', 'total', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const { roomId } = this.queryParams;
			const { offset, count } = await getPaginationItems(this.queryParams);

			if (!(await canAccessRoomIdAsync(roomId, this.userId))) {
				throw new ClientSafeError('error-not-allowed', 'Not allowed');
			}

			const { cursor, totalCount } = Messages.findPaginatedPinnedByRoom(roomId, {
				skip: offset,
				limit: count,
			});

			const [messages, total] = await Promise.all([cursor.toArray(), totalCount]);

			return API.v1.success({
				messages: await normalizeMessagesForUser(messages, this.userId),
				count: messages.length,
				offset,
				total,
			});
		},
	)
	.get(
		'chat.getThreadsList',
		{
			summary: 'List Threads',
			tags: ['Chat'],
			description: `Get a list of the <a href='https://docs.rocket.chat/docs/threads' target='_blank'>thread</a> conversations in a room.

### Changelog
| Version      | Description | 
| ---------------- | ------------|
|9.0.0   | Removed the \`fields\` and \`query\` parameters.       |
|1.0.0             | Added       |`,
			examples: {
				query: {
					offset: 50,
					count: 50,
					rid: '7aDSXtjMA3KPLxLjt',
				},
				response: {
					200: {
						'Example 1': {
							value: {
								threads: [
									{
										_id: 'NZieMNQDEdMDmLLip',
										rid: '6GFJ3tbmHiyHbahmC',
										msg: 'hola',
										ts: '2023-10-05T20:30:51.052Z',
										u: {
											_id: 'rbAXPnMktTFbNpwtJ',
											username: 'roxie',
											name: 'test test',
										},
										_updatedAt: '2023-10-16T22:57:27.362Z',
										urls: [],
										mentions: [],
										channels: [],
										md: [
											{
												type: 'PARAGRAPH',
												value: [
													{
														type: 'PLAIN_TEXT',
														value: 'hola',
													},
												],
											},
										],
										reactions: {
											':smile:': {
												usernames: ['test.test'],
											},
										},
										starred: [],
										pinned: true,
										pinnedAt: '2023-10-05T20:59:44.433Z',
										pinnedBy: {
											_id: '5fRTXMt7DMJbpPJfh',
											username: 'test.test',
										},
										replies: ['rbAXPnMktTFbNpwtJ'],
										tcount: 2,
										tlm: '2023-10-16T22:57:27.158Z',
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
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'The number of items to return.  Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, `{ "value": -1, "_id": 1 }`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				rid: 'The room ID.',
				type: `Filter the thread by type. It can either be: 
- \`unread\`: returns the threads you follow which has unread messages. 
- \`following\`: returns all the thread you follow.`,
				text: 'Filter the thread list by search term.',
			},
			authRequired: true,
			rateLimiterOptions: { numRequestsAllowed: 20, intervalTimeInMS: 10000 },
			query: isChatGetThreadsListProps,
			response: {
				200: ajv.compile<{ threads: IThreadMainMessage[]; count: number; offset: number; total: number }>({
					type: 'object',
					properties: {
						threads: { type: 'array', items: { type: 'object' } }, // relaxed: IThreadMainMessage not in OpenAPI schemas,
						...paginatedResponseProperties,
						success: { type: 'boolean', enum: [true] },
					},
					required: ['threads', 'count', 'offset', 'total', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const { rid, type, text } = this.queryParams;

			const { offset, count } = await getPaginationItems(this.queryParams);
			const { sort, fields } = await this.parseJsonQuery();

			if (!settings.get<boolean>('Threads_enabled')) {
				throw new ClientSafeError('error-not-allowed', 'Threads Disabled');
			}
			const user = await Users.findOneById(this.userId, { projection: { _id: 1 } });
			const room = await Rooms.findOneById(rid, { projection: { ...roomAccessAttributes, t: 1, _id: 1 } });

			if (!room || !user || !(await canAccessRoomAsync(room, user))) {
				throw new ClientSafeError('error-not-allowed', 'Not Allowed');
			}

			const typeThread = {
				_hidden: { $ne: true },
				...(type === 'following' && { replies: { $in: [this.userId] } }),
				...(type === 'unread' && { _id: { $in: (await Subscriptions.findOneByRoomIdAndUserId(room._id, user._id))?.tunread || [] } }),
				msg: new RegExp(escapeRegExp(text || ''), 'i'),
			};

			const threadQuery = { ...typeThread, rid: room._id, tcount: { $exists: true } };
			const { cursor, totalCount } = Messages.findPaginated<IThreadMainMessage>(threadQuery, {
				sort: sort || { tlm: -1 },
				skip: offset,
				limit: count,
				projection: fields,
			});

			const [threads, total] = await Promise.all([cursor.toArray(), totalCount]);

			return API.v1.success({
				threads: await normalizeMessagesForUser(threads, this.userId),
				count: threads.length,
				offset,
				total,
			});
		},
	)
	.get(
		'chat.syncThreadsList',
		{
			summary: 'Sync Thread List',
			tags: ['Chat'],
			description: `List the threads of a room along with any data updates from a specified date.

### Changelog
| Version      | Description | 
| ------------ | ------------|
|9.0.0   | Removed the \`fields\` and \`query\` parameters.       |
| 1.0.0        | Added       |`,
			examples: {
				query: {
					rid: 'J8Sqi5zPw62WgE4Md',
					updatedSince: '2026-01-01T00:00:00Z',
				},
				response: {
					200: {
						Example: {
							value: {
								threads: {
									update: [
										{
											_id: 'J8Sqi5zPw62WgE4Md',
											rid: 'GENERAL',
											msg: 'test1',
											ts: '2019-04-16T18:16:00.614Z',
											u: {
												_id: 'rocketchat.internal.admin.test',
												username: 'rocketchat.internal.admin.test',
												name: 'RocketChat Internal Admin Test',
											},
											_updatedAt: '2019-04-16T18:17:09.749Z',
											mentions: [],
											channels: [],
											replies: ['rocketchat.internal.admin.test'],
											tcount: 1,
											tlm: '2019-04-16T18:17:09.672Z',
										},
										{
											_id: 'hbs2ZAjHH2JXrP7C7',
											rid: 'GENERAL',
											msg: 'another test',
											ts: '2019-04-16T18:13:20.403Z',
											u: {
												_id: 'rocketchat.internal.admin.test',
												username: 'rocketchat.internal.admin.test',
												name: 'RocketChat Internal Admin Test',
											},
											_updatedAt: '2019-04-16T18:30:46.722Z',
											mentions: [],
											channels: [],
											replies: ['rocketchat.internal.admin.test'],
											tcount: 1,
											tlm: '2019-04-16T18:30:46.615Z',
										},
									],
									remove: [
										{
											_id: 'GXwCSs4cx6456WBJk',
											rid: 'GENERAL',
											msg: 'test',
											ts: '2019-04-16T18:13:39.217Z',
											u: {
												_id: 'rocketchat.internal.admin.test',
												username: 'rocketchat.internal.admin.test',
												name: 'RocketChat Internal Admin Test',
											},
											_updatedAt: '2019-04-16T18:16:00.696Z',
											mentions: [],
											channels: [],
											replies: ['rocketchat.internal.admin.test'],
											tcount: 1,
											tlm: '2019-04-16T18:16:00.614Z',
											_deletedAt: '2019-04-16T18:16:13.508Z',
											__collection__: 'message',
										},
									],
								},
								success: true,
							},
						},
					},
					400: {
						'Missing rid': {
							value: {
								success: false,
								error: 'The required "rid" query param is missing. [error-room-id-param-not-provided]',
								errorType: 'error-room-id-param-not-provided',
							},
						},
						'Missing updatedSince': {
							value: {
								success: false,
								error: 'The required param "updatedSince" is missing. [error-updatedSince-param-invalid]',
								errorType: 'error-updatedSince-param-invalid',
							},
						},
						'Invalid Date': {
							value: {
								success: false,
								error: 'The "updatedSince" query parameter must be a valid date. [error-updatedSince-param-invalid]',
								errorType: 'error-updatedSince-param-invalid',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, `{ "value": -1, "_id": 1 }`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				rid: 'The room ID.',
				updatedSince:
					'Date as an ISO string. When you provide the `updatedSince` query parameter, then the `update` and `remove` parameters in the response will contain only those updated and removed since this date and time.',
			},
			authRequired: true,
			query: isChatSyncThreadsListProps,
			response: {
				200: ajv.compile<{ threads: { update: IMessage[]; remove: { _id: string; _deletedAt: string }[] } }>({
					type: 'object',
					properties: {
						threads: {
							type: 'object',
							properties: {
								update: { type: 'array', items: { $ref: '#/components/schemas/IMessage' } },
								remove: {
									type: 'array',
									items: {
										type: 'object',
										properties: {
											_id: { type: 'string' },
											_deletedAt: { type: 'string', format: 'date-time' },
										},
										required: ['_id', '_deletedAt'],
										additionalProperties: false,
									},
								},
							},
							required: ['update', 'remove'],
							additionalProperties: false,
						},
						success: { type: 'boolean', enum: [true] },
					},
					required: ['threads', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const { rid } = this.queryParams;
			const { fields, sort } = await this.parseJsonQuery();
			const { updatedSince } = this.queryParams;
			let updatedSinceDate;
			if (!settings.get<boolean>('Threads_enabled')) {
				throw new ClientSafeError('error-not-allowed', 'Threads Disabled');
			}

			if (isNaN(Date.parse(updatedSince))) {
				throw new ClientSafeError('error-updatedSince-param-invalid', 'The "updatedSince" query parameter must be a valid date.');
			} else {
				updatedSinceDate = new Date(updatedSince);
			}
			const user = await Users.findOneById(this.userId, { projection: { _id: 1 } });
			const room = await Rooms.findOneById(rid, { projection: { ...roomAccessAttributes, t: 1, _id: 1 } });

			if (!room || !user || !(await canAccessRoomAsync(room, user))) {
				throw new ClientSafeError('error-not-allowed', 'Not Allowed');
			}
			const threadQuery = { rid, tcount: { $exists: true } };
			return API.v1.success({
				threads: {
					update: await Messages.find(
						{ ...threadQuery, _updatedAt: { $gt: updatedSinceDate } },
						{
							sort,
							projection: fields,
						},
					).toArray(),
					remove: (
						await Messages.trashFindDeletedAfter(updatedSinceDate, threadQuery, {
							sort,
							projection: { _id: 1, _deletedAt: 1 },
						}).toArray()
					).map(({ _id, _deletedAt }) => ({ _id, _deletedAt: _deletedAt.toISOString() })),
				},
			});
		},
	)
	.get(
		'chat.getThreadMessages',
		{
			summary: 'Get Thread Messages',
			tags: ['Chat'],
			description: `Get <a href='https://docs.rocket.chat/docs/threads' target='_blank'>thread</a> messages.

Use \`aroundId\` to load the replies surrounding a specific message. When you provide \`aroundId\`, the server calculates the page offset around that message instead of using the requested \`offset\`, and returns the calculated value in the response. Hidden message-history records are excluded from the returned messages and pagination totals.

### Changelog
| Version      | Description | 
| ------------ | ------------|
|9.0.0   | Removed the \`fields\` and \`query\` parameters.       |
| 8.8.0        | Added the \`aroundId\` parameter and excluded hidden message-history records from results and pagination totals |
| 1.2.0        | Remove \`tlm\` field which is not supported |
| 1.1.0        | Update example results - original message in thread is not returned |
| 1.0.0        | Added       |`,
			examples: {
				query: {
					offset: 50,
					count: 50,
					tmid: '7aDSXtjMA3KPLxLjt',
					aroundId: 'GfhiiJjcjKFyYMuMY',
				},
				response: {
					200: {
						Example: {
							value: {
								messages: [
									{
										_id: 'gcGai9bRREqokjyPc',
										rid: 'GENERAL',
										msg: 'Test',
										ts: '2019-04-08T13:15:52.017Z',
										u: {
											_id: 'p4a8YxvLQEHmiBKTS',
											username: 'marc.dev',
											name: 'Marc Dev',
										},
										_updatedAt: '2019-04-08T14:40:27.789Z',
										mentions: [],
										channels: [],
										replies: ['p4a8YxvLQEHmiBKTS'],
										tcount: 5,
										tlm: '2019-04-08T14:40:27.724Z',
									},
									{
										_id: 'GfhiiJjcjKFyYMuMY',
										rid: 'GENERAL',
										tmid: 'gcGai9bRREqokjyPc',
										msg: 'This is a test!',
										ts: '2019-04-08T13:20:22.238Z',
										u: {
											_id: 'p4a8YxvLQEHmiBKTS',
											username: 'marc.dev',
											name: 'Marc Dev',
										},
										_updatedAt: '2019-04-08T13:20:22.265Z',
										mentions: [],
										channels: [],
									},
								],
								count: 2,
								offset: 0,
								total: 2,
								success: true,
							},
						},
					},
					400: {
						'Missing parameter': {
							value: {
								success: false,
								error: 'The required "tmid" query param is missing. [error-invalid-params]',
								errorType: 'error-invalid-params',
							},
						},
						'Invalid Message': {
							value: {
								success: false,
								error: 'Invalid Message [error-invalid-message]',
								errorType: 'error-invalid-message',
							},
						},
						'Invalid aroundId': {
							value: {
								success: false,
								error: 'The provided "aroundId" does not belong to the thread [error-invalid-message]',
								errorType: 'error-invalid-message',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'The number of items to return.  Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, `{ "value": -1, "_id": 1 }`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				tmid: 'The thread message ID.',
				aroundId:
					"The ID of the thread's main message or one of its replies. The endpoint returns a page of replies surrounding this message. When you provide this parameter, the server calculates the page offset and ignores the requested `offset` value. The message must belong to the thread specified by `tmid`.",
			},
			authRequired: true,
			rateLimiterOptions: { numRequestsAllowed: 20, intervalTimeInMS: 10000 },
			query: isChatGetThreadMessagesProps,
			response: {
				200: ajv.compile<{ messages: IMessage[]; count: number; offset: number; total: number }>({
					type: 'object',
					properties: {
						messages: { type: 'array', items: { $ref: '#/components/schemas/IMessage' } },
						...paginatedResponseProperties,
						success: { type: 'boolean', enum: [true] },
					},
					required: ['messages', 'count', 'offset', 'total', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const { tmid, aroundId } = this.queryParams;
			const { fields, sort } = await this.parseJsonQuery();
			const { offset, count } = await getPaginationItems(this.queryParams);

			if (!settings.get('Threads_enabled')) {
				throw new ClientSafeError('error-not-allowed', 'Threads Disabled');
			}

			const thread = await Messages.findOneById(tmid, { projection: { rid: 1 } });
			if (!thread?.rid) {
				throw new ClientSafeError('error-invalid-message', 'Invalid Message');
			}
			const user = await Users.findOneById(this.userId, { projection: { _id: 1 } });
			const room = await Rooms.findOneById(thread.rid, { projection: { ...roomAccessAttributes, t: 1, _id: 1 } });

			if (!room || !user || !(await canAccessRoomAsync(room, user))) {
				throw new ClientSafeError('error-not-allowed', 'Not Allowed');
			}

			let resolvedOffset = offset;
			let resolvedSort = sort || { ts: 1 };
			if (aroundId) {
				resolvedSort = { ts: 1 };
				if (aroundId === tmid) {
					resolvedOffset = 0;
				} else {
					const target = await Messages.findOneById(aroundId, { projection: { ts: 1, tmid: 1 } });
					if (target?.tmid !== tmid || !target.ts) {
						throw new ClientSafeError('error-invalid-message', 'The provided "aroundId" does not belong to the thread');
					}
					const before = await Messages.countDocuments({ tmid, _hidden: { $ne: true }, ts: { $lt: target.ts } });
					resolvedOffset = Math.max(0, before - Math.floor(count / 2));
				}
			}

			const { cursor, totalCount } = Messages.findPaginated(
				{ tmid, _hidden: { $ne: true } },
				{
					sort: resolvedSort,
					skip: resolvedOffset,
					limit: count,
					projection: fields,
				},
			);

			const [messages, total] = await Promise.all([cursor.toArray(), totalCount]);

			return API.v1.success({
				messages,
				count: messages.length,
				offset: resolvedOffset,
				total,
			});
		},
	)
	.get(
		'chat.syncThreadMessages',
		{
			summary: 'Sync Thread Messages',
			tags: ['Chat'],
			description: `List the messages in a thread along with any data updates from a specified date.

### Changelog
| Version      | Description | 
| ------------ | ------------|
|9.0.0   | Removed the \`fields\` and \`query\` parameters.       |
| 1.0.0        | Added       |`,
			examples: {
				query: {
					offset: 50,
					count: 50,
				},
				response: {
					200: {
						Example: {
							value: {
								messages: {
									update: [
										{
											_id: '8BciMkvotHLpmpDEG',
											rid: 'GENERAL',
											tmid: 'hbs2ZAjHH2JXrP7C7',
											msg: 'test',
											ts: '2019-04-16T18:30:46.615Z',
											u: {
												_id: 'rocketchat.internal.admin.test',
												username: 'rocketchat.internal.admin.test',
												name: 'RocketChat Internal Admin Test',
											},
											_updatedAt: '2019-04-16T18:30:46.669Z',
											mentions: [],
											channels: [],
										},
									],
									remove: [],
								},
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'The required "tmid" query param is missing. [error-invalid-params]',
								errorType: 'error-invalid-params',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: 'The required param "updatedSince" is missing. [error-updatedSince-param-invalid]',
								errorType: 'error-updatedSince-param-invalid',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'The number of items to return.  Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, `{ "value": -1, "_id": 1 }`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				updatedSince:
					'Date as an ISO string. When you provide the `updatedSince` query parameter, the `update` and `remove` parameters in the response will contain only those updated and removed since this date and time.',
				tmid: "Thread's message ID.",
			},
			authRequired: true,
			query: isChatSyncThreadMessagesProps,
			response: {
				200: ajv.compile<{ messages: { update: IMessage[]; remove: { _id: string; _deletedAt: string }[] } }>({
					type: 'object',
					properties: {
						messages: {
							type: 'object',
							properties: {
								update: { type: 'array', items: { $ref: '#/components/schemas/IMessage' } },
								remove: {
									type: 'array',
									items: {
										type: 'object',
										properties: {
											_id: { type: 'string' },
											_deletedAt: { type: 'string', format: 'date-time' },
										},
										required: ['_id', '_deletedAt'],
										additionalProperties: false,
									},
								},
							},
							required: ['update', 'remove'],
							additionalProperties: false,
						},
						success: { type: 'boolean', enum: [true] },
					},
					required: ['messages', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const { tmid } = this.queryParams;
			const { fields, sort } = await this.parseJsonQuery();
			const { updatedSince } = this.queryParams;
			let updatedSinceDate;
			if (!settings.get<boolean>('Threads_enabled')) {
				throw new ClientSafeError('error-not-allowed', 'Threads Disabled');
			}

			if (isNaN(Date.parse(updatedSince))) {
				throw new ClientSafeError('error-updatedSince-param-invalid', 'The "updatedSince" query parameter must be a valid date.');
			} else {
				updatedSinceDate = new Date(updatedSince);
			}
			const thread = await Messages.findOneById(tmid, { projection: { rid: 1 } });
			if (!thread?.rid) {
				throw new ClientSafeError('error-invalid-message', 'Invalid Message');
			}
			// TODO: promise.all? this.user?
			const user = await Users.findOneById(this.userId, { projection: { _id: 1 } });
			const room = await Rooms.findOneById(thread.rid, { projection: { ...roomAccessAttributes, t: 1, _id: 1 } });

			if (!room || !user || !(await canAccessRoomAsync(room, user))) {
				throw new ClientSafeError('error-not-allowed', 'Not Allowed');
			}
			return API.v1.success({
				messages: {
					update: await Messages.find({ tmid, _updatedAt: { $gt: updatedSinceDate } }, { projection: fields, sort }).toArray(),
					remove: (
						await Messages.trashFindDeletedAfter(updatedSinceDate, { tmid }, { projection: { _id: 1, _deletedAt: 1 }, sort }).toArray()
					).map(({ _id, _deletedAt }) => ({ _id, _deletedAt: _deletedAt.toISOString() })),
				},
			});
		},
	)
	.get(
		'chat.getMentionedMessages',
		{
			summary: 'Get Mentioned Messages',
			tags: ['Chat'],
			description: `Get the messages in which you are mentioned (users are mentioned with the \`@\` symbol). Visit the [Messages](https://docs.rocket.chat/docs/messages#mention-users) user guide to learn more.

### Changelog
| Version      | Description | 
| ------------ | ------------|
|9.0.0   | Returns \`403\` with \`errorType: error-forbidden\` instead of \`400\` when the request is refused.       |
| 2.2.0        | Added       |`,
			examples: {
				query: {
					roomId: '6GFJ3tbmHiyHbahmC',
					offset: 50,
					count: 50,
				},
				response: {
					200: {
						'Example 1': {
							value: {
								messages: [
									{
										_id: 'p93m92bPRudzoJ7oW',
										rid: '6GFJ3tbmHiyHbahmC',
										msg: '@test.john hello',
										ts: '2023-10-16T23:27:02.945Z',
										u: {
											_id: 'rbAXPnMktTFbNpwtJ',
											username: 'roxie',
											name: 'test test',
										},
										_updatedAt: '2023-10-16T23:27:03.071Z',
										urls: [],
										mentions: [
											{
												_id: '5fRTXMt7DMJbpPJfh',
												username: 'test.john',
												name: 'Test John',
												type: 'user',
											},
										],
										channels: [],
										md: [
											{
												type: 'PARAGRAPH',
												value: [
													{
														type: 'MENTION_USER',
														value: {
															type: 'PLAIN_TEXT',
															value: 'test.john',
														},
													},
													{
														type: 'PLAIN_TEXT',
														value: 'hello',
													},
												],
											},
										],
									},
									{
										_id: '4Q8nmha5doDHus5YR',
										rid: '6GFJ3tbmHiyHbahmC',
										msg: '@test.john',
										ts: '2023-10-16T23:26:38.611Z',
										u: {
											_id: 'rbAXPnMktTFbNpwtJ',
											username: 'roxie',
											name: 'test test',
										},
										_updatedAt: '2023-10-16T23:26:38.728Z',
										urls: [],
										mentions: [
											{
												_id: '5fRTXMt7DMJbpPJfh',
												username: 'test.john',
												name: 'Test John',
												type: 'user',
											},
										],
										channels: [],
										md: [
											{
												type: 'PARAGRAPH',
												value: [
													{
														type: 'MENTION_USER',
														value: {
															type: 'PLAIN_TEXT',
															value: 'test.john',
														},
													},
												],
											},
										],
									},
								],
								count: 2,
								offset: 0,
								total: 2,
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'The required "roomId" query param is missing. [error-invalid-params]',
								errorType: 'error-invalid-params',
							},
						},
					},
					403: {
						'Incorrect room ID': {
							value: {
								success: false,
								error: 'error-not-allowed',
								errorType: 'error-forbidden',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				roomId: 'The room ID.',
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'The number of items to return.  Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, `{ "value": -1, "_id": 1 }`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			},
			authRequired: true,
			query: isChatGetMentionedMessagesProps,
			response: {
				200: ajv.compile<{ messages: IMessage[]; count: number; offset: number; total: number }>({
					type: 'object',
					properties: {
						messages: { type: 'array', items: { $ref: '#/components/schemas/IMessage' } },
						...paginatedResponseProperties,
						success: { type: 'boolean', enum: [true] },
					},
					required: ['messages', 'count', 'offset', 'total', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const { roomId } = this.queryParams;
			const { sort } = await this.parseJsonQuery();
			const { offset, count } = await getPaginationItems(this.queryParams);

			const messages = await findMentionedMessages({
				uid: this.userId,
				roomId,
				pagination: {
					offset,
					count,
					sort,
				},
			});

			return API.v1.success(messages);
		},
	)
	.get(
		'chat.getStarredMessages',
		{
			summary: 'Get Starred Messages',
			tags: ['Chat'],
			description: `Get the <a href='https://docs.rocket.chat/docs/message-actions#star-messages' target='_blank'>starred messages</a> of the authenticated user in a room. 

### Changelog
| Version      | Description | 
| ------------ | ------------|
|9.0.0   | Returns \`403\` with \`errorType: error-forbidden\` instead of \`400\` when the request is refused.       |
| 2.2.0        | Added       |`,
			examples: {
				query: {
					roomId: '6GFJ3tbmHiyHbahmC',
					offset: 50,
					count: 50,
				},
				response: {
					200: {
						'Example 1': {
							value: {
								messages: [
									{
										_id: '652dc4dda2f73c7460e18df8',
										t: 'discussion-created',
										rid: '6GFJ3tbmHiyHbahmC',
										ts: '2023-10-16T23:18:53.926Z',
										msg: 'test discuss',
										u: {
											_id: 'rbAXPnMktTFbNpwtJ',
											username: 'roxie',
											name: 'test test',
										},
										groupable: false,
										drid: '652dc4dda2f73c7460e18df6',
										_updatedAt: '2023-10-17T12:51:07.826Z',
										dcount: 3,
										dlm: '2023-10-16T23:25:58.375Z',
										starred: [
											{
												_id: '5fRTXMt7DMJbpPJfh',
											},
										],
									},
								],
								count: 1,
								offset: 0,
								total: 1,
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'The required "roomId" query param is missing. [error-invalid-params]',
								errorType: 'error-invalid-params',
							},
						},
					},
					403: {
						'Incorrect room ID': {
							value: {
								success: false,
								error: 'error-not-allowed',
								errorType: 'error-forbidden',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				roomId: 'The room ID.',
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'The number of items to return.  Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, `{ "value": -1, "_id": 1 }`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			},
			authRequired: true,
			query: isChatGetStarredMessagesProps,
			response: {
				200: ajv.compile<{ messages: IMessage[]; count: number; offset: number; total: number }>({
					type: 'object',
					properties: {
						messages: { type: 'array', items: { $ref: '#/components/schemas/IMessage' } },
						...paginatedResponseProperties,
						success: { type: 'boolean', enum: [true] },
					},
					required: ['messages', 'count', 'offset', 'total', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const { roomId } = this.queryParams;
			const { sort } = await this.parseJsonQuery();
			const { offset, count } = await getPaginationItems(this.queryParams);

			const messages = await findStarredMessages({
				uid: this.userId,
				roomId,
				pagination: {
					offset,
					count,
					sort,
				},
			});

			messages.messages = await normalizeMessagesForUser(messages.messages, this.userId);

			return API.v1.success(messages);
		},
	)
	.get(
		'chat.getDiscussions',
		{
			summary: 'Get Discussions of A Room',
			tags: ['Chat'],
			description: `Gets the <a href='https://docs.rocket.chat/docs/discussions' target='_blank'>discussions</a> in a room. 

### Changelog
| Version      | Description | 
| ---------------- | ------------|
|9.0.0   | Returns \`403\` with \`errorType: error-forbidden\` instead of \`400\` when the request is refused.       |
| 2.4.0            | Added       |`,
			examples: {
				query: {
					roomId: '6GFJ3tbmHiyHbahmC',
					offset: 50,
					count: 50,
				},
				response: {
					200: {
						'Example 1': {
							value: {
								messages: [
									{
										_id: '652dc4dda2f73c7460e18df8',
										t: 'discussion-created',
										rid: '6GFJ3tbmHiyHbahmC',
										ts: '2023-10-16T23:18:53.926Z',
										msg: 'test discuss',
										u: {
											_id: 'rbAXPnMktTFbNpwtJ',
											username: 'roxie',
											name: 'test test',
										},
										groupable: false,
										drid: '652dc4dda2f73c7460e18df6',
										_updatedAt: '2023-10-16T23:19:18.992Z',
										dcount: 2,
										dlm: '2023-10-16T23:19:18.748Z',
									},
								],
								count: 1,
								offset: 0,
								total: 1,
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'The required "roomId" query param is missing. [error-invalid-params]',
								errorType: 'error-invalid-params',
							},
						},
					},
					403: {
						'Incorrect room ID': {
							value: {
								success: false,
								error: 'error-not-allowed',
								errorType: 'error-forbidden',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				roomId: 'The room ID.',
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'The number of items to return.  Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, `{ "value": -1, "_id": 1 }`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				text: 'Filter the thread list by search term.',
			},
			authRequired: true,
			query: isChatGetDiscussionsProps,
			response: {
				200: ajv.compile<{ messages: IMessage[]; total: number }>({
					type: 'object',
					properties: {
						messages: { type: 'array', items: { type: 'object' } }, // relaxed: discussions have extra room fields,
						total: { type: 'number' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['messages', 'total', 'success'],
					additionalProperties: true,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const { roomId, text } = this.queryParams;
			const { sort } = await this.parseJsonQuery();
			const { offset, count } = await getPaginationItems(this.queryParams);

			const messages = await findDiscussionsFromRoom({
				uid: this.userId,
				roomId,
				text: text || '',
				pagination: {
					offset,
					count,
					sort,
				},
			});
			return API.v1.success(messages);
		},
	)
	.get(
		'chat.getURLPreview',
		{
			summary: 'Get URL Preview',
			tags: ['Chat'],
			description: 'Use this endpoint to get a URL preview that can be used in the send and update message endpoints.',
			examples: {
				query: {
					roomId: 'Xnb2kLD2Pnhdwe3RH',
					url: 'http://www.w3schools.com/tags/movie.mp4',
				},
				response: {
					200: {
						'Example 1': {
							value: {
								urlPreview: {
									url: 'http://www.w3schools.com/tags/movie.mp4',
									meta: {},
									headers: {
										contentLength: '318465',
										contentType: 'video/mp4',
									},
									ignoreParse: true,
								},
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'url' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: "must have required property 'roomId' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				roomId: 'Enter the room ID where you want to send or update the message.',
				url: 'Enter the URL that you want to preview.',
			},
			authRequired: true,
			query: isChatGetURLPreviewProps,
			response: {
				200: ajv.compile<{ urlPreview: MessageUrl }>({
					type: 'object',
					properties: {
						urlPreview: { type: 'object' }, // schema stays permissive; the handler always returns a MessageUrl,
						success: { type: 'boolean', enum: [true] },
					},
					required: ['urlPreview', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const { roomId, url } = this.queryParams;

			if (!(await canAccessRoomIdAsync(roomId, this.userId))) {
				throw new ClientSafeError('error-not-allowed', 'Not allowed');
			}

			const { urlPreview } = await Message.parseOEmbedUrl(url);
			urlPreview.ignoreParse = true;

			return API.v1.success({ urlPreview });
		},
	)
	.post(
		'chat.getMessages',
		{
			summary: 'Get Multiple Messages From Different Rooms',
			tags: ['Chat'],
			description: `Fetches up to 100 messages by ID in a single request. The messages can belong to different rooms. IDs that do not match a visible message are skipped. You must have access to every room containing the requested messages.

This endpoint replaces the \`getMessages\` Realtime API method, which was removed in 9.0.0.


### Changelog
| Version | Description |
| ------- | ----------- |
| 8.9.0   | Added       |`,
			examples: {
				body: {
					Example: {
						value: {
							messageIds: ['Xq8sLpW3nZr2TmKeA', 'Bv5nTq7RkWz3YpLcD'],
						},
					},
				},
				response: {
					200: {
						'Success Example': {
							value: {
								messages: [
									{
										_id: 'Xq8sLpW3nZr2TmKeA',
										rid: '6GFJ3tbmHiyHbahmC',
										msg: 'The release checklist is ready for review.',
										ts: '2026-09-23T10:05:00.000Z',
										u: {
											_id: 'rbAXPnMktTFbNpwtJ',
											username: 'dana.reyes',
											name: 'Dana Reyes',
										},
										_updatedAt: '2026-09-23T10:05:00.000Z',
										mentions: [],
										channels: [],
									},
									{
										_id: 'Bv5nTq7RkWz3YpLcD',
										rid: 'GENERAL',
										msg: 'Standup moved to 10:30 today.',
										ts: '2026-09-22T08:15:00.000Z',
										u: {
											_id: 'kP3wQz8LmNvT5rXyB',
											username: 'sam.okafor',
											name: 'Sam Okafor',
										},
										_updatedAt: '2026-09-22T08:15:00.000Z',
										mentions: [],
										channels: [],
									},
								],
								success: true,
							},
						},
					},
					400: {
						'Missing Parameter': {
							value: {
								success: false,
								error: "must have required property 'messageIds' [error-invalid-params]",
								errorType: 'error-invalid-params',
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
					404: {
						'Not Found': {
							value: {
								success: false,
								error: 'Resource not found',
							},
						},
					},
				},
			},
			authRequired: true,
			body: isChatGetMessagesProps,
			response: {
				200: ajv.compile<{ messages: IMessage[] }>({
					type: 'object',
					properties: {
						messages: { type: 'array', items: { $ref: '#/components/schemas/IMessage' } },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['messages', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
				404: validateNotFoundErrorResponse,
			},
		},
		async function action() {
			const { messageIds } = this.bodyParams;

			const messages = await Messages.findVisibleByIds(messageIds).toArray();
			if (!messages.length) {
				return API.v1.notFound();
			}

			const rids = [...new Set(messages.map(({ rid }) => rid))];

			// The batch spans rooms, so one unreadable room rejects the whole request.
			if (!(await canAccessRoomIdsAsync(rids, this.user))) {
				return API.v1.forbidden();
			}

			return API.v1.success({ messages: await normalizeMessagesForUser(messages, this.userId) });
		},
	);

export type ChatEndpoints = ExtractRoutesFromAPI<typeof chatEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends ChatEndpoints {}
}
