import type { PaginatedRequest } from '../../helpers/PaginatedRequest';
import { ajvQuery } from '../Ajv';
import { paginationQueryProperties } from '../pagination';

export type DmMessagesOthersProps = PaginatedRequest<{ roomId: string }>;

export const isDmMessagesOthersProps = ajvQuery.compile<DmMessagesOthersProps>({
	type: 'object',
	properties: {
		roomId: {
			type: 'string',
			description: 'The direct message room id.',
		},
		sort: {
			type: 'string',
			description:
				'A JSON-encoded object that maps message fields to 1 (ascending) or -1 (descending), for example `{"ts":1}`. The default is `{"ts":-1}`, newest first.',
		},
		...paginationQueryProperties,
	},
	required: ['roomId'],
	// The endpoints had no schema and accepted and ignored any other key, including the removed `query` and `fields` params.
	additionalProperties: true,
});
