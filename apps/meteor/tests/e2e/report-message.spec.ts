import { faker } from '@faker-js/faker';
import type { Page } from '@playwright/test';

import { Users } from './fixtures/userStates';
import { AdminModeration, HomeChannel } from './page-objects';
import { ReportMessageModal } from './page-objects/fragments';
import { createTargetChannel, deleteChannel } from './utils';
import { test, expect, useSerialPage } from './utils/test';

test.use({ storageState: Users.user1.state });

test.describe.serial('report message', () => {
	let poHomeChannel: HomeChannel;
	let adminHomeChannel: HomeChannel;
	let targetChannel: string;
	let adminPage: Page;
	let reportModal: ReportMessageModal;

	test.beforeAll(async ({ api, browser }) => {
		targetChannel = await createTargetChannel(api, { members: ['user1', 'admin'] });
		adminPage = await browser.newPage({ storageState: Users.admin.state });
		reportModal = new ReportMessageModal(adminPage);
		adminHomeChannel = new HomeChannel(adminPage);
		await adminHomeChannel.gotoChannel(targetChannel);
	});

	test.afterAll(async ({ api }) => {
		await Promise.all([
			api.post('/moderation.user.deleteReportedMessages', {
				userId: 'user1',
			}),
			deleteChannel(api, targetChannel),
			adminPage.close(),
		]);
	});

	useSerialPage(async (page) => {
		poHomeChannel = new HomeChannel(page);
		await poHomeChannel.gotoChannel(targetChannel);
	});

	test('should show report message option in message menu for other users messages', async () => {
		await test.step('send message as user1', async () => {
			const testMessage = faker.lorem.sentence();
			await poHomeChannel.content.sendMessage(testMessage);
		});

		await test.step('verify report option is visible for the other user', async () => {
			await adminHomeChannel.content.openLastMessageMenu();
			await expect(adminPage.getByRole('menuitem', { name: 'Report' })).toBeVisible();
			await adminPage.keyboard.press('Escape');
		});
	});

	test('should not show report message option in message menu for own messages', async ({ page }) => {
		await test.step('send message as user1', async () => {
			const testMessage = faker.lorem.sentence();
			await poHomeChannel.content.sendMessage(testMessage);
		});

		await test.step('verify report option is not visible for own message', async () => {
			await poHomeChannel.content.openLastMessageMenu();
			await expect(page.getByRole('menuitem', { name: 'Report' })).not.toBeVisible();
			await page.keyboard.press('Escape');
		});
	});

	test('should validate empty report description', async () => {
		await test.step('send message as user1', async () => {
			const testMessage = faker.lorem.sentence();
			await poHomeChannel.content.sendMessage(testMessage);
		});

		await test.step('try to submit empty report', async () => {
			await adminHomeChannel.content.openLastMessageMenu();
			await adminPage.getByRole('menuitem', { name: 'Report' }).click();
			await reportModal.submitReport();
			await reportModal.cancelReport();
		});
	});

	test('should be able to cancel reporting a message', async () => {
		await test.step('send message as user1', async () => {
			const testMessage = faker.lorem.sentence();
			await poHomeChannel.content.sendMessage(testMessage);
		});

		await test.step('open and cancel report modal', async () => {
			await adminHomeChannel.content.openLastMessageMenu();
			await adminPage.getByRole('menuitem', { name: 'Report' }).click();
			await reportModal.cancelReport();
		});
	});

	test('should successfully report a message and verify its appearance in moderation console', async () => {
		let testMessage: string;
		let reportDescription: string;

		await test.step('send message as user1', async () => {
			testMessage = faker.lorem.sentence();
			await poHomeChannel.content.sendMessage(testMessage);
		});

		await test.step('report message as the other user', async () => {
			reportDescription = faker.lorem.sentence();
			await expect(adminHomeChannel.content.lastUserMessageBody).toHaveText(testMessage);

			await adminHomeChannel.content.openLastMessageMenu();
			await adminPage.getByRole('menuitem', { name: 'Report' }).click();
			await reportModal.submitReport(reportDescription);
		});

		await test.step('verify report in moderation console', async () => {
			await new AdminModeration(adminPage).gotoMessages();

			await expect(adminPage.getByRole('tab', { name: 'Reported messages' })).toBeVisible();
			const reportedUserLink = adminPage.getByRole('table').getByRole('link', { name: 'user1' });
			await expect(reportedUserLink).toBeVisible();
			await reportedUserLink.click();

			await expect(adminPage.getByText(testMessage)).toBeVisible();

			await adminPage.getByRole('button', { name: 'Show reports' }).click();
			await expect(adminPage.getByText(reportDescription)).toBeVisible();
		});
	});
});
