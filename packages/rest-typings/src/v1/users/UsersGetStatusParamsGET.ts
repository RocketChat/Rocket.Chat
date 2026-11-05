import { ajvQuery } from '../Ajv.js';

type UsersGetStatusParamsGET = {
	userId?: string;
	username?: string;
	user?: string;
};

const UsersGetStatusParamsGetSchema = {
	type: 'object',
	properties: {
		userId: {
			type: 'string',
			description:
				'The `userId` of the user. Alternatively, you can use the `username` property and value. If the value is not provided, the authenticated user is used.',
		},
		username: { type: 'string', description: 'Username of the user; an alternative to `userId`.' },
		user: { type: 'string', description: 'Username of the user; an alternative to `userId` and `username`.' },
	},
	additionalProperties: false,
};

export const isUsersGetStatusParamsGET = ajvQuery.compile<UsersGetStatusParamsGET>(UsersGetStatusParamsGetSchema);
