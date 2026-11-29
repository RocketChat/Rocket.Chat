import type { PaginatedRequest } from '../../helpers/PaginatedRequest';
import { ajvQuery } from '../Ajv';
import { paginationQueryProperties } from '../pagination';

export type TeamsListProps = PaginatedRequest<Record<never, never>>;

export const isTeamsListProps = ajvQuery.compile<TeamsListProps>({
	type: 'object',
	properties: {
		sort: {
			type: 'string',
			description:
				'A JSON-encoded object that maps team fields to 1 (ascending) or -1 (descending), for example `{"name":1}`. When omitted, the order is not defined.',
		},
		...paginationQueryProperties,
	},
	// The endpoint had no schema and accepted and ignored any other key, including the removed `query` and `fields` params.
	additionalProperties: true,
});

export type TeamsListAllProps = Pick<PaginatedRequest, 'count' | 'offset'>;

export const isTeamsListAllProps = ajvQuery.compile<TeamsListAllProps>({
	type: 'object',
	properties: {
		...paginationQueryProperties,
	},
	// The endpoint had no schema and accepted and ignored any other key, including the removed `query` and `fields` params.
	additionalProperties: true,
});
