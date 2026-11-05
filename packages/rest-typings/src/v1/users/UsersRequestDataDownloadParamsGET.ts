import { ajvQuery } from '../Ajv.js';

export type UsersRequestDataDownloadParamsGET = {
	fullExport?: 'true' | 'false';
};

const UsersRequestDataDownloadParamsGetSchema = {
	type: 'object',
	properties: {
		fullExport: {
			type: 'string',
			enum: ['true', 'false'],
			nullable: true,
			description: 'Whether you want a full export or not. By default, the value is false.',
		},
	},
	additionalProperties: false,
};

export const isUsersRequestDataDownloadParamsGET = ajvQuery.compile<UsersRequestDataDownloadParamsGET>(
	UsersRequestDataDownloadParamsGetSchema,
);
