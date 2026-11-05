import type { JSONSchemaType } from 'ajv';

import { ajvQuery } from '../Ajv.js';

export type CalendarEventInfoProps = { id: string };

const calendarEventInfoPropsSchema: JSONSchemaType<CalendarEventInfoProps> = {
	type: 'object',
	properties: {
		id: {
			type: 'string',
			nullable: false,
			description: 'Enter the event ID.',
		},
	},
	required: ['id'],
	additionalProperties: false,
};

export const isCalendarEventInfoProps = ajvQuery.compile(calendarEventInfoPropsSchema);
