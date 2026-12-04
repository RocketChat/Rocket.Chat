import { ajvQuery } from '../Ajv';

export type TeamsInfoProps = { teamId: string } | { teamName: string };

const teamsInfoPropsSchema = {
	type: 'object',
	properties: {
		teamId: { type: 'string', description: 'Team id. Send teamId or teamName.' },
		teamName: { type: 'string', description: 'Team name. Send teamId or teamName.' },
	},
	oneOf: [
		{ type: 'object', required: ['teamId'] },
		{ type: 'object', required: ['teamName'] },
	],
	additionalProperties: false,
};

export const isTeamsInfoProps = ajvQuery.compile<TeamsInfoProps>(teamsInfoPropsSchema);
