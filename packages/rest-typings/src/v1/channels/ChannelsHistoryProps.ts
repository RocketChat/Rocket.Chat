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
					description:
						'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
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
					description:
						'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				},
			},
			required: ['roomName'],
			additionalProperties: false,
		},
	],
};

export const isChannelsHistoryProps = ajvQuery.compile<ChannelsHistoryProps>(channelsHistoryPropsSchema);
