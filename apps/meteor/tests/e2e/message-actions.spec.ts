import { ADMIN_CREDENTIALS } from './config/constants';
import { Users } from './fixtures/userStates';
import { HomeChannel } from './page-objects';
import { CreateNewDiscussionModal } from './page-objects/fragments';
import { createTargetChannelAndReturnFullRoom, createTargetTeam, getPermissionRoles, sendMessage } from './utils';
import { setUserPreferences } from './utils/setUserPreferences';
import type { BaseTest } from './utils/test';
import { expect, test, useSerialPage } from './utils/test';

test.use({ storageState: Users.admin.state });
test.describe.serial('message-actions', () => {
	let poHomeChannel: HomeChannel;
	let targetChannel: string;
	let targetChannelId: string;
	let forwardChannel: string;
	let forwardChannelId: string;
	let forwardTeam: string;
	test.beforeAll(async ({ api }) => {
		const [{ channel: source }, { channel }, team] = await Promise.all([
			createTargetChannelAndReturnFullRoom(api, { members: ['user2'] }),
			createTargetChannelAndReturnFullRoom(api),
			createTargetTeam(api),
		]);
		if (!source.name) {
			throw new Error('Message actions require a named source channel');
		}
		targetChannel = source.name;
		targetChannelId = source._id;
		if (!channel.name) {
			throw new Error('Forwarding requires a named destination channel');
		}
		forwardChannel = channel.name;
		forwardChannelId = channel._id;
		forwardTeam = team;
	});
	const seedMessage = async (api: BaseTest['api'], text: string) => {
		const inChannel = await poHomeChannel.content.getRoomById(targetChannelId).isVisible();
		const [id] = await Promise.all([
			sendMessage(api, targetChannelId, text),
			inChannel ? undefined : poHomeChannel.gotoChannel(targetChannel),
		]);
		await expect(poHomeChannel.content.getMessageById(id)).toBeVisible();
	};

	test.beforeEach(({ page }) => {
		poHomeChannel = new HomeChannel(page);
	});

	test.describe(() => {
		useSerialPage((page) => new HomeChannel(page).gotoChannel(targetChannel));

		test('reply and toggle following with the thread open and closed', async ({ api, page }) => {
			await seedMessage(api, 'this is a message for reply');
			await poHomeChannel.content.openReplyInThread();
			await poHomeChannel.threadComposer.inputMessage.fill('this is a reply message');
			await page.keyboard.press('Enter');
			await expect(poHomeChannel.content.lastUserThreadMessage).toHaveText('this is a reply message');

			const message = poHomeChannel.content.lastUserMessage;
			const following = message.getByRole('button', { name: 'Following' });
			const notFollowing = message.getByRole('button', { name: 'Not following' });

			const toggleFollowing = async () => {
				await expect(following).toBeVisible();
				await following.click();
				await expect(notFollowing).toBeVisible();
				await notFollowing.click();
				await expect(following).toBeVisible();
			};

			await test.step('unfollow and follow with the thread open', toggleFollowing);
			await poHomeChannel.btnContextualbarClose.click();
			await expect(poHomeChannel.btnContextualbarClose).toBeHidden();
			await test.step('unfollow and follow with the thread closed', toggleFollowing);
		});

		test('edit a message and delete the edited version', async ({ api, page }) => {
			await seedMessage(api, 'This is a message to edit');
			await poHomeChannel.content.openLastMessageMenu();
			await page.locator('role=menuitem[name="Edit"]').click();
			await page.locator('[name="msg"]').fill('this message was edited');
			await page.keyboard.press('Enter');

			await poHomeChannel.content.scrollToMessage(poHomeChannel.content.getMessageByText('this message was edited'), 'down');
			await expect(poHomeChannel.content.lastUserMessageBody).toHaveText('this message was edited');

			const messageToDelete = poHomeChannel.content.getMessageByText('this message was edited');
			await expect(messageToDelete).toBeVisible();
			await poHomeChannel.content.deleteLastMessage();

			await expect(messageToDelete).toHaveCount(0);
		});

		test('expect quote the message', async ({ api, page }) => {
			const message = `Message for quote - ${Date.now()}`;

			await seedMessage(api, message);
			await poHomeChannel.content.lastUserMessage.hover();
			await poHomeChannel.content.lastUserMessage.getByRole('button', { name: 'Quote' }).click();
			await page.locator('[name="msg"]').fill('this is a quote message');
			await page.keyboard.press('Enter');

			await poHomeChannel.content.scrollToMessage(poHomeChannel.content.getMessageByText(message), 'down');
			await expect(poHomeChannel.content.lastMessageTextAttachmentEqualsText).toHaveText(message);
		});

		test('expect create a discussion from message', async ({ api, page }) => {
			const message = `Message for discussion - ${Date.now()}`;
			const discussionName = `Discussion Name - ${Date.now()}`;

			await seedMessage(api, message);
			await poHomeChannel.content.openLastMessageMenu();
			await page.locator('role=menuitem[name="Start a discussion"]').click();
			const createDiscussionModal = new CreateNewDiscussionModal(page);
			const createButton = createDiscussionModal.btnCreate;
			// Name should be prefilled thus making the create button enabled
			await expect(createButton).not.toBeDisabled();
			await createDiscussionModal.inputName.fill(discussionName);
			await createButton.click();
			await expect(page.locator('header h1')).toHaveText(discussionName);
			await poHomeChannel.navbar.openChat(targetChannel);
			// Should fail if more than one discussion has been created
			await poHomeChannel.content.scrollToMessage(poHomeChannel.content.getMessageByText(message), 'down');
			await expect(poHomeChannel.content.getMessageByText(discussionName)).toHaveCount(1);
		});
	});

	test('copy a message and its link, then star it and check the starred list', async ({ api, page, context }) => {
		await context.grantPermissions(['clipboard-read', 'clipboard-write']);
		await seedMessage(api, 'Message to copy');
		await poHomeChannel.content.openLastMessageMenu();
		await page.locator('role=menuitem[name="Copy text"]').click();

		await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('Message to copy');
		await poHomeChannel.toastMessage.dismissToast();

		await poHomeChannel.content.openLastMessageMenu();
		await page.locator('role=menuitem[name="Copy link"]').click();

		await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('http');
		await poHomeChannel.toastMessage.dismissToast();

		await poHomeChannel.content.openLastMessageMenu();
		await page.locator('role=menuitem[name="Star"]').click();
		await poHomeChannel.toastMessage.dismissToast();
		await poHomeChannel.roomToolbar.openMoreOptions();
		await poHomeChannel.roomToolbar.menuItemStarredMessages.click();
		await expect(poHomeChannel.content.lastUserMessageBody).toHaveText('Message to copy');
	});

	test.describe.serial('expect reply in direct message', () => {
		test.use({ storageState: Users.user2.state });

		let defaultCreateDRoles: string[];

		test.beforeAll(async ({ api }) => {
			defaultCreateDRoles = await getPermissionRoles(api, 'create-d');

			await sendMessage(api, targetChannelId, 'message from admin for reply in DM');
		});

		test.beforeEach(async () => {
			await poHomeChannel.gotoChannel(targetChannel);
		});

		test('expect option be visible and redirect to DM', async ({ page }) => {
			await poHomeChannel.content.openLastMessageMenu();
			await poHomeChannel.content.btnOptionReplyInDm.click();

			await expect(page).toHaveURL(/.*reply/);
		});

		test('expect option not be visible without create-d permission and no existing DM', async ({ api }) => {
			expect((await api.post('/permissions.update', { permissions: [{ _id: 'create-d', roles: ['admin'] }] })).status()).toBe(200);

			await poHomeChannel.content.openLastMessageMenu();
			await expect(poHomeChannel.content.btnOptionReplyInDm).toBeHidden();
		});

		test.afterAll(async ({ api }) => {
			expect((await api.post('/permissions.update', { permissions: [{ _id: 'create-d', roles: defaultCreateDRoles }] })).status()).toBe(
				200,
			);
		});
	});

	test.describe('Preference Hide Contextual Bar by clicking outside of it Enabled', () => {
		test.beforeAll(async ({ api }) => {
			await setUserPreferences(api, { hideFlexTab: true });
		});
		test.afterAll(async ({ api }) => {
			await setUserPreferences(api, { hideFlexTab: false });
		});
		test('expect reply the message in direct', async ({ api, page }) => {
			await seedMessage(api, 'this is a message for reply in direct');
			await poHomeChannel.content.openLastMessageMenu();
			await poHomeChannel.content.btnOptionReplyInDm.click();

			await expect(page).toHaveURL(/.*reply/);
		});
	});

	test('expect forward message to channel', async ({ api }) => {
		const message = 'this is a message to forward to channel';
		await seedMessage(api, message);
		await poHomeChannel.content.forwardMessage(forwardChannel);

		await poHomeChannel.sidebar.getSidebarItemLinkByName(forwardChannel).click();
		await expect(poHomeChannel.content.getRoomById(forwardChannelId)).toBeVisible();
		await expect(poHomeChannel.content.lastUserMessage).toContainText(message);
	});

	test('expect forward message to team', async ({ api }) => {
		const message = 'this is a message to forward to team';
		await seedMessage(api, message);
		await poHomeChannel.content.forwardMessage(forwardTeam);

		await poHomeChannel.navbar.openChat(forwardTeam);
		await expect(poHomeChannel.content.lastUserMessage).toContainText(message);
	});

	test('expect forward message to direct message', async ({ api }) => {
		const message = 'this is a message to forward to direct message';
		const direct = 'RocketChat Internal Admin Test';

		// todo: Forward modal is using name as display and the sidebar is using username
		await seedMessage(api, message);
		await poHomeChannel.content.forwardMessage(direct);

		await poHomeChannel.navbar.openChat(ADMIN_CREDENTIALS.username);
		await expect(poHomeChannel.content.lastUserMessage).toContainText(message);
	});

	test('forward files to a channel', async ({ context }) => {
		const files = [
			['text file', 'any_file.txt'],
			['image file', 'test-image.jpeg'],
			['pdf file', 'test_pdf_file.pdf'],
			['audio message', 'sample-audio.mp3'],
			['video message', 'test_video.mp4'],
		];
		const { content, composer } = poHomeChannel;
		const channel = forwardChannel;
		const destination = new HomeChannel(await context.newPage());
		await Promise.all([poHomeChannel.gotoChannel(targetChannel), destination.gotoChannel(channel)]);
		await expect(destination.content.getRoomById(forwardChannelId)).toBeVisible();
		for (const [kind, filename] of files) {
			await test.step(`expect forward ${kind} to channel`, async () => {
				await content.sendFileMessage(filename);
				await composer.btnSend.click();
				const upload = content.messageListItems.filter({ hasText: filename });
				await expect(upload).toBeVisible();
				await expect(upload).not.toHaveClass(/rcx-message--pending/);
				await content.forwardMessage(channel, upload);
				await expect(destination.content.lastUserMessage).toContainText(filename);
			});
		}
	});
});
