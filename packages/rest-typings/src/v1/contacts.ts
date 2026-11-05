import type { IContactPublic } from '@rocket.chat/core-typings';
import type { JSONSchemaType } from 'ajv';

import type { PaginatedRequest } from '../helpers/PaginatedRequest.js';
import type { PaginatedResult } from '../helpers/PaginatedResult.js';
import { ajv, ajvQuery } from './Ajv.js';

export const CONTACTS_SORTABLE_FIELDS = [
	'displayName',
	'emails.address',
	'phones.raw',
	'categories',
	'companyName',
	'officeLocation',
	'favorite',
] as const;

export type ContactsSortableField = (typeof CONTACTS_SORTABLE_FIELDS)[number];

export type ContactsListProps = PaginatedRequest<{ text?: string; favorite?: boolean }, ContactsSortableField>;

const ContactsListPropsSchema = {
	type: 'object',
	properties: {
		text: { type: 'string', nullable: true, description: 'Filter contacts by free-text search.' },
		favorite: {
			type: 'boolean',
			nullable: true,
			description: 'When `true`, return only favorite contacts. When `false`, return only contacts that are not favorites.',
		},
		count: {
			type: 'integer',
			nullable: true,
			description:
				'The number of items to return.  Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		offset: {
			type: 'integer',
			nullable: true,
			description:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		sort: {
			type: 'string',
			nullable: true,
			description:
				'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		query: { type: 'string', nullable: true, description: 'Accepted for compatibility; not used by this endpoint.' },
	},
	required: [],
	additionalProperties: false,
};

export const isContactsListProps = ajvQuery.compile<ContactsListProps>(ContactsListPropsSchema);

export type LocalContactPayload = {
	givenName: string;
	surname?: string;
	companyName?: string;
	emails?: { address: string; label?: string }[];
	phones?: { raw: string; label?: string }[];
};

const localContactProperties = {
	givenName: {
		type: 'string',
		minLength: 1,
		pattern: '\\S',
		nullable: false,
	},
	surname: {
		type: 'string',
		minLength: 1,
		nullable: true,
	},
	companyName: {
		type: 'string',
		minLength: 1,
		nullable: true,
	},
	emails: {
		type: 'array',
		maxItems: 10,
		items: {
			type: 'object',
			properties: {
				address: { type: 'string', minLength: 1 },
				label: { type: 'string', nullable: true },
			},
			required: ['address'],
			additionalProperties: false,
		},
		nullable: true,
	},
	phones: {
		type: 'array',
		maxItems: 10,
		items: {
			type: 'object',
			properties: {
				raw: { type: 'string', minLength: 1 },
				label: { type: 'string', nullable: true },
			},
			required: ['raw'],
			additionalProperties: false,
		},
		nullable: true,
	},
} as const;

export type ContactsCreateProps = LocalContactPayload;

const contactsCreatePropsSchema: JSONSchemaType<ContactsCreateProps> = {
	type: 'object',
	properties: localContactProperties,
	required: ['givenName'],
	additionalProperties: false,
};

export const isContactsCreateProps = ajv.compile(contactsCreatePropsSchema);

export type ContactsUpdateProps = LocalContactPayload & { contactId: string };

const contactsUpdatePropsSchema: JSONSchemaType<ContactsUpdateProps> = {
	type: 'object',
	properties: {
		contactId: {
			type: 'string',
			minLength: 1,
		},
		...localContactProperties,
	},
	required: ['contactId', 'givenName'],
	additionalProperties: false,
};

export const isContactsUpdateProps = ajv.compile(contactsUpdatePropsSchema);

export type ContactsInfoProps = { contactId: string };

const contactsInfoPropsSchema: JSONSchemaType<ContactsInfoProps> = {
	type: 'object',
	properties: {
		contactId: {
			type: 'string',
			minLength: 1,
			description: 'Enter the contact ID.',
		},
	},
	required: ['contactId'],
	additionalProperties: false,
};

export const isContactsInfoProps = ajvQuery.compile(contactsInfoPropsSchema);

export type ContactsDeleteProps = { contactId: string };

const contactsDeletePropsSchema: JSONSchemaType<ContactsDeleteProps> = {
	type: 'object',
	properties: {
		contactId: {
			type: 'string',
			minLength: 1,
		},
	},
	required: ['contactId'],
	additionalProperties: false,
};

export const isContactsDeleteProps = ajv.compile(contactsDeletePropsSchema);

export type ContactsFavoriteProps = { contactId: string; favorite: boolean };

const contactsFavoritePropsSchema: JSONSchemaType<ContactsFavoriteProps> = {
	type: 'object',
	properties: {
		contactId: {
			type: 'string',
			minLength: 1,
		},
		favorite: {
			type: 'boolean',
		},
	},
	required: ['contactId', 'favorite'],
	additionalProperties: false,
};

export const isContactsFavoriteProps = ajv.compile(contactsFavoritePropsSchema);

export type ContactsEndpoints = {
	'/v1/contacts.list': {
		GET: (params: ContactsListProps) => PaginatedResult<{ items: IContactPublic[]; syncedTotal: number }>;
	};
	'/v1/contacts.info': {
		GET: (params: ContactsInfoProps) => { contact: IContactPublic };
	};
	'/v1/contacts.create': {
		POST: (params: ContactsCreateProps) => { contact: IContactPublic };
	};
	'/v1/contacts.update': {
		POST: (params: ContactsUpdateProps) => { contact: IContactPublic };
	};
	'/v1/contacts.delete': {
		POST: (params: ContactsDeleteProps) => void;
	};
	'/v1/contacts.favorite': {
		POST: (params: ContactsFavoriteProps) => void;
	};
};
