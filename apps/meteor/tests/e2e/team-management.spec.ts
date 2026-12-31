import { faker } from '@faker-js/faker';

import { Users } from './fixtures/userStates';
import { HomeTeam } from './page-objects';
import { CreateNewTeamModal, CreateNewChannelModal } from './page-objects/fragments/modals';
import { createTargetChannel, deleteTeam, isChannelMember, updatePermissions } from './utils';
import { expect, test, useSerialPage } from './utils/test';

test.use({ storageState: Users.admin.state });

test.describe('teams-management-permissions', () => {
	let poHomeTeam: HomeTeam;
	let newTeamModal: CreateNewTeamModal;

	test.beforeEach(async ({ page }) => {
		poHomeTeam = new HomeTeam(page);
		newTeamModal = new CreateNewTeamModal(page);
	});

	test.afterEach(async ({ api }) => {
		await updatePermissions(api, [
			{ _id: 'create-p', roles: ['admin', 'owner', 'moderator'] },
			{ _id: 'create-c', roles: ['admin', 'owner', 'moderator'] },
		]);
	});

	test('should not allow to create public team if user does not have the create-c permission', async ({ api }) => {
		await updatePermissions(api, [{ _id: 'create-c', roles: [] }]);
		await poHomeTeam.goto();

		await poHomeTeam.navbar.openCreate('Team');

		await expect(newTeamModal.checkboxPrivate).toBeDisabled();
		await expect(newTeamModal.checkboxPrivate).toBeChecked();
	});

	test('should not allow to create private team if user does not have the create-p permission', async ({ api }) => {
		await updatePermissions(api, [{ _id: 'create-p', roles: [] }]);
		await poHomeTeam.goto();

		await poHomeTeam.navbar.openCreate('Team');

		await expect(newTeamModal.checkboxPrivate).toBeDisabled();
		await expect(newTeamModal.checkboxPrivate).not.toBeChecked();
	});

	test('should not allow to create team if user does not have both create-p and create-c permissions', async ({ api }) => {
		await updatePermissions(api, [
			{ _id: 'create-p', roles: [] },
			{ _id: 'create-c', roles: [] },
		]);
		await poHomeTeam.goto();

		await poHomeTeam.navbar.btnCreateNew.click();
		await expect(poHomeTeam.navbar.createNewMenu).toBeVisible();
		await expect(poHomeTeam.navbar.createNewMenuItem('Team')).not.toBeVisible();
	});
});

