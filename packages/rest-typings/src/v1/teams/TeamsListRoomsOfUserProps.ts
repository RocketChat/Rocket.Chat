import type { PaginatedRequest } from '../../helpers/PaginatedRequest';
import { ajvQuery } from '../Ajv';
import { paginationQueryProperties } from '../pagination';

export type TeamsListRoomsOfUserProps = PaginatedRequest<
	({ teamId: string } | { teamName: string }) & {
		userId: string;
		canUserDelete?: string;
	}
>;

const teamsListRoomsOfUserPropsSchema = {
	type: 'object',
	properties: {
		teamId: { type: 'string', description: 'Team id. Send teamId or teamName.' },
		teamName: { type: 'string', description: 'Team name. Send teamId or teamName.' },
		userId: { type: 'string', description: 'Id of the user whose rooms to list.' },
		canUserDelete: { type: 'string', nullable: true, description: 'Set to "true" to return only the rooms that the user can delete.' },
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
	required: ['userId'],
	additionalProperties: false,
};

export const isTeamsListRoomsOfUserProps = ajvQuery.compile<TeamsListRoomsOfUserProps>(teamsListRoomsOfUserPropsSchema);
