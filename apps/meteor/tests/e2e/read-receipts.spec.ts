import { IS_EE } from './config/constants';
import { Users } from './fixtures/userStates';
import { HomeChannel } from './page-objects';
import { createTargetChannel, setSettingValueById } from './utils';
import { expect, test, useSerialPage } from './utils/test';

test.use({ storageState: Users.admin.state });

test.describe.serial('read-receipts', () => {
	let poHomeChannel: HomeChannel;
	let targetChannel: string;

	test.skip(!IS_EE, 'Enterprise Only');

	test.beforeAll(async ({ api }) => {
		targetChannel = await createTargetChannel(api);
	});

	test.beforeEach(async ({ page }) => {
		poHomeChannel = new HomeChannel(page);
	});

	test.describe('read receipt settings disabled', async () => {
		test('should not show read receipts item menu', async ({ page }) => {
			await poHomeChannel.gotoChannel(targetChannel);
			await poHomeChannel.content.sendMessage('hello world');
			await poHomeChannel.content.openLastMessageMenu();
			await expect(page.locator('role=menuitem[name="Read receipts"]')).not.toBeVisible();
		});
	});

	test.describe('read receipts enabled', async () => {
		test.beforeAll(async ({ api }) => {
			await setSettingValueById(api, 'Message_Read_Receipt_Enabled', true);
			await setSettingValueById(api, 'Message_Read_Receipt_Store_Users', true);
		});

		test.afterAll(async ({ api }) => {
			await setSettingValueById(api, 'Message_Read_Receipt_Enabled', false);
			await setSettingValueById(api, 'Message_Read_Receipt_Store_Users', false);
		});

		test.describe(() => {
			test.use({ storageState: Users.user1.state });

			test('should show read receipts message sent status in the sent message', async () => {
				await poHomeChannel.gotoChannel(targetChannel);
				await poHomeChannel.content.sendMessage('hello admin');

				await expect(poHomeChannel.content.lastUserMessage.getByRole('status', { name: 'Message sent' })).toBeVisible();
			});
		});

		test.describe(() => {
			useSerialPage((page) => new HomeChannel(page).gotoChannel(targetChannel));

			test('should show read receipts message viewed status in the sent message', async () => {
				await expect(poHomeChannel.content.lastUserMessage.getByRole('status', { name: 'Message viewed' })).toBeVisible();
			});

			test('should show the reads receipt modal with the users who read the message', async ({ page }) => {
				await poHomeChannel.content.openLastMessageMenu();
				await page.locator('role=menuitem[name="Read receipts"]').click();

				await expect(page.getByRole('dialog').getByRole('listitem')).toHaveCount(2);
			});
		});
	});
});
