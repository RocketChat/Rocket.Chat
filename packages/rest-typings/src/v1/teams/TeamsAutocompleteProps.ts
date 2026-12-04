import { ajvQuery } from '../Ajv';

export type TeamsAutocompleteProps = { name: string };

const teamsAutocompletePropsSchema = {
	type: 'object',
	properties: {
		name: { type: 'string', description: 'Text that the team name or display name starts with. Case is ignored.' },
	},
	required: ['name'],
	additionalProperties: false,
};

export const isTeamsAutocompleteProps = ajvQuery.compile<TeamsAutocompleteProps>(teamsAutocompletePropsSchema);
