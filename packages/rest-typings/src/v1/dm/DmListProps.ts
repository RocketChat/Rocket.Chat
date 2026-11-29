import type { PaginatedRequest } from '../../helpers/PaginatedRequest';
import { ajvQuery } from '../Ajv';
import { paginationQueryProperties } from '../pagination';

export type DmListProps = PaginatedRequest<Record<never, never>>;

export const isDmListProps = ajvQuery.compile<DmListProps>({
	type: 'object',
	properties: {
		sort: {
			type: 'string',
			description:
				'A JSON-encoded object that maps room fields to 1 (ascending) or -1 (descending), for example `{"_updatedAt":-1}`. The default is `{"name":1}`.',
		},
		...paginationQueryProperties,
	},
	// The endpoints had no schema and accepted and ignored any other key, including the removed `query` and `fields` params.
	additionalProperties: true,
});
