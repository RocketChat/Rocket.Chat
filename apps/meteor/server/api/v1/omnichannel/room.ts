import { Omnichannel, isClientSafeError } from '@rocket.chat/core-services';
import type { ILivechatAgent, IOmnichannelRoom, IUser, SelectedAgent, TransferByData, TransferData } from '@rocket.chat/core-typings';
import { isOmnichannelRoom, OmnichannelSourceType } from '@rocket.chat/core-typings';
import { LivechatVisitors, Users, LivechatRooms } from '@rocket.chat/models';
import {
	isLiveChatRoomForwardProps,
	isPOSTLivechatRoomCloseParams,
	isPOSTLivechatRoomSurveyParams,
	isLiveChatRoomJoinProps,
	isLiveChatRoomSaveInfoProps,
	isPOSTLivechatRoomCloseByUserParams,
	isPOSTLivechatRoomsCloseAll,
	isPOSTLivechatRoomsCloseAllSuccessResponse,
	POSTLivechatRemoveRoomSuccess,
	isPOSTLivechatRemoveRoomParams,
	validateBadRequestErrorResponse,
	validateUnauthorizedErrorResponse,
	validateForbiddenErrorResponse,
	ajv,
	isGETLivechatRoomParams,
	isPOSTLivechatVisitorDepartmentTransferParams,
	validateSuccessResponse,
} from '@rocket.chat/rest-typings';

import { API } from '../..';
import { canAccessRoomAsync } from '../../../lib/authorization';
import { hasPermissionAsync } from '../../../lib/authorization/hasPermission';
import { callbacks } from '../../../lib/callbacks';
import { i18n } from '../../../lib/i18n';
import { closeLivechatRoom } from '../../../lib/omnichannel/closeLivechatRoom';
import { closeRoom } from '../../../lib/omnichannel/closeRoom';
import { saveGuest } from '../../../lib/omnichannel/guests';
import { normalizeTransferredByData } from '../../../lib/omnichannel/Helper';
import type { CloseRoomParams } from '../../../lib/omnichannel/localTypes';
import { livechatLogger } from '../../../lib/omnichannel/logger';
import { createRoom, removeOmnichannelRoom, saveRoomInfo } from '../../../lib/omnichannel/rooms';
import { transfer } from '../../../lib/omnichannel/transfer';
import { addUserToRoom } from '../../../lib/rooms/addUserToRoom';
import { settings as rcSettings } from '../../../settings';
import type { ExtractRoutesFromAPI } from '../../ApiClass';
import { isWidget } from '../../lib/isWidget';
import { findGuest, findRoom, settings, findAgent } from './lib/livechat';

const isAgentWithInfo = (agentObj: ILivechatAgent | { hiddenInfo: boolean }): agentObj is ILivechatAgent => !('hiddenInfo' in agentObj);

