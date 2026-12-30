import { faker } from '@faker-js/faker';

import { IS_EE } from '../config/constants';
import { Users } from '../fixtures/userStates';
import { OmnichannelContactCenterChats } from '../page-objects/omnichannel';
import { setSettingValueById } from '../utils';
import { createAgent, makeAgentAvailable } from '../utils/omnichannel/agents';
import { addAgentToDepartment, createDepartment } from '../utils/omnichannel/departments';
import { createConversation, updateRoom } from '../utils/omnichannel/rooms';
import { createTag } from '../utils/omnichannel/tags';
import { createOrUpdateUnit } from '../utils/omnichannel/units';
import { test, expect } from '../utils/test';

const visitorPrefix = faker.string.uuid();
const visitorA = `${visitorPrefix}-A`;
const visitorB = `${visitorPrefix}-B`;
const visitorC = `${visitorPrefix}-C`;

test.skip(!IS_EE, 'OC - Contact center Filters > Enterprise Only');

test.use({ storageState: Users.admin.state });

test.describe('OC - Contact Center', () => {
	let departments: Awaited<ReturnType<typeof createDepartment>>[];
	let conversations: Awaited<ReturnType<typeof createConversation>>[];
	let agents: Awaited<ReturnType<typeof createAgent>>[];
	let tagA: Awaited<ReturnType<typeof createTag>>;
	let tagB: Awaited<ReturnType<typeof createTag>>;
	let units: Awaited<ReturnType<typeof createOrUpdateUnit>>[];

	// Allow manual on hold
	test.beforeAll(async ({ api }) => {
		const responses = await Promise.all([
			api.post('/settings/Livechat_allow_manual_on_hold', { value: true }),
			api.post('/settings/Livechat_allow_manual_on_hold_upon_agent_engagement_only', { value: false }),
		]);
		responses.forEach((res) => expect(res.status()).toBe(200));
	});

	// Create departments
	test.beforeAll(async ({ api }) => {
		departments = await Promise.all([createDepartment(api), createDepartment(api)]);
	});

	// Create agents
	test.beforeAll(async ({ api }) => {
		agents = await Promise.all([createAgent(api, 'user1'), createAgent(api, 'user2')]);

		const agentsStatuses = await Promise.all(agents.map(({ data: agent }) => makeAgentAvailable(api, agent._id)));

		agentsStatuses.forEach((res) => expect(res.status()).toBe(200));
	});

	// Add agents to departments
	test.beforeAll(async ({ api }) => {
		const [departmentA, departmentB] = departments.map(({ data }) => data);

		const promises = await Promise.all([
			addAgentToDepartment(api, { department: departmentA, agentId: 'user1' }),
			addAgentToDepartment(api, { department: departmentB, agentId: 'user2' }),
		]);

		promises.forEach((res) => expect(res.status()).toBe(200));
	});

	// Create tags
	test.beforeAll(async ({ api }) => {
		tagA = await createTag(api);
		tagB = await createTag(api);

		[tagA, tagB].forEach((res) => expect(res.response.status()).toBe(200));
	});

	// Create unit
	test.beforeAll(async ({ api }) => {
		const [departmentA, departmentB] = departments.map((dep) => dep.data);
		units = await Promise.all([
			createOrUpdateUnit(api, {
				monitors: [{ monitorId: 'user1', username: 'user1' }],
				departments: [{ departmentId: departmentA._id }],
			}),
			createOrUpdateUnit(api, {
				monitors: [{ monitorId: 'user2', username: 'user2' }],
				departments: [{ departmentId: departmentB._id }],
			}),
		]);
		units.forEach((res) => expect(res.response.status()).toBe(200));
	});

	// Create rooms
	test.beforeAll(async ({ api }) => {
		const [departmentA, departmentB] = departments.map(({ data }) => data);

		conversations = await Promise.all([
			createConversation(api, {
				visitorName: visitorA,
				visitorToken: visitorA,
				agentId: `user1`,
				departmentId: departmentA._id,
			}),
			createConversation(api, {
				visitorName: visitorB,
				visitorToken: visitorB,
				agentId: `user2`,
				departmentId: departmentB._id,
			}),
			createConversation(api, {
				visitorName: visitorC,
				visitorToken: visitorC,
			}),
		]);

		const [conversationA, conversationB] = conversations.map(({ data }) => data);

		await Promise.all([
			updateRoom(api, {
				roomId: conversationA.room._id,
				visitorId: conversationA.visitor._id,
				tags: [tagA.data.name],
			}),
			updateRoom(api, {
				roomId: conversationB.room._id,
				visitorId: conversationB.visitor._id,
				tags: [tagB.data.name],
			}),
		]);
		await setSettingValueById(api, 'Omnichannel_enable_department_removal', true);
	});

	test.afterAll(async ({ api }) => {
		await Promise.all([
			// Delete conversations
			...conversations.map((conversation) => conversation.delete()),
			// Delete departments
			...departments.map((department) => department.delete()),
			// Delete agents
			...agents.map((agent) => agent.delete()),
			// Delete tags
			...[tagA, tagB].map((tag) => tag.delete()),
			// Delete units
			...units.map((unit) => unit.delete()),
			// Reset setting
			api.post('/settings/Livechat_allow_manual_on_hold', { value: false }),
			api.post('/settings/Livechat_allow_manual_on_hold_upon_agent_engagement_only', { value: true }),
		]);
		await setSettingValueById(api, 'Omnichannel_enable_department_removal', false);
	});

	// Change conversation A to on hold and close conversation C
	test.beforeAll(async ({ api }) => {
		const [conversationA, , conversationC] = conversations.map(({ data }) => data);

		const statesPromises = await Promise.all([
			api.post('/livechat/room.onHold', { roomId: conversationA.room._id }),
			api.post('/livechat/room.close', {
				rid: conversationC.room._id,
				token: visitorC,
			}),
		]);

		statesPromises.forEach((res) => expect(res.status()).toBe(200));
	});

	test('OC - Contact Center - Filter rooms by status and unit', async ({ api }) => {
		const [onHold, open, closed] = conversations.map(({ data }) => data.room._id);
		const [unitA, unitB] = units.map(({ data }) => data._id);

		const expectOnlyRoom = async (filters: Record<string, string | boolean>, roomId: string) => {
			const response = await api.get('/livechat/rooms', { roomName: visitorPrefix, ...filters });
			await expect(response).toBeOK();
			const { rooms } = await response.json();
			expect(rooms, JSON.stringify(filters)).toMatchObject([{ _id: roomId }]);
		};

		await expectOnlyRoom({ open: false }, closed);
		await expectOnlyRoom({ open: true, onhold: false, queued: false }, open);
		await expectOnlyRoom({ open: true, onhold: true, queued: false }, onHold);
		await expectOnlyRoom({ 'units[]': unitA }, onHold);
		await expectOnlyRoom({ 'units[]': unitB }, open);
	});

	test('OC - Contact Center - Filters', async ({ page }) => {
		const chats = new OmnichannelContactCenterChats(page);
		await chats.goto();

		const rowA = chats.table.findRowByName(visitorA);
		const rowB = chats.table.findRowByName(visitorB);
		const rowC = chats.table.findRowByName(visitorC);

		await test.step('Search by guest and remove the search chip', async () => {
			await expect(rowB).toBeVisible();
			await chats.search(visitorA);
			await expect(rowB).toBeHidden();
			await expect(rowA).toBeVisible();
			await chats.btnSearchChip(visitorA).click();
			await expect(chats.inputSearch).toHaveValue('');
			await expect(rowB).toBeVisible();
			await expect(rowC).toBeVisible();
		});

		await test.step('Show chats matching either selected tag', async () => {
			await chats.btnFilters.click();
			await chats.filters.selectTag(tagA.data.name);
			await chats.filters.selectTag(tagB.data.name);
			await chats.filters.btnApply.click();
			await expect(rowC).toBeHidden();
			await expect(rowA).toBeVisible();
			await expect(rowB).toBeVisible();
		});

		await test.step('Deselect one tag and keep the other', async () => {
			await chats.filters.removeTag(tagA.data.name);
			await chats.filters.btnApply.click();
			await expect(rowA).toBeHidden();
			await expect(rowB).toBeVisible();
			await expect(rowC).toBeHidden();
		});
	});

	test('OC - Contact Center - Clear all applied Filters', async ({ page }) => {
		const chats = new OmnichannelContactCenterChats(page);
		const [departmentA, departmentB] = departments.map(({ data }) => data.name);
		const unit = units[0].data.name;
		await chats.goto();

		await test.step('Apply the filters together and show their chips', async () => {
			await expect(chats.table.findRowByName(visitorB)).toBeVisible();
			await chats.btnFilters.click();
			await chats.filters.selectServedBy('user1');
			await chats.filters.selectServedBy('user2');
			await chats.filters.selectStatus('On hold');
			await chats.filters.selectDepartment(departmentA);
			await chats.filters.selectDepartment(departmentB);
			await chats.filters.selectTag(tagA.data.name);
			await chats.filters.selectUnit(unit);
			await chats.filters.btnApply.click();
			await expect(chats.btnServedByChip('user1, user2')).toBeVisible();
			await expect(chats.btnStatusChip('On hold')).toBeVisible();
			await expect(chats.btnDepartmentChip(`${departmentA}, ${departmentB}`)).toBeVisible();
			await expect(chats.btnTagsChip(tagA.data.name)).toBeVisible();
			await expect(chats.btnUnitsChip(unit)).toBeVisible();
			await expect(chats.table.findRowByName(visitorB)).toBeHidden();
			await expect(chats.table.findRowByName(visitorC)).toBeHidden();
			await expect(chats.table.findRowByName(visitorA)).toBeVisible();
		});

		await test.step('Clear all filters and restore the three chats', async () => {
			await chats.filters.btnClearFilters.click();
			await expect(chats.filters.btnClearFilters).toBeDisabled();
			await expect(chats.table.findRowByName(visitorA)).toBeVisible();
			await expect(chats.table.findRowByName(visitorB)).toBeVisible();
			await expect(chats.table.findRowByName(visitorC)).toBeVisible();
		});

		await test.step('Close the filter panel', async () => {
			await chats.filters.close();
			await expect(chats.btnFilters).toBeVisible();
			await expect(chats.filters.btnClearFilters).toBeHidden();
		});
	});
});
