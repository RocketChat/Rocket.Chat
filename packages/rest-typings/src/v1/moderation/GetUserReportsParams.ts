import type { PaginatedRequest } from '../../helpers/PaginatedRequest.js';
import { ajvQuery } from '../Ajv.js';
import { paginationQueryProperties } from '../pagination.js';

type GetUserReportsParams = {
	userId: string;
	selector?: string;
};

export type GetUserReportsParamsGET = PaginatedRequest<GetUserReportsParams>;

const ajvParams = {
	type: 'object',
	properties: {
		userId: {
			type: 'string',
			nullable: false,
			minLength: 1,
			description:
				'Enter the user ID for which you want to retrieve the reports. Make sure that the user ID belongs to the user whose reports you want to retrieve. Entering a user ID with no reports returns the user details, and an incorrect ID returns null results.',
		},
		selector: {
			type: 'string',
			nullable: true,
			description:
				'Case-insensitive text matched against the text of the reported messages in `moderation.user.reportedMessages`, and against the username or name of the reported user in `moderation.user.reportsByUserId`.',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description:
				'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
	},
	required: ['userId'],
	additionalProperties: false,
};

export const isGetUserReportsParams = ajvQuery.compile<GetUserReportsParamsGET>(ajvParams);
