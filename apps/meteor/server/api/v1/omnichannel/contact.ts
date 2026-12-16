import { ClientSafeError } from '@rocket.chat/core-services';
import type { ILivechatContact, ILivechatContactChannel, ILivechatVisitor } from '@rocket.chat/core-typings';
import { LivechatContacts, LivechatCustomField, LivechatVisitors } from '@rocket.chat/models';
import {
	isPOSTOmnichannelContactProps,
	isGETOmnichannelContactProps,
	isGETOmnichannelContactSearchProps,
	isPOSTOmnichannelContactsProps,
	isPOSTUpdateOmnichannelContactsProps,
	isGETOmnichannelContactsProps,
	isGETOmnichannelContactHistoryProps,
	isGETOmnichannelContactsChannelsProps,
	isGETOmnichannelContactsSearchProps,
	isGETOmnichannelContactsCheckExistenceProps,
	isPOSTOmnichannelContactsConflictsProps,
	isPOSTOmnichannelContactDeleteProps,
	POSTOmnichannelContactDeleteSuccessSchema,
	ajv,
	validateBadRequestErrorResponse,
	validateUnauthorizedErrorResponse,
	validateForbiddenErrorResponse,
	validateNotFoundErrorResponse,
} from '@rocket.chat/rest-typings';
import type { ContactSearchChatsResult, ILivechatContactWithManagerData, PaginatedResult } from '@rocket.chat/rest-typings';
import { escapeRegExp, removeEmpty } from '@rocket.chat/tools';

import { API } from '../..';
import { createContact } from '../../../lib/omnichannel/contacts/createContact';
import { disableContactById } from '../../../lib/omnichannel/contacts/disableContact';
import { getContactChannelsGrouped } from '../../../lib/omnichannel/contacts/getContactChannelsGrouped';
import { getContactHistory } from '../../../lib/omnichannel/contacts/getContactHistory';
import { getContacts } from '../../../lib/omnichannel/contacts/getContacts';
import { registerContact } from '../../../lib/omnichannel/contacts/registerContact';
import { resolveContactConflicts } from '../../../lib/omnichannel/contacts/resolveContactConflicts';
import { updateContact } from '../../../lib/omnichannel/contacts/updateContact';
import type { ExtractRoutesFromAPI } from '../../ApiClass';
import { getPaginationItems } from '../../lib/getPaginationItems';

const visitorSchema = { type: 'object', nullable: true, properties: { _id: { type: 'string' } }, required: ['_id'] };

const contactSchema = { type: 'object', properties: { _id: { type: 'string' } }, required: ['_id'] };

const paginationProperties = { count: { type: 'number' }, offset: { type: 'number' }, total: { type: 'number' } };

const channelSchema = {
	type: 'object',
	properties: { name: { type: 'string' }, verified: { type: 'boolean' }, blocked: { type: 'boolean' }, visitor: { type: 'object' } },
	required: ['name', 'visitor'],
};

const contactErrorResponses = {
	400: validateBadRequestErrorResponse,
	401: validateUnauthorizedErrorResponse,
	403: validateForbiddenErrorResponse,
};

