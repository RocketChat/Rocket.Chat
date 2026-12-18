import { isAppLogsProps, ajv } from '@rocket.chat/rest-typings';

import { getPaginationItems } from '../../../../../server/api/lib/getPaginationItems';
import type { AppsRestApi } from '../rest';
import { makeAppLogsQuery } from './lib/makeAppLogsQuery';

// TODO: this is a very common error response schema. We should find a way to standardize it.
const errorResponse = ajv.compile<{
	success: false;
	error: string;
}>({
	additionalProperties: false,
	type: 'object',
	properties: {
		error: { type: 'string' },
		status: { type: 'string', nullable: true },
		message: { type: 'string', nullable: true },
		success: { type: 'boolean', description: 'Indicates if the request was successful.' },
	},
	required: ['success', 'error'],
});

export const registerAppGeneralLogsHandler = ({ api, _orch }: AppsRestApi) =>
	void api.get(
		'logs',
		{
			summary: 'Get Logs of All Apps',
			tags: ['Apps'],
			parameterDescriptions: {
				appId: 'Only returns logs of this app.',
				count: 'Maximum number of log entries to return.',
				endDate: 'Only returns logs updated up to this ISO 8601 date and time; must be later than `startDate`.',
				instanceId: 'Only returns logs recorded by this server instance.',
				logLevel:
					'Verbosity of the entries to include: `0` for errors only, `1` to add warning, info and log entries, `2` to also add debug and success entries.',
				method: 'Only returns logs produced by this app method.',
				offset: 'Number of log entries to skip before returning results.',
				sort: 'JSON object of fields to order by, with 1 for ascending and -1 for descending, for example `{"_updatedAt": -1}` (the default).',
				startDate: 'Only returns logs updated since this ISO 8601 date and time.',
			},
			authRequired: true,
			permissionsRequired: ['manage-apps'],
			query: isAppLogsProps,
			response: {
				200: ajv.compile({
					type: 'object',
					properties: {
						offset: { type: 'number' },
						// TODO: reference a schema for the array items
						logs: { type: 'array', items: {} },
						count: { type: 'number' },
						total: { type: 'number' },
						success: { type: 'boolean' },
					},
					required: ['offset', 'logs', 'count', 'total', 'success'],
					additionalProperties: false,
				}),
				400: errorResponse,
				401: errorResponse,
				403: errorResponse,
				404: errorResponse,
			},
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { sort } = await this.parseJsonQuery();

			const options = {
				sort: sort || { _updatedAt: -1 },
				skip: offset,
				limit: count,
			};

			let query: Record<string, any>;

			try {
				query = makeAppLogsQuery(this.queryParams);
			} catch (error) {
				return api.failure({ error: error instanceof Error ? error.message : 'Unknown error' });
			}

			const result = await _orch.getLogStorage().findPaginated(query, options);

			return api.success({ offset, logs: result.logs, count: result.logs.length, total: result.total });
		},
	);
