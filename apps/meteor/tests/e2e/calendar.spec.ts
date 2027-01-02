import type { CalendarEventImportProps } from '@rocket.chat/rest-typings';

import { Users } from './fixtures/userStates';
import { HomeChannel } from './page-objects';
import { getSettingValueById } from './utils/getSettingValueById';
import { getUserInfo } from './utils/getUserInfo';
import { test, expect, type BaseTest } from './utils/test';

test.use({ storageState: Users.admin.state });

test.describe('Calendar', () => {
	let previousBusyStatusEnabled: unknown;

	test.beforeAll(async ({ api }) => {
		previousBusyStatusEnabled = await getSettingValueById(api, 'Calendar_BusyStatus_Enabled');
		expect((await api.post('/settings/Calendar_BusyStatus_Enabled', { value: true })).status()).toBe(200);
	});

	test.afterAll(async ({ api }) => {
		expect((await api.post('/settings/Calendar_BusyStatus_Enabled', { value: previousBusyStatusEnabled })).status()).toBe(200);
	});

	test.describe('Status changes', () => {
		const importedEventIds: string[] = [];

		test.beforeEach(async ({ page }) => {
			await new HomeChannel(page).goto();
		});

		test.afterEach(async ({ api }) => {
			for (const eventId of importedEventIds.splice(0)) {
				expect((await api.post('/calendar-events.delete', { eventId })).status()).toBe(200);
			}
		});

		test('Should change user status to busy while overlapping imported events are in progress', async ({ api }) => {
			const status = async () => (await getUserInfo(api, Users.admin.data.username))?.status;

			await expect.poll(status).toBe('online');

			const event1 = await importCalendarEvent(api, { start: 10, end: 20 });
			importedEventIds.push(event1.id);
			importedEventIds.push((await importCalendarEvent(api, { start: 13, end: 23 })).id);
			const event3 = await importCalendarEvent(api, { start: 17, end: 27 });
			importedEventIds.push(event3.id);

			await test.step('Should change status to busy', async () => {
				await expect.poll(status, { timeout: event1.startTime.getTime() - Date.now() + 5000 }).toBe('busy');
			});

			await test.step('Should change status back to online', async () => {
				await expect.poll(status, { timeout: event3.endTime.getTime() - Date.now() + 5000 }).toBe('online');
			});
		});
	});
});

// Offsets are in seconds.
async function importCalendarEvent(api: BaseTest['api'], { now = Date.now(), start = 10, end = 20 } = {}) {
	const startTime = new Date(now + 1000 * start);
	const endTime = new Date(now + 1000 * end);

	const apiResponse = await api.post('/calendar-events.import', {
		startTime: startTime.toISOString(),
		endTime: endTime.toISOString(),
		subject: 'Test appointment',
		description: 'Test appointment description',
		meetingUrl: 'https://rocket.chat/',
		busy: true,
		externalId: `test-${start}-${end}-${now}`,
	} satisfies CalendarEventImportProps);

	expect(apiResponse.status()).toBe(200);

	const { id } = await apiResponse.json();

	if (typeof id !== 'string') {
		throw new Error(`Expected id to be a string, but got ${typeof id}`);
	}

	return { startTime, endTime, now, id };
}
