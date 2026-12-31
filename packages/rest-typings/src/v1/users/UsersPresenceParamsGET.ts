import { ajvQuery } from '../Ajv';

export type UsersPresenceParamsGET = {
	from?: string;
	ids?: string | string[];
	offset?: number;
	count?: number;
};

const UsersPresenceParamsGetSchema = {
	type: 'object',
	properties: {
		from: {
			type: 'string',
			nullable: true,
			description:
				"The last date when the status was changed. Format: ISO 8601 datetime. Timezone, milliseconds and seconds are optional. If you don't pass `from` parameter, you'll get a list of all users' presence and the result will have a `full` field with value `true` .",
		},
		ids: {
			type: ['string', 'array'],
			items: { type: 'string' },
			description:
				'The IDs of the users whose presence you want. Provide one ID as `?ids=userId1`, multiple comma-separated IDs as `?ids=userId1,userId2`, or repeat the parameter as `?ids=userId1&ids=userId2`.',
		},
		offset: { type: 'number', nullable: true },
		count: { type: 'number', nullable: true },
	},
	additionalProperties: false,
};

export const isUsersPresenceParamsGET = ajvQuery.compile<UsersPresenceParamsGET>(UsersPresenceParamsGetSchema);
