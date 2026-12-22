import type { IRoom } from '@rocket.chat/core-typings';

import type { PaginatedRequest } from '../../helpers/PaginatedRequest';
import { ajvQuery } from '../Ajv';
import { paginationQueryProperties } from '../pagination';

type ChannelsMessagesFilters = {
	mentionIds?: string;
	starredIds?: string;
	pinned?: string;
};

export type ChannelsMessagesProps = PaginatedRequest<
	({ roomId: IRoom['_id'] } | { roomName: string }) & ChannelsMessagesFilters,
	'ts'
>;

const filterProperties = {
	mentionIds: {
		type: 'string',
	},
	starredIds: {
		type: 'string',
	},
	pinned: {
		type: 'string',
	},
	...paginationQueryProperties,
	sort: {
		type: 'string',
		nullable: true,
	},
};

const channelsMessagesPropsSchema = {
	oneOf: [
		{
			type: 'object',
			properties: {
				roomId: {
					type: 'string',
				},
				...filterProperties,
			},
			required: ['roomId'],
			additionalProperties: false,
		},
		{
			type: 'object',
			properties: {
				roomName: {
					type: 'string',
				},
				...filterProperties,
			},
			required: ['roomName'],
			additionalProperties: false,
		},
	],
};

export const isChannelsMessagesProps = ajvQuery.compile<ChannelsMessagesProps>(channelsMessagesPropsSchema);
