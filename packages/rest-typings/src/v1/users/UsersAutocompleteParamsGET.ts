import { ajv } from '../Ajv';

export type UsersAutocompleteParamsGET = { selector: string };

const UsersAutocompleteParamsGetSchema = {
	type: 'object',
	properties: {
		selector: {
			type: 'string',
			description:
				'JSON-encoded object, for example {"term":"ana","exceptions":["bob"]}. term is the text to search for. exceptions is an optional list of usernames to leave out. conditions is an optional MongoDB filter on user fields that allows only the $and, $ne and $exists operators.',
		},
	},
	required: ['selector'],
	additionalProperties: false,
};

export const isUsersAutocompleteProps = ajv.compile<UsersAutocompleteParamsGET>(UsersAutocompleteParamsGetSchema);
