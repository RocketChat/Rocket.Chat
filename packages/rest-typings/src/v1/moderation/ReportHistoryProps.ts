import type { PaginatedRequest } from '../../helpers/PaginatedRequest.js';
import { ajvQuery } from '../Ajv.js';
import { paginationQueryProperties } from '../pagination.js';

type ReportHistoryProps = {
	latest?: string;
	oldest?: string;
	selector?: string;
};

export type ReportHistoryPropsGET = PaginatedRequest<ReportHistoryProps>;

const reportHistoryPropsSchema = {
	type: 'object',
	properties: {
		latest: {
			type: 'string',
			format: 'date-time',
			nullable: true,
			description: 'Only includes reports created before this ISO 8601 date and time; defaults to now.',
		},
		oldest: {
			type: 'string',
			format: 'date-time',
			nullable: true,
			description: 'Only includes reports created after this ISO 8601 date and time; defaults to the epoch.',
		},
		selector: {
			type: 'string',
			nullable: true,
			description:
				'Case-insensitive text matched against the username or name of the reported user. `moderation.reportsByUsers` also matches it against the reported message and the report description.',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description:
				'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
	},
	additionalProperties: false,
};

export const isReportHistoryProps = ajvQuery.compile<ReportHistoryPropsGET>(reportHistoryPropsSchema);
