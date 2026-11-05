import type { PaginatedRequest } from '../../helpers/PaginatedRequest.js';
import { ajvQuery } from '../Ajv.js';
import { paginationQueryProperties } from '../pagination.js';

export type DmMemberProps = PaginatedRequest<
	(
		| {
				roomId: string;
		  }
		| {
				username: string;
		  }
	) & {
		status?: string[];
		filter?: string;
	}
>;

export const isDmMemberProps = ajvQuery.compile<DmMemberProps>({
	oneOf: [
		{
			type: 'object',
			properties: {
				roomId: {
					type: 'string',
					description: 'The room ID of the DM. It is required if `username` is not provided.',
				},
				status: {
					type: 'array',
					items: {
						type: 'string',
					},
					description: 'Only returns members whose status is one of the given values.',
				},
				filter: {
					type: 'string',
					description: 'Text to search the members by, matched against the fields listed in the `Accounts_SearchFields` setting.',
				},
				sort: {
					type: 'string',
					description:
						'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, `{ "value": -1, "_id": 1 }`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				},
				...paginationQueryProperties,
			},
			required: ['roomId'],
			additionalProperties: false,
		},
		{
			type: 'object',
			properties: {
				username: {
					type: 'string',
					description: 'The username of the user in the DM. It is required if `roomId` is not provided.',
				},
				status: {
					type: 'array',
					items: {
						type: 'string',
					},
					description: 'Only returns members whose status is one of the given values.',
				},
				filter: {
					type: 'string',
					description: 'Text to search the members by, matched against the fields listed in the `Accounts_SearchFields` setting.',
				},
				sort: {
					type: 'string',
					description:
						'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, `{ "value": -1, "_id": 1 }`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				},
				...paginationQueryProperties,
			},
			required: ['username'],
			additionalProperties: false,
		},
	],
});
