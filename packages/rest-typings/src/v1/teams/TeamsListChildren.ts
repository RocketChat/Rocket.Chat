import type { ITeam } from '@rocket.chat/core-typings';

import type { PaginatedRequest } from '../../helpers/PaginatedRequest';
import { ajvQuery } from '../Ajv';
import { paginationQueryProperties } from '../pagination';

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
		teamId: { type: 'string', description: 'Team id. Send teamId, teamName or roomId.' },
		teamName: { type: 'string', description: 'Team name. Send teamId, teamName or roomId.' },
		type: {
			type: 'string',
			enum: ['channels', 'discussions'],
			description: 'channels returns only rooms. discussions returns only discussions of the team main room. Omit to get both.',
		},
		roomId: { type: 'string', description: 'Id of the team main room. Send teamId, teamName or roomId.' },
		filter: { type: 'string', description: 'Text to find anywhere in the room name or display name. Case is ignored.' },
		...paginationQueryProperties,
		sort: {
			type: 'string',
			description:
				'JSON object that maps a field name to 1 for ascending or -1 for descending order, for example {"name":1}. By default, the oldest room comes first.',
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