const omnichannelContactsEndpoints = API.v1
	.post(
		'omnichannel/contact',
		{
			authRequired: true,
			permissionsRequired: ['view-l-room'],
			body: isPOSTOmnichannelContactProps,
			response: {
				200: ajv.compile<{ contact: string }>({
					type: 'object',
					properties: { contact: { type: 'string' }, success: { type: 'boolean', enum: [true] } },
					required: ['contact', 'success'],
					additionalProperties: false,
				}),
				...contactErrorResponses,
			},
		},
		async function action() {
			const contact = await registerContact(this.bodyParams, this.userId);

			return API.v1.success({ contact });
		},
	)
	.get(
		'omnichannel/contact',
		{
			authRequired: true,
			permissionsRequired: ['view-l-room'],
			query: isGETOmnichannelContactProps,
			response: {
				200: ajv.compile<{ contact: Omit<ILivechatVisitor, 'token'> | null }>({
					type: 'object',
					properties: { contact: visitorSchema, success: { type: 'boolean', enum: [true] } },
					required: ['contact', 'success'],
					additionalProperties: false,
				}),
				...contactErrorResponses,
			},
		},
		async function action() {
			const contact = await LivechatVisitors.findOneEnabledById(this.queryParams.contactId, { projection: { token: 0 } });

			return API.v1.success({ contact });
		},
	)
	.get(
		'omnichannel/contact.search',
		{
			authRequired: true,
			permissionsRequired: ['view-l-room'],
			query: isGETOmnichannelContactSearchProps,
			response: {
				200: ajv.compile<{ contact: Omit<ILivechatVisitor, 'token'> | null }>({
					type: 'object',
					properties: { contact: visitorSchema, success: { type: 'boolean', enum: [true] } },
					required: ['contact', 'success'],
					additionalProperties: false,
				}),
				...contactErrorResponses,
			},
		},
		async function action() {
			const { email, phone, custom } = this.queryParams;

			let customCF: { [k: string]: string } = {};
			try {
				customCF = custom && JSON.parse(custom);
			} catch (e) {
				throw new ClientSafeError('error-invalid-params-custom');
			}

			if (!email && !phone && !Object.keys(customCF).length) {
				throw new ClientSafeError('error-invalid-params');
			}

			const foundCF = await (async () => {
				if (!custom) {
					return {};
				}

				const cfIds = Object.keys(customCF);

				const customFields = await LivechatCustomField.findMatchingCustomFieldsByIds(cfIds, 'visitor', true, {
					projection: { _id: 1 },
				}).toArray();

				return Object.fromEntries(customFields.map(({ _id }) => [`livechatData.${_id}`, new RegExp(escapeRegExp(customCF[_id]), 'i')]));
			})();

			const contact = await LivechatVisitors.findOneByEmailAndPhoneAndCustomField(email, phone, foundCF, { projection: { token: 0 } });
			return API.v1.success({ contact });
		},
	)
	.post(
		'omnichannel/contacts',
		{
			authRequired: true,
			permissionsRequired: ['create-livechat-contact'],
			body: isPOSTOmnichannelContactsProps,
			response: {
				200: ajv.compile<{ contactId: string }>({
					type: 'object',
					properties: { contactId: { type: 'string' }, success: { type: 'boolean', enum: [true] } },
					required: ['contactId', 'success'],
					additionalProperties: false,
				}),
				...contactErrorResponses,
			},
		},
		async function action() {
			const contactId = await createContact({ ...this.bodyParams, unknown: false });

			return API.v1.success({ contactId });
		},
	)
	.post(
		'omnichannel/contacts.update',
		{
			authRequired: true,
			permissionsRequired: ['update-livechat-contact'],
			body: isPOSTUpdateOmnichannelContactsProps,
			response: {
				200: ajv.compile<{ contact: ILivechatContact }>({
					type: 'object',
					properties: { contact: contactSchema, success: { type: 'boolean', enum: [true] } },
					required: ['contact', 'success'],
					additionalProperties: false,
				}),
				...contactErrorResponses,
			},
		},
		async function action() {
			const contact = await updateContact(removeEmpty(this.bodyParams));

			return API.v1.success({ contact });
		},
	)
	.post(
		'omnichannel/contacts.conflicts',
		{
			authRequired: true,
			permissionsRequired: ['update-livechat-contact'],
			body: isPOSTOmnichannelContactsConflictsProps,
			response: {
				200: ajv.compile<{ result: ILivechatContact }>({
					type: 'object',
					properties: { result: contactSchema, success: { type: 'boolean', enum: [true] } },
					required: ['result', 'success'],
					additionalProperties: false,
				}),
				...contactErrorResponses,
			},
		},
		async function action() {
			const result = await resolveContactConflicts(removeEmpty(this.bodyParams));

			return API.v1.success({ result });
		},
	)
	.get(
		'omnichannel/contacts.get',
		{
			authRequired: true,
			permissionsRequired: ['view-livechat-contact'],
			query: isGETOmnichannelContactsProps,
			response: {
				200: ajv.compile<{ contact: ILivechatContact }>({
					type: 'object',
					properties: { contact: contactSchema, success: { type: 'boolean', enum: [true] } },
					required: ['contact', 'success'],
					additionalProperties: false,
				}),
				...contactErrorResponses,
				404: validateNotFoundErrorResponse,
			},
		},
		async function action() {
			const { contactId } = this.queryParams;

			if (!contactId) {
				return API.v1.notFound();
			}

			const contact = await LivechatContacts.findOneEnabledById(contactId);

			if (!contact) {
				return API.v1.notFound();
			}

			return API.v1.success({ contact });
		},
	)
	.get(
		'omnichannel/contacts.search',
		{
			authRequired: true,
			permissionsRequired: ['view-livechat-contact'],
			query: isGETOmnichannelContactsSearchProps,
			response: {
				200: ajv.compile<PaginatedResult<{ contacts: ILivechatContactWithManagerData[] }>>({
					type: 'object',
					properties: {
						contacts: { type: 'array', items: contactSchema },
						...paginationProperties,
						success: { type: 'boolean', enum: [true] },
					},
					required: ['contacts', 'count', 'offset', 'total', 'success'],
					additionalProperties: false,
				}),
				...contactErrorResponses,
			},
		},
		async function action() {
			const query = this.queryParams;
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { sort } = await this.parseJsonQuery();

			const result = await getContacts({ ...query, offset, count, sort });

			return API.v1.success(result);
		},
	)
	.get(
		'omnichannel/contacts.checkExistence',
		{
			authRequired: true,
			permissionsRequired: ['view-livechat-contact'],
			query: isGETOmnichannelContactsCheckExistenceProps,
			response: {
				200: ajv.compile<{ exists: boolean }>({
					type: 'object',
					properties: { exists: { type: 'boolean' }, success: { type: 'boolean', enum: [true] } },
					required: ['exists', 'success'],
					additionalProperties: false,
				}),
				...contactErrorResponses,
			},
		},
		async function action() {
			const { contactId, email, phone } = this.queryParams;

			const contact = await LivechatContacts.countByContactInfo({ contactId, email, phone });

			return API.v1.success({ exists: contact > 0 });
		},
	)
	.get(
		'omnichannel/contacts.history',
		{
			authRequired: true,
			permissionsRequired: ['view-livechat-contact-history'],
			query: isGETOmnichannelContactHistoryProps,
			response: {
				200: ajv.compile<PaginatedResult<{ history: ContactSearchChatsResult[] }>>({
					type: 'object',
					properties: {
						history: { type: 'array', items: { type: 'object', properties: { _id: { type: 'string' } }, required: ['_id'] } },
						...paginationProperties,
						success: { type: 'boolean', enum: [true] },
					},
					required: ['history', 'count', 'offset', 'total', 'success'],
					additionalProperties: false,
				}),
				...contactErrorResponses,
			},
		},
		async function action() {
			const { contactId, source } = this.queryParams;
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { sort } = await this.parseJsonQuery();

			const history = await getContactHistory({ contactId, source, count, offset, sort });

			return API.v1.success(history);
		},
	)
	.get(
		'omnichannel/contacts.channels',
		{
			authRequired: true,
			permissionsRequired: ['view-livechat-contact'],
			query: isGETOmnichannelContactsChannelsProps,
			response: {
				200: ajv.compile<{ channels: ILivechatContactChannel[] }>({
					type: 'object',
					properties: { channels: { type: 'array', items: channelSchema }, success: { type: 'boolean', enum: [true] } },
					required: ['channels', 'success'],
					additionalProperties: false,
				}),
				...contactErrorResponses,
			},
		},
		async function action() {
			const { contactId } = this.queryParams;

			const channels = await getContactChannelsGrouped(contactId);

			return API.v1.success({ channels });
		},
	)
	.post(
		'omnichannel/contacts.delete',
		{
			response: {
				200: POSTOmnichannelContactDeleteSuccessSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
			authRequired: true,
			permissionsRequired: ['delete-livechat-contact'],
			body: isPOSTOmnichannelContactDeleteProps,
		},
		async function action() {
			const { contactId } = this.bodyParams;

			try {
				await disableContactById(contactId);
				return API.v1.success();
			} catch (error) {
				if (!(error instanceof Error)) {
					return API.v1.failure('error-invalid-contact');
				}

				return API.v1.failure(error.message);
			}
		},
	);

type OmnichannelContactsEndpoints = ExtractRoutesFromAPI<typeof omnichannelContactsEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends OmnichannelContactsEndpoints {}
}
