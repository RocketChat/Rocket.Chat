import type { PaginatedRequest } from '../../helpers/PaginatedRequest';
import { ajvQuery } from '../Ajv';
import { paginationQueryProperties } from '../pagination';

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
		teamId: { type: 'string', description: 'Team id. Send teamId or teamName.' },
		teamName: { type: 'string', description: 'Team name. Send teamId or teamName.' },
		status: {
			type: 'array',
			items: { type: 'string' },
			nullable: true,
			description: 'Statuses to match: online, away, busy or offline.',
		},
		username: { type: 'string', nullable: true, description: 'Text to find anywhere in the username. Case is ignored.' },
		name: { type: 'string', nullable: true, description: 'Text to find anywhere in the display name. Case is ignored.' },
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description:
				'A JSON-encoded object that maps team membership fields (`createdAt`, `userId`, `roles`) to 1 (ascending) or -1 (descending), for example `{"createdAt":1}`. User fields such as `username` do not sort. Without it, the order is unspecified.',
		},
	},
	oneOf: [
		{ type: 'object', required: ['teamId'] },
		{ type: 'object', required: ['teamName'] },
	],
	additionalProperties: false,
};

export const isTeamsMembersProps = ajvQuery.compile<TeamsMembersProps>(teamsMembersPropsSchema);
