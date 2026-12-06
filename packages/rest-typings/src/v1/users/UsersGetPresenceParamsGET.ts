import { ajvQuery } from '../Ajv';

type UsersGetPresenceParamsGET = {
	userId?: string;
	username?: string;
	user?: string;
};

const UsersGetPresenceParamsGetSchema = {
	type: 'object',
	properties: {
		userId: { type: 'string', description: 'Id of the user. Takes precedence over username and user.' },
		username: { type: 'string', description: 'Username of the user. Case is ignored.' },
		user: { type: 'string', description: 'Same as username.' },
	},
	additionalProperties: false,
};

export const isUsersGetPresenceParamsGET = ajvQuery.compile<UsersGetPresenceParamsGET>(UsersGetPresenceParamsGetSchema);
