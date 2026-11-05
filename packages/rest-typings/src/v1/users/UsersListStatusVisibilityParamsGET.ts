import { ajvQuery } from '../Ajv.js';

export type UsersListStatusVisibilityParamsGET = {
	searchTerm?: string;
	count?: number;
	offset?: number;
};

const schema = {
	type: 'object',
	properties: {
		searchTerm: {
			type: 'string',
			nullable: true,
			description: 'Case-insensitive text matched against the username and name of the users.',
		},
		count: { type: 'number', nullable: true, description: 'Maximum number of users to return.' },
		offset: { type: 'number', nullable: true, description: 'Number of users to skip before returning results.' },
	},
	additionalProperties: false,
};

export const isUsersListStatusVisibilityParamsGET = ajvQuery.compile<UsersListStatusVisibilityParamsGET>(schema);
