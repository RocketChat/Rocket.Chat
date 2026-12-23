import type { IUser } from '@rocket.chat/core-typings';

import { ajv } from '../Ajv.js';

export type UsersListTeamsParamsGET = { userId: IUser['_id'] };

const UsersListTeamsParamsGetSchema = {
	type: 'object',
	properties: {
		userId: {
			type: 'string',
			description: 'The `userId` of the user.',
		},
	},
	required: ['userId'],
	additionalProperties: false,
};

export const isUsersListTeamsProps = ajv.compile<UsersListTeamsParamsGET>(UsersListTeamsParamsGetSchema);
