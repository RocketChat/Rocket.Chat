import type { PaginatedRequest } from '../../helpers/PaginatedRequest.js';
import { ajvQuery } from '../Ajv.js';
import { paginationQueryProperties } from '../pagination.js';

export type TeamsMembersProps = PaginatedRequest<
	({ teamId: string } | { teamName: string }) & {
		status?: string[];
		username?: string;
		name?: string;
	}
>;

const teamsMembersPropsSchema = {
	type: 'object',
	properties: {
		teamId: { type: 'string', description: 'The team id.  It is required if the `teamName` is not provided.' },
		teamName: { type: 'string', description: 'The team name.  It is required if the `teamId` is not provided.' },
		status: { type: 'array', items: { type: 'string' }, nullable: true, description: "Search filter for the user's status" },
		username: { type: 'string', nullable: true, description: "Search filter for the user's username" },
		name: { type: 'string', nullable: true, description: "Search filter for the user's name" },
		...paginationQueryProperties,
		sort: { type: 'string', nullable: true, description: 'Accepted for compatibility; not used by this endpoint.' },
	},
	oneOf: [
		{ type: 'object', required: ['teamId'] },
		{ type: 'object', required: ['teamName'] },
	],
	additionalProperties: false,
};

export const isTeamsMembersProps = ajvQuery.compile<TeamsMembersProps>(teamsMembersPropsSchema);
