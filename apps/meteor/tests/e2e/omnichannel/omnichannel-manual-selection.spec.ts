import { Users } from '../fixtures/userStates';
import { HomeOmnichannel } from '../page-objects';
import { createAgent, makeAgentAvailable } from '../utils/omnichannel/agents';
import { createConversation } from '../utils/omnichannel/rooms';
import { test, expect } from '../utils/test';

test.use({ storageState: Users.user3.state });

test.describe('OC - Manual Selection', () => {
	let poOmnichannel: HomeOmnichannel;
	let agents: Awaited<ReturnType<typeof createAgent>>[];
	let agentB: HomeOmnichannel;

	// Change routing method to manual selection
	test.beforeAll(async ({ api }) => {
		const res = await api.post('/settings/Livechat_Routing_Method', { value: 'Manual_Selection' });
		expect(res.status()).toBe(200);
	});

	// Create agent and make it available
	test.beforeAll(async ({ api }) => {
		agents = await Promise.all([createAgent(api, 'user3'), createAgent(api, 'user1')]);
		(await Promise.all(agents.map(({ data: agent }) => makeAgentAvailable(api, agent._id)))).forEach((res) => {
			expect(res.status()).toBe(200);
		});
	});

	test.beforeEach(async ({ page, browser }) => {
		poOmnichannel = new HomeOmnichannel(page);
		agentB = new HomeOmnichannel(await browser.newPage({ storageState: Users.user1.state }));
		await Promise.all([poOmnichannel.goto(), agentB.goto()]);
	});

	test.afterEach(async () => {
		await agentB.page.close();
	});
	// Delete all data
	test.afterAll(async ({ api }) => {
		await Promise.all([
			...agents.map((agent) => agent.delete()),
			api.post('/settings/Livechat_Routing_Method', { value: 'Auto_Selection' }),
		]);
	});

	test('OC - Manual Selection - Queue', async ({ page, api }) => {
		const {
			data: { room },
		} = await createConversation(api);

		await test.step('expect not be able to see queue when livechat is disabled', async () => {
			await Promise.all([poOmnichannel.navbar.switchOmnichannelStatus('offline'), agentB.navbar.switchOmnichannelStatus('offline')]);
			await expect(poOmnichannel.sidebar.getSidebarItemByName(room.fname)).not.toBeVisible();
			await expect(agentB.sidebar.getSidebarItemByName(room.fname)).not.toBeVisible();
			await Promise.all([poOmnichannel.navbar.switchOmnichannelStatus('online'), agentB.navbar.switchOmnichannelStatus('online')]);
			await expect(poOmnichannel.sidebar.getSidebarItemByName(room.fname)).toBeVisible();
			await expect(agentB.sidebar.getSidebarItemByName(room.fname)).toBeVisible();
		});

		await test.step('expect to be able join chat in read mode', async () => {
			await poOmnichannel.sidebar.getSidebarItemByName(room.fname).click();
			await expect(poOmnichannel.composer.inputMessage).not.toBeVisible();
			await expect(poOmnichannel.content.btnTakeChat).toBeVisible();
		});

		await test.step('expect to be able take chat', async () => {
			await poOmnichannel.content.btnTakeChat.click();
			await expect(poOmnichannel.content.lastSystemMessageBody).toHaveText('joined the channel');
			await expect(poOmnichannel.composer.inputMessage).toBeVisible();
			await expect(poOmnichannel.content.btnTakeChat).not.toBeVisible();
			// the taking agent can transiently see the room twice (new subscription + not-yet-removed queued inquiry)
			await expect(poOmnichannel.sidebar.getSidebarItemByName(room.fname)).toHaveCount(1);
			await expect(poOmnichannel.sidebar.getSidebarItemByName(room.fname)).toBeVisible();
		});

		await test.step('expect chat to leave the queue', async () => {
			await expect(agentB.sidebar.getSidebarItemByName(room.fname)).not.toBeVisible();
		});

		await test.step('expect to be able return to queue', async () => {
			await poOmnichannel.content.btnReturnToQueue.click();
			await poOmnichannel.content.returnToQueueModal.confirm();
			await expect(page).toHaveURL('/home');
		});

		await test.step('expect chat to be back in queue', async () => {
			// the returning agent can transiently see the room twice (queued inquiry + not-yet-removed subscription)
			await expect(poOmnichannel.sidebar.getSidebarItemByName(room.fname)).toHaveCount(1);
			await expect(poOmnichannel.sidebar.getSidebarItemByName(room.fname)).toBeVisible();
			await expect(agentB.sidebar.getSidebarItemByName(room.fname)).toBeVisible();

			await poOmnichannel.sidebar.getSidebarItemByName(room.fname).click();
			await expect(poOmnichannel.composer.inputMessage).not.toBeVisible();
			await expect(poOmnichannel.content.btnTakeChat).toBeVisible();
		});
	});
});