const livechatRoomEndpoints = API.v1
	.get(
		'livechat/room',
		{
			summary: 'Get or Create Omnichannel Rooms',
			tags: ['Omnichannel Rooms'],
			description: `Get the data of an existing room of a visitor. If a room doesn't exist for the visitor, a new room is created.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.1.0   | Unknown query parameters return \`400\`. Validation error messages changed. |`,
			examples: {
				query: {
					token: 'iNKE8a6k6cjbqWhWd',
					rid: 'kCJDd5peKiZnGJLPq',
					agentId: 'XycfA5CetCPuEjqxw',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								room: {
									_id: 'kCJDd5peKiZnGJLPq',
									fname: 'Mary',
									t: 'l',
									v: {
										_id: '47Dajwh9DjpnTAugW',
										username: 'guest-165',
										token: '8s7e9ony6ctl27e1qf8kue',
										status: 'offline',
										lastMessageTs: '2021-07-09T20:20:58.755Z',
									},
									departmentId: 'CAJioQNAvLnYWTy8i',
									default: false,
									ro: false,
									sysMes: true,
									open: true,
									msgs: 7,
									ts: '2021-07-09T20:12:19.795Z',
									_updatedAt: '2021-07-09T20:21:07.334Z',
									lm: '2021-07-09T20:20:58.755Z',
									customFields: {
										salesforceCrmContactId: '0032y000009mtOIAAY',
									},
									usersCount: 2,
									cl: false,
									departmentAncestors: ['sriw2wmP2Zz2pPrre'],
									lastMessage: {
										_id: 'SgrsSm3HNGrG5xTmk',
										rid: 'kCJDd5peKiZnGJLPq',
										msg: 'd',
										token: '8s7e9ony6ctl27e1qf8kue',
										alias: 'Mary',
										ts: '2021-07-09T20:20:58.755Z',
										u: {
											_id: '47Dajwh9DjpnTAugW',
											username: 'guest-165',
											name: 'Mary',
										},
										_updatedAt: '2021-07-09T20:20:58.896Z',
										urls: [],
										mentions: [],
										channels: [],
										md: [
											{
												type: 'PARAGRAPH',
												value: [
													{
														type: 'PLAIN_TEXT',
														value: 'd',
													},
												],
											},
										],
										newRoom: false,
										showConnecting: true,
									},
									metrics: {
										reaction: {
											fd: '2021-07-09T20:19:53.243Z',
											ft: 23.821,
											tt: 24.006,
										},
										response: {
											avg: 226.4365,
											fd: '2021-07-09T20:19:53.243Z',
											ft: 452.688,
											total: 2,
											tt: 452.873,
										},
										v: {
											lq: '2021-07-09T20:20:58.755Z',
										},
										servedBy: {
											lr: '2021-07-09T20:19:53.077Z',
										},
									},
									servedBy: {
										_id: 'XycfA5CetCPuEjqxw',
										username: 'jane.doe',
										ts: '2021-07-09T20:19:29.422Z',
									},
									waitingResponse: true,
								},
								newRoom: false,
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
						'Example 2': {
							value: {
								success: false,
								error: 'must NOT have additional properties [error-invalid-params]',
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				priority: 'ID of the priority to set on the room when a new room is created.',
				sla: 'ID of the SLA policy to set on the room when a new room is created.',
				token: 'The visitor token.',
				rid: 'The room ID.',
				agentId: 'The agent ID.',
			},
			rateLimiterOptions: {
				numRequestsAllowed: 5,
				intervalTimeInMS: 60000,
			},
			query: isGETLivechatRoomParams,
			response: {
				200: ajv.compile<{ room: IOmnichannelRoom; newRoom: boolean }>({
					type: 'object',
					properties: {
						room: { type: 'object' },
						newRoom: { type: 'boolean' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['room', 'newRoom', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
			},
		},
		async function action() {
			const { token, rid, agentId, ...extraParams } = this.queryParams;

			const guest = token && (await findGuest(token));
			if (!guest) {
				throw new Error('invalid-token');
			}

			if (!rid) {
				const room = await LivechatRooms.findOneOpenByVisitorToken(token, {});
				if (room) {
					return API.v1.success({ room, newRoom: false });
				}

				let agent: SelectedAgent | undefined;
				const agentObj = agentId && (await findAgent(agentId));
				if (agentObj) {
					if (isAgentWithInfo(agentObj)) {
						const { username = undefined } = agentObj;
						agent = { agentId, username };
					} else {
						agent = { agentId };
					}
				}

				const roomInfo = {
					source: {
						...(isWidget(this.request.headers)
							? { type: OmnichannelSourceType.WIDGET, destination: this.request.headers.get('host') ?? undefined }
							: { type: OmnichannelSourceType.API }),
					},
				};

				const newRoom = await createRoom({
					visitor: guest,
					roomInfo,
					agent,
					extraData: extraParams,
				});

				return API.v1.success({
					room: newRoom,
					newRoom: true,
				});
			}

			const froom = await LivechatRooms.findOneOpenByRoomIdAndVisitorToken(rid, token, {});
			if (!froom) {
				throw new Error('invalid-room');
			}

			return API.v1.success({ room: froom, newRoom: false });
		},
	) // Note: use this route if a visitor is closing a room
	// If a RC user(like eg agent) is closing a room, use the `livechat/room.closeByUser` route
	.post(
		'livechat/room.close',
		{
			summary: 'Close Omnichannel Room by Visitor',
			tags: ['Omnichannel Rooms'],
			description: 'If you are a visitor, use this endpoint to close the room.',
			examples: {
				body: {
					'Example 1': {
						value: {
							rid: 'XFzMqgn33DcsQkpJp',
							token: 'iNKE8a6k6cjbqWhWd',
						},
					},
				},
				response: {
					200: {
						'Success Example': {
							value: {
								rid: 'XFzMqgn33DcsQkpJp',
								comment: 'Closed by visitor',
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
						'Example 2': {
							value: {
								success: false,
								error: "must have required property 'rid' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			body: isPOSTLivechatRoomCloseParams,
			response: {
				200: ajv.compile<{ rid: string; comment: string }>({
					type: 'object',
					properties: {
						rid: { type: 'string' },
						comment: { type: 'string' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['rid', 'comment', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
			},
		},
		async function action() {
			const { rid, token } = this.bodyParams;

			if (!rcSettings.get('Omnichannel_allow_visitors_to_close_conversation')) {
				throw new Error('error-not-allowed-to-close-conversation');
			}

			const visitor = await findGuest(token);
			if (!visitor) {
				throw new Error('invalid-token');
			}

			const room = await findRoom(token, rid);
			if (!room) {
				throw new Error('invalid-room');
			}

			if (!room.open) {
				throw new Error('room-closed');
			}

			const language = rcSettings.get<string>('Language') || 'en';
			const comment = i18n.t('Closed_by_visitor', { lng: language });

			const options: CloseRoomParams['options'] = {};
			if (room.servedBy) {
				const servingAgent: Pick<IUser, '_id' | 'name' | 'username' | 'utcOffset' | 'settings' | 'language'> | null =
					await Users.findOneById(room.servedBy._id, {
						projection: {
							name: 1,
							username: 1,
							utcOffset: 1,
							settings: 1,
							language: 1,
						},
					});

				if (servingAgent?.settings?.preferences?.omnichannelTranscriptPDF) {
					options.pdfTranscript = {
						requestedBy: servingAgent._id,
					};
				}

				// We'll send the transcript by email only if the setting is disabled (that means, we're not asking the user if he wants to receive the transcript by email)
				// And the agent has the preference enabled to send the transcript by email and the visitor has an email address
				// When Livechat_enable_transcript is enabled, the email will be sent via livechat/transcript route
				if (
					!rcSettings.get<boolean>('Livechat_enable_transcript') &&
					servingAgent?.settings?.preferences?.omnichannelTranscriptEmail &&
					visitor.visitorEmails?.length &&
					visitor.visitorEmails?.[0]?.address
				) {
					const visitorEmail = visitor.visitorEmails?.[0]?.address;

					const language = servingAgent.language || rcSettings.get<string>('Language') || 'en';
					const t = i18n.getFixedT(language);
					const subject = t('Transcript_of_your_livechat_conversation');

					options.emailTranscript = {
						sendToVisitor: true,
						requestData: {
							email: visitorEmail,
							requestedAt: new Date(),
							requestedBy: servingAgent,
							subject,
						},
					};
				}
			}

			await closeRoom({ visitor, room, comment, options });

			return API.v1.success({ rid, comment });
		},
	)
	.post(
		'livechat/room.closeByUser',
		{
			summary: 'Close Omnichannel Room',
			tags: ['Omnichannel Rooms'],
			description: 'If you are an Omnichannel user (agent, manager), use this endpoint to close the room.',
			examples: {
				body: {
					Example: {
						value: {
							rid: '8ceKgWvo5qT5TrCRN',
							comment: 'close via API',
							tags: ['abc', 'abc'],
							transcriptEmail: {
								sendToVisitor: true,
								requestData: {
									email: 'test@example.com',
									subject: 'transcript',
								},
							},
						},
					},
				},
				response: {
					400: {
						'Invalid parameter': {
							value: {
								success: false,
								error: "must have required property 'rid' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Room already closed': {
							value: {
								success: false,
								error: 'error-room-already-closed',
							},
						},
					},
				},
			},
			body: isPOSTLivechatRoomCloseByUserParams,
			authRequired: true,
			permissionsRequired: ['close-livechat-room'],
			response: {
				200: validateSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { rid, comment, tags, generateTranscriptPdf, transcriptEmail, forceClose } = this.bodyParams;

			const allowForceClose = rcSettings.get<boolean>('Omnichannel_allow_force_close_conversations');
			const isForceClosing = allowForceClose && forceClose;

			if (isForceClosing) {
				livechatLogger.warn({ msg: 'Force closing a conversation', user: this.userId, room: rid });
			}

			await closeLivechatRoom(this.user, rid, {
				comment,
				tags,
				generateTranscriptPdf,
				transcriptEmail,
				forceClose: isForceClosing,
			});

			return API.v1.success();
		},
	)
	.post(
		'livechat/room.survey',
		{
			summary: 'Survey Omnichannel Room',
			tags: ['Omnichannel Rooms'],
			description: 'Provide feedback on an Omnichannel room.',
			examples: {
				body: {
					'Example 1': {
						value: {
							rid: 'gMMeBpWyLeowCrzBv',
							token: 'd4a8338e5a7d98b6750b4f839431b34a3f4813b2c43f7d89597948f21f607bb4',
							data: [
								{
									name: 'additionalFeedback',
									value: 'Thankszzzzz',
								},
							],
						},
					},
				},
				response: {
					200: {
						'Success Example': {
							value: {
								rid: 'gMMeBpWyLeowCrzBv',
								data: {
									additionalFeedback: 'Thankszzzzz',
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
			body: isPOSTLivechatRoomSurveyParams,
			response: {
				200: ajv.compile<{ rid: string; data: { [k: string]: string } }>({
					type: 'object',
					properties: {
						rid: { type: 'string' },
						data: { type: 'object', additionalProperties: { type: 'string' } },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['rid', 'data', 'success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
			},
		},
		async function action() {
			const { rid, token, data } = this.bodyParams;

			const visitor = await findGuest(token);
			if (!visitor) {
				throw new Error('invalid-token');
			}

			const room = await findRoom(token, rid);
			if (!room) {
				throw new Error('invalid-room');
			}

			const config = await settings();
			if (!config.survey?.items || !config.survey.values) {
				throw new Error('invalid-livechat-config');
			}

			const updateData: { [k: string]: string } = {};
			for (const item of data) {
				if ((config.survey.items.includes(item.name) && config.survey.values.includes(item.value)) || item.name === 'additionalFeedback') {
					updateData[item.name] = item.value;
				}
			}

			if (Object.keys(updateData).length === 0) {
				throw new Error('invalid-data');
			}

			if (!(await LivechatRooms.updateSurveyFeedbackById(room._id, updateData))) {
				return API.v1.failure();
			}

			return API.v1.success({ rid, data: updateData });
		},
	)
	.post(
		'livechat/room.forward',
		{
			summary: 'Forward Omnichannel Room',
			tags: ['Omnichannel Rooms'],
			description: `Use this endpoint to transfer  a chat to another department or agent. When transfering the chat to another department, you can also specify a default agent in that department to receive the chat if  an [auto-assignment routing algorithm](https://docs.rocket.chat/docs/queue-types-routing-algorithm) is enabled.

### Changelog
| Version | Description  |
| ------- |--------------|
| 7.10.0  | Added support for selecting a default agent when transferring chat to another department.         |`,
			examples: {
				body: {
					Example: {
						value: {
							roomId: 'XFzMqgn33DcsQkpJp',
							userId: 'iNKE8a6k6cjbqWhWd',
						},
					},
				},
				response: {
					400: {
						Example: {
							value: {
								success: false,
								error: "must have required property 'roomId' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['view-l-room', 'transfer-livechat-guest'],
			body: isLiveChatRoomForwardProps,
			response: {
				200: validateSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const transferData = this.bodyParams as typeof this.bodyParams & {
				transferredBy: TransferByData;
				transferredTo?: { _id: string; username?: string; name?: string };
			};

			const room = await LivechatRooms.findOneById(this.bodyParams.roomId);
			if (room?.t !== 'l') {
				throw new Error('error-invalid-room');
			}

			if (!room.open) {
				throw new Error('This_conversation_is_already_closed');
			}

			if (!(await Omnichannel.isWithinMACLimit(room))) {
				throw new Error('error-mac-limit-reached');
			}

			const guest = await LivechatVisitors.findOneEnabledById(room.v?._id);
			if (!guest) {
				throw new Error('error-invalid-visitor');
			}

			transferData.transferredBy = normalizeTransferredByData(this.user, room);
			if (transferData.userId) {
				const userToTransfer = await Users.findOneById(transferData.userId);
				if (userToTransfer) {
					transferData.transferredTo = {
						_id: userToTransfer._id,
						username: userToTransfer.username,
						name: userToTransfer.name,
					};
				}
			}

			const chatForwardedResult = await transfer(room, guest, transferData);
			if (!chatForwardedResult) {
				throw new Error('error-forwarding-chat');
			}

			return API.v1.success();
		},
	)
	.get(
		'livechat/room.join',
		{
			summary: 'Join Omnichannel Room',
			tags: ['Omnichannel Rooms'],
			description: `Call this endpoint to join an Omnichannel room.
Permission required: \`view-l-room\``,
			examples: {
				query: {
					roomId: 'gMMeBpWyLeowCrzBv',
				},
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'roomId' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: 'error-invalid-room',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				roomId: 'The room ID that you want to join.',
			},
			authRequired: true,
			permissionsRequired: ['view-l-room'],
			query: isLiveChatRoomJoinProps,
			response: {
				200: validateSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { roomId } = this.queryParams;

			const { user } = this;

			if (!user) {
				throw new Error('error-unauthenticated');
			}

			const room = await LivechatRooms.findOneById(roomId);

			if (!room) {
				throw new Error('error-invalid-room');
			}

			if (!room.open) {
				throw new Error('room-closed');
			}

			if (!(await Omnichannel.isWithinMACLimit(room))) {
				throw new Error('error-mac-limit-reached');
			}

			if (!(await canAccessRoomAsync(room, user))) {
				throw new Error('error-not-allowed');
			}

			await addUserToRoom(roomId, user);

			return API.v1.success();
		},
	)
	.post(
		'livechat/room.saveInfo',
		{
			summary: 'Update Omnichannel Room',
			tags: ['Omnichannel Rooms'],
			description: `Edit an Omnichannel room. Update the topic, tags, and other details.
Permission required: \`view-l-room\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|5.3.0            | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							guestData: {
								_id: 'rbAXPnMktTFbNpwtJ',
							},
							roomData: {
								_id: 'nf52k8bpJ8y7oHmwk',
								topic: 'Hmm',
								tags: ['testtags'],
							},
						},
					},
				},
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'guestData' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: "must have required property 'roomData' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['view-l-room'],
			body: isLiveChatRoomSaveInfoProps,
			response: {
				200: validateSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { roomData, guestData } = this.bodyParams;
			const room = await LivechatRooms.findOneById(roomData._id);
			if (!room || !isOmnichannelRoom(room)) {
				throw new Error('error-invalid-room');
			}

			if (
				(!room.servedBy || room.servedBy._id !== this.userId) &&
				!(await hasPermissionAsync(this.user, 'save-others-livechat-room-info'))
			) {
				return API.v1.forbidden();
			}

			if (room.sms) {
				delete guestData.phone;
			}

			// We want this both operations to be concurrent, so we have to go with Promise.allSettled
			const result = await Promise.allSettled([saveGuest(guestData, this.userId), saveRoomInfo(roomData)]);

			const firstError = result.find((item) => item.status === 'rejected');
			if (firstError) {
				throw new Error(firstError.reason.error);
			}

			await callbacks.run('livechat.saveInfo', await LivechatRooms.findOneById(roomData._id), {
				user: this.user,
				oldRoom: room,
			});

			return API.v1.success();
		},
	);

// The livechat widget (packages/livechat) reads these routes' types from rest-typings, so they keep their declaration there.
type LivechatRoomEndpoints = Omit<ExtractRoutesFromAPI<typeof livechatRoomEndpoints>, '/v1/livechat/room' | '/v1/livechat/room.survey'>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatRoomEndpoints {}
}

const livechatVisitorDepartmentTransfer = API.v1.post(
	'livechat/visitor/department.transfer',
	{
		summary: 'Visitor Transfer Room',
		tags: ['Omnichannel Rooms'],
		description: 'This endpoint can be used by visitors to transfer an ongoing chat to another department.',
		examples: {
			body: {
				'Example 1': {
					value: {
						token: '2c9035b72dec31be7e9ccbb3cbd9952394ea41c1517b76c528d403c00a3fccf9',
						rid: 'dCBiZX3XPWyPsa6pt',
						department: '68304887113ac52640bc1ca6',
					},
				},
			},
			response: {
				400: {
					'Example 1': {
						value: {
							success: false,
							errorType: 'error-invalid-params',
							error: "must have required property 'token'",
						},
					},
				},
			},
		},
		response: {
			200: ajv.compile<{ success: boolean }>({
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
		},
		body: isPOSTLivechatVisitorDepartmentTransferParams,
	},
	async function action() {
		const { rid, token, department } = this.bodyParams;

		const visitor = await findGuest(token);
		if (!visitor) {
			return API.v1.failure('invalid-token');
		}
		const room = await LivechatRooms.findOneById(rid);

		if (room?.t !== 'l') {
			return API.v1.failure('error-invalid-room');
		}

		if (!room.open) {
			return API.v1.failure('This_conversation_is_already_closed');
		}

		// As this is a visitor endpoint, we should not show the mac limit error
		if (!(await Omnichannel.isWithinMACLimit(room))) {
			return API.v1.failure('error-transefing-chat');
		}

		const guest = await LivechatVisitors.findOneEnabledById(room.v?._id);
		if (!guest) {
			return API.v1.failure('error-invalid-visitor');
		}

		const transferredBy = normalizeTransferredByData(
			{ _id: guest._id, username: guest.username, name: guest.name, userType: 'visitor' },
			room,
		);

		const transferData: TransferData = { transferredBy, departmentId: department };

		const chatForwardedResult = await transfer(room, guest, transferData);
		if (!chatForwardedResult) {
			return API.v1.failure('error-transfering-chat');
		}

		return API.v1.success({ success: true });
	},
);

type LivechatAnalyticsEndpoints = ExtractRoutesFromAPI<typeof livechatVisitorDepartmentTransfer>;
declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatAnalyticsEndpoints {}
}

const livechatRoomsEndpoints = API.v1
	.post(
		'livechat/rooms.delete',
		{
			summary: 'Remove a Closed Omnichannel Room',
			tags: ['Omnichannel Rooms'],
			description: `Use this endpoint to delete a specific closed Omnichannel room from the workspace. Permission required: \`remove-closed-livechat-room\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|7.12.0            | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							roomId: 'nXHYnNu38qKRRtZDi',
						},
					},
				},
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								errorType: 'error-invalid-params',
								error: "must have required property 'roomId'",
							},
						},
					},
				},
			},
			response: {
				200: POSTLivechatRemoveRoomSuccess,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
			authRequired: true,
			permissionsRequired: ['remove-closed-livechat-room'],
			body: isPOSTLivechatRemoveRoomParams,
		},
		async function action() {
			const { roomId } = this.bodyParams;

			try {
				await removeOmnichannelRoom(roomId);
				return API.v1.success();
			} catch (error: unknown) {
				if (isClientSafeError(error)) {
					return API.v1.failure(error.reason);
				}

				return API.v1.failure('error-removing-room');
			}
		},
	)
	.post(
		'livechat/rooms.removeAllClosedRooms',
		{
			summary: 'Remove Closed Omnichannel Rooms',
			tags: ['Omnichannel Rooms'],
			description: `Use this endpoint to remove closed Omnichannel rooms. 

Permission required: \`remove-closed-livechat-rooms\`. (On the workspace UI, go to **Manage** > **Workspace** > **Permissions**. Search for the \`Remove All Closed Omnichannel Rooms\` permission. By default, livechat managers and monitors have this permission.)

### Changelog
| Version      | Description |
| ---------------- | ------------|
|9.0.0   | The \`403\` response returns \`errorType: error-forbidden\`.       |
|7.11.0            | Added       |`,
			examples: {
				response: {
					200: {
						'Example 1': {
							value: {
								removedRooms: 19,
								success: true,
							},
						},
					},
					403: {
						'Example 1': {
							value: {
								success: false,
								error: 'User does not have the permissions required for this action',
								errorType: 'error-forbidden',
							},
						},
					},
				},
			},
			response: {
				200: isPOSTLivechatRoomsCloseAllSuccessResponse,
			},
			authRequired: true,
			permissionsRequired: ['remove-closed-livechat-rooms'],
			body: isPOSTLivechatRoomsCloseAll,
		},
		async function action() {
			livechatLogger.info({ msg: 'User is removing all closed rooms', userId: this.userId });

			const params = this.bodyParams;

			const extraQuery = await callbacks.run('livechat.applyRoomRestrictions', {}, { userId: this.userId });
			const promises: Promise<void>[] = [];
			await LivechatRooms.findClosedRooms(params?.departmentIds, {}, extraQuery).forEach(({ _id }: IOmnichannelRoom) => {
				promises.push(removeOmnichannelRoom(_id));
			});
			await Promise.all(promises);

			livechatLogger.info({ msg: 'User removed closed rooms', userId: this.userId, removedRooms: promises.length });
			return API.v1.success({ removedRooms: promises.length });
		},
	);

type LivechatRoomsEndpoints = ExtractRoutesFromAPI<typeof livechatRoomsEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatRoomsEndpoints {}
}
