import type { ISetting, ISettingColor, LoginServiceConfiguration } from '@rocket.chat/core-typings';

import type { PaginatedRequest } from '../helpers/PaginatedRequest.js';
import type { PaginatedResult } from '../helpers/PaginatedResult.js';
import { ajv, ajvQuery } from './Ajv.js';
import { paginationQueryProperties } from './pagination.js';

type SettingsUpdateProps = SettingsUpdatePropDefault | SettingsUpdatePropsColor;

type SettingsUpdatePropsColor = {
	editor: ISettingColor['editor'];
	value: ISetting['value'];
};

export const isSettingsUpdatePropsColor = (props: Partial<SettingsUpdateProps>): props is SettingsUpdatePropsColor =>
	'editor' in props && 'value' in props;

type SettingsUpdatePropDefault = {
	value: ISetting['value'];
};

export const isSettingsUpdatePropDefault = (props: Partial<SettingsUpdateProps>): props is SettingsUpdatePropDefault => 'value' in props;

type SettingsPublicWithPaginationProps = PaginatedRequest<{ _id?: string }>;

const SettingsPublicWithPaginationSchema = {
	type: 'object',
	properties: {
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description: `Sort the settings in ascending or descending order. By default, settings are sorted by setting ID in ascending order. The sort options are:
 * \`createdAt\`: Sort by creation date. \`sort={"createdAt": 1}\` or \`sort={"createdAt": -1}\`
 * \`_id\`: Sort by setting ID. \`sort={"_id": 1}\` or \`sort={"_id": -1}\``,
		},
		_id: {
			type: 'string',
			description: 'Filter by the `_id` of the settings.',
		},
	},
	required: [],
	additionalProperties: false,
};

export const isSettingsPublicWithPaginationProps = ajvQuery.compile<SettingsPublicWithPaginationProps>(SettingsPublicWithPaginationSchema);

type SettingsGetParams = PaginatedRequest<{ includeDefaults?: boolean }>;

const SettingsGetSchema = {
	type: 'object',
	properties: {
		includeDefaults: {
			type: 'boolean',
			description: 'When set to true, it fetches both the current value and the default value (packageValue) of the settings',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			description: 'JSON object of fields to order by, with 1 for ascending and -1 for descending, for example `{"_id": 1}`.',
		},
	},
	required: [],
	additionalProperties: false,
};

export const isSettingsGetParams = ajvQuery.compile<SettingsGetParams>(SettingsGetSchema);

export type SettingsBulkProps = {
	settings: { _id: ISetting['_id']; value: ISetting['value']; editor?: ISettingColor['editor'] }[];
};

const SettingsBulkSchema = {
	type: 'object',
	properties: {
		settings: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					_id: { type: 'string', minLength: 1 },
					editor: { type: 'string', enum: ['color', 'expression'] },
					value: {},
				},
				required: ['_id', 'value'],
				additionalProperties: false,
			},
			minItems: 1,
		},
	},
	required: ['settings'],
	additionalProperties: false,
};

export const isSettingsBulkProps = ajv.compile<SettingsBulkProps>(SettingsBulkSchema);

export type SettingsEndpoints = {
	'/v1/settings.public': {
		GET: (params: SettingsPublicWithPaginationProps) => PaginatedResult & {
			settings: Array<ISetting>;
		};
	};

	'/v1/settings.oauth': {
		GET: () => {
			services: Partial<LoginServiceConfiguration>[];
		};
	};

	'/v1/settings.addCustomOAuth': {
		POST: (params: { name: string }) => void;
	};

	'/v1/settings.removeCustomOAuth': {
		POST: (params: { name: string }) => void;
	};

	'/v1/settings.refreshOAuthServices': {
		POST: () => void;
	};

	'/v1/settings': {
		GET: (params: SettingsGetParams) => {
			settings: ISetting[];
		};
		POST: (params: SettingsBulkProps) => void;
	};

	'/v1/settings/:_id': {
		GET: () => Pick<ISetting, '_id' | 'value'>;
		POST: (params: SettingsUpdateProps) => void;
	};

	'/v1/service.configurations': {
		GET: () => {
			configurations: Array<LoginServiceConfiguration>;
		};
	};
};
