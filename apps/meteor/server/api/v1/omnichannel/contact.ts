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
			summary: 'Register or Update Omnichannel Contact',
			tags: ['Omnichannel Contacts'],
			description: `> **Note:** This endpoint will be replaced. Refer to the new API documentation for [registering](https://docs.rocket.chat/apidocs/register-omnichannel-contacts) and [updating](https://docs.rocket.chat/apidocs/update-omnichannel-contact) contact for updated usage and features.

Register a guest user as a new omnichannel contact.
Permission required: \`view-l-room\`

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.1.0   | Unknown top-level body fields return \`400\`. Validation error messages changed. |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							token: '434lxd7iss8yh8c4m80wh',
							name: 'Chris',
							email: 'chris@gmail.com',
							phone: '+91123456788',
							contactManager: {
								username: 'kim.jane',
							},
						},
					},
				},
				response: {
					200: {
						'Success Example': {
							value: {
								contact: '7ipCD6NDtkkRDCiNM',
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'must NOT have additional properties [error-invalid-params]',
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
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
			summary: 'Get Omnichannel Contact',
			tags: ['Omnichannel Contacts'],
			description: `> **Note:** This endpoint will be replaced. Refer to the [new API documentation](https://docs.rocket.chat/apidocs/get-omnichannel-contact) for updated usage and features.

Get an Omnichannel contact by ID.
Permission required: \`view-l-room\`.

The response does not include the contact's visitor \`token\`.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.1.0   | Unknown query parameters return \`400\`. Validation error messages changed. |
| 8.9.0   | Removed the visitor \`token\` from the response. |`,
			examples: {
				query: {
					contactId: '62fbed6d337291dc9a68ff89',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								contact: {
									_id: '62fbed6d337291dc9a68ff89',
									username: 'guest-16',
									status: 'online',
									ts: '2022-08-16T19:18:05.380Z',
									_updatedAt: '2022-08-23T17:58:37.254Z',
									name: 'Kev',
									visitorEmails: [
										{
											address: 'email@rocket.chat',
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
								error: "must have required property 'contactId' [error-invalid-params]",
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
				contactId: 'The contact ID.',
			},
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
			summary: 'Search Contacts',
			tags: ['Omnichannel Contacts'],
			description: `> **Note:** This endpoint will be replaced. Refer to the [new API documentation](https://docs.rocket.chat/apidocs/search-omnichannel-contacts) for updated usage and features.

Find contacts by name, email, phone number, or any custom field values stored in the database.
Permission required: \`view-l-room\`.
* Encode values having characters like @,+, /and * to avoid breaking the endpoint.
* To find contacts using custom fields, use the custom query parameter. The custom query parameter must be encoded by <a href="https://developer.mozilla.org/en-US/docs/Web/API/URLSearchParams" target="_blank">URLSearchParams</a>.
For example, to search contacts with premium subscription, the request is as follows:
\`\`\`
curl --location --globoff 'http://localhost:3000/api/v1/omnichannel/contact.search?custom={%20%22Subscription%22%3A%20%22premium%22%20}' \\
--header 'X-Auth-Token: b5BKhblglC5OU0AfB_Tl9dKmOb0zXUvWK-nhNT_aE8V' \\
--header 'X-User-Id: CkCPNcvsvCDfmWLqC'
\`\`\`

The response does not include the contact's visitor \`token\`.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.1.0   | Unknown query parameters return \`400\`. Validation error messages changed. |
| 8.9.0   | Removed the visitor \`token\` from the response. |`,
			examples: {
				query: {
					phone: '+1367895436',
					custom: 'fieldName=value',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								contact: {
									_id: '62fbed6d337291dc9a68ff89',
									username: 'guest-16',
									status: 'online',
									ts: '2022-08-16T19:18:05.380Z',
									_updatedAt: '2022-08-23T17:58:37.254Z',
									department: 'MgzoccgEFHZ856i97',
									name: 'Kev',
									visitorEmails: [
										{
											address: 'email@rocket.chat',
										},
									],
									lastChat: {
										_id: 'CT5bru2WjJ2EsmGbH',
										ts: '2022-08-16T19:24:35.916Z',
									},
									livechatData: {
										hobby: 'gaming',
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
								error: 'must NOT have additional properties [error-invalid-params]',
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				email: "The contact's email address.",
				phone: "The contact's phone number.",
				custom: 'The defined custom fields.',
			},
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
			summary: 'Register Omnichannel Contacts',
			tags: ['Omnichannel Contacts'],
			description: `Register a new omnichannel contact.
Permission required: \`create-livechat-contact\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|6.1.0             | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							name: 'John',
							phones: ['+123456789'],
							emails: ['email@example.com'],
							customFileds: {},
							contactManager: '67dfghjkjhgfdce31dd9bdae',
						},
					},
					'Example 2': {
						value: {
							name: 'John',
							phones: ['+123456789'],
							emails: ['email@example.com'],
						},
					},
				},
				response: {
					200: {
						'Example 1': {
							value: {
								contactId: '674eeb4343725ce31dd9bdae',
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'emails' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: 'error-contact-manager-not-found',
							},
						},
					},
				},
			},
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
			summary: 'Update Omnichannel Contact',
			tags: ['Omnichannel Contacts'],
			description: `Update omnichannel contact. Permission required: \`update-livechat-contact\`.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|6.1.0             | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							contactId: '67487f45e98719b7908d0f29',
							name: 'John',
							phones: ['+123456789'],
							emails: ['email@example.com'],
							contactManager: '9sLvmAcQk4EAGdi6e',
							customFields: {},
							wipeConflicts: false,
						},
					},
				},
				response: {
					200: {
						'Example 1': {
							value: {
								contact: {
									_id: '67487f45e98719b7908d0f29',
									createdAt: '2024-11-28T14:33:41.487Z',
									name: 'John',
									emails: [
										{
											address: 'email@example.com',
										},
									],
									phones: [
										{
											phoneNumber: '+123383883838',
										},
									],
									channels: [
										{
											name: 'widget',
											visitor: {
												visitorId: '67499b2243725ce31dd57fc7',
												source: {
													type: 'widget',
												},
											},
											blocked: false,
											verified: false,
											details: {
												type: 'widget',
												destination: 'example.com',
											},
											lastChat: {
												_id: 'bC5x3zmBdgtmA4m3W',
												ts: '2024-11-29T10:44:55.016Z',
											},
										},
									],
									customFields: {},
									unknown: false,
									preRegistration: false,
									_updatedAt: '2024-11-29T13:31:43.595Z',
									conflictingFields: [],
									lastChat: {
										_id: 'bC5x3zmBdgtmA4m3W',
										ts: '2024-11-29T10:44:55.016Z',
									},
									contactManager: '9sLvmAcQk4EAGdi6e',
								},
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'emails' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: 'error-contact-manager-not-found',
							},
						},
					},
				},
			},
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
			summary: 'Resolve Contact Conflicts',
			tags: ['Omnichannel Contacts'],
			description: `Use this endpoint to resolve conflicts in a contact's details.

This endpoint works only when a contact has conflicts.
Conflicts can occur when a verified contact uses another channel to communicate with you. 
For example, a contact's details (phone number, email address, custom fields) were saved when they 
accessed the Livechat widget.
Next time, they use WhatsApp and they provide different details.
By default, the values are overwritten. 
If you choose to flag conflicts, the conflicting detail will be displayed and you can decide the values to keep.
You can flag conflicts in custom fields using the [custom fields endpoints](https://docs.rocket.chat/apidocs/send-custom-field-value) or the [Set Custom Field method](https://docs.rocket.chat/apidocs/livechatwidget-api)
from the livechat widget API.

Permission required: \`update-livechat-contact\`

### Changelog
| Version      | Description | 
| ---------------- | ------------|
|7.7.0             | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							contactId: '68135a22e384b3ad127c7dbc',
							name: 'John Doe',
							customFields: {
								field1: 'field1',
								field2: 'field2',
							},
							contactManager: 'test.agent',
							wipeConflicts: false,
						},
					},
				},
				response: {
					200: {
						'Example 1': {
							value: {
								result: {
									_id: '68341efdd387e3d7509267fb',
									createdAt: '2025-05-26T07:57:49.616Z',
									name: 'Jane Doe',
									channels: [
										{
											name: 'widget',
											visitor: {
												visitorId: '68341ef9d387e3d7509267fa',
												source: {
													type: 'widget',
												},
											},
											blocked: false,
											verified: true,
											details: {
												type: 'widget',
												destination: 'writing-demo.dev.rocket.chat',
											},
											lastChat: {
												_id: 'cz5uyBRyKPfoWHBat',
												ts: '2025-05-26T07:57:49.661Z',
											},
											field: 'email',
											value: 'jane.doe@email.com',
											verifiedAt: '2025-05-26T07:58:26.895Z',
										},
									],
									customFields: {
										field1: 'field1',
										field2: 'field2',
									},
									unknown: false,
									preRegistration: false,
									_updatedAt: '2025-05-26T11:35:31.241Z',
									lastChat: {
										_id: 'cz5uyBRyKPfoWHBat',
										ts: '2025-05-26T07:57:49.661Z',
									},
									activity: ['2025-05'],
									emails: [
										{
											address: 'jane.doe@email.com',
										},
									],
									phones: [],
									conflictingFields: [],
								},
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'contactId' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: 'error-contact-has-no-conflicts',
							},
						},
					},
				},
			},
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
			summary: 'Get Omnichannel Contact',
			tags: ['Omnichannel Contacts'],
			description: `Retrieve a single omnichannel contact by its unique \`contactId\`.

Required permission: \`view-livechat-contact\`.`,
			examples: {
				query: {
					contactId: '673c76df47a6c9b89dd263d8',
				},
				response: {
					200: {
						Example: {
							value: {
								contact: {
									_id: '673c76df47a6c9b89dd263d8',
									createdAt: '2024-11-19T11:30:39.710Z',
									name: 'John Doe',
									channels: [
										{
											name: 'widget',
											visitor: {
												visitorId: '673c76df1e2e6feb77939c70',
												source: {
													type: 'widget',
												},
											},
											blocked: false,
											verified: true,
											details: {
												type: 'widget',
												destination: 'example.com',
											},
											lastChat: {
												_id: 'ixnGsLNT8rTL9eYY3',
												ts: '2024-11-19T11:30:39.724Z',
											},
											field: 'email',
											value: 'mail@example.com',
											verifiedAt: '2024-11-19T11:31:58.997Z',
										},
									],
									customFields: {
										'social-number': '123456-12345',
										'address': 'P.O. Box 123 3456 Home Rd. Somewhere in the world',
										'zip-code': '123456-099',
									},
									unknown: false,
									_updatedAt: '2024-11-19T11:33:55.424Z',
									lastChat: {
										_id: 'ixnGsLNT8rTL9eYY3',
										ts: '2024-11-19T11:30:39.724Z',
									},
									conflictingFields: [],
									emails: [
										{
											address: 'mail@example.com',
										},
									],
									contactManager: 'cbTgcixmLxYSdFmmZ',
									phones: [],
								},
								success: true,
							},
						},
					},
					400: {
						'Required Parameter': {
							value: {
								success: false,
								error: "error: must have required property 'contactId' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Empty contact': {
							value: {
								success: false,
								error: 'must pass "isNotEmpty" keyword validation [error-invalid-params]',
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				contactId: "The contact's unique ID.",
			},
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
			summary: 'Search Omnichannel Contacts',
			tags: ['Omnichannel Contacts'],
			description: `Retrieve a list of omnichannel contacts based on search criteria like name, email or phone number.
Permission required: \`view-livechat-contact\`.

**Note**: Ensure to URL-encode special characters such as \`@\`, \`+\`, \`/\`, and \`*\` in query parameters to prevent issues with the endpoint. For example, encode email addresses as \`mail%40example.com\` instead of \`mail@example.com\`.`,
			examples: {
				query: {
					offset: 50,
					count: 25,
					searchText: 'John',
					unknown: false,
				},
				response: {
					200: {
						'Example 1': {
							value: {
								contacts: [
									{
										_id: '673be1711e2e6feb77939a7b',
										createdAt: '2024-11-19T00:53:05.468Z',
										name: 'Boris Doe',
										emails: [
											{
												address: 'boris@doe.com',
											},
										],
										phones: [],
										channels: [
											{
												name: 'widget',
												visitor: {
													visitorId: '673be2101e2e6feb77939a7f',
													source: {
														type: 'widget',
													},
												},
												blocked: false,
												verified: false,
												details: {
													type: 'widget',
													destination: 'example.com',
												},
												lastChat: {
													_id: 'NMee5zFPv62N7RAhh',
													ts: '2024-11-19T00:55:46.723Z',
												},
											},
										],
										customFields: {
											'social-number': '45600-00',
										},
										unknown: false,
										_updatedAt: '2024-11-19T00:56:43.140Z',
										conflictingFields: [],
										lastChat: {
											_id: 'NMee5zFPv62N7RAhh',
											ts: '2024-11-19T00:55:46.723Z',
										},
										contactManager: {
											_id: 'mAwAgmNndK7SHnQ89',
											name: 'Jane',
											username: 'Jane',
										},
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
								error: 'must be number [error-invalid-params]',
								errorType: 'error-invalid-params',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: 'must be boolean [error-invalid-params]',
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				sort: 'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, sort = `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				searchText: 'Text to search for in contact details.',
				unknown: "Filter by contact's unknown status.",
			},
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
			summary: 'Check Contacts Existence',
			tags: ['Omnichannel Contacts'],
			description: `This identifies whether a contact is already registered using a given query parameter such as \`email\` or \`phone\` or \`contactId\`.
**Note**: You must provide only one of the parameters in the request.

**Required permission**: \`view-livechat-contact\`.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|7.2.0             | Added       |`,
			examples: {
				query: {
					contactId: '673c76df47a6c9b89dd263d8',
					email: 'example@mail.com',
					phone: '01234567843',
				},
				response: {
					200: {
						'Contact found': {
							value: {
								exists: true,
								success: true,
							},
						},
						'contact not found': {
							value: {
								exists: false,
								success: true,
							},
						},
					},
					400: {
						'Error from missing query parameters': {
							value: {
								success: false,
								error: `must have required property 'contactId'
 must have required property 'email'
 must have required property 'phone'
 must match exactly one schema in oneOf [error-invalid-params]`,
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				contactId: "The contact's unique ID.",
				email: "The omnichannel contact's email address.",
				phone: 'Phone number of the omnichannel contact.',
			},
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
			summary: 'Get Contact History',
			tags: ['Omnichannel Contacts'],
			description: `Get contact's history. Permission required: \`view-livechat-contact-history\`.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|9.0.0   | The \`403\` response returns \`errorType: error-forbidden\`.       |
|6.1.0             | Added       |`,
			examples: {
				query: {
					offset: 50,
					count: 25,
					contactId: '673653b997f0fbcd657f0ebf',
					source: 'widget',
				},
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'contactId' [error-invalid-params]",
								errorType: 'error-invalid-params',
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
			parameterDescriptions: {
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				sort: 'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, sort = `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				contactId: "The contact's ID.",
				source: "The source of the contact's interaction with your organization.",
			},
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
			summary: 'Get channels grouped by contact name',
			tags: ['Omnichannel Contacts'],
			description: `Get channels grouped by contact name.
Permission required: \`view-livechat-contact\`.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|6.1.0             | Added       |`,
			examples: {
				query: {
					contactId: '673653b997f0fbcd657f0ebf',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								channels: [
									{
										name: 'widget',
										visitor: {
											visitorId: '234567987655weygcbg',
											source: {
												type: 'widget',
											},
										},
										blocked: false,
										verified: true,
										details: {
											type: 'widget',
											destination: 'example.com',
										},
										lastChat: {
											_id: 'sdfgjhgfdfeG',
											ts: '2024-11-22T14:53:36.500Z',
										},
										field: 'email',
										value: 'example@mail.com',
										verifiedAt: '2024-11-22T14:55:21.354Z',
									},
								],
								success: true,
							},
						},
					},
					400: {
						'Bad Request Example': {
							value: {
								success: false,
								error: "must have required property 'contactId' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
					401: {
						'Unauthorized Example': {
							value: {
								success: false,
								error: 'You must be logged in to do this.',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				contactId: "The contact's ID.",
			},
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
			summary: 'Delete Contact',
			tags: ['Omnichannel Contacts'],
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
