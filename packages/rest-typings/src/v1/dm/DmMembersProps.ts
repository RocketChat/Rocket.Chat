import type { PaginatedRequest } from '../../helpers/PaginatedRequest';
import { ajvQuery } from '../Ajv';
import { paginationQueryProperties } from '../pagination';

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
					description: 'The direct message room id. Send this or `username`.',
				},
				status: {
					type: 'array',
					items: {
						type: 'string',
					},
					description: 'Keeps only the members with one of these statuses: `online`, `away`, `busy` or `offline`.',
				},
				filter: {
					type: 'string',
					description:
						'Keeps only the members whose user search fields, such as username or name, contain this text. The match ignores case.',
				},
				sort: {
					type: 'string',
					description:
						'A JSON-encoded object. Only its `username` key is used, set to 1 (ascending) or -1 (descending), as a tie-break after the last update time.',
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
					description:
						'The username of the other user in the direct message. Send this or `roomId`. If the caller has no direct message with this user, the request fails with `invalid-channel` and creates none.',
				},
				status: {
					type: 'array',
					items: {
						type: 'string',
					},
					description: 'Keeps only the members with one of these statuses: `online`, `away`, `busy` or `offline`.',
				},
				filter: {
					type: 'string',
					description:
						'Keeps only the members whose user search fields, such as username or name, contain this text. The match ignores case.',
				},
				sort: {
					type: 'string',
					description:
						'A JSON-encoded object. Only its `username` key is used, set to 1 (ascending) or -1 (descending), as a tie-break after the last update time.',
				},
				...paginationQueryProperties,
			},
			required: ['username'],
			additionalProperties: false,
		},
	],
});
