import { ajvQuery } from '@rocket.chat/rest-typings';
import mem from 'mem';
import moment from 'moment';

export const isDateISOString = mem(
	(input: string): input is string => {
		const timestamp = Date.parse(input);
		return !Number.isNaN(timestamp) && new Date(timestamp).toISOString() === input;
	},
	{ maxAge: 10000 },
);

/**
 * JSON schema for the only date form `mapDateForAPI` accepts: the output of `Date.prototype.toISOString`.
 * A value that is not a date at all fails as `date-time`; a date written in another form fails the pattern.
 */
export const isoDateStringSchema = {
	type: 'string',
	format: 'date-time',
	if: { format: 'date-time' },
	then: { pattern: '^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z$' },
} as const;

/** Query validator for the engagement dashboard endpoints that take a `start`/`end` date range. */
export const isDateRangeParams = ajvQuery.compile<{ start: string; end: string }>({
	type: 'object',
	properties: {
		start: {
			...isoDateStringSchema,
			description: 'The start date as an ISO 8601 date-time string, for example `2023-10-29T14:48:00.000Z`. Required.',
		},
		end: {
			...isoDateStringSchema,
			description: 'The end date as an ISO 8601 date-time string, for example `2023-11-05T14:48:00.000Z`. Required.',
		},
	},
	required: ['start', 'end'],
	additionalProperties: false,
});

export const mapDateForAPI = (input: string): Date => {
	if (!isDateISOString(input)) {
		throw new Error('invalid ISO 8601 date');
	}

	return new Date(Date.parse(input));
};

export const convertDateToInt = (date: Date): number => parseInt(moment(date).clone().format('YYYYMMDD'), 10);
export const convertIntToDate = (intValue: number): Date => moment(intValue, 'YYYYMMDD').clone().toDate();
const diffBetweenDays = (start: string | number | Date, end: string | number | Date): number =>
	moment(new Date(start)).startOf('day').diff(moment(new Date(end)).startOf('day'), 'days');
export const diffBetweenDaysInclusive = (start: string | number | Date, end: string | number | Date): number =>
	diffBetweenDays(start, end) + 1;

export const getTotalOfWeekItems = <T extends Record<string, number>>(weekItems: T[], property: keyof T): number =>
	weekItems.reduce((acc, item) => {
		acc += item[property];
		return acc;
	}, 0);

export function transformDatesForAPI(start: string): { start: Date; end: undefined };
export function transformDatesForAPI(start: string, end: string): { start: Date; end: Date };
export function transformDatesForAPI(start: string, end?: string): { start: Date; end: Date | undefined } {
	return {
		start: mapDateForAPI(start),
		end: end ? mapDateForAPI(end) : undefined,
	};
}
