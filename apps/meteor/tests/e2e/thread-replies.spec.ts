import { Users } from './fixtures/userStates';
import { HomeChannel } from './page-objects';
import { createTargetChannelAndReturnFullRoom, deleteChannel, sendMessage } from './utils';
import { sendMessageFromUser } from './utils/sendMessage';
import { expect, test } from './utils/test';

const REPLY_COUNT = 60;

const replyText = (index: number) => `reply ${String(index).padStart(2, '0')}`;

test.use({ storageState: Users.user1.state });

test.describe.serial('Thread replies', () => {
	let poHomeChannel: HomeChannel;
	let targetChannel: { name: string; _id: string };
	let parentId: string;
	const replyIds: string[] = [];

	test.beforeAll(async ({ api, request }) => {
		const { channel } = await createTargetChannelAndReturnFullRoom(api, { members: ['user1'] });
		targetChannel = { name: channel.name as string, _id: channel._id };

		const { message } = await sendMessageFromUser(request, Users.user1, targetChannel._id, 'thread parent');
		parentId = message._id;

		for (let index = 1; index <= REPLY_COUNT; index++) {
			replyIds.push(await sendMessage(api, targetChannel._id, replyText(index), parentId));
		}
	});

	test.beforeEach(async ({ page }) => {
		poHomeChannel = new HomeChannel(page);
	});

	test.afterAll(async ({ api }) => deleteChannel(api, targetChannel.name));

	const openThread = async () => {
		await poHomeChannel.gotoChannel(targetChannel.name);
		await poHomeChannel.content.lastUserMessage.getByRole('button', { name: 'View thread' }).click();
		await poHomeChannel.content.waitForThread();
	};

	const threadReply = (text: string) => poHomeChannel.content.threadMessageListItems.filter({ hasText: text });

	test('should mark the thread as read when the user opens a thread with unread replies', async () => {
		await poHomeChannel.gotoChannel(targetChannel.name);
		await expect(poHomeChannel.content.lastUserMessage.getByRole('button', { name: 'Following, Unread' })).toBeVisible();

		await poHomeChannel.content.lastUserMessage.getByRole('button', { name: 'View thread' }).click();
		await poHomeChannel.content.waitForThread();

		await expect(poHomeChannel.content.lastUserMessage.getByRole('button', { name: 'Following, Unread' })).not.toBeVisible();
	});

	test('should load the replies around a linked reply and reach the newest reply with no gap', async ({ page }) => {
		await poHomeChannel.gotoChannelMessage(targetChannel.name, replyIds[4], true);
		await expect(threadReply(replyText(5))).toBeInViewport();

		const seen = new Set<string>();
		await expect
			.poll(
				async () => {
					for (const text of await poHomeChannel.content.threadMessageListItems.allInnerTexts()) {
						text.match(/reply \d\d/g)?.forEach((reply) => seen.add(reply));
					}
					await poHomeChannel.content.threadMessageListScroller.hover();
					await page.mouse.wheel(0, 400);
					return seen.has(replyText(REPLY_COUNT));
				},
				{ timeout: 30_000 },
			)
			.toBe(true);

		const missing = Array.from({ length: REPLY_COUNT - 4 }, (_, index) => replyText(index + 5)).filter((reply) => !seen.has(reply));
		expect(missing).toEqual([]);
	});

	test('should keep the view at the newest reply when a new reply arrives', async ({ api }) => {
		await openThread();
		await expect(threadReply(replyText(REPLY_COUNT))).toBeInViewport();

		await sendMessage(api, targetChannel._id, 'reply at the bottom', parentId);

		await expect(threadReply('reply at the bottom')).toBeInViewport();
	});

	test('should keep the view still when a new reply arrives while the user reads older replies', async ({ api, page }) => {
		await openThread();
		await expect(async () => {
			await poHomeChannel.content.threadMessageListScroller.hover();
			await page.mouse.wheel(0, -300);
			await expect(threadReply(replyText(40))).toBeInViewport({ timeout: 500 });
		}).toPass();

		const listHeight = () =>
			poHomeChannel.content.threadMessageListScroller
				.locator('[data-overlayscrollbars-viewport]')
				.evaluate((element) => element.scrollHeight);
		const heightBeforeReply = await listHeight();
		await sendMessage(api, targetChannel._id, 'reply while reading', parentId);
		await expect.poll(listHeight).toBeGreaterThan(heightBeforeReply);

		await expect(threadReply(replyText(40))).toBeInViewport();
		await expect(threadReply('reply while reading')).not.toBeInViewport();
	});
});

test.describe('Threads panel', () => {
	let poHomeChannel: HomeChannel;
	let targetChannel: { name: string; _id: string };

	test.beforeAll(async ({ api, request }) => {
		const { channel } = await createTargetChannelAndReturnFullRoom(api, { members: ['user1'] });
		targetChannel = { name: channel.name as string, _id: channel._id };

		const { message: unreadThread } = await sendMessageFromUser(request, Users.user1, targetChannel._id, 'unread thread');
		await sendMessage(api, targetChannel._id, 'unread reply', unreadThread._id);

		const { message: readThread } = await sendMessageFromUser(request, Users.user1, targetChannel._id, 'read thread');
		await sendMessageFromUser(request, Users.user1, targetChannel._id, 'own reply', readThread._id);

		const otherThread = await sendMessage(api, targetChannel._id, 'not followed thread');
		await sendMessage(api, targetChannel._id, 'other reply', otherThread);
	});

	test.afterAll(async ({ api }) => deleteChannel(api, targetChannel.name));

	test('should list the room threads, filter them and open the thread the user clicks', async ({ page }) => {
		poHomeChannel = new HomeChannel(page);
		await poHomeChannel.gotoChannel(targetChannel.name);
		await poHomeChannel.roomToolbar.openThreadsTab();
		const { threads } = poHomeChannel.tabs;

		await expect(threads.getThreadByText('unread thread')).toBeVisible();
		await expect(threads.getThreadByText('not followed thread')).toBeVisible();

		await threads.filterBy('Following');
		await expect(threads.getThreadByText('not followed thread')).not.toBeVisible();
		await expect(threads.getThreadByText('read thread')).toBeVisible();

		await threads.filterBy('Unread');
		await expect(threads.getThreadByText('read thread')).not.toBeVisible();
		await expect(threads.getThreadByText('unread thread')).toBeVisible();

		await threads.getThreadByText('unread thread').click();
		await poHomeChannel.content.waitForThread();
		await expect(poHomeChannel.content.lastUserThreadMessage).toContainText('unread reply');
	});
});
