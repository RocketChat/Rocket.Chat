import type { PaginatedRequest } from '../../helpers/PaginatedRequest.js';
import { ajvQuery } from '../Ajv.js';
import { paginationQueryProperties } from '../pagination.js';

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
					description: 'The room ID of the DM. It is required if `username` is not provided.',
				},
				mentionIds: {
					type: 'string',
					description:
						'Filter the messages where a user has been mentioned by the userId. For a set of userIds, use an array (`["838ndhd79w", "dud0wu900"]`).',
				},
				starredIds: {
					type: 'string',
					description:
						'Filter the messages a user have starred by userId. For a set of userIds, use an array (`["838ndhd79w", "dud0wu900"]`).',
				},
				pinned: {
					type: 'string',
					description: 'Filter pinned messages.',
				},
				sort: {
					type: 'string',
					description: `Sort the order in which messages are returned, ascending (\`1\`) or descending (\`-1\`). The options are:
 * \`ts\`: Sort by message timestamp. For example, \`{"ts": -1}\`, this is the default sorting mechanism.
 * \`u.username\`: Sort by username. For example, \`{"u.username": 1}\`.
 * \`msg\`: Sort by message content. For example, \`{"msg": 1}\`.
 * \`_id\`: Sort by message ID. For example, \`{"_id": -1}\`.
 * \`mentions._id\`: Sort by mentioned user IDs. For example, \`{"mentions._id": 1}\`.`,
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
				mentionIds: {
					type: 'string',
					description:
						'Filter the messages where a user has been mentioned by the userId. For a set of userIds, use an array (`["838ndhd79w", "dud0wu900"]`).',
				},
				starredIds: {
					type: 'string',
					description:
						'Filter the messages a user have starred by userId. For a set of userIds, use an array (`["838ndhd79w", "dud0wu900"]`).',
				},
				pinned: {
					type: 'string',
					description: 'Filter pinned messages.',
				},
				sort: {
					type: 'string',
					description: `Sort the order in which messages are returned, ascending (\`1\`) or descending (\`-1\`). The options are:
 * \`ts\`: Sort by message timestamp. For example, \`{"ts": -1}\`, this is the default sorting mechanism.
 * \`u.username\`: Sort by username. For example, \`{"u.username": 1}\`.
 * \`msg\`: Sort by message content. For example, \`{"msg": 1}\`.
 * \`_id\`: Sort by message ID. For example, \`{"_id": -1}\`.
 * \`mentions._id\`: Sort by mentioned user IDs. For example, \`{"mentions._id": 1}\`.`,
				},
				...paginationQueryProperties,
			},
			required: ['username'],
			additionalProperties: false,
		},
	],
});
