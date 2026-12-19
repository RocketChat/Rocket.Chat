import type { IMessage } from '@rocket.chat/core-typings';
import { OmnichannelSourceType } from '@rocket.chat/core-typings';
import { LivechatVisitors, LivechatRooms, Messages } from '@rocket.chat/models';
import { registerGuest } from '@rocket.chat/omni-core';
import { Random } from '@rocket.chat/random';
import {
	ajv,
	validateBadRequestErrorResponse,
	validateUnauthorizedErrorResponse,
	isPOSTLivechatMessageParams,
	isGETLivechatMessageIdParams,
	isPUTLivechatMessageIdParams,
	isDELETELivechatMessageIdParams,
	isGETLivechatMessagesHistoryRidParams,
	isGETLivechatMessagesParams,
} from '@rocket.chat/rest-typings';

import { API } from '../..';
import { callbacks } from '../../../lib/callbacks';
import { loadMessageHistory } from '../../../lib/messages/loadMessageHistory';
import { getLivechatMessageCharacterLimit } from '../../../lib/omnichannel/getLivechatMessageCharacterLimit';
import { updateMessage, deleteMessage, sendMessage } from '../../../lib/omnichannel/messages';
import { normalizeMessageFileUpload } from '../../../lib/utils/functions/normalizeMessageFileUpload';
import { settings } from '../../../settings';
import type { ExtractRoutesFromAPI } from '../../ApiClass';
import { getPaginationItems } from '../../lib/getPaginationItems';
import { isWidget } from '../../lib/isWidget';
import { findGuest, findRoom, normalizeHttpHeaderData } from './lib/livechat';

