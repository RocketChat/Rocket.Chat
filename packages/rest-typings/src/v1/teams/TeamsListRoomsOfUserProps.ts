import type { PaginatedRequest } from '../../helpers/PaginatedRequest.js';
import { ajvQuery } from '../Ajv.js';
import { paginationQueryProperties } from '../pagination.js';

export type TeamsListRoomsOfUserProps = PaginatedRequest<
	({ teamId: string } | { teamName: string }) & {
		userId: string;
		canUserDelete?: string;
	}
>;

const teamsListRoomsOfUserPropsSchema = {
	type: 'object',
	properties: {
		teamId: { type: 'string', description: 'The team id.  It is required if the `teamName` is not provided.' },
		teamName: { type: 'string', description: 'The team name.  It is required if the `teamId` is not provided.' },
		userId: { type: 'string', description: 'The user ID.' },
		canUserDelete: { type: 'string', nullable: true, description: 'Set to `true` to only list rooms the user is allowed to delete.' },
		...paginationQueryProperties,
		sort: { type: 'string', nullable: true, description: 'Accepted for compatibility; not used by this endpoint.' },
	},
	oneOf: [
		{ type: 'object', required: ['teamId'] },
		{ type: 'object', required: ['teamName'] },
	],
	required: ['userId'],
	additionalProperties: false,
};

export const isTeamsListRoomsOfUserProps = ajvQuery.compile<TeamsListRoomsOfUserProps>(teamsListRoomsOfUserPropsSchema);
