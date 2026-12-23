import type { PaginatedRequest } from '../../helpers/PaginatedRequest.js';
import { ajvQuery } from '../Ajv.js';
import { paginationQueryProperties } from '../pagination.js';

export type IntegrationsListProps = PaginatedRequest<{ name?: string; type?: string }>;

const integrationsListSchema = {
	type: 'object',
	properties: {
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description: `Sort the results in ascending (\`1\`) or descending order (\`-1\`). By default, the results are sorted in descending order of timestamp (\`{"ts": -1}\`). The additional options for the sort parameter are:
 * \`name\`: Sort by the integration name. \`sort={"name": 1}\` or \`sort={"name": -1}\`
 * \`channel\`: Sort by target channel. \`sort={"channel": 1}\` or \`sort={"channel": -1}\`
 * \`_createdAt\`: Sort by date of creation. \`sort={"_createdAt": 1}\` or \`sort={"_createdAt": -1}\`
 * \`_createdBy\`: Sort by user who created the integration. \`sort={"_createdBy": 1}\` or \`sort={"_createdBy": -1}\`
 * \`username\`: Sort by the value in the "post-as" username field. \`sort={"username": 1}\` or \`sort={"username": -1}\`
 * You can also use multiple options for one sort query. For example, \`sort={"_createdAt": -1, "name": 1}\`. This sorts by creation date in descending order, then by name in ascending order.`,
		},
		name: {
			type: 'string',
			nullable: true,
			description: 'Filter list by the name of the integration.',
		},
		type: {
			type: 'string',
			nullable: true,
			description: 'Filter list by the type of the integration. It can be `webhook-outgoing` or `webhook-incoming`.',
		},
	},
	required: [],
	additionalProperties: false,
};

export const isIntegrationsListProps = ajvQuery.compile<IntegrationsListProps>(integrationsListSchema);
