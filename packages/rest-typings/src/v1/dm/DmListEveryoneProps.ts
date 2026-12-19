import type { PaginatedRequest } from '../../helpers/PaginatedRequest';
import { ajvQuery } from '../Ajv';
import { paginationQueryProperties } from '../pagination';

export type DmListEveryoneProps = PaginatedRequest<unknown>;

const dmListEveryonePropsSchema = {
	type: 'object',
	properties: {
		...paginationQueryProperties,
		sort: {
			type: 'string',
		},
	},
	required: [],
	additionalProperties: false,
};

export const isDmListEveryoneProps = ajvQuery.compile<DmListEveryoneProps>(dmListEveryonePropsSchema);
