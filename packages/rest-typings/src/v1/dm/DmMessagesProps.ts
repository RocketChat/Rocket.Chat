import type { PaginatedRequest } from '../../helpers/PaginatedRequest';
import { ajvQuery } from '../Ajv';
import { paginationQueryProperties } from '../pagination';

export type DmMessagesProps = PaginatedRequest<
	({ roomId: string } | { username: string }) & {
		mentionIds?: string;
		starredIds?: string;
		pinned?: string;
	}
>;

export const isDmMessagesProps = ajvQuery.compile<DmMessagesProps>({
	oneOf: [
		{
			type: 'object',
			properties: {
				roomId: {
					type: 'string',
					description: 'The direct message room id. Send this or `username`.',
				},
				mentionIds: {
					type: 'string',
					description: 'A comma-separated list of user ids. Keeps only the messages that mention one of these users.',
				},
				starredIds: {
					type: 'string',
					description: 'A comma-separated list of user ids. Keeps only the messages that one of these users starred.',
				},
				pinned: {
					type: 'string',
					description: '`true` keeps only the pinned messages.',
				},
				sort: {
					type: 'string',
					description:
						'A JSON-encoded object that maps message fields to 1 (ascending) or -1 (descending), for example `{"ts":1}`. The default is `{"ts":-1}`, newest first.',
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
				mentionIds: {
					type: 'string',
					description: 'A comma-separated list of user ids. Keeps only the messages that mention one of these users.',
				},
				starredIds: {
					type: 'string',
					description: 'A comma-separated list of user ids. Keeps only the messages that one of these users starred.',
				},
				pinned: {
					type: 'string',
					description: '`true` keeps only the pinned messages.',
				},
				sort: {
					type: 'string',
					description:
						'A JSON-encoded object that maps message fields to 1 (ascending) or -1 (descending), for example `{"ts":1}`. The default is `{"ts":-1}`, newest first.',
				},
				...paginationQueryProperties,
			},
			required: ['username'],
			additionalProperties: false,
		},
	],
});
