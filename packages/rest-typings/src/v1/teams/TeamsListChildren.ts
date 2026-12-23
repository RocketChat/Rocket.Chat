import type { ITeam } from '@rocket.chat/core-typings';

import type { PaginatedRequest } from '../../helpers/PaginatedRequest.js';
import { ajvQuery } from '../Ajv.js';
import { paginationQueryProperties } from '../pagination.js';

type GeneralProps = {
	filter?: string;
	type?: 'channels' | 'discussions';
};

export type TeamsListChildrenProps =
	| PaginatedRequest<
			{
				teamId: ITeam['_id'];
			} & GeneralProps
	  >
	| PaginatedRequest<{ teamName: ITeam['name'] } & GeneralProps>
	| PaginatedRequest<{ roomId: ITeam['roomId'] } & GeneralProps>;

const TeamsListChildrenPropsSchema = {
	type: 'object',
	properties: {
		teamId: { type: 'string', description: 'The team id.  It is required if the `teamName` is not provided.' },
		teamName: { type: 'string', description: 'The team name.  It is required if the `teamId` is not provided.' },
		type: {
			type: 'string',
			enum: ['channels', 'discussions'],
			description:
				"You can choose the type of rooms you want in the response. Enter the value as `channels` or `discussions`. If you don't enter any value, both types are returned.",
		},
		roomId: {
			type: 'string',
			description: 'The room ID. This parameter is required if you have not provided the `teamId` or the `teamName`.',
		},
		filter: { type: 'string', description: 'Filter the results using the text you want to find.' },
		...paginationQueryProperties,
		sort: {
			type: 'string',
			description:
				'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
	},
	additionalProperties: false,
	oneOf: [
		{ type: 'object', required: ['teamId'] },
		{ type: 'object', required: ['teamName'] },
		{ type: 'object', required: ['roomId'] },
	],
};

export const isTeamsListChildrenProps = ajvQuery.compile<TeamsListChildrenProps>(TeamsListChildrenPropsSchema);
