import type { PaginatedRequest } from '../../helpers/PaginatedRequest.js';
import { ajvQuery } from '../Ajv.js';
import { paginationQueryProperties } from '../pagination.js';

export type UsersListStatusParamsGET = PaginatedRequest<{
	status?: 'active' | 'deactivated';
	hasLoggedIn?: boolean;
	type?: string;
	roles?: string[];
	searchTerm?: string;
	inactiveReason?: ('deactivated' | 'pending_approval' | 'idle_too_long')[];
	statusManagement?: 'default' | 'managed';
}>;
const UsersListStatusParamsGetSchema = {
	type: 'object',
	properties: {
		status: {
			type: 'string',
			enum: ['active', 'deactivated'],
			description: 'Filter users based on their activation status. It can either  be `active` or `deactivated`',
		},
		hasLoggedIn: {
			type: 'boolean',
			nullable: true,
			description: 'Filter the users who have logged into their accounts for the first time.',
		},
		type: {
			type: 'string',
			nullable: true,
			description: "Filter the type of users to be returned. For example, 'bot', 'user', 'app', etc.",
		},
		roles: {
			type: 'array',
			items: {
				type: 'string',
			},
			nullable: true,
			description: 'Only returns users that have the given roles.',
		},
		searchTerm: {
			type: 'string',
			nullable: true,
			description: 'Filter the list of users returned based on a search term',
		},
		sort: {
			type: 'string',
			nullable: true,
			description:
				'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		...paginationQueryProperties,
		inactiveReason: {
			type: 'array',
			items: {
				type: 'string',
				enum: ['deactivated', 'pending_approval', 'idle_too_long'],
			},
			description:
				'Filter the users based on the reason for inactive status. The options are: `idle_too_long`, `deactivated`, and `pending_approval`.',
		},
		statusManagement: {
			type: 'string',
			enum: ['default', 'managed'],
			description:
				'`managed` only returns users whose presence or status visibility is managed by an administrator, `default` excludes them; requires admin permissions.',
		},
	},
	additionalProperties: false,
};

export const isUsersListStatusProps = ajvQuery.compile<UsersListStatusParamsGET>(UsersListStatusParamsGetSchema);