test.describe.serial('teams-management', () => {
	let poHomeTeam: HomeTeam;
	let targetChannel: string;
	let newTeamModal: CreateNewTeamModal;
	let newChannelModal: CreateNewChannelModal;

	const targetTeam = faker.string.uuid();
	const targetTeamNonPrivate = faker.string.uuid();
	const targetTeamReadOnly = faker.string.uuid();
	const targetGroupNameInTeam = faker.string.uuid();
	const targetChannelNameInTeam = faker.string.uuid();

	test.beforeAll(async ({ api }) => {
		targetChannel = await createTargetChannel(api);
	});

	test.afterAll(async ({ api }) => {
		await updatePermissions(api, [
			{ _id: 'move-room-to-team', roles: ['admin', 'owner', 'moderator'] },
			{ _id: 'create-team-channel', roles: ['admin', 'owner', 'moderator'] },
			{ _id: 'create-team-group', roles: ['admin', 'owner', 'moderator'] },
			{ _id: 'create-c', roles: ['admin', 'owner', 'moderator'] },
			{ _id: 'create-p', roles: ['admin', 'owner', 'moderator'] },
			{ _id: 'remove-team-channel', roles: ['admin', 'owner', 'moderator'] },
			{ _id: 'delete-team-channel', roles: ['admin', 'owner', 'moderator'] },
			{ _id: 'delete-team-group', roles: ['admin', 'owner', 'moderator'] },
		]);
	});

	test.beforeEach(async ({ page }) => {
		poHomeTeam = new HomeTeam(page);
		newChannelModal = new CreateNewChannelModal(page);
	});

	test.describe(() => {
		useSerialPage((page) => new HomeTeam(page).goto());

		test('create a private team, reply in a thread and make the team read-only', async ({ page }) => {
			await test.step('should create targetTeam private', async () => {
				await poHomeTeam.navbar.createNew('Team', targetTeam, {
					private: true,
					members: ['user1'],
				});

				await expect(page).toHaveURL(`/group/${targetTeam}`);
				await poHomeTeam.toastMessage.dismissToast();
			});

			await test.step('should send hello in the targetTeam and reply in a thread', async () => {
				await poHomeTeam.content.sendMessage('hello');
				await poHomeTeam.content.openReplyInThread();
				await poHomeTeam.threadComposer.inputMessage.fill('any-reply-message');
				await page.keyboard.press('Enter');
				await expect(poHomeTeam.content.lastUserThreadMessage).toHaveText('any-reply-message');
				await poHomeTeam.btnContextualbarClose.click();
			});

			await test.step('should set targetTeam as readonly', async () => {
				await poHomeTeam.headerToolbar.openTeamInfo();
				await poHomeTeam.tabs.room.btnEdit.click();
				await poHomeTeam.tabs.editRoom.advancedSettingsAccordion.click();
				await poHomeTeam.tabs.editRoom.checkboxReadOnly.click();
				await poHomeTeam.tabs.editRoom.btnSave.click();

				await expect(poHomeTeam.content.getSystemMessageByText('set room to read-only')).toBeVisible();
			});
		});

		test('create a public team, remove a member and delete the team', async ({ page }) => {
			await test.step('should create targetTeamNonPrivate non private', async () => {
				await poHomeTeam.navbar.createNew('Team', targetTeamNonPrivate, {
					private: false,
					members: ['user1'],
				});

				await expect(page).toHaveURL(`/channel/${targetTeamNonPrivate}`);
				await poHomeTeam.toastMessage.dismissToast();
			});

			await test.step('should remove user1 from targetTeamNonPrivate', async () => {
				await poHomeTeam.headerToolbar.openMoreOptions();
				await poHomeTeam.headerToolbar.openTeamMembers();
				await poHomeTeam.tabs.members.showAllUsers();
				await poHomeTeam.tabs.members.openMemberOptionMoreActions('user1');
				await poHomeTeam.tabs.members.getMenuItemAction('Remove from team').click();
				await poHomeTeam.tabs.members.confirmRemoveUser();
				await poHomeTeam.toastMessage.dismissToast();
				await expect(poHomeTeam.tabs.members.memberOption('user1')).not.toBeVisible();
			});

			await test.step('should delete targetTeamNonPrivate', async () => {
				await poHomeTeam.headerToolbar.openTeamInfo();
				await poHomeTeam.tabs.room.deleteTeam();

				await poHomeTeam.navbar.typeSearch(targetTeamNonPrivate);
				await expect(poHomeTeam.navbar.getSearchRoomByName(targetTeamNonPrivate)).not.toBeVisible();
				await page.keyboard.press('Escape');
			});
		});

		test('create a read-only team and reject a duplicate team name', async ({ page }) => {
			await test.step('should create targetTeamReadOnly readonly', async () => {
				await poHomeTeam.navbar.createNew('Team', targetTeamReadOnly, {
					readOnly: true,
					members: ['user1'],
				});

				await expect(page).toHaveURL(`/group/${targetTeamReadOnly}`);
				await expect(poHomeTeam.composer.readOnlyFooter).toBeVisible();
			});

			await test.step('should throw validation error if team name already exists', async () => {
				newTeamModal = new CreateNewTeamModal(page);
				await poHomeTeam.navbar.createNew('Team', targetTeam);
				await expect(newTeamModal.inputName).toHaveAttribute('aria-invalid', 'true');
			});
		});
	});

	const teamRooms = [
		{ type: 'private group', name: targetGroupNameInTeam, permission: 'delete-team-group', otherPermission: 'delete-team-channel' },
		{ type: 'public channel', name: targetChannelNameInTeam, permission: 'delete-team-channel', otherPermission: 'delete-team-group' },
	];

	test.describe(() => {
		test.beforeAll(async ({ api }) => {
			await updatePermissions(api, [
				{ _id: 'move-room-to-team', roles: ['moderator'] },
				{ _id: 'create-team-channel', roles: ['moderator'] },
				{ _id: 'create-team-group', roles: ['moderator'] },
			]);
		});
		useSerialPage(async (page) => {
			const team = new HomeTeam(page);
			await team.gotoGroup(targetTeam);
			await team.headerToolbar.openTeamChannels();
		});

		test('cannot move or create rooms without the corresponding permissions', async () => {
			await poHomeTeam.tabs.channels.waitForDisplay();
			await expect(poHomeTeam.tabs.channels.btnAddExisting).not.toBeVisible();
			await expect(poHomeTeam.tabs.channels.btnCreateNew).not.toBeVisible();
		});

		test.describe('with create-team-channel permission only', () => {
			test.beforeAll(async ({ api }) => {
				await updatePermissions(api, [
					{ _id: 'create-team-channel', roles: ['admin'] },
					{ _id: 'create-team-group', roles: ['moderator'] },
				]);
			});

			test('should allow creating a channel in a team if user has the create-team-channel permission, but not the create-team-group permission', async ({
				api,
			}) => {
				await expect(poHomeTeam.tabs.channels.btnCreateNew).toBeVisible();
				await poHomeTeam.tabs.channels.btnCreateNew.click();

				await newChannelModal.inputName.fill(targetChannelNameInTeam);
				await expect(newChannelModal.checkboxPrivate).not.toBeChecked();
				await expect(newChannelModal.checkboxPrivate).toBeDisabled();
				await newChannelModal.btnCreate.click();

				await expect(poHomeTeam.tabs.channels.channelsList).toContainText(targetChannelNameInTeam);
				await updatePermissions(api, [{ _id: 'create-team-channel', roles: ['moderator'] }]);
				await expect(poHomeTeam.tabs.channels.btnCreateNew).toBeHidden();
			});
		});

		test.describe('with create-team-group permission only', () => {
			test.beforeAll(async ({ api }) => {
				await updatePermissions(api, [
					{ _id: 'create-team-group', roles: ['admin'] },
					{ _id: 'create-team-channel', roles: ['moderator'] },
				]);
			});

			test('should allow creating a group in a team if user has the create-team-group permission, but not the create-team-channel permission', async () => {
				await expect(poHomeTeam.tabs.channels.btnCreateNew).toBeVisible();
				await poHomeTeam.tabs.channels.btnCreateNew.click();

				await newChannelModal.inputName.fill(targetGroupNameInTeam);
				const { checkboxPrivate } = newChannelModal;
				await expect(checkboxPrivate).toBeChecked();
				await expect(checkboxPrivate).toBeDisabled();
				await newChannelModal.btnCreate.click();

				await expect(poHomeTeam.tabs.channels.channelsList).toContainText(targetGroupNameInTeam);
			});
		});

		test('can move a channel into a team but cannot remove rooms without remove-team-channel permission', async ({ api, page }) => {
			await updatePermissions(api, [
				{ _id: 'move-room-to-team', roles: ['owner'] },
				{ _id: 'remove-team-channel', roles: ['moderator'] },
			]);
			await poHomeTeam.gotoGroup(targetTeam);
			await poHomeTeam.headerToolbar.openTeamChannels();

			const { channels } = poHomeTeam.tabs;
			await expect(channels.btnAddExisting).toBeVisible();
			await channels.addExistingChannel(targetChannel);
			await expect(channels.channelsList).toContainText(targetChannel);

			for (const { type, name } of teamRooms) {
				await test.step(`check the ${type} menu`, async () => {
					await channels.openChannelOptionMoreActions(name);
					const menu = page.getByRole('menu', { exact: true });
					await expect(menu).toBeVisible();
					await expect(menu.getByRole('menuitem', { name: 'Remove from team' })).not.toBeVisible();
					await page.keyboard.press('Escape');
					await expect(menu).toBeHidden();
				});
			}
		});
	});

	test('can remove rooms but cannot delete them without the corresponding delete permission', async ({ api, page }) => {
		await updatePermissions(api, [
			{ _id: 'remove-team-channel', roles: ['owner'] },
			{ _id: 'delete-team-channel', roles: ['moderator'] },
			{ _id: 'delete-team-group', roles: ['moderator'] },
		]);

		await test.step('navigate from the channel header to its team using the keyboard', async () => {
			await poHomeTeam.gotoChannel(targetChannel);
			await poHomeTeam.getBtnOpenRoomInfo(targetChannel).focus();
			await expect(poHomeTeam.getBtnOpenRoomInfo(targetChannel)).toBeFocused();
			await page.keyboard.press('Shift+Tab');
			await page.keyboard.press('Shift+Tab');
			await page.keyboard.press('Space');

			await expect(page).toHaveURL(`/group/${targetTeam}`);
		});
		await poHomeTeam.headerToolbar.openTeamChannels();

		const { channels } = poHomeTeam.tabs;
		for (const { type, name } of teamRooms) {
			await test.step(`remove the ${type}`, async () => {
				await channels.openChannelOptionMoreActions(name);
				const remove = page.getByRole('menu', { exact: true }).getByRole('menuitem', { name: 'Remove from team' });
				await expect(remove).toBeVisible();
				await expect(page.getByRole('menu', { exact: true }).getByRole('menuitem', { name: 'Delete' })).not.toBeVisible();
				await remove.click();
				await channels.confirmRemoveChannel();
				await expect(channels.channelsList).not.toContainText(name);
			});
		}
	});

	teamRooms.forEach(({ type, name, permission, otherPermission }) => {
		test(`can delete a ${type} with ${permission}`, async ({ api, page }) => {
			const [info] = await Promise.all([
				api.get('/rooms.info', { roomName: name }),
				updatePermissions(api, [
					{ _id: permission, roles: ['owner'] },
					{ _id: otherPermission, roles: ['moderator'] },
				]),
			]);
			await expect(info).toBeOK();
			const { room } = await info.json();
			await expect(await api.post('/teams.addRooms', { teamName: targetTeam, rooms: [room._id] })).toBeOK();

			await poHomeTeam.gotoGroup(targetTeam);
			await poHomeTeam.headerToolbar.openTeamChannels();
			await expect(poHomeTeam.tabs.channels.channelsList).toContainText(name);
			await poHomeTeam.tabs.channels.openChannelOptionMoreActions(name);
			const deleteItem = page.getByRole('menu', { exact: true }).getByRole('menuitem', { name: 'Delete' });
			await expect(deleteItem).toBeVisible();
			await deleteItem.click();
			await poHomeTeam.tabs.channels.confirmDeleteRoom();
			await poHomeTeam.toastMessage.dismissToast();

			await poHomeTeam.sidebar.getFilterItemByName(targetTeam).click();
			await poHomeTeam.content.waitForChannel();
			await poHomeTeam.headerToolbar.openTeamChannels();
			await expect(poHomeTeam.tabs.channels.channelsList).toContainText(targetChannel);
			await expect(poHomeTeam.tabs.channels.channelsList).not.toContainText(name);
		});
	});

	test('remove the last channel, let a member leave and convert the team to a channel', async ({ api, browser, page }) => {
		await updatePermissions(api, [{ _id: 'remove-team-channel', roles: ['owner'] }]);
		const user1Page = await browser.newPage({ storageState: Users.user1.state });
		const user1Channel = new HomeTeam(user1Page);
		await Promise.all([
			user1Channel.gotoGroup(targetTeam).then(() => user1Channel.headerToolbar.openTeamInfo()),
			poHomeTeam.gotoGroup(targetTeam),
		]);

		await test.step('remove the last channel from the team', async () => {
			await poHomeTeam.headerToolbar.openTeamChannels();
			await poHomeTeam.tabs.channels.openChannelOptionMoreActions(targetChannel);
			await page.getByRole('menu', { exact: true }).getByRole('menuitem', { name: 'Remove from team' }).click();
			await poHomeTeam.tabs.channels.confirmRemoveChannel();
			await expect(poHomeTeam.tabs.channels.channelsList).not.toBeVisible();
			await poHomeTeam.toastMessage.dismissToast('error');
		});

		await user1Channel.tabs.room.leaveRoom();
		await user1Page.close();
		await poHomeTeam.headerToolbar.openMoreOptions();
		await poHomeTeam.headerToolbar.openTeamMembers();
		await poHomeTeam.tabs.members.showAllUsers();
		await expect(poHomeTeam.tabs.members.memberOption('user1')).not.toBeVisible();

		await poHomeTeam.headerToolbar.openTeamInfo();
		await poHomeTeam.tabs.room.convertIntoChannel();

		// TODO: improve this locator and check the action reactivity
		await expect(poHomeTeam.content.getSystemMessageByText(`converted #${targetTeam} to channel`)).toBeVisible();
	});
});

