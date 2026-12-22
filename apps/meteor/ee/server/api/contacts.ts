import { isContactFavoriteEditable, type IContactPublic } from '@rocket.chat/core-typings';
import { normalizeE164 } from '@rocket.chat/exchange';
import { License } from '@rocket.chat/license';
import { Contacts } from '@rocket.chat/models';
import type { LocalContactPayload, PaginatedResult } from '@rocket.chat/rest-typings';
import {
	isContactsCreateProps,
	isContactsDeleteProps,
	isContactsFavoriteProps,
	isContactsInfoProps,
	isContactsListProps,
	isContactsUpdateProps,
	ajv,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateNotFoundErrorResponse,
	validateUnauthorizedErrorResponse,
	CONTACTS_SORTABLE_FIELDS,
} from '@rocket.chat/rest-typings';

import { API } from '../../../server/api/api';
import { getPaginationItems } from '../../../server/api/lib/getPaginationItems';

const toLocalContact = ({ givenName, surname, companyName, emails, phones }: LocalContactPayload) => {
	const name = givenName.trim();
	const lastName = surname?.trim();
	const company = companyName?.trim();

	return {
		displayName: [name, lastName].filter(Boolean).join(' '),
		givenName: name,
		...(lastName && { surname: lastName }),
		...(company && { companyName: company }),
		emails: (emails ?? []).flatMap(({ address, label }) => {
			const value = address.trim();
			const tag = label?.trim();

			return value ? [{ address: value, ...(tag && { label: tag }) }] : [];
		}),
		phones: (phones ?? []).flatMap(({ raw, label }) => {
			const value = raw.trim();
			const tag = label?.trim();

			if (!value) {
				return [];
			}

			const e164 = normalizeE164(value);

			return [{ raw: value, ...(e164 && { e164 }), ...(tag && { label: tag }) }];
		}),
	};
};

