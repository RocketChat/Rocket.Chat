import type { PaginatedRequest } from '../../helpers/PaginatedRequest.js';
import { ajvQuery } from '../Ajv.js';
import { paginationQueryProperties } from '../pagination.js';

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
			description: 'The room ID.',
		},
		latest: {
			type: 'string',
			minLength: 1,
			description: 'The end of time range of messages to retrieve.',
		},
		showThreadMessages: {
			type: 'string',
			enum: ['false', 'true'],
			description: 'Choose to display thread message in the message history.',
		},
		oldest: {
			type: 'string',
			minLength: 1,
			description: 'The start of the time range of messages to retrieve.',
		},
		inclusive: {
			type: 'string',
			enum: ['false', 'true'],
			description: 'Whether messages which land on the `latest` and `oldest` dates should be included.',
		},
		unreads: {
			type: 'string',
			enum: ['true', 'false'],
			description: 'Whether the number of unread messages should be included.',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			description: 'Accepted for compatibility; not used by this endpoint.',
		},
	},
	required: ['roomId'],
	additionalProperties: false,
};

export const isDmHistoryProps = ajvQuery.compile<DmHistoryProps>(DmHistoryPropsSchema);
