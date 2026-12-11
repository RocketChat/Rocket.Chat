import type { PaginatedRequest } from '../../helpers/PaginatedRequest';
import { ajvQuery } from '../Ajv';
import { paginationQueryProperties } from '../pagination';

export type ChannelsHistoryProps = PaginatedRequest<
	({ roomId: string } | { roomName: string }) & {
		latest?: string;
		showThreadMessages?: 'false' | 'true';
		oldest?: string;
		unreads?: 'true' | 'false';
		inclusive?: 'false' | 'true';
	}
>;
const channelsHistoryPropsSchema = {
	oneOf: [
		{
			type: 'object',
			properties: {
				roomId: {
					type: 'string',
					minLength: 1,
					description: 'The ID of the channel. Send `roomId` or `roomName`, not both.',
				},
				latest: {
					type: 'string',
					minLength: 1,
					nullable: true,
					description:
						'A date-time string, such as ISO 8601 `2024-01-31T12:00:00.000Z`. Returns only messages sent before it. The default is now.',
				},
				showThreadMessages: {
					type: 'string',
					enum: ['false', 'true'],
					nullable: true,
					description: '`true` also returns the thread replies that were not sent to the room. The default is `false`.',
				},
				oldest: {
					type: 'string',
					minLength: 1,
					nullable: true,
					description: 'A date-time string, such as ISO 8601 `2024-01-31T12:00:00.000Z`. Returns only messages sent after it.',
				},
				inclusive: {
					type: 'string',
					enum: ['false', 'true'],
					nullable: true,
					description: '`true` also returns the messages sent exactly at `latest` or `oldest`.',
				},
				unreads: {
					type: 'string',
					enum: ['true', 'false'],
					nullable: true,
					description:
						'`true` adds `firstUnread` and `unreadNotLoaded` to the response when `oldest` is set. `unreadNotLoaded` counts the messages after `oldest` that are older than this page, and `firstUnread` is the oldest of them.',
				},
				...paginationQueryProperties,
				sort: {
					type: 'string',
					nullable: true,
					description: 'Ignored. The messages are always newest first.',
				},
			},
			required: ['roomId'],
			additionalProperties: false,
		},
		{
			type: 'object',
			properties: {
				roomName: {
					type: 'string',
					minLength: 1,
					description: 'The name of the channel. Send `roomId` or `roomName`, not both.',
				},
				latest: {
					type: 'string',
					minLength: 1,
					nullable: true,
					description:
						'A date-time string, such as ISO 8601 `2024-01-31T12:00:00.000Z`. Returns only messages sent before it. The default is now.',
				},
				showThreadMessages: {
					type: 'string',
					enum: ['false', 'true'],
					nullable: true,
					description: '`true` also returns the thread replies that were not sent to the room. The default is `false`.',
				},
				oldest: {
					type: 'string',
					minLength: 1,
					nullable: true,
					description: 'A date-time string, such as ISO 8601 `2024-01-31T12:00:00.000Z`. Returns only messages sent after it.',
				},
				inclusive: {
					type: 'string',
					enum: ['false', 'true'],
					nullable: true,
					description: '`true` also returns the messages sent exactly at `latest` or `oldest`.',
				},
				unreads: {
					type: 'string',
					enum: ['true', 'false'],
					nullable: true,
					description:
						'`true` adds `firstUnread` and `unreadNotLoaded` to the response when `oldest` is set. `unreadNotLoaded` counts the messages after `oldest` that are older than this page, and `firstUnread` is the oldest of them.',
				},
				...paginationQueryProperties,
				sort: {
					type: 'string',
					nullable: true,
					description: 'Ignored. The messages are always newest first.',
				},
			},
			required: ['roomName'],
			additionalProperties: false,
		},
	],
};

export const isChannelsHistoryProps = ajvQuery.compile<ChannelsHistoryProps>(channelsHistoryPropsSchema);
