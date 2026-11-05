import type { PaginatedRequest } from '../../helpers/PaginatedRequest.js';
import { ajvQuery } from '../Ajv.js';
import { paginationQueryProperties } from '../pagination.js';

export type ChannelsListProps = PaginatedRequest<{
	_id?: string;
}>;

const channelsListPropsSchema = {
	type: 'object',
	properties: {
		_id: {
			type: 'string',
			description: 'Only returns the channel with this room ID.',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			description: `Sort the channels in ascending (\`1\`) or descending (\`-1\`) order. The value must be entered as a JSON object. The options are as follows:
 * \`name\`: Sort by the channel name. For example, \`sort={"name":1}\` (this is the default sorting mechanism).
 * \`ts\`: Sort by channel creation timestamp. For example, \`sort={"ts":-1}\`
 * \`usersCount\`: Sort by the number of users in the channel. For example, \`sort={"usersCount":1}\``,
		},
	},
	required: [],
	additionalProperties: false,
};

export const isChannelsListProps = ajvQuery.compile<ChannelsListProps>(channelsListPropsSchema);
