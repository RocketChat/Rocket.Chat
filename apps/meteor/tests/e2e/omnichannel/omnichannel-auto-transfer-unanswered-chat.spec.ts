import type { Page } from '@playwright/test';

import { createFakeVisitor } from '../../mocks/data';
import { IS_EE } from '../config/constants';
import { createAuxContext } from '../fixtures/createAuxContext';
import { Users } from '../fixtures/userStates';
import { HomeChannel } from '../page-objects';
import { OmnichannelLiveChat } from '../page-objects/omnichannel';
import { test, expect } from '../utils/test';

const getRoomId = (page: Page): string => {
	const url = page.url();
	const rid = url.split('/live/')[1]?.split('/')[0]?.split('?')[0];
	if (!rid) {
		throw new Error(`Could not get room id from url: ${url}`);
	}
	return rid;
};

test.describe('omnichannel-auto-transfer-unanswered-chat', () => {
	test.skip(!IS_EE, 'Enterprise Only');

	let poLiveChat: OmnichannelLiveChat;
	let newVisitor: { email: string; name: string };

	let agent1: { page: Page; poHomeChannel: HomeChannel };
	let agent2: { page: Page; poHomeChannel: HomeChannel };

	test.beforeAll(async ({ api, browser }) => {
		await Promise.all([
			api.post('/livechat/users/agent', { username: 'user1' }).then((res) => expect(res.status()).toBe(200)),
			api.post('/livechat/users/agent', { username: 'user2' }).then((res) => expect(res.status()).toBe(200)),
			api.post('/settings/Livechat_Routing_Method', { value: 'Auto_Selection' }).then((res) => expect(res.status()).toBe(200)),
			api.post('/settings/Livechat_auto_transfer_chat_timeout', { value: 5 }).then((res) => expect(res.status()).toBe(200)),
		]);

		const { page } = await createAuxContext(browser, Users.user1);
		agent1 = { page, poHomeChannel: new HomeChannel(page) };

		const { page: page2 } = await createAuxContext(browser, Users.user2);
		agent2 = { page: page2, poHomeChannel: new HomeChannel(page2) };
	});

	test.afterAll(async ({ api }) => {
		await agent1.page.close();
		await agent2.page.close();

		await Promise.all([
			api.delete('/livechat/users/agent/user1').then((res) => expect(res.status()).toBe(200)),
			api.delete('/livechat/users/agent/user2').then((res) => expect(res.status()).toBe(200)),
			api.post('/settings/Livechat_auto_transfer_chat_timeout', { value: 0 }).then((res) => expect(res.status()).toBe(200)),
		]);
	});

	test.beforeEach(async ({ page, api }) => {
		// make "user-1" online
		await agent1.poHomeChannel.navbar.switchOmnichannelStatus('online');
		await agent2.poHomeChannel.navbar.switchOmnichannelStatus('offline');

		// start a new chat for each test
		newVisitor = createFakeVisitor();
		poLiveChat = new OmnichannelLiveChat(page, api);
		await poLiveChat.goto();
		await poLiveChat.openLiveChat();
		await poLiveChat.sendMessage(newVisitor, false);
		await poLiveChat.onlineAgentMessage.type('this_a_test_message_from_user');
		await poLiveChat.btnSendMessageToOnlineAgent.click();
	});

	test('expect chat to be auto transferred to next agent within 5 seconds of no reply from first agent', async ({ api }) => {
		await agent1.poHomeChannel.navbar.openChat(newVisitor.name);
		const roomId = getRoomId(agent1.page);

		await agent2.poHomeChannel.navbar.switchOmnichannelStatus('online');

		// Wait until the unanswered chat is reassigned to user2 instead of sleeping for a fixed duration.
		await expect
			.poll(
				async () => {
					const response = await api.get('/livechat/rooms', { roomName: newVisitor.name, open: true, count: 100 });
					expect(response.status()).toBe(200);
					const { rooms } = await response.json();
					const room = rooms.find((item: { _id: string; servedBy?: { username?: string } }) => item._id === roomId);
					return room?.servedBy?.username;
				},
				{ timeout: 15_000 },
			)
			.toBe('user2');

		await agent2.poHomeChannel.navbar.openChat(newVisitor.name);
	});
});