const livechatMessageEndpoints = API.v1
	.post(
		'livechat/message',
		{
			summary: 'Send New Livechat Message',
			tags: ['Livechat Messages'],
			description: 'Send a new message in a Livechat room.',
			examples: {
				body: {
					'Example 1': {
						value: {
							token: '54fc5544030bcecda053311cb6b',
							rid: 'hGFwSKA28nRKut3pD',
							msg: 'Hello World!',
							agent: {
								agentId: 'CkCPNcvsvCDfmWLqC',
								username: 'kim.jane',
							},
						},
					},
				},
				response: {
					200: {
						'Success Example': {
							value: {
								message: {
									_id: 'djsajdkscks787',
									rid: 'hGFwSKA28nRKut3pD',
									msg: 'Hello World!',
									token: '54fc5544030bcecda053311cb6b98920bdf953f242c129d7b8065000b1f9b2e9',
									alias: 'Baek',
									ts: '2023-10-31T13:14:29.804Z',
									u: {
										_id: '6523dc0ba2f73c7460e18d4d',
										username: 'guest-35',
										name: 'Baek',
									},
									_updatedAt: '2023-10-31T13:14:29.960Z',
									urls: [],
									mentions: [],
									channels: [],
									md: [
										{
											type: 'PARAGRAPH',
											value: [
												{
													type: 'PLAIN_TEXT',
													value: 'Hello World!',
												},
											],
										},
									],
								},
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'token' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			body: isPOSTLivechatMessageParams,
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
			},
		},
		async function action() {
			const { token, rid, agent, msg } = this.bodyParams;

			const guest = await findGuest(token);
			if (!guest) {
				throw new Error('invalid-token');
			}

			const room = await findRoom(token, rid);
			if (!room) {
				throw new Error('invalid-room');
			}

			if (!room.open) {
				throw new Error('room-closed');
			}

			const characterLimit = getLivechatMessageCharacterLimit();
			if (characterLimit !== undefined && msg.length > characterLimit) {
				throw new Error('message-length-exceeds-character-limit');
			}

			const _id = this.bodyParams._id || Random.id();

			const messageToSend = {
				guest,
				message: {
					_id,
					rid,
					msg,
					token,
				},
				agent,
				roomInfo: {
					source: {
						type: isWidget(this.request.headers) ? OmnichannelSourceType.WIDGET : OmnichannelSourceType.API,
					},
				},
			};

			const result = await sendMessage(messageToSend);
			if (result) {
				const message = await Messages.findOneById(_id);
				if (!message) {
					return API.v1.failure();
				}
				return API.v1.success({ message });
			}

			return API.v1.failure();
		},
	)
	.get(
		'livechat/message/:_id',
		{
			summary: 'Get a Livechat Message',
			tags: ['Livechat Messages'],
			description: 'Retrieve specific livechat message information.',
			examples: {
				params: {
					_id: 'ZKWP8LfGnRHQ3ozWa',
				},
				query: {
					token: '8s7e9ony6ctl27e1qf8kue',
					rid: 'mmqCzYgiL8fzRYfuY',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								message: {
									_id: 'AgRFdj96mbHDPrTHq',
									rid: 'mmqCzYgiL8fzRYfuY',
									msg: 'hi',
									token: '8s7e9ony6ctl27e1qf8kue',
									alias: 'Mary',
									ts: '2021-07-13T16:20:26.672Z',
									u: {
										_id: '47Dajwh9DjpnTAugW',
										username: 'guest-165',
										name: 'Mary',
									},
									unread: true,
									_updatedAt: '2021-07-13T16:20:26.776Z',
									urls: [],
									mentions: [],
									channels: [],
									md: [
										{
											type: 'PARAGRAPH',
											value: [
												{
													type: 'PLAIN_TEXT',
													value: 'hi',
												},
											],
										},
									],
								},
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'rid' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: "must have required property 'token' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				_id: 'The message ID that you want to update.',
				token: 'The visitor token.',
				rid: 'The room ID.',
			},
			query: isGETLivechatMessageIdParams,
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
			},
		},
		async function action() {
			const { token, rid } = this.queryParams;
			const { _id } = this.urlParams;

			const guest = await findGuest(token);
			if (!guest) {
				throw new Error('invalid-token');
			}

			const room = await findRoom(token, rid);
			if (!room) {
				throw new Error('invalid-room');
			}

			let message = await Messages.findOneByRoomIdAndMessageId(rid, _id);
			if (!message) {
				throw new Error('invalid-message');
			}

			if (message.file) {
				message = { ...(await normalizeMessageFileUpload(message)), ...{ _updatedAt: message._updatedAt } };
			}

			if (!message) {
				throw new Error('invalid-message');
			}

			return API.v1.success({ message });
		},
	)
	.put(
		'livechat/message/:_id',
		{
			summary: 'Update Livechat Message',
			tags: ['Livechat Messages'],
			description: 'Update a specific livechat message.',
			examples: {
				params: {
					_id: 'ZKWP8LfGnRHQ3ozWa',
				},
				body: {
					'Example 1': {
						value: {
							token: '54fc5544030bcecda053311cb6b9892',
							rid: 'hGFwSKA28nRKut3pD',
							msg: 'editing livechat message..',
						},
					},
				},
				response: {
					200: {
						'Success Example': {
							value: {
								message: {
									_id: 'ZKWP8LfGnRHQ3ozWa',
									msg: 'editing livechat message..',
									u: {
										_id: 'YgEoq2djbGdjjZnsL',
										username: 'guest-4',
										name: 'Livechat Visitor',
									},
									ls: '2018-09-14T13:31:33.201Z',
								},
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				_id: 'The message ID that you want to update.',
			},
			body: isPUTLivechatMessageIdParams,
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
			},
		},
		async function action() {
			const { token, rid } = this.bodyParams;
			const { _id } = this.urlParams;

			const guest = await findGuest(token);
			if (!guest) {
				throw new Error('invalid-token');
			}

			const room = await findRoom(token, rid);
			if (!room) {
				throw new Error('invalid-room');
			}

			// TODO: projection
			const msg = await Messages.findOneById(_id);
			if (!msg) {
				throw new Error('invalid-message');
			}

			const result = await updateMessage({
				guest,
				message: { _id: msg._id, msg: this.bodyParams.msg, rid: msg.rid },
			});
			if (!result) {
				return API.v1.failure();
			}

			let message = await Messages.findOneById(_id);
			if (!message) {
				return API.v1.failure();
			}

			if (message?.file) {
				message = { ...(await normalizeMessageFileUpload(message)), ...{ _updatedAt: message._updatedAt } };
			}

			if (!message) {
				throw new Error('invalid-message');
			}

			return API.v1.success({ message });
		},
	)
	.delete(
		'livechat/message/:_id',
		{
			summary: 'Delete Livechat Message',
			tags: ['Livechat Messages'],
			description:
				'Remove a specific livechat message. You can only delete your messages if the **Allow Message Deleting** setting is enabled in the Rocket.Chat workspace.',
			examples: {
				params: {
					_id: 'ZKWP8LfGnRHQ3ozWa',
				},
				body: {
					'Example 1': {
						value: {
							token: '54fc5544030bcecda053311cb6b989',
							rid: 'hGFwSKA28nRKut3pD',
						},
					},
				},
				response: {
					200: {
						'Success Example': {
							value: {
								message: {
									_id: 'ZKWP8LfGnRHQ3ozWa',
									ls: '2018-09-14T13:31:33.279Z',
								},
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'token' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				_id: 'The message ID that you want to update.',
			},
			body: isDELETELivechatMessageIdParams,
			response: {
				200: ajv.compile<{ message: { _id: string; ts: string } }>({
					type: 'object',
					properties: {
						message: {
							type: 'object',
							properties: {
								_id: { type: 'string' },
								ts: { type: 'string' },
							},
							required: ['_id', 'ts'],
							additionalProperties: false,
						},
						success: { type: 'boolean', enum: [true] },
					},
					required: ['message', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
			},
		},
		async function action() {
			const { token, rid } = this.bodyParams;
			const { _id } = this.urlParams;

			const guest = await findGuest(token);
			if (!guest) {
				throw new Error('invalid-token');
			}

			const room = await findRoom(token, rid);
			if (!room) {
				throw new Error('invalid-room');
			}

			const message = await Messages.findOneById(_id);
			if (!message) {
				throw new Error('invalid-message');
			}

			const result = await deleteMessage({ guest, message });
			if (result) {
				return API.v1.success({
					message: {
						_id,
						ts: new Date().toISOString(),
					},
				});
			}

			return API.v1.failure();
		},
	)
	.get(
		'livechat/messages.history/:rid',
		{
			summary: 'Get Livechat Message History',
			tags: ['Livechat Messages'],
			description: 'Get the entire message history of a conversation.',
			examples: {
				query: {
					token: 'iNKE8a6k6cjbqWhWd',
					ls: '2018-09-14T13:31:33.201Z',
					end: '2018-09-14T14:31:33.201Z',
					limit: 25,
				},
				response: {
					200: {
						'Success Example': {
							value: {
								messages: [
									{
										_id: 'ZKWP8LfGnRHQ3ozWa',
										rid: 'KuACMJ5MpN6SfAFWg',
										msg: 'editing livechat message..',
										token: 'iNKE8a6k6cjbqWhWd',
										alias: 'Livechat Visitor',
										ls: '2018-09-14T13:31:33.201Z',
										u: {
											_id: 'YgEoq2djbGdjjZnsL',
											username: 'guest-4',
											name: 'Livechat Visitor',
										},
										mentions: [],
										channels: [],
										_updatedAt: '2018-09-14T13:31:33.222Z',
										editedAt: '2018-09-14T13:31:33.219Z',
										editedBy: {
											_id: 'YgEoq2djbGdjjZnsL',
											username: 'guest-4',
										},
										urls: [],
									},
								],
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'token' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				searchText: 'Accepted for compatibility; not used by this endpoint.',
				sort: 'Accepted for compatibility; not used by this endpoint.',
				rid: 'The room ID.',
				token: 'The visitor token.',
				ls: 'The timestamp to start loading the messages.',
				end: 'Returns only messages sent before this timestamp.',
				limit: 'The number of messages to load.',
			},
			query: isGETLivechatMessagesHistoryRidParams,
			response: {
				200: ajv.compile<{ messages: Omit<IMessage, '_updatedAt'>[] }>({
					type: 'object',
					properties: {
						messages: { type: 'array', items: { $ref: '#/components/schemas/IMessage' } },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['messages', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
			},
		},
		async function action() {
			const { offset } = await getPaginationItems(this.queryParams);
			const { token } = this.queryParams;
			const { rid } = this.urlParams;

			if (!token) {
				throw new Error('error-token-param-not-provided');
			}

			const guest = await findGuest(token);
			if (!guest) {
				throw new Error('invalid-token');
			}

			const room = await findRoom(token, rid);
			if (!room) {
				throw new Error('invalid-room');
			}

			let ls = undefined;
			if (this.queryParams.ls) {
				ls = new Date(this.queryParams.ls);
			}

			let end = undefined;
			if (this.queryParams.end) {
				end = new Date(this.queryParams.end);
			}

			let limit = 20;
			if (this.queryParams.limit) {
				limit = parseInt(`${this.queryParams.limit}`, 10);
			}

			const history = await loadMessageHistory({
				userId: guest._id,
				rid,
				end,
				limit,
				ls,
				offset,
			});

			const messages = await Promise.all(history.messages.map((message) => normalizeMessageFileUpload(message)));

			return API.v1.success({ messages });
		},
	)
	.post(
		'livechat/messages',
		{
			summary: 'Send Array of Messages',
			tags: ['Livechat Messages'],
			description: 'Send an array of messsages in a Livechat room.',
			examples: {
				body: {
					'Example 1': {
						value: {
							visitor: {
								token: '54fc5544030bcecda053311cb6b98920b',
							},
							messages: [
								{
									msg: 'test',
								},
								{
									msg: 'hello',
								},
							],
						},
					},
				},
				response: {
					200: {
						'Success Example': {
							value: {
								messages: [
									{
										username: 'guest-35',
										msg: 'test',
										ts: '2023-10-31T08:41:29.724Z',
									},
									{
										username: 'guest-35',
										msg: 'hello',
										ts: '2023-10-31T08:41:29.725Z',
									},
								],
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'visitor' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			authRequired: true,
			body: isGETLivechatMessagesParams,
			response: {
				200: ajv.compile<{ messages: { username: string; msg: string; ts: Date }[] }>({
					type: 'object',
					properties: {
						messages: {
							type: 'array',
							items: {
								type: 'object',
								properties: {
									username: { type: 'string' },
									msg: { type: 'string' },
									ts: { type: 'string' },
								},
								required: ['username', 'msg', 'ts'],
								additionalProperties: false,
							},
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
			const visitorToken = this.bodyParams.visitor.token;

			let visitor = await LivechatVisitors.getVisitorByToken(visitorToken, {});
			let rid: string;
			if (visitor) {
				const extraQuery = await callbacks.run('livechat.applyRoomRestrictions', {}, { userId: this.userId });
				const room = await LivechatRooms.findOneOpenByVisitorToken(visitorToken, { projection: { _id: 1 } }, extraQuery);
				rid = room?._id ?? Random.id();
			} else {
				rid = Random.id();

				const guest: typeof this.bodyParams.visitor & { connectionData?: unknown } = this.bodyParams.visitor;

				if (settings.get('Livechat_Allow_collect_and_store_HTTP_header_informations')) {
					guest.connectionData = normalizeHttpHeaderData(this.request.headers);
				}

				visitor = await registerGuest(guest, {
					shouldConsiderIdleAgent: settings.get<boolean>('Livechat_enabled_when_agent_idle'),
					shouldConsiderOfflineAgent: settings.get<boolean>('Livechat_accept_chats_with_no_agents'),
				});
				if (!visitor) {
					throw new Error('error-livechat-visitor-registration');
				}
			}

			const guest = visitor;
			if (!guest) {
				throw new Error('error-invalid-token');
			}

			const sentMessages = await Promise.all(
				this.bodyParams.messages.map(async (message: { msg: string }): Promise<{ username: string; msg: string; ts: Date }> => {
					const messageToSend = {
						guest,
						message: {
							_id: Random.id(),
							rid,
							token: visitorToken,
							msg: message.msg,
						},
						roomInfo: {
							source: {
								type: isWidget(this.request.headers) ? OmnichannelSourceType.WIDGET : OmnichannelSourceType.API,
							},
						},
					};

					const sentMessage = await sendMessage(messageToSend);
					return {
						username: sentMessage.u.username,
						msg: sentMessage.msg,
						ts: sentMessage.ts,
					};
				}),
			);

			return API.v1.success({
				messages: sentMessages,
			});
		},
	);

// The livechat widget (packages/livechat) reads these routes' types from rest-typings, so they keep their declaration there.
type LivechatMessageEndpoints = Omit<
	ExtractRoutesFromAPI<typeof livechatMessageEndpoints>,
	'/v1/livechat/message/:_id' | '/v1/livechat/messages.history/:rid'
>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatMessageEndpoints {}
}
