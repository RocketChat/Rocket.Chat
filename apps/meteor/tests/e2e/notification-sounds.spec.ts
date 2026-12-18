import type { Page } from 'playwright-core';

import { Users } from './fixtures/userStates';
import { HomeChannel } from './page-objects';
import { createTargetChannelAndReturnFullRoom, deleteRoom, setUserPreferences } from './utils';
import { sendMessageFromUser } from './utils/sendMessage';
import { test, expect } from './utils/test';

declare global {
	interface Window {
		__audioCalls: { src?: string; played?: boolean };
	}
}

test.use({ storageState: Users.admin.state });

test.describe.serial('Notification Sounds', () => {
	let targetChannel: string;
	let targetChannelId: string;
	let poHomeChannel: HomeChannel;

	test.beforeAll(async ({ api }) => {
		const { channel } = await createTargetChannelAndReturnFullRoom(api, {
			members: [Users.admin.data.username, Users.user1.data.username],
		});
		targetChannel = channel.name as string;
		targetChannelId = channel._id;
	});

	test.afterAll(async ({ api }) => {
		await deleteRoom(api, targetChannel);
	});

	test.beforeEach(async ({ page }) => {
		poHomeChannel = new HomeChannel(page);
		await poHomeChannel.gotoChannel(targetChannel);

		await page.evaluate(() => {
			Audio.prototype.play = ((fn) =>
				function (this: HTMLAudioElement, ...args: unknown[]) {
					window.__audioCalls = { src: this.src, played: false };
					const ret = fn.call(this, ...args);
					window.__audioCalls.played = true;
					return ret;
				})(Audio.prototype.play);
		});
	});

	const sendMention = async (page: Page) => {
		await poHomeChannel.navbar.btnHome.click();
		await poHomeChannel.waitForHome();
		const result = await sendMessageFromUser(page.request, Users.user1, targetChannelId, `Hello @${Users.admin.data.username} from User 1`);
		expect(result.success).toBe(true);
		const item = poHomeChannel.sidebar.getSidebarItemByName(targetChannel);
		await expect(poHomeChannel.sidebar.getItemUnreadBadge(item)).toBeVisible();
	};

	test('should play default notification sounds', async ({ page }) => {
		await sendMention(page);

		await page.waitForFunction(() => window.__audioCalls?.played);

		const audioCalls = await page.evaluate(() => window.__audioCalls);
		expect(audioCalls).toHaveProperty('src');
		expect(audioCalls.src).toContain('chime');
		expect(audioCalls.played).toBe(true);
	});

	test.describe('Notification sound preferences', () => {
		test.beforeAll(async ({ api }) => {
			await setUserPreferences(api, {
				newMessageNotification: 'ringtone',
			});
		});

		test.afterAll(async ({ api }) => {
			await setUserPreferences(api, {
				newMessageNotification: 'chime',
			});
		});

		test('should play notification sound based on user preferences', async ({ page }) => {
			await sendMention(page);

			await page.waitForFunction(() => window.__audioCalls?.played);

			const audioCalls = await page.evaluate(() => window.__audioCalls);
			expect(audioCalls).toHaveProperty('src');
			expect(audioCalls.src).toContain('ringtone');
			expect(audioCalls.played).toBe(true);
		});
	});

	test.describe('Custom room notification preferences', () => {
		test.beforeEach(async ({ api }) => {
			await api.post('/rooms.saveNotification', {
				roomId: targetChannelId,
				notifications: {
					audioNotificationValue: 'door',
				},
			});
		});

		test('should play custom room notification sound', async ({ page }) => {
			await sendMention(page);

			await page.waitForFunction(() => window.__audioCalls?.played);

			const audioCalls = await page.evaluate(() => window.__audioCalls);
			expect(audioCalls).toHaveProperty('src');
			expect(audioCalls.src).toContain('door');
			expect(audioCalls.played).toBe(true);
		});
	});

	test.describe('none sound notification preferences', () => {
		test.beforeEach(async ({ api }) => {
			await api.post('/rooms.saveNotification', {
				roomId: targetChannelId,
				notifications: {
					audioNotificationValue: 'none',
				},
			});
		});

		test('should not play any notification sound', async ({ page }) => {
			await sendMention(page);

			await page.waitForTimeout(100); // wait for the sound to play

			const audioCalls = await page.evaluate(() => window.__audioCalls);
			expect(audioCalls).toBeUndefined();
		});
	});
});
