import { ajvQuery } from '../Ajv.js';

type UsersGetPresenceParamsGET = {
	userId?: string;
	username?: string;
	user?: string;
};

const UsersGetPresenceParamsGetSchema = {
	type: 'object',
	properties: {
		userId: {
			type: 'string',
			description:
				'The user ID. Alternatively, you can enter the `username` parameter. If not provided, the user who sending the request is retrieved.',
		},
		username: { type: 'string', description: 'Username of the user; an alternative to `userId`.' },
		user: { type: 'string', description: 'Username of the user; an alternative to `userId` and `username`.' },
	},
	additionalProperties: false,
};

export const isUsersGetPresenceParamsGET = ajvQuery.compile<UsersGetPresenceParamsGET>(UsersGetPresenceParamsGetSchema);
