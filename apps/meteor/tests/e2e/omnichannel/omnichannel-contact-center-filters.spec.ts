import type { Locator } from '@playwright/test';

import { createFakeVisitor } from '../../mocks/data';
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

// Distinct prefixes keep partial guest searches from matching another fixture.
const visitorA = `visitorA_${createFakeVisitor().name}`;
const visitorB = `visitorB_${createFakeVisitor().name}`;
const visitorC = `visitorC_${createFakeVisitor().name}`;

test.skip(!IS_EE, 'OC - Contact center Filters > Enterprise Only');

test.use({ storageState: Users.admin.state });

test.describe('OC - Contact Center', () => {
	let departments: Awaited<ReturnType<typeof createDepartment>>[];
	let conversations: Awaited<ReturnType<typeof createConversation>>[];
	let agents: Awaited<ReturnType<typeof createAgent>>[];
	let tagA: Awaited<ReturnType<typeof createTag>>;
	let tagB: Awaited<ReturnType<typeof createTag>>;
	let units: Awaited<ReturnType<typeof createOrUpdateUnit>>[];
	let poOmniChats: OmnichannelContactCenterChats;

	// Read the three fixture names together so a loading table cannot satisfy an exclusion.
	const expectVisitors = async (...expected: string[]) => {
		const names = poOmniChats.table.visitorNames([visitorA, visitorB, visitorC]);
		await expect.poll(async () => (await names.allTextContents()).sort(), { intervals: [100] }).toEqual(expected.sort());
	};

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
		agents = await Promise.all([createAgent(api, 'user1'), createAgent(api, 'user2'), createAgent(api, 'user3')]);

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
				agentId: 'user3',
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

	test.beforeEach(async ({ page }) => {
		poOmniChats = new OmnichannelContactCenterChats(page);
	});

	test('OC - Contact Center - Filters', async ({ page }) => {
		const [departmentA, departmentB] = departments.map(({ data }) => data);
		const [unitA, unitB] = units.map((unit) => unit.data);
		const { filters } = poOmniChats;

		await page.clock.install();
		await poOmniChats.goto();

		// Advance the ChatsTable debounce for the repeated filter changes. The guest search runs at normal speed.
		const clickAndExpectVisitors = async (button: Locator, ...expected: string[]) => {
			await button.click();
			await page.clock.fastForward(500);
			await expectVisitors(...expected);
		};
		const applyAndExpectVisitors = (...expected: string[]) => clickAndExpectVisitors(filters.btnApply, ...expected);
		const clearChip = (chip: Locator) => clickAndExpectVisitors(chip, visitorA, visitorB, visitorC);

		await test.step('expect to filter by guest', async () => {
			await expectVisitors(visitorA, visitorB, visitorC);
			await poOmniChats.search(visitorA);
			await expectVisitors(visitorA);
			await expect(poOmniChats.btnSearchChip(visitorA)).toBeVisible();
			await poOmniChats.clearSearch();
			await expectVisitors(visitorA, visitorB, visitorC);

			await poOmniChats.search(visitorB);
			await expectVisitors(visitorB);
			await poOmniChats.btnSearchChip(visitorB).click();
			await expectVisitors(visitorA, visitorB, visitorC);
			await expect(poOmniChats.inputSearch).toHaveValue('');
		});

		await test.step('expect to filter by Served By', async () => {
			await poOmniChats.btnFilters.click();
			await filters.selectServedBy('user1');
			await applyAndExpectVisitors(visitorA);
			await expect(poOmniChats.btnServedByChip('user1')).toBeVisible();

			await filters.selectServedBy('user2');
			await applyAndExpectVisitors(visitorA, visitorB);
			await clearChip(poOmniChats.btnServedByChip('user1, user2'));

			await filters.selectServedBy('user2');
			await applyAndExpectVisitors(visitorB);
			await clearChip(poOmniChats.btnServedByChip('user2'));
		});

		await test.step('expect to filter by status', async () => {
			await filters.selectStatus('Closed');
			await applyAndExpectVisitors(visitorC);
			await expect(poOmniChats.btnStatusChip('Closed')).toBeVisible();

			await filters.selectStatus('Open');
			await applyAndExpectVisitors(visitorB);
			await expect(poOmniChats.btnStatusChip('Open')).toBeVisible();

			await filters.selectStatus('All');
			await applyAndExpectVisitors(visitorA, visitorB, visitorC);
			await expect(poOmniChats.btnStatusChip('Open')).toBeHidden();

			await filters.selectStatus('On hold');
			await applyAndExpectVisitors(visitorA);
			await clearChip(poOmniChats.btnStatusChip('On hold'));
		});

		await test.step('expect to filter by department', async () => {
			await filters.selectDepartment(departmentA.name);
			await applyAndExpectVisitors(visitorA);
			await expect(poOmniChats.btnDepartmentChip(departmentA.name)).toBeVisible();

			await filters.selectDepartment(departmentB.name);
			await applyAndExpectVisitors(visitorA, visitorB);
			await clearChip(poOmniChats.btnDepartmentChip(`${departmentA.name}, ${departmentB.name}`));

			await filters.selectDepartment(departmentB.name);
			await applyAndExpectVisitors(visitorB);
			await clearChip(poOmniChats.btnDepartmentChip(departmentB.name));
		});

		await test.step('expect to filter by tags', async () => {
			await filters.selectTag(tagA.data.name);
			await applyAndExpectVisitors(visitorA);

			await filters.selectTag(tagB.data.name);
			await applyAndExpectVisitors(visitorA, visitorB);

			await filters.removeTag(tagA.data.name);
			await applyAndExpectVisitors(visitorB);
			await filters.removeTag(tagB.data.name);
			await applyAndExpectVisitors(visitorA, visitorB, visitorC);

			await filters.selectTag(tagB.data.name);
			await applyAndExpectVisitors(visitorB);
			await clearChip(poOmniChats.btnTagsChip(tagB.data.name));
		});

		await test.step('expect to filter by units', async () => {
			await filters.selectUnit(unitA.name);
			await applyAndExpectVisitors(visitorA);
			await clearChip(poOmniChats.btnUnitsChip(unitA.name));

			// Removing a unit must leave the department filter in effect.
			await filters.selectDepartment(departmentA.name);
			await filters.selectDepartment(departmentB.name);
			await filters.selectUnit(unitB.name);
			await applyAndExpectVisitors(visitorB);
			await clickAndExpectVisitors(poOmniChats.btnUnitsChip(unitB.name), visitorA, visitorB);
			await clearChip(poOmniChats.btnDepartmentChip(`${departmentA.name}, ${departmentB.name}`));
		});
	});

	test('OC - Contact Center - Clear all applied Filters', async () => {
		const [departmentA] = departments.map(({ data }) => data);
		const [unitA] = units.map((unit) => unit.data);
		await poOmniChats.goto();

		await test.step('expect to display result as per applied filters ', async () => {
			await expectVisitors(visitorA, visitorB, visitorC);
			await poOmniChats.btnFilters.click();
			await poOmniChats.filters.selectServedBy('user1');
			await poOmniChats.filters.selectStatus('On hold');
			await poOmniChats.filters.selectDepartment(departmentA.name);
			await poOmniChats.filters.selectTag(tagA.data.name);
			await poOmniChats.filters.selectUnit(unitA.name);
			await poOmniChats.filters.btnApply.click();
			await expect(poOmniChats.btnServedByChip('user1')).toBeVisible();
			await expect(poOmniChats.btnStatusChip('On hold')).toBeVisible();
			await expect(poOmniChats.btnDepartmentChip(departmentA.name)).toBeVisible();
			await expect(poOmniChats.btnTagsChip(tagA.data.name)).toBeVisible();
			await expect(poOmniChats.btnUnitsChip(unitA.name)).toBeVisible();
			await expectVisitors(visitorA);
		});

		await test.step('expect to clear all filters ', async () => {
			await poOmniChats.filters.btnClearFilters.click();
			await expect(poOmniChats.filters.btnClearFilters).toBeDisabled();
			await expectVisitors(visitorA, visitorB, visitorC);
		});
	});

	test('OC - Contact Center - Close contextual bar with filter screen', async () => {
		await poOmniChats.goto();
		await test.step('expect to close filters contextual bar ', async () => {
			await poOmniChats.btnFilters.click();
			await poOmniChats.filters.close();
			await expect(poOmniChats.btnFilters).toBeVisible();
			await expect(poOmniChats.filters.btnClearFilters).not.toBeVisible();
		});
	});
});
