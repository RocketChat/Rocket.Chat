import { ajvQuery } from '../Ajv.js';

export type TeamsInfoProps = { teamId: string } | { teamName: string };

const teamsInfoPropsSchema = {
	type: 'object',
	properties: {
		teamId: { type: 'string', description: 'The team id.  It is required if the `teamName` is not provided.' },
		teamName: { type: 'string', description: 'The team name.  It is required if the `teamId` is not provided.' },
	},
	oneOf: [
		{ type: 'object', required: ['teamId'] },
		{ type: 'object', required: ['teamName'] },
	],
	additionalProperties: false,
};

export const isTeamsInfoProps = ajvQuery.compile<TeamsInfoProps>(teamsInfoPropsSchema);
