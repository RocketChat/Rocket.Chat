import { ScheduledMessage } from '@rocket.chat/core-services';
import type { IScheduledMessage } from '@rocket.chat/core-typings';
import type { ScheduledMessagesCreateProps, ScheduledMessagesIdProps, ScheduledMessagesUpdateProps } from '@rocket.chat/rest-typings';
import { ajv, validateBadRequestErrorResponse, validateUnauthorizedErrorResponse } from '@rocket.chat/rest-typings';

import { API } from '../api';

const filesSchema = {
	type: 'array',
	items: {
		type: 'object',
		properties: { _id: { type: 'string', minLength: 1 }, name: { type: 'string' }, description: { type: 'string' } },
		required: ['_id', 'name'],
		additionalProperties: false,
	},
};

const contentSchema = {
	type: 'object',
	properties: {
		algorithm: { type: 'string', const: 'rc.v2.aes-sha2' },
		kid: { type: 'string', minLength: 1 },
		iv: { type: 'string', minLength: 1 },
		ciphertext: { type: 'string', minLength: 1 },
	},
	required: ['algorithm', 'kid', 'iv', 'ciphertext'],
	additionalProperties: false,
};

const e2eMentionsSchema = {
	type: 'object',
	properties: {
		e2eUserMentions: { type: 'array', items: { type: 'string' } },
		e2eChannelMentions: { type: 'array', items: { type: 'string' } },
	},
	additionalProperties: false,
};

const isCreateBody = ajv.compile<ScheduledMessagesCreateProps>({
	type: 'object',
	properties: {
		rid: { type: 'string', minLength: 1 },
		msg: { type: 'string' },
		scheduledAt: { type: 'string', format: 'date-time' },
		tmid: { type: 'string', minLength: 1 },
		tshow: { type: 'boolean' },
		files: filesSchema,
		t: { type: 'string', enum: ['e2e'] },
		content: contentSchema,
		e2eMentions: e2eMentionsSchema,
	},
	required: ['rid', 'msg', 'scheduledAt'],
	additionalProperties: false,
});

const isUpdateBody = ajv.compile<ScheduledMessagesUpdateProps>({
	type: 'object',
	properties: {
		scheduledMessageId: { type: 'string', minLength: 1 },
		msg: { type: 'string' },
		scheduledAt: { type: 'string', format: 'date-time' },
		files: filesSchema,
		content: contentSchema,
		e2eMentions: e2eMentionsSchema,
	},
	required: ['scheduledMessageId'],
	anyOf: [{ required: ['msg'] }, { required: ['scheduledAt'] }, { required: ['files'] }, { required: ['content'] }],
	additionalProperties: false,
});

const isIdBody = ajv.compile<ScheduledMessagesIdProps>({
	type: 'object',
	properties: { scheduledMessageId: { type: 'string', minLength: 1 } },
	required: ['scheduledMessageId'],
	additionalProperties: false,
});

const scheduledMessageResponse = ajv.compile<{ scheduledMessage: IScheduledMessage }>({
	type: 'object',
	properties: {
		scheduledMessage: { $ref: '#/components/schemas/IScheduledMessage' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['scheduledMessage', 'success'],
	additionalProperties: false,
});

const listResponse = ajv.compile<{ scheduledMessages: IScheduledMessage[] }>({
	type: 'object',
	properties: {
		scheduledMessages: { type: 'array', items: { $ref: '#/components/schemas/IScheduledMessage' } },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['scheduledMessages', 'success'],
	additionalProperties: false,
});

const successResponse = ajv.compile<void>({
	type: 'object',
	properties: { success: { type: 'boolean', enum: [true] } },
	required: ['success'],
	additionalProperties: false,
});

const errorResponses = { 400: validateBadRequestErrorResponse, 401: validateUnauthorizedErrorResponse };

API.experimental
	.post(
		'scheduledMessages.create',
		{
			summary: 'Schedule a Message',
			tags: ['Chat'],
			authRequired: true,
			body: isCreateBody,
			response: { 200: scheduledMessageResponse, ...errorResponses },
		},
		async function action() {
			const { scheduledAt, ...params } = this.bodyParams;
			const scheduledMessage = await ScheduledMessage.create(this.userId, { ...params, scheduledAt: new Date(scheduledAt) });
			return API.experimental.success({ scheduledMessage });
		},
	)
	.get(
		'scheduledMessages.list',
		{
			summary: 'List Your Scheduled Messages',
			tags: ['Chat'],
			authRequired: true,
			response: { 200: listResponse, ...errorResponses },
		},
		async function action() {
			return API.experimental.success({ scheduledMessages: await ScheduledMessage.list(this.userId) });
		},
	)
	.post(
		'scheduledMessages.update',
		{
			summary: 'Update a Scheduled Message',
			tags: ['Chat'],
			authRequired: true,
			body: isUpdateBody,
			response: { 200: scheduledMessageResponse, ...errorResponses },
		},
		async function action() {
			const { scheduledMessageId, scheduledAt, ...params } = this.bodyParams;
			const scheduledMessage = await ScheduledMessage.update(this.userId, scheduledMessageId, {
				...params,
				...(scheduledAt && { scheduledAt: new Date(scheduledAt) }),
			});
			return API.experimental.success({ scheduledMessage });
		},
	)
	.post(
		'scheduledMessages.sendNow',
		{
			summary: 'Send a Scheduled Message Now',
			tags: ['Chat'],
			authRequired: true,
			body: isIdBody,
			response: { 200: successResponse, ...errorResponses },
		},
		async function action() {
			await ScheduledMessage.sendNow(this.userId, this.bodyParams.scheduledMessageId);
			return API.experimental.success();
		},
	)
	.post(
		'scheduledMessages.delete',
		{
			summary: 'Delete a Scheduled Message',
			tags: ['Chat'],
			authRequired: true,
			body: isIdBody,
			response: { 200: successResponse, ...errorResponses },
		},
		async function action() {
			await ScheduledMessage.delete(this.userId, this.bodyParams.scheduledMessageId);
			return API.experimental.success();
		},
	);
