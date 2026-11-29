import { ajv } from '../Ajv';
import type { GroupsBaseProps } from './BaseProps';
import { withGroupBaseProperties } from './BaseProps';
import type { PaginatedRequest } from '../../helpers/PaginatedRequest';

export type GroupsHistoryProps = PaginatedRequest<
	GroupsBaseProps & {
		latest?: string;
		oldest?: string;
		inclusive?: 'true' | 'false';
		unreads?: 'true' | 'false';
		showThreadMessages?: string;
	}
>;
const groupsHistoryPropsSchema = withGroupBaseProperties({
	latest: {
		type: 'string',
		nullable: true,
		description:
			'A date-time string, such as ISO 8601 `2024-01-31T12:00:00.000Z`. Returns only messages sent before it. The default is now.',
	},
	oldest: {
		type: 'string',
		nullable: true,
		description: 'A date-time string, such as ISO 8601 `2024-01-31T12:00:00.000Z`. Returns only messages sent after it.',
	},
	inclusive: {
		type: 'string',
		nullable: true,
		description: '`true` also returns the messages sent exactly at `latest` or `oldest`.',
	},
	unreads: {
		type: 'string',
		nullable: true,
		description:
			'`true` adds `firstUnread` and `unreadNotLoaded` to the response when `oldest` is set. `unreadNotLoaded` counts the messages after `oldest` that are older than this page, and `firstUnread` is the oldest of them.',
	},
	showThreadMessages: {
		type: 'string',
		nullable: true,
		description: '`false` leaves out the thread replies that were not sent to the room. The default is `true`.',
	},
	count: {
		type: 'number',
		nullable: true,
		description:
			'How many messages to return. The default is 20. Each workspace sets a maximum page size and lowers any larger value to it. Zero returns every message if the workspace allows it, and the workspace default page size otherwise.',
	},
	offset: {
		type: 'number',
		nullable: true,
		description: 'How many messages to skip before this page.',
	},
	sort: {
		type: 'string',
		nullable: true,
		description: 'Ignored. The messages are always newest first.',
	},
});
export const isGroupsHistoryProps = ajv.compile<GroupsHistoryProps>(groupsHistoryPropsSchema);
