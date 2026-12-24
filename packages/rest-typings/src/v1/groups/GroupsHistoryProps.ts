import type { PaginatedRequest } from '../../helpers/PaginatedRequest';
import { ajv } from '../Ajv';
import type { GroupsBaseProps } from './BaseProps';
import { withGroupBaseProperties } from './BaseProps';

export type GroupsHistoryProps = PaginatedRequest<
	GroupsBaseProps & {
		latest?: string;
		oldest?: string;
		inclusive?: 'true' | 'false';
		unreads?: 'true' | 'false';
		showThreadMessages?: 'false' | 'true';
	}
>;
const groupsHistoryPropsSchema = withGroupBaseProperties({
	latest: {
		type: 'string',
		nullable: true,
		description: 'The end of the time range of messages to retrieve. The default value is the current date and time.',
	},
	oldest: {
		type: 'string',
		nullable: true,
		description: 'The start of the time range to retrieve messages.',
	},
	inclusive: {
		type: 'string',
		nullable: true,
		description: 'Whether messages sent on the latest and oldest dates should be included. The default value is false.',
	},
	unreads: {
		type: 'string',
		nullable: true,
		description: 'Whether unread messages should be included in the response. The default value is false.',
	},
	showThreadMessages: {
		type: 'string',
		enum: ['false', 'true'],
		nullable: true,
		description: 'Set to `false` to leave out messages that belong to threads; defaults to including them.',
	},
	count: {
		type: 'number',
		nullable: true,
		description:
			'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
	},
	offset: {
		type: 'number',
		nullable: true,
		description:
			'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
	},
	sort: {
		type: 'string',
		nullable: true,
		description: 'Accepted for compatibility; not used by this endpoint.',
	},
});
export const isGroupsHistoryProps = ajv.compile<GroupsHistoryProps>(groupsHistoryPropsSchema);
