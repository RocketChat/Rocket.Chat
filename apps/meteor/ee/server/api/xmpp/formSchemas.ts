import type { XmppFormInput } from '@rocket.chat/core-services';
import type { ISecurityLabel, IXmppFormField } from '@rocket.chat/core-typings';
import type { PaginatedRequest, PaginatedResult } from '@rocket.chat/rest-typings';
import { ajv, ajvQuery, paginatedResponseProperties, paginationQueryProperties } from '@rocket.chat/rest-typings';

import { SecurityLabelSchema } from '../abac/schemas';

/** A form as the administration and the room see it (fmn-spiral-6 pubsub-forms R9, R11) */
export type XmppFormView = {
	_id: string;
	slug: string;
	title: string;
	description?: string;
	rid: string;
	/** The room's name, when the room still exists */
	roomName?: string;
	fields: IXmppFormField[];
	version: number;
	/** The node remote clients read the template from, once an XMPP domain is set */
	node?: string;
	/** How many remote entities are told of each completed form */
	subscribers: number;
	updatedAt: string;
	updatedBy: { _id: string; username?: string };
};

/** The bounds the service checks a definition against too; these keep oversized requests out before it is asked */
const MAX_FIELDS = 50;
const MAX_OPTIONS = 100;
const MAX_TEXT = 1000;
const MAX_VALUE_LENGTH = 10_000;
const MAX_VALUES = 100;

const FormField = {
	type: 'object',
	properties: {
		var: { type: 'string', minLength: 1, maxLength: 64 },
		label: { type: 'string', minLength: 1, maxLength: 200 },
		type: { type: 'string', enum: ['text-single', 'text-multi', 'list-single', 'list-multi', 'boolean', 'datetime', 'number'] },
		required: { type: 'boolean' },
		description: { type: 'string', maxLength: MAX_TEXT },
		options: {
			type: 'array',
			maxItems: MAX_OPTIONS,
			items: {
				type: 'object',
				properties: { label: { type: 'string', maxLength: 200 }, value: { type: 'string', maxLength: 256 } },
				required: ['label', 'value'],
				additionalProperties: false,
			},
		},
		min: { type: 'string', maxLength: 64 },
		max: { type: 'string', maxLength: 64 },
		regex: { type: 'string', maxLength: 256 },
	},
	required: ['var', 'label', 'type', 'required'],
	additionalProperties: false,
};

const FormView = {
	type: 'object',
	properties: {
		_id: { type: 'string' },
		slug: { type: 'string' },
		title: { type: 'string' },
		description: { type: 'string' },
		rid: { type: 'string' },
		roomName: { type: 'string' },
		fields: { type: 'array', items: FormField },
		version: { type: 'integer', minimum: 1 },
		node: { type: 'string' },
		subscribers: { type: 'integer', minimum: 0 },
		updatedAt: { type: 'string' },
		updatedBy: {
			type: 'object',
			properties: { _id: { type: 'string' }, username: { type: 'string' } },
			required: ['_id'],
			additionalProperties: false,
		},
	},
	required: ['_id', 'slug', 'title', 'rid', 'fields', 'version', 'subscribers', 'updatedAt', 'updatedBy'],
	additionalProperties: false,
};

const FormId = { type: 'string', minLength: 1, maxLength: 64 };

export const GETXmppFormsListQuerySchema = ajvQuery.compile<PaginatedRequest<{ text?: string }>>({
	type: 'object',
	properties: {
		text: { type: 'string', maxLength: 100 },
		...paginationQueryProperties,
	},
	additionalProperties: false,
});

export const GETXmppFormsListResponseSchema = ajv.compile<PaginatedResult<{ forms: XmppFormView[]; service?: string }>>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
		forms: { type: 'array', items: FormView },
		service: { type: 'string' },
		...paginatedResponseProperties,
	},
	required: ['forms', 'count', 'offset', 'total'],
	additionalProperties: false,
});

export const GETXmppFormsInfoQuerySchema = ajvQuery.compile<{ formId: string }>({
	type: 'object',
	properties: { formId: FormId },
	required: ['formId'],
	additionalProperties: false,
});

export const XmppFormResponseSchema = ajv.compile<{ form: XmppFormView }>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
		form: FormView,
	},
	required: ['form'],
	additionalProperties: false,
});

export const POSTXmppFormsSaveBodySchema = ajv.compile<XmppFormInput & { formId?: string }>({
	type: 'object',
	properties: {
		formId: FormId,
		slug: { type: 'string', minLength: 1, maxLength: 63 },
		title: { type: 'string', minLength: 1, maxLength: 100 },
		description: { type: 'string', maxLength: MAX_TEXT },
		rid: { type: 'string', minLength: 1 },
		fields: { type: 'array', minItems: 1, maxItems: MAX_FIELDS, items: FormField },
	},
	required: ['slug', 'title', 'rid', 'fields'],
	additionalProperties: false,
});

export const POSTXmppFormsImportTestFormBodySchema = ajv.compile<{ rid: string }>({
	type: 'object',
	properties: { rid: { type: 'string', minLength: 1 } },
	required: ['rid'],
	additionalProperties: false,
});

export const POSTXmppFormsRetractBodySchema = ajv.compile<{ formId: string }>({
	type: 'object',
	properties: { formId: FormId },
	required: ['formId'],
	additionalProperties: false,
});

export const SuccessResponseSchema = ajv.compile<void>({
	type: 'object',
	properties: { success: { type: 'boolean', enum: [true] } },
	additionalProperties: false,
});

export const GETXmppFormsForRoomQuerySchema = ajvQuery.compile<{ rid: string }>({
	type: 'object',
	properties: { rid: { type: 'string', minLength: 1 } },
	required: ['rid'],
	additionalProperties: false,
});

export const GETXmppFormsForRoomResponseSchema = ajv.compile<{ forms: XmppFormView[] }>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
		forms: { type: 'array', items: FormView },
	},
	required: ['forms'],
	additionalProperties: false,
});

export const POSTXmppFormsSubmitBodySchema = ajv.compile<{
	formId: string;
	values: Record<string, string[]>;
	securityLabel?: ISecurityLabel;
}>({
	type: 'object',
	properties: {
		formId: FormId,
		values: {
			type: 'object',
			maxProperties: MAX_FIELDS,
			additionalProperties: { type: 'array', maxItems: MAX_VALUES, items: { type: 'string', maxLength: MAX_VALUE_LENGTH } },
		},
		securityLabel: SecurityLabelSchema,
	},
	required: ['formId', 'values'],
	additionalProperties: false,
});

export const POSTXmppFormsSubmitResponseSchema = ajv.compile<{ mid: string }>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
		mid: { type: 'string' },
	},
	required: ['mid'],
	additionalProperties: false,
});
