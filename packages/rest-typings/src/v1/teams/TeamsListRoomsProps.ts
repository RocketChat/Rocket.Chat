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
		teamId: { type: 'string', description: 'The team id.  It is required if the `teamName` is not provided.' },
		teamName: { type: 'string', description: 'The team name.  It is required if the `teamId` is not provided.' },
		filter: { type: 'string', nullable: true, description: "Text used to filter the team's rooms by name." },
		type: { type: 'string', nullable: true, description: "The room's type (search filter)." },
		...paginationQueryProperties,
		sort: { type: 'string', nullable: true, description: 'Accepted for compatibility; not used by this endpoint.' },
	},
	oneOf: [
		{ type: 'object', required: ['teamId'] },
		{ type: 'object', required: ['teamName'] },
	],
	additionalProperties: false,
};

export const isTeamsListRoomsProps = ajvQuery.compile<TeamsListRoomsProps>(teamsListRoomsPropsSchema);
