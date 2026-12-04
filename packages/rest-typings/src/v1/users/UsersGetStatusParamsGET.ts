import { ajvQuery } from '../Ajv';

type UsersGetStatusParamsGET = {
	userId?: string;
	username?: string;
	user?: string;
};

const UsersGetStatusParamsGetSchema = {
	type: 'object',
	properties: {
		userId: { type: 'string', description: 'Id of the user. Takes precedence over username and user.' },
		username: { type: 'string', description: 'Username of the user. Case is ignored.' },
		user: { type: 'string', description: 'Same as username.' },
	},
	additionalProperties: false,
};

export const isUsersGetStatusParamsGET = ajvQuery.compile<UsersGetStatusParamsGET>(UsersGetStatusParamsGetSchema);
