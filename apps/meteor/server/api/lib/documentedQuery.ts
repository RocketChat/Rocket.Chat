import * as z from 'zod';

const PAGINATION_DOCS =
	'Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.';

export const paginationQuery = {
	offset: z
		.int()
		.min(0)
		.optional()
		.describe(
			`Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. ${PAGINATION_DOCS}`,
		),
	count: z.int().min(0).optional().describe(`The number of items to return. ${PAGINATION_DOCS}`),
};

export const sortQuery = {
	sort: z
		.string()
		.optional()
		.describe(
			`List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, \`{ "value": -1, "_id": 1 }\`. ${PAGINATION_DOCS}`,
		),
};

/**
 * `querySchema` for a route that does not validate its query: it only feeds the API document, so
 * requests the route accepts today are not rejected.
 */
export const documentedQuery = (shape: z.ZodRawShape) => z.toJSONSchema(z.object(shape), { io: 'input' });
