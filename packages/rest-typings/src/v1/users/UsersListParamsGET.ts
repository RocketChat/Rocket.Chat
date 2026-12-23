import type { PaginatedRequest } from '../../helpers/PaginatedRequest.js';
import { ajvQuery } from '../Ajv.js';
import { paginationQueryProperties } from '../pagination.js';

export type UsersListParamsGET = PaginatedRequest<{
	email?: string;
	customFields?: Record<string, string>;
	includeCustomFields?: boolean;
	username?: string;
}>;

const UsersListParamsGetSchema = {
	type: 'object',
	properties: {
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description:
				'Sort the users in ascending (`1`) or descending (`-1`) order. The value must be entered as a JSON string. The options are as follows: * `status`: Sort by users\' status. For example, `sort={"status":1}` (this maps to the `active` status). * `createdAt`: Sort by the time of user creation. For example, `sort={"createdAt":-1}` * `name`: Sort by user name. For example, `sort={"name":1}`',
		},
		email: { type: 'string', minLength: 1, nullable: true, description: 'Filter users by email address. Minimum length: 1 character.' },
		customFields: {
			type: 'object',
			additionalProperties: { type: 'string' },
			description:
				'Filter users by exact custom field values, in the format `customFields[<key>]=<value>`. For example, `customFields[department]=Sales`. The value match is case-sensitive. When you send more than one key, a user must match all of them. The filter works without `includeCustomFields`. Sending the parameter as a JSON string, such as `customFields={"department":"Sales"}`, returns a `400` error. Requires the `view-full-other-user-info` permission.',
		},
		includeCustomFields: {
			type: 'boolean',
			description:
				"Whether to include each user's full `customFields` object in the response. Users without custom fields are returned without the `customFields` key. The value must be `true` or `false`; other values return a `400` error. Requires the `view-full-other-user-info` permission. Defaults to `false`.",
		},
		username: {
			type: 'string',
			minLength: 1,
			nullable: true,
			description:
				'Filter users whose username contains this value. The match is not case-sensitive and checks the username only, not the display name. Regular expression characters are matched literally. Minimum length: 1 character. An empty value returns a `400` error.',
		},
	},
	additionalProperties: false,
};

export const isUsersListParamsGET = ajvQuery.compile<UsersListParamsGET>(UsersListParamsGetSchema);
