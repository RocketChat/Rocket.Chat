import type { PaginatedRequest } from '../../helpers/PaginatedRequest';
import { ajvQuery } from '../Ajv';
import { paginationQueryProperties } from '../pagination';

export type DmHistoryProps = PaginatedRequest<{
	roomId: string;
	latest?: string;
	oldest?: string;
	inclusive?: 'false' | 'true';
	unreads?: 'true' | 'false';
	showThreadMessages?: 'false' | 'true';
}>;

const DmHistoryPropsSchema = {
	type: 'object',
	properties: {
		roomId: {
			type: 'string',
			minLength: 1,
			description: 'The direct message room id.',
		},
		latest: {
			type: 'string',
			minLength: 1,
			description:
				'A date-time string, such as ISO 8601 `2024-01-31T12:00:00.000Z`. Returns only messages sent before it. The default is now.',
		},
		showThreadMessages: {
			type: 'string',
			enum: ['false', 'true'],
			description: '`true` also returns the thread replies that were not sent to the room. The default is `false`.',
		},
		oldest: {
			type: 'string',
			minLength: 1,
			description: 'A date-time string, such as ISO 8601 `2024-01-31T12:00:00.000Z`. Returns only messages sent after it.',
		},
		inclusive: {
			type: 'string',
			enum: ['false', 'true'],
			description: '`true` also returns the messages sent exactly at `latest` or `oldest`.',
		},
		unreads: {
			type: 'string',
			enum: ['true', 'false'],
			description:
				'`true` adds `firstUnread` and `unreadNotLoaded` to the response when `oldest` is set. `unreadNotLoaded` counts the messages after `oldest` that are older than this page, and `firstUnread` is the oldest of them.',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			description: 'Ignored. The messages are always newest first.',
		},
	},
	required: ['roomId'],
	additionalProperties: false,
};

export const isDmHistoryProps = ajvQuery.compile<DmHistoryProps>(DmHistoryPropsSchema);
