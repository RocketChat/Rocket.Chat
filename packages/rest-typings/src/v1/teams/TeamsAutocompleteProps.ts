import { ajvQuery } from '../Ajv.js';

export type TeamsAutocompleteProps = { name: string };

const teamsAutocompletePropsSchema = {
	type: 'object',
	properties: {
		name: { type: 'string', description: 'The pattern (search filter for team names).' },
	},
	required: ['name'],
	additionalProperties: false,
};

export const isTeamsAutocompleteProps = ajvQuery.compile<TeamsAutocompleteProps>(teamsAutocompletePropsSchema);
