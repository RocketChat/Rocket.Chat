import type { PaginatedRequest } from '../../helpers/PaginatedRequest';
import { ajvQuery } from '../Ajv';
import { paginationQueryProperties } from '../pagination';

export type TeamsListRoomsProps = PaginatedRequest<
	({ teamId: string } | { teamName: string }) & {
		filter?: string;
		type?: string;
	}
>;

const teamsListRoomsPropsSchema = {
	type: 'object',
	properties: {
		teamId: { type: 'string', description: 'Team id. Send teamId or teamName.' },
		teamName: { type: 'string', description: 'Team name. Send teamId or teamName.' },
		filter: { type: 'string', nullable: true, description: 'Text to find anywhere in the room name. Case is ignored.' },
		type: {
			type: 'string',
			nullable: true,
			description: 'Set to "autoJoin" to return only the rooms that new team members join automatically. Other values are ignored.',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description:
				'A JSON-encoded object that maps room fields to 1 (ascending) or -1 (descending), for example `{"name":1}`. Without it, the order is unspecified.',
		},
	},
	oneOf: [
		{ type: 'object', required: ['teamId'] },
		{ type: 'object', required: ['teamName'] },
	],
	additionalProperties: false,
};

export const isTeamsListRoomsProps = ajvQuery.compile<TeamsListRoomsProps>(teamsListRoomsPropsSchema);