test.describe('teams-management-remove-member-channel-selection', () => {
	let poHomeTeam: HomeTeam;

	const targetTeamWithChannels = faker.string.uuid();
	let selectedChannel: string;
	let unselectedChannel: string;

	test.beforeAll(async ({ api }) => {
		const teamResponse = await api.post('/teams.create', { name: targetTeamWithChannels, type: 1, members: ['user1'] });
		await expect(teamResponse).toBeOK();
		const { team } = await teamResponse.json();

		[selectedChannel, unselectedChannel] = await Promise.all([
			createTargetChannel(api, { members: ['user1'], extraData: { teamId: team._id } }),
			createTargetChannel(api, { members: ['user1'], extraData: { teamId: team._id } }),
		]);
	});

	test.afterAll(async ({ api }) => {
		await deleteTeam(api, targetTeamWithChannels);
	});

	test.beforeEach(async ({ page }) => {
		poHomeTeam = new HomeTeam(page);
	});

	test('should load the channel selection modal when removing a member that belongs to team channels', async ({ api }) => {
		const [selected, unselected] = await Promise.all([
			isChannelMember(api, selectedChannel, 'user1'),
			isChannelMember(api, unselectedChannel, 'user1'),
			poHomeTeam.gotoGroup(targetTeamWithChannels),
		]);
		expect(selected).toBe(true);
		expect(unselected).toBe(true);
		await poHomeTeam.headerToolbar.openMoreOptions();
		await poHomeTeam.headerToolbar.openTeamMembers();
		await poHomeTeam.tabs.members.showAllUsers();
		await poHomeTeam.tabs.members.openMemberOptionMoreActions('user1');
		await poHomeTeam.tabs.members.getMenuItemAction('Remove from team').click();

		await poHomeTeam.tabs.members.removeTeamMemberModal.waitForDisplay();
		await expect(poHomeTeam.tabs.members.removeTeamMemberModal.description).toBeVisible();
		await expect(poHomeTeam.tabs.members.removeTeamMemberModal.channel(selectedChannel)).toBeVisible();
		await expect(poHomeTeam.tabs.members.removeTeamMemberModal.channel(unselectedChannel)).toBeVisible();

		await poHomeTeam.tabs.members.removeTeamMemberModal.selectChannel(selectedChannel);
		await expect(poHomeTeam.tabs.members.removeTeamMemberModal.channelCheckbox(selectedChannel)).toBeChecked();
		await expect(poHomeTeam.tabs.members.removeTeamMemberModal.channelCheckbox(unselectedChannel)).not.toBeChecked();

		await poHomeTeam.tabs.members.removeTeamMemberModal.continue();
		await poHomeTeam.tabs.members.confirmRemoveUser();

		await expect(poHomeTeam.tabs.members.memberOption('user1')).not.toBeVisible();
		await expect.poll(() => isChannelMember(api, selectedChannel, 'user1')).toBe(false);
		expect(await isChannelMember(api, unselectedChannel, 'user1')).toBe(true);
	});
});
