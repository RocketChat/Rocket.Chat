import type { PaginatedRequest } from '../../helpers/PaginatedRequest.js';
import { ajvQuery } from '../Ajv.js';
import { paginationQueryProperties } from '../pagination.js';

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
					description: 'The room ID. It is required if the `roomName` is not provided.',
				},
				latest: {
					type: 'string',
					minLength: 1,
					nullable: true,
					description: 'The end of time range of messages to retrieve. The default value is the current date and time.',
				},
				showThreadMessages: {
					type: 'string',
					enum: ['false', 'true'],
					nullable: true,
					description: 'Whether thread messages should be included in the response',
				},
				oldest: {
					type: 'string',
					minLength: 1,
					nullable: true,
					description: 'The start of the time range of messages to retrieve',
				},
				inclusive: {
					type: 'string',
					enum: ['false', 'true'],
					nullable: true,
					description: 'Whether messages which land on the latest and oldest dates should be included. The default value is false.',
				},
				unreads: {
					type: 'string',
					enum: ['true', 'false'],
					nullable: true,
					description: 'Whether the number of unread messages should be included. The default value is false.',
				},
				...paginationQueryProperties,
				sort: {
					type: 'string',
					nullable: true,
					description: 'Accepted for compatibility; not used by this endpoint.',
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
					description: 'The room name.  It is required if the `roomId` is not provided.',
				},
				latest: {
					type: 'string',
					minLength: 1,
					nullable: true,
					description: 'The end of time range of messages to retrieve. The default value is the current date and time.',
				},
				showThreadMessages: {
					type: 'string',
					enum: ['false', 'true'],
					nullable: true,
					description: 'Whether thread messages should be included in the response',
				},
				oldest: {
					type: 'string',
					minLength: 1,
					nullable: true,
					description: 'The start of the time range of messages to retrieve',
				},
				inclusive: {
					type: 'string',
					enum: ['false', 'true'],
					nullable: true,
					description: 'Whether messages which land on the latest and oldest dates should be included. The default value is false.',
				},
				unreads: {
					type: 'string',
					enum: ['true', 'false'],
					nullable: true,
					description: 'Whether the number of unread messages should be included. The default value is false.',
				},
				...paginationQueryProperties,
				sort: {
					type: 'string',
					nullable: true,
					description: 'Accepted for compatibility; not used by this endpoint.',
				},
			},
			required: ['roomName'],
			additionalProperties: false,
		},
	],
};

export const isChannelsHistoryProps = ajvQuery.compile<ChannelsHistoryProps>(channelsHistoryPropsSchema);
