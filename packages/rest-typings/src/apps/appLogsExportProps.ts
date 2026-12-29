import { ajvQuery } from '../v1/Ajv.js';
import type { AppLogsProps } from './appLogsProps.js';

export type AppLogsExportProps = Omit<AppLogsProps, 'appId' | 'offset'> & {
	type: 'json' | 'csv';
};

const AppLogsExportPropsSchema = {
	type: 'object',
	properties: {
		logLevel: {
			type: 'string',
			enum: ['0', '1', '2'],
			nullable: true,
			description:
				'Verbosity of the entries to include: `0` for errors only, `1` to add warning, info and log entries, `2` to also add debug and success entries.',
		},
		method: { type: 'string', nullable: true, description: 'Only exports logs produced by this app method.' },
		instanceId: { type: 'string', nullable: true, description: 'Only exports logs recorded by this server instance.' },
		startDate: {
			type: 'string',
			format: 'date-time',
			nullable: true,
			description: 'Only exports logs updated since this ISO 8601 date and time.',
		},
		endDate: {
			type: 'string',
			format: 'date-time',
			nullable: true,
			description: 'Only exports logs updated up to this ISO 8601 date and time; must be later than `startDate`.',
		},
		type: { type: 'string', enum: ['json', 'csv'], description: 'File format of the export, either `json` or `csv`.' },
		count: {
			type: 'number',
			minimum: 1,
			nullable: true,
			description: 'Maximum number of log entries to export; defaults to 100 and is capped at 2000.',
		},
		sort: {
			type: 'string',
			nullable: true,
			description:
				'JSON object of fields to order by, with 1 for ascending and -1 for descending, for example `{"_updatedAt": -1}` (the default).',
		},
	},
	required: ['type'],
	additionalProperties: false,
};

export const isAppLogsExportProps = ajvQuery.compile<AppLogsExportProps>(AppLogsExportPropsSchema);
