import type { PaginatedRequest } from '../helpers/PaginatedRequest.js';
import { ajvQuery } from '../v1/Ajv.js';

export type AppLogsProps = PaginatedRequest<{
	appId?: string;
	logLevel?: '0' | '1' | '2';
	instanceId?: string;
	method?: string;
	startDate?: string;
	endDate?: string;
}>;

const AppLogsPropsSchema = {
	type: 'object',
	properties: {
		appId: {
			type: 'string',
			nullable: true,
			description:
				'Only returns logs of this app. In `/api/apps/{id}/logs` it must equal the app `id` in the path, otherwise the request fails with not found.',
		},
		logLevel: {
			type: 'string',
			enum: ['0', '1', '2'],
			nullable: true,
			description:
				'Verbosity of the entries to include: `0` for errors only, `1` to add warning, info and log entries, `2` to also add debug and success entries.',
		},
		instanceId: { type: 'string', nullable: true, description: 'Only returns logs recorded by this server instance.' },
		method: { type: 'string', nullable: true, description: 'Only returns logs produced by this app method.' },
		startDate: {
			type: 'string',
			format: 'date-time',
			nullable: true,
			description: 'Only returns logs updated since this ISO 8601 date and time.',
		},
		endDate: {
			type: 'string',
			format: 'date-time',
			nullable: true,
			description: 'Only returns logs updated up to this ISO 8601 date and time; must be later than `startDate`.',
		},
		offset: { type: 'number', minimum: 0, nullable: true, description: 'Number of log entries to skip before returning results.' },
		count: { type: 'number', minimum: 0, nullable: true, description: 'Maximum number of log entries to return.' },
		sort: {
			type: 'string',
			nullable: true,
			description:
				'JSON object of fields to order by, with 1 for ascending and -1 for descending, for example `{"_updatedAt": -1}` (the default).',
		},
	},
	additionalProperties: false,
};

export const isAppLogsProps = ajvQuery.compile<AppLogsProps>(AppLogsPropsSchema);
