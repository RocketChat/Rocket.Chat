import type { JSONSchemaType } from 'ajv';

import { ajvQuery } from '../Ajv.js';

export type CalendarEventListProps = { date: string };

const calendarEventListPropsSchema: JSONSchemaType<CalendarEventListProps> = {
	type: 'object',
	properties: {
		date: {
			type: 'string',
			nullable: false,
			description: 'Enter the date for which you want to view the calendar events. Use the format YYYY-MM-DD.',
		},
	},
	required: ['date'],
	additionalProperties: false,
};

export const isCalendarEventListProps = ajvQuery.compile(calendarEventListPropsSchema);
