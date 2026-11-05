import type { PaginatedRequest } from '../../helpers/PaginatedRequest.js';
import { ajvQuery } from '../Ajv.js';
import { paginationQueryProperties } from '../pagination.js';

type ReportsByMsgIdParams = {
	msgId: string;
	selector?: string;
};

export type ReportsByMsgIdParamsGET = PaginatedRequest<ReportsByMsgIdParams>;

const schema = {
	type: 'object',
	properties: {
		msgId: {
			type: 'string',
			minLength: 1,
			description: 'The ID of the message to fetch reports for.',
		},
		selector: {
			type: 'string',
			description:
				"Case-insensitive text matched against the reported message, the report description and the message author's username or name.",
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description:
				'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
	},
	required: ['msgId'],
	additionalProperties: false,
};

export const isReportsByMsgIdParams = ajvQuery.compile<ReportsByMsgIdParamsGET>(schema);
