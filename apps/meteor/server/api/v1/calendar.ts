import { Calendar } from '@rocket.chat/core-services';
import type { ICalendarEvent } from '@rocket.chat/core-typings';
import { License } from '@rocket.chat/license';
import {
	ajv,
	isCalendarEventListProps,
	isCalendarEventCreateProps,
	isCalendarEventImportProps,
	isCalendarEventInfoProps,
	isCalendarEventUpdateProps,
	isCalendarEventDeleteProps,
	validateBadRequestErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';

import { settings } from '../../settings';
import { API } from '../api';

const successWithDataSchema = ajv.compile<{ data: ICalendarEvent[] }>({
	type: 'object',
	properties: {
		data: {},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['data', 'success'],
	additionalProperties: false,
});

const successWithEventSchema = ajv.compile<{ event: ICalendarEvent }>({
	type: 'object',
	properties: {
		event: { $ref: '#/components/schemas/ICalendarEvent' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['event', 'success'],
	additionalProperties: false,
});

const successWithIdSchema = ajv.compile<{ id: ICalendarEvent['_id'] }>({
	type: 'object',
	properties: {
		id: { type: 'string' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['id', 'success'],
	additionalProperties: false,
});

const successSchema = ajv.compile<void>({
	type: 'object',
	properties: { success: { type: 'boolean', enum: [true] } },
	required: ['success'],
	additionalProperties: false,
});

const isServerManaged = (): boolean => Boolean(settings.get<boolean>('Outlook_Calendar_Enabled'));

const isOutlookImported = (event: ICalendarEvent) => event.source === 'outlook';

const hasOutlookLicense = (): boolean => License.hasModule('outlook-calendar');

API.v1.get(
	'calendar-events.list',
	{
		summary: 'Get List of Calendar Events',
		tags: ['Calendar Events'],
		description: `Use this endpoint to view the list of your calendar events for a specific date.

When the <a href='https://docs.rocket.chat/docs/microsoft-exchange-integration' target='_blank'>Microsoft Exchange</a> integration runs in server-to-server mode, it imports your Outlook events with \`source\` set to \`outlook\`. The response includes these events only if the workspace license includes the \`outlook-calendar\` module.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.1.0   | License-gated Outlook-synced events. Added \`source\` and \`seriesMasterId\`. |
| 6.3.0   | Added |`,
		examples: {
			query: {
				date: '2025-01-01',
			},
			response: {
				200: {
					'Example 1': {
						value: {
							data: [
								{
									_id: '690b02874e7e8bcf6985b27a',
									uid: 'C38WSSzrGd2NCjzqJ',
									startTime: '2025-03-26T07:17:00.000Z',
									endTime: '2025-03-26T07:18:00.000Z',
									subject: 'Subject8',
									description: 'Description8',
									meetingUrl: null,
									reminderMinutesBeforeStart: 10,
									reminderTime: '2025-03-26T07:07:00.000Z',
									notificationSent: false,
									_updatedAt: '2025-11-05T07:53:43.420Z',
								},
							],
							success: true,
						},
					},
				},
				400: {
					'Example 1': {
						value: {
							success: false,
							error: "must have required property 'date' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
				},
			},
		},
		parameterDescriptions: {
			date: 'Enter the date for which you want to view the calendar events. Use the format YYYY-MM-DD.',
		},
		authRequired: true,
		query: isCalendarEventListProps,
		rateLimiterOptions: { numRequestsAllowed: 3, intervalTimeInMS: 1000 },
		response: {
			200: successWithDataSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { userId } = this;
		const { date } = this.queryParams;

		const data = await Calendar.list(userId, new Date(date), { excludeOutlook: !hasOutlookLicense() });

		return API.v1.success({ data });
	},
);

API.v1.get(
	'calendar-events.info',
	{
		summary: 'Get Calendar Event Info',
		tags: ['Calendar Events'],
		description: `Use this endpoint to get information about a specific calendar event.

If the event was imported by the <a href='https://docs.rocket.chat/docs/microsoft-exchange-integration' target='_blank'>Microsoft Exchange</a> server-to-server sync (\`source\` is \`outlook\`) and the workspace license does not include the \`outlook-calendar\` module, the endpoint returns a \`400\` error.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.1.0   | Added \`source\` and \`seriesMasterId\`. License-gated Outlook-synced events. |
| 6.3.0   | Added |`,
		examples: {
			query: {
				id: '6909b8ea4e7e8bcf6985b1a8',
			},
			response: {
				200: {
					'Example 1': {
						value: {
							event: {
								_id: '690b02874e7e8bcf6985b27a',
								uid: 'C38WSSzrGd2NCjzqJ',
								startTime: '2025-03-26T07:17:00.000Z',
								endTime: '2025-03-26T07:18:00.000Z',
								subject: 'Subject8',
								description: 'Description8',
								meetingUrl: null,
								reminderMinutesBeforeStart: 10,
								reminderTime: '2025-03-26T07:07:00.000Z',
								notificationSent: false,
								_updatedAt: '2025-11-05T07:53:43.420Z',
							},
							success: true,
						},
					},
				},
				400: {
					'Example 1': {
						value: {
							success: false,
							error: "must have required property 'id' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
					'Event not available': {
						value: {
							success: false,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			id: 'Enter the event ID.',
		},
		authRequired: true,
		query: isCalendarEventInfoProps,
		rateLimiterOptions: { numRequestsAllowed: 3, intervalTimeInMS: 1000 },
		response: {
			200: successWithEventSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { userId } = this;
		const { id } = this.queryParams;

		const event = await Calendar.get(id);

		if (event?.uid !== userId || (isOutlookImported(event) && !hasOutlookLicense())) {
			return API.v1.failure();
		}

		return API.v1.success({ event });
	},
);

API.v1.post(
	'calendar-events.create',
	{
		summary: 'Create Calendar Event',
		tags: ['Calendar Events'],
		description: `Create a new calendar event.

When the <a href='https://docs.rocket.chat/docs/microsoft-exchange-integration' target='_blank'>Microsoft Exchange</a> integration mode is set to server-to-server, the workspace syncs Outlook events on the server. In that mode, requests that include \`externalId\` fail with \`error-calendar-managed-by-server-sync\`. Requests without \`externalId\` still create a Rocket.Chat event.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.1.0   | Added \`error-calendar-managed-by-server-sync\`. |
| 7.6.0   | Added \`busy\` parameter. |
| 6.3.0   | Added |`,
		examples: {
			body: {
				'Example 1': {
					value: {
						startTime: '2025-11-05T07:17:00.000Z',
						endTime: '2025-11-05T07:18:00.000Z',
						subject: 'Subject8',
						description: 'Description8',
						reminderMinutesBeforeStart: 10,
					},
				},
			},
			response: {
				200: {
					'Example 1': {
						value: {
							id: '690b08674e7e8bcf6985b2d5',
							success: true,
						},
					},
				},
				400: {
					'Managed by server sync': {
						value: {
							success: false,
							error: 'error-calendar-managed-by-server-sync',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isCalendarEventCreateProps,
		response: {
			200: successWithIdSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { userId: uid } = this;
		const { startTime, endTime, externalId, subject, description, meetingUrl, reminderMinutesBeforeStart, busy } = this.bodyParams;

		if (externalId && isServerManaged()) {
			return API.v1.failure('error-calendar-managed-by-server-sync');
		}

		const id = await Calendar.create({
			uid,
			startTime: new Date(startTime),
			...(endTime && { endTime: new Date(endTime) }),
			externalId,
			subject,
			description,
			meetingUrl,
			reminderMinutesBeforeStart,
			...(typeof busy === 'boolean' && { busy }),
		});

		return API.v1.success({ id });
	},
);

API.v1.post(
	'calendar-events.import',
	{
		summary: 'Import Calendar Event',
		tags: ['Calendar Events'],
		description: `Use this endpoint to import an exteral calendar event.

When the <a href='https://docs.rocket.chat/docs/microsoft-exchange-integration' target='_blank'>Microsoft Exchange</a> integration mode is set to server-to-server, the workspace syncs Outlook events on the server and this endpoint fails with \`error-calendar-managed-by-server-sync\`.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.1.0   | Added \`error-calendar-managed-by-server-sync\`. |
| 7.6.0   | Added \`busy\` parameter. |
| 6.3.0   | Added |`,
		examples: {
			body: {
				'Example 1': {
					value: {
						externalId: 'NWwwcnU3NmM1NW03dDRtZGdkMWNjNDRmamsgcmFjaGFuYS52aXNhdmFkaXlhQHJvY2tldC5jaGF0',
						startTime: '2025-11-05T07:17:00.000Z',
						endTime: '2025-11-05T07:18:00.000Z',
						subject: 'Subject8',
						description: 'Description8',
						reminderMinutesBeforeStart: 10,
						busy: true,
					},
				},
			},
			response: {
				200: {
					'Example 1': {
						value: {
							id: '690c2b2d4e7e8bcf6985b3d8',
							success: true,
						},
					},
				},
				400: {
					'Example 1': {
						value: {
							success: false,
							error: "must have required property 'externalId' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
					'Managed by server sync': {
						value: {
							success: false,
							error: 'error-calendar-managed-by-server-sync',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isCalendarEventImportProps,
		response: {
			200: successWithIdSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { userId: uid } = this;
		const { startTime, endTime, externalId, subject, description, meetingUrl, reminderMinutesBeforeStart, busy } = this.bodyParams;

		if (isServerManaged()) {
			return API.v1.failure('error-calendar-managed-by-server-sync');
		}

		const id = await Calendar.import({
			uid,
			startTime: new Date(startTime),
			...(endTime && { endTime: new Date(endTime) }),
			externalId,
			subject,
			description,
			meetingUrl,
			reminderMinutesBeforeStart,
			...(typeof busy === 'boolean' && { busy }),
		});

		return API.v1.success({ id });
	},
);

API.v1.post(
	'calendar-events.update',
	{
		summary: 'Update Calendar Event',
		tags: ['Calendar Events'],
		description: `Update an existing calendar event.

You can't update events imported by the <a href='https://docs.rocket.chat/docs/microsoft-exchange-integration' target='_blank'>Microsoft Exchange</a> server-to-server sync (\`source\` is \`outlook\`). The request fails with \`error-calendar-event-owned-by-outlook-sync\`. Change these events in Outlook instead.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.1.0   | Added \`error-calendar-event-owned-by-outlook-sync\`. |
| 7.6.0   | Added \`busy\` parameter. |
| 6.3.0   | Added |`,
		examples: {
			body: {
				'Example 1': {
					value: {
						eventId: '690b08674e7e8bcf6985b2d5',
						startTime: '2025-11-05T07:17:00.000Z',
						endTime: '2025-11-05T07:18:00.000Z',
						subject: 'Subject8',
						description: 'Description8',
						reminderMinutesBeforeStart: 10,
					},
				},
			},
			response: {
				400: {
					'Example 1': {
						value: {
							success: false,
							error: "must have required property 'eventId' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
					'Owned by Outlook sync': {
						value: {
							success: false,
							error: 'error-calendar-event-owned-by-outlook-sync',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isCalendarEventUpdateProps,
		response: {
			200: successSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { userId } = this;
		const { eventId, startTime, endTime, subject, description, meetingUrl, reminderMinutesBeforeStart, busy } = this.bodyParams;

		const event = await Calendar.get(eventId);

		if (event?.uid !== userId) {
			throw new Error('invalid-calendar-event');
		}

		if (isOutlookImported(event)) {
			return API.v1.failure('error-calendar-event-owned-by-outlook-sync');
		}

		await Calendar.update(eventId, {
			startTime: new Date(startTime),
			...(endTime && { endTime: new Date(endTime) }),
			subject,
			description,
			meetingUrl,
			reminderMinutesBeforeStart,
			...(typeof busy === 'boolean' && { busy }),
		});

		return API.v1.success();
	},
);

API.v1.post(
	'calendar-events.delete',
	{
		summary: 'Delete Calendar Event',
		tags: ['Calendar Events'],
		description: `Delete a specific calendar event.

You can't delete events imported by the <a href='https://docs.rocket.chat/docs/microsoft-exchange-integration' target='_blank'>Microsoft Exchange</a> server-to-server sync (\`source\` is \`outlook\`). The request fails with \`error-calendar-event-owned-by-outlook-sync\`. Delete these events in Outlook instead.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.1.0   | Added \`error-calendar-event-owned-by-outlook-sync\`. |
| 6.3.0   | Added |`,
		examples: {
			body: {
				'Example 1': {
					value: {
						eventId: '6909b8ea4e7e8bcf6985b1a8',
					},
				},
			},
			response: {
				400: {
					'Example 1': {
						value: {
							success: false,
							error: 'invalid-calendar-event',
						},
					},
					'Owned by Outlook sync': {
						value: {
							success: false,
							error: 'error-calendar-event-owned-by-outlook-sync',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isCalendarEventDeleteProps,
		response: {
			200: successSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { userId } = this;
		const { eventId } = this.bodyParams;

		const event = await Calendar.get(eventId);

		if (event?.uid !== userId) {
			throw new Error('invalid-calendar-event');
		}

		if (isOutlookImported(event)) {
			return API.v1.failure('error-calendar-event-owned-by-outlook-sync');
		}

		await Calendar.delete(eventId);

		return API.v1.success();
	},
);
