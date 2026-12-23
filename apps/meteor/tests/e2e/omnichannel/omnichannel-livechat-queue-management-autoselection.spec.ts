import type { BrowserContext } from '@playwright/test';

import { createFakeVisitor } from '../../mocks/data';
import { IS_EE } from '../config/constants';
import { createAuxContext } from '../fixtures/createAuxContext';
import { Users } from '../fixtures/userStates';
import { HomeOmnichannel } from '../page-objects';
import { OmnichannelLiveChat } from '../page-objects/omnichannel';
import { preserveSettings } from '../utils/preserveSettings';
import { test, expect } from '../utils/test';

const firstVisitor = createFakeVisitor();

const secondVisitor = createFakeVisitor();

test.use({ storageState: Users.user1.state });

test.describe('OC - Livechat - Queue Management', () => {
	test.skip(!IS_EE, 'Enterprise Only');

	let poHomeOmnichannel: HomeOmnichannel;
	let poLiveChat: OmnichannelLiveChat;
	let liveChatContext: BrowserContext;

	const waitingQueueMessage = 'This is a message from Waiting Queue';

	preserveSettings(['Omnichannel_queue_delay_timeout', 'Livechat_maximum_chats_per_agent']);

	test.beforeAll(async ({ api, browser }) => {
		// Leave time for a queue cycle and delivery of each position update within the assertion window.
		await expect(await api.post('/settings/Omnichannel_queue_delay_timeout', { value: 2 })).toBeOK();
		await Promise.all([
			api.post('/settings/Livechat_Routing_Method', { value: 'Auto_Selection' }),
			api.post('/settings/Livechat_accept_chats_with_no_agents', { value: true }),
			api.post('/settings/Livechat_waiting_queue', { value: true }),
			api.post('/settings/Livechat_waiting_queue_message', { value: waitingQueueMessage }),
			api.post('/livechat/users/agent', { username: 'user1' }),
		]);

		const { page: omniPage } = await createAuxContext(browser, Users.user1, '/', true);
		poHomeOmnichannel = new HomeOmnichannel(omniPage);

		// Agent will be offline for these tests
		await poHomeOmnichannel.navbar.switchOmnichannelStatus('offline');
	});

	test.beforeEach(async ({ browser, api }) => {
		liveChatContext = await browser.newContext();
		const page2 = await liveChatContext.newPage();

		poLiveChat = new OmnichannelLiveChat(page2, api);
		await poLiveChat.goto();
	});

	test.afterAll(async ({ api }) => {
		await Promise.all([
			api.post('/settings/Livechat_accept_chats_with_no_agents', { value: false }),
			api.post('/settings/Livechat_waiting_queue', { value: false }),
			api.post('/settings/Livechat_waiting_queue_message', { value: '' }),
			api.delete('/livechat/users/agent/user1'),
		]);
		await poHomeOmnichannel.page.close();
	});

	test.describe('OC - Queue Management - Auto Selection', () => {
		let poLiveChat2: OmnichannelLiveChat;
		let liveChat2Context: BrowserContext;

		test.beforeEach(async ({ browser, api }) => {
			liveChat2Context = await browser.newContext();
			const page = await liveChat2Context.newPage();
			poLiveChat2 = new OmnichannelLiveChat(page, api);
			await poLiveChat2.goto();
		});

		test.afterEach(async () => {
			await poLiveChat2.closeChat();
			await liveChat2Context.close();
			await poLiveChat.closeChat();
			await liveChatContext.close();
		});

		test('Update user position on Queue', async ({ api }) => {
			await test.step('should start livechat session', async () => {
				await poLiveChat.openAnyLiveChatAndSendMessage({
					liveChatUser: firstVisitor,
					message: 'Test message',
					isOffline: false,
				});
			});

			await test.step('expect to receive Waiting Queue message on chat', async () => {
				await expect(poLiveChat.page.locator(`div >> text=${waitingQueueMessage}`)).toBeVisible();
			});

			await test.step('expect to be on spot #1', async () => {
				await expect(poLiveChat.queuePosition(1)).toBeVisible();
			});

			await test.step('should start secondary livechat session', async () => {
				await poLiveChat2.openAnyLiveChatAndSendMessage({
					liveChatUser: secondVisitor,
					message: 'Test message',
					isOffline: false,
				});
			});

			await test.step('should start secondary livechat on spot #2', async () => {
				await expect(poLiveChat2.queuePosition(2)).toBeVisible();
			});

			await test.step('should start the queue by making the agent available again', async () => {
				// Keep the second visitor queued until they can see their new position.
				await expect(await api.post('/settings/Livechat_maximum_chats_per_agent', { value: 1 })).toBeOK();
				await poHomeOmnichannel.navbar.switchOmnichannelStatus('online');
			});

			await test.step('user1 should get assigned to the first chat', async () => {
				await expect(poLiveChat.queuePosition(1)).not.toBeVisible();
			});

			await test.step('secondary session should be on position #1', async () => {
				await expect(poLiveChat2.queuePosition(1)).toBeVisible();
			});

			await test.step('secondary session should be taken by user1', async () => {
				await expect(await api.post('/settings/Livechat_maximum_chats_per_agent', { value: 2 })).toBeOK();
				await expect(poLiveChat2.queuePosition(1)).not.toBeVisible();
			});
		});
	});
});
