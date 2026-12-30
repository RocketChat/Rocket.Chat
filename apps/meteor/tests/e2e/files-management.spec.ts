import { Users } from './fixtures/userStates';
import { HomeChannel } from './page-objects';
import { createTargetChannel, createTargetChannelAndReturnFullRoom, deleteChannel } from './utils';
import { expect, test } from './utils/test';
import { uploadFileFromUser } from './utils/uploadFile';

test.use({ storageState: Users.user1.state });

const TEST_FILE_TXT = 'any_file.txt';

test.describe.serial('files-management', () => {
	let poHomeChannel: HomeChannel;
	let targetChannel: string;

	test.beforeAll(async ({ api }) => {
		targetChannel = await createTargetChannel(api, { members: ['user1'] });
	});

	test.beforeEach(async ({ page }) => {
		poHomeChannel = new HomeChannel(page);

		await poHomeChannel.gotoChannel(targetChannel);
	});

	test.afterAll(async ({ api }) => {
		expect((await api.post('/channels.delete', { roomName: targetChannel })).status()).toBe(200);
	});

	test('should send a file and manage it in the list', async () => {
		await poHomeChannel.content.dragAndDropTxtFile();
		await poHomeChannel.composer.btnSend.click();
		await expect(poHomeChannel.content.getLastMessageByFileName(TEST_FILE_TXT)).toBeVisible();

		await poHomeChannel.roomToolbar.openMoreOptions();
		await poHomeChannel.roomToolbar.menuItemFiles.click();
		await expect(poHomeChannel.tabs.files.getFileByName(TEST_FILE_TXT)).toBeVisible();

		await test.step('should open download dialog when clicking on the file in the files tab', async () => {
			const [download] = await Promise.all([
				poHomeChannel.page.waitForEvent('download'),
				poHomeChannel.tabs.files.getFileByName(TEST_FILE_TXT).click(),
			]);

			expect(download).toBeDefined();
			expect(download.suggestedFilename()).toBe(TEST_FILE_TXT);
		});

		await test.step('should delete the file from the list', async () => {
			await poHomeChannel.tabs.files.deleteFile(TEST_FILE_TXT);

			await expect(poHomeChannel.tabs.files.getFileByName(TEST_FILE_TXT)).toHaveCount(0);
			await expect(poHomeChannel.content.getLastMessageByFileName(TEST_FILE_TXT)).not.toBeVisible();
		});
	});
});

test.describe('files-management with many files', () => {
	const fileNames = Array.from({ length: 25 }, (_, index) => `file-${String(index + 1).padStart(2, '0')}.txt`);
	let targetChannel: string;

	test.beforeAll(async ({ api, request }) => {
		const { channel } = await createTargetChannelAndReturnFullRoom(api, { members: ['user1'] });
		targetChannel = channel.name as string;

		for (const fileName of fileNames) {
			expect((await uploadFileFromUser(request, Users.user1, channel._id, fileName)).status()).toBe(200);
		}
	});

	test.afterAll(async ({ api }) => {
		await deleteChannel(api, targetChannel);
	});

	test('should load the older files when the user scrolls the files list', async ({ page }) => {
		const poHomeChannel = new HomeChannel(page);
		await poHomeChannel.gotoChannel(targetChannel);
		await poHomeChannel.roomToolbar.openMoreOptions();
		await poHomeChannel.roomToolbar.menuItemFiles.click();
		await expect(poHomeChannel.tabs.files.getFileByName('file-25.txt')).toBeVisible();
		await expect(poHomeChannel.tabs.files.getFileByName('file-01.txt')).not.toBeVisible();

		await expect(async () => {
			await poHomeChannel.tabs.files.fileList.hover();
			await page.mouse.wheel(0, 5000);
			await expect(poHomeChannel.tabs.files.getFileByName('file-01.txt')).toBeVisible({ timeout: 1000 });
		}).toPass();
	});
});