API.v1.get(
	'contacts.list',
	{
		summary: 'List Contacts',
		tags: ['Contacts'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

List the authenticated user's personal contacts. Returns local contacts created in Rocket.Chat. When the workspace license includes the \`outlook-calendar\` module, the response also includes contacts imported by the <a href='https://docs.rocket.chat/docs/microsoft-exchange-integration' target='_blank'>Microsoft Exchange</a> server-to-server sync and reports their count in \`syncedTotal\`.

Without the \`outlook-calendar\` module, Outlook-synced contacts are omitted and \`syncedTotal\` is \`0\`.

Sortable fields: \`displayName\`, \`emails.address\`, \`phones.raw\`, \`categories\`, \`companyName\`, \`officeLocation\`, \`favorite\`.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.1.0   | Added |`,
		examples: {
			query: {
				offset: 50,
				count: 50,
			},
			response: {
				200: {
					'Example 1': {
						value: {
							items: [
								{
									_id: '690c2b2d4e7e8bcf6985b3d8',
									source: 'local',
									displayName: 'John Doe',
									givenName: 'John',
									surname: 'Doe',
									emails: [
										{
											address: 'john.doe@example.com',
											label: 'work',
										},
									],
									phones: [
										{
											raw: '+1 555 0100',
											e164: '+15550100',
											label: 'mobile',
										},
									],
									favorite: true,
									_updatedAt: '2025-11-05T07:53:43.420Z',
								},
							],
							count: 1,
							offset: 0,
							total: 1,
							syncedTotal: 0,
							success: true,
						},
					},
				},
				400: {
					'Invalid Sort Keys': {
						value: {
							success: false,
							error: 'error-invalid-sort-keys',
						},
					},
				},
			},
		},
		parameterDescriptions: {
			query: 'Accepted for compatibility; not used by this endpoint.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			count:
				'The number of items to return.  Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			text: 'Filter contacts by free-text search.',
			favorite: 'When `true`, return only favorite contacts. When `false`, return only contacts that are not favorites.',
		},
		authRequired: true,
		query: isContactsListProps,
		response: {
			200: ajv.compile<PaginatedResult<{ items: IContactPublic[]; syncedTotal: number; success: true }>>({
				type: 'object',
				properties: {
					items: { type: 'array', items: { $ref: '#/components/schemas/IContactPublic' } },
					count: { type: 'integer' },
					offset: { type: 'integer' },
					total: { type: 'integer' },
					syncedTotal: { type: 'integer' },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['items', 'count', 'offset', 'total', 'syncedTotal', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { userId } = this;
		const { text, favorite } = this.queryParams;

		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort } = await this.parseJsonQuery();

		if (sort && !Object.keys(sort).every((key) => (CONTACTS_SORTABLE_FIELDS as readonly string[]).includes(key))) {
			return API.v1.failure('error-invalid-sort-keys');
		}

		const licensed = License.hasModule('outlook-calendar');

		const { cursor, totalCount } = Contacts.findPaginatedByUserId(
			userId,
			text,
			{
				sort: { ...sort, displayName: sort?.displayName ?? 1 },
				skip: offset,
				limit: count,
				projection: { uid: 0, externalId: 0, folderId: 0, lastSyncAt: 0 },
			},
			licensed ? undefined : 'local',
			favorite,
		);

		const [items, total] = await Promise.all([cursor.toArray(), totalCount]);

		const syncedTotal = licensed ? await Contacts.countImportedByUserId(userId) : 0;

		return API.v1.success({ items, count: items.length, offset, total, syncedTotal });
	},
);

API.v1.get(
	'contacts.info',
	{
		summary: 'Get Contact Info',
		tags: ['Contacts'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Get one of the authenticated user's personal contacts by ID. Returns local contacts and, when the workspace license includes the \`outlook-calendar\` module, contacts imported by the <a href='https://docs.rocket.chat/docs/microsoft-exchange-integration' target='_blank'>Microsoft Exchange</a> server-to-server sync.

Without the \`outlook-calendar\` module, Outlook-synced contacts return \`404\`. Sync-only fields (\`uid\`, \`externalId\`, \`folderId\`, \`lastSyncAt\`) are never included in the response.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.1.0   | Added |`,
		examples: {
			query: {
				contactId: '690c2b2d4e7e8bcf6985b3d8',
			},
			response: {
				200: {
					'Example 1': {
						value: {
							contact: {
								_id: '690c2b2d4e7e8bcf6985b3d8',
								source: 'local',
								displayName: 'John Doe',
								givenName: 'John',
								surname: 'Doe',
								emails: [
									{
										address: 'john.doe@example.com',
									},
								],
								phones: [],
								_updatedAt: '2025-11-05T07:53:43.420Z',
							},
							success: true,
						},
					},
				},
				400: {
					'Missing Contact ID': {
						value: {
							success: false,
							error: "must have required property 'contactId' [error-invalid-params]",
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
		parameterDescriptions: {
			contactId: 'Enter the contact ID.',
		},
		authRequired: true,
		query: isContactsInfoProps,
		response: {
			200: ajv.compile<{ contact: IContactPublic; success: true }>({
				type: 'object',
				properties: {
					contact: { $ref: '#/components/schemas/IContactPublic' },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['contact', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
			404: validateNotFoundErrorResponse,
		},
	},
	async function action() {
		const contact = await Contacts.findOneOwnedByUserId(
			this.userId,
			this.queryParams.contactId,
			License.hasModule('outlook-calendar') ? undefined : 'local',
		);

		if (!contact) {
			return API.v1.notFound();
		}

		return API.v1.success({ contact });
	},
);

API.v1.post(
	'contacts.create',
	{
		summary: 'Create Contact',
		tags: ['Contacts'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Create a local personal contact for the authenticated user. The contact \`source\` is always \`local\`. \`displayName\` is built from \`givenName\` and optional \`surname\`.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.1.0   | Added |`,
		examples: {
			body: {
				'Example 1': {
					value: {
						givenName: 'John',
						surname: 'Doe',
						companyName: 'Example Corp',
						emails: [
							{
								address: 'john.doe@example.com',
								label: 'work',
							},
						],
						phones: [
							{
								raw: '+1 555 0100',
								label: 'mobile',
							},
						],
					},
				},
			},
			response: {
				200: {
					'Example 1': {
						value: {
							contact: {
								_id: '690c2b2d4e7e8bcf6985b3d8',
								source: 'local',
								displayName: 'John Doe',
								givenName: 'John',
								surname: 'Doe',
								companyName: 'Example Corp',
								emails: [
									{
										address: 'john.doe@example.com',
										label: 'work',
									},
								],
								phones: [
									{
										raw: '+1 555 0100',
										e164: '+15550100',
										label: 'mobile',
									},
								],
								_updatedAt: '2025-11-05T07:53:43.420Z',
							},
							success: true,
						},
					},
				},
				400: {
					'Missing Given Name': {
						value: {
							success: false,
							error: "must have required property 'givenName' [error-invalid-params]",
						},
					},
					'Not Created': {
						value: {
							success: false,
							error: 'error-contact-not-created',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isContactsCreateProps,
		response: {
			200: ajv.compile<{ contact: IContactPublic; success: true }>({
				type: 'object',
				properties: {
					contact: { $ref: '#/components/schemas/IContactPublic' },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['contact', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { userId } = this;

		const contact = await Contacts.createLocal({
			uid: userId,
			...toLocalContact(this.bodyParams),
		});

		if (!contact) {
			return API.v1.failure('error-contact-not-created');
		}

		return API.v1.success({ contact });
	},
);

API.v1.post(
	'contacts.update',
	{
		summary: 'Update Contact',
		tags: ['Contacts'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Update a local personal contact owned by the authenticated user. Contacts imported by the <a href='https://docs.rocket.chat/docs/microsoft-exchange-integration' target='_blank'>Microsoft Exchange</a> server-to-server sync cannot be updated and return \`404\` with \`error-contact-not-found\`.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.1.0   | Added |`,
		examples: {
			body: {
				'Example 1': {
					value: {
						contactId: '690c2b2d4e7e8bcf6985b3d8',
						givenName: 'John',
						surname: 'Renamed',
					},
				},
			},
			response: {
				200: {
					'Example 1': {
						value: {
							contact: {
								_id: '690c2b2d4e7e8bcf6985b3d8',
								source: 'local',
								displayName: 'John Renamed',
								givenName: 'John',
								surname: 'Renamed',
								emails: [],
								phones: [],
								_updatedAt: '2025-11-05T08:10:00.000Z',
							},
							success: true,
						},
					},
				},
				400: {
					'Missing Contact ID': {
						value: {
							success: false,
							error: "must have required property 'contactId' [error-invalid-params]",
						},
					},
				},
				404: {
					'Not Found': {
						value: {
							success: false,
							error: 'error-contact-not-found',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isContactsUpdateProps,
		response: {
			200: ajv.compile<{ contact: IContactPublic; success: true }>({
				type: 'object',
				properties: {
					contact: { $ref: '#/components/schemas/IContactPublic' },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['contact', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
			404: validateNotFoundErrorResponse,
		},
	},
	async function action() {
		const { contactId, ...payload } = this.bodyParams;

		const contact = await Contacts.updateLocal(this.userId, contactId, toLocalContact(payload));

		if (!contact) {
			return API.v1.notFound('error-contact-not-found');
		}

		return API.v1.success({ contact });
	},
);

API.v1.post(
	'contacts.delete',
	{
		summary: 'Delete Contact',
		tags: ['Contacts'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Delete a local personal contact owned by the authenticated user. Contacts imported by the <a href='https://docs.rocket.chat/docs/microsoft-exchange-integration' target='_blank'>Microsoft Exchange</a> server-to-server sync cannot be deleted here and return \`404\` with \`error-contact-not-found\`.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.1.0   | Added |`,
		examples: {
			body: {
				'Example 1': {
					value: {
						contactId: '690c2b2d4e7e8bcf6985b3d8',
					},
				},
			},
			response: {
				400: {
					'Missing Contact ID': {
						value: {
							success: false,
							error: "must have required property 'contactId' [error-invalid-params]",
						},
					},
				},
				404: {
					'Not Found': {
						value: {
							success: false,
							error: 'error-contact-not-found',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isContactsDeleteProps,
		response: {
			200: ajv.compile<{ success: true }>({
				type: 'object',
				properties: {
					success: { type: 'boolean', enum: [true] },
				},
				required: ['success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
			404: validateNotFoundErrorResponse,
		},
	},
	async function action() {
		const { deletedCount } = await Contacts.deleteLocal(this.userId, this.bodyParams.contactId);

		if (!deletedCount) {
			return API.v1.notFound('error-contact-not-found');
		}

		return API.v1.success({});
	},
);

API.v1.post(
	'contacts.favorite',
	{
		summary: 'Favorite Contact',
		tags: ['Contacts'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Mark or unmark a personal contact as favorite. Works for local contacts and for Outlook contacts synced with the Microsoft Graph provider. Contacts synced with EWS keep their favorite state in Outlook, so this endpoint returns \`404\` with \`error-contact-not-found\` for those contacts.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.1.0   | Added |`,
		examples: {
			body: {
				'Example 1': {
					value: {
						contactId: '690c2b2d4e7e8bcf6985b3d8',
						favorite: true,
					},
				},
			},
			response: {
				400: {
					'Missing Favorite': {
						value: {
							success: false,
							error: "must have required property 'favorite' [error-invalid-params]",
						},
					},
				},
				404: {
					'Not Found': {
						value: {
							success: false,
							error: 'error-contact-not-found',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isContactsFavoriteProps,
		response: {
			200: ajv.compile<{ success: true }>({
				type: 'object',
				properties: {
					success: { type: 'boolean', enum: [true] },
				},
				required: ['success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
			404: validateNotFoundErrorResponse,
		},
	},
	async function action() {
		const { contactId, favorite } = this.bodyParams;

		const contact = await Contacts.findOneOwnedByUserId(
			this.userId,
			contactId,
			License.hasModule('outlook-calendar') ? undefined : 'local',
		);

		if (!contact || !isContactFavoriteEditable(contact)) {
			return API.v1.notFound('error-contact-not-found');
		}

		const { matchedCount } = await Contacts.setFavorite(this.userId, contactId, favorite);

		if (!matchedCount) {
			return API.v1.notFound('error-contact-not-found');
		}

		return API.v1.success({});
	},
);
