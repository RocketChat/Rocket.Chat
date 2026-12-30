import * as z from 'zod';

import { IRocketChatRecordSchema } from './IRocketChatRecord.js';
import { TimestampSchema } from './utils.js';

/** The integration that owns the event. Absent on a local one and on anything the legacy desktop import wrote. */
export const CalendarEventSourceSchema = z.literal('outlook');

export type CalendarEventSource = z.infer<typeof CalendarEventSourceSchema>;

export const ICalendarEventSchema = IRocketChatRecordSchema.extend({
	startTime: TimestampSchema,
	endTime: TimestampSchema.optional(),

	uid: z.string(),
	subject: z.string(),
	description: z.string(),
	notificationSent: z.boolean(),

	externalId: z.string().nullable().optional(),
	source: CalendarEventSourceSchema.optional(),
	// External id of a recurring master event
	seriesMasterId: z.string().optional(),
	meetingUrl: z.string().nullable().optional(),

	reminderMinutesBeforeStart: z.number().optional(),
	reminderTime: TimestampSchema.optional(),

	busy: z.boolean().optional(),
});

export type ICalendarEvent = z.infer<typeof ICalendarEventSchema>;
