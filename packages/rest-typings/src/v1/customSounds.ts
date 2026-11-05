import type { ICustomSound } from '@rocket.chat/core-typings';

import { type PaginatedRequest } from '../helpers/PaginatedRequest.js';
import { ajvQuery, ajv } from './Ajv.js';
import { paginationQueryProperties } from './pagination.js';

type CustomSoundsGetOne = { _id: ICustomSound['_id'] };

const CustomSoundsGetOneSchema = {
	type: 'object',
	properties: {
		_id: {
			type: 'string',
			minLength: 1,
			description: 'ID of the custom sound',
		},
	},
	required: ['_id'],
	additionalProperties: false,
};

export const isCustomSoundsGetOneProps = ajvQuery.compile<CustomSoundsGetOne>(CustomSoundsGetOneSchema);

type CustomSoundsList = PaginatedRequest<{ name?: string }>;

const CustomSoundsListSchema = {
	type: 'object',
	properties: {
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description: `Sort the results in ascending (\`1\`) or descending (\`-1\`) order. The options are:
 * \`name\`: Sort the results by name. For example, \`sort={"name": 1}\` (default) or \`sort={"name": -1}\`.
 * \`_id\`: Sort by ID. For example, \`sort={"_id": 1}\` or \`sort={"_id": -1}\`.`,
		},
		name: {
			type: 'string',
			nullable: true,
			description: 'Filter list by the name of the custom sound.',
		},
	},
	required: [],
	additionalProperties: false,
};

export const isCustomSoundsListProps = ajvQuery.compile<CustomSoundsList>(CustomSoundsListSchema);

type CustomSoundsCreate = Pick<ICustomSound, 'name'>;

const CustomSoundsCreateSchema = {
	type: 'object',
	properties: {
		name: {
			type: 'string',
			minLength: 1,
		},
	},
	required: ['name'],
	additionalProperties: false,
};

export const isCustomSoundsCreateProps = ajv.compile<CustomSoundsCreate>(CustomSoundsCreateSchema);

type CustomSoundsUpdate = Pick<ICustomSound, '_id' | 'name'>;

const CustomSoundsUpdateSchema = {
	type: 'object',
	properties: {
		_id: {
			type: 'string',
			minLength: 1,
		},
		name: {
			type: 'string',
			minLength: 1,
		},
	},
	required: ['_id', 'name'],
	additionalProperties: false,
};

export const isCustomSoundsUpdateProps = ajv.compile<CustomSoundsUpdate>(CustomSoundsUpdateSchema);

type CustomSoundsDelete = { _id: ICustomSound['_id'] };

const CustomSoundsDeleteSchema = {
	type: 'object',
	properties: {
		_id: {
			type: 'string',
			minLength: 1,
		},
	},
	required: ['_id'],
	additionalProperties: false,
};

export const isCustomSoundsDeleteProps = ajv.compile<CustomSoundsDelete>(CustomSoundsDeleteSchema);
