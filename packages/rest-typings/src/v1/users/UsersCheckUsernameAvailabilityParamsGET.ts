// TO-DO: import Ajv instance instead of creating a new one
import { ajv } from '../Ajv.js';

export type UsersCheckUsernameAvailabilityParamsGET = {
	username: string;
};

const UsersCheckUsernameAvailabilityParamsGETSchema = {
	type: 'object',
	properties: {
		username: {
			type: 'string',
			description: 'The username to check for availability',
		},
	},
	required: ['username'],
	additionalProperties: false,
};

export const isUsersCheckUsernameAvailabilityParamsGET = ajv.compile<UsersCheckUsernameAvailabilityParamsGET>(
	UsersCheckUsernameAvailabilityParamsGETSchema,
);
