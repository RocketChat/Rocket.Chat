import type { IMessage } from '@rocket.chat/core-typings';

import { Users } from './fixtures/userStates';
import { HomeChannel } from './page-objects';
import { createTargetChannel, deleteChannel } from './utils';
import { expect, test } from './utils/test';

test.use({ storageState: Users.user1.state });

const album = ['number1.png', 'number2.png', 'number3.png'];
const documents = ['any_file.txt', 'another_file.txt', 'lst-test.lst', 'test_pdf_file.pdf'];

test.describe('files sent together', () => {
	let poHomeChannel: HomeChannel;
	let targetChannel: string;

	test.beforeEach(async ({ api, page }) => {
		targetChannel = await createTargetChannel(api, { members: ['user1'] });
		poHomeChannel = new HomeChannel(page);
		await poHomeChannel.gotoChannel(targetChannel);
	});

	test.afterEach(async ({ api }) => {
		await deleteChannel(api, targetChannel);
	});

	const sendGroup = async (files: string[], text = ''): Promise<{ message: IMessage; files: IMessage[] }> => {
		for await (const file of files) {
			await poHomeChannel.content.sendFileMessage(file);
			await expect(poHomeChannel.composer.getFileByName(file)).toBeVisible();
		}
		await poHomeChannel.composer.inputMessage.fill(text);

		const response = poHomeChannel.content.waitForMediaGroup();
		await poHomeChannel.composer.btnSend.click();
		return (await response).json();
	};

	test('should show images as an album in one message with the text', async () => {
		await sendGroup(album, 'team photos');

		await expect(poHomeChannel.content.messageListItems).toHaveCount(1);
		await expect(poHomeChannel.content.lastUserMessageBody).toHaveText('team photos');
		await expect(poHomeChannel.content.lastUserMessage.getByRole('group', { name: '3 images' })).toBeVisible();
	});

	test('should offer the actions of an image in a menu inside its tile', async ({ page }) => {
		const { files } = await sendGroup(album);
		const tile = poHomeChannel.content.albumTile(album[2]);

		await tile.hover();
		const toolbar = tile.getByRole('toolbar');
		await expect(toolbar).toBeVisible();
		const [tileBox, toolbarBox] = [await tile.boundingBox(), await toolbar.boundingBox()];
		expect(toolbarBox?.x).toBeGreaterThanOrEqual(tileBox?.x ?? Infinity);

		await toolbar.getByRole('button', { name: 'More', exact: true }).click();
		await page.getByRole('menuitem', { name: 'Reply in thread' }).click();
		await expect(page).toHaveURL(new RegExp(`/thread/${files[2]._id}`));
	});

	test('should show other files as a list, folding the ones past the third', async () => {
		await sendGroup(documents);

		await expect(poHomeChannel.content.messageListItems).toHaveCount(1);
		await expect(poHomeChannel.content.lastUserMessage.getByRole('link', { name: documents[0] })).toBeVisible();
		await expect(poHomeChannel.content.lastUserMessage.getByRole('link', { name: documents[3] })).toHaveCount(0);

		await poHomeChannel.content.lastUserMessage.getByRole('button', { name: 'Show 1 more file' }).click();
		await expect(poHomeChannel.content.lastUserMessage.getByRole('link', { name: documents[3] })).toBeVisible();
	});

	test('should keep two groups sent one after the other apart', async () => {
		await sendGroup(album);
		await sendGroup(documents);

		await expect(poHomeChannel.content.messageListItems).toHaveCount(2);
	});

	test('should unfold the list when opening a link to a folded file', async () => {
		const { files } = await sendGroup(documents);

		await poHomeChannel.gotoChannelMessage(targetChannel, files[3]._id);

		await expect(poHomeChannel.content.lastUserMessage.getByRole('link', { name: documents[3] })).toBeVisible();
	});

	test('should delete the whole group with its message', async ({ api }) => {
		const { message } = await sendGroup(album, 'to be deleted');
		await expect(poHomeChannel.content.messageById(message._id)).toBeVisible();

		expect((await api.post('/chat.delete', { roomId: message.rid, msgId: message._id })).status()).toBe(200);

		await expect(poHomeChannel.content.messageListItems).toHaveCount(0);
	});
});
