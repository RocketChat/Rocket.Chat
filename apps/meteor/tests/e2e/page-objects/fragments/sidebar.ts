import type { Locator, Page } from '@playwright/test';

import { MenuOptions, MenuMoveTo } from './menu';
import { DeleteCategoryModal, ManageCategoryModal, CreateNewCategoryModal } from './modals';
import { expect } from '../../utils/test';

export abstract class Sidebar {
	constructor(protected root: Locator) {}

	get btnClose(): Locator {
		return this.root.getByRole('button', { name: 'Close' });
	}

	waitForDismissal() {
		return expect(this.root).not.toBeVisible();
	}

	waitForDisplay() {
		return expect(this.root).toBeVisible();
	}
}

export class RoomSidebar extends Sidebar {
	readonly menuOptions: MenuOptions;

	readonly menuMoveTo: MenuMoveTo;

	readonly modals: {
		deleteCategory: DeleteCategoryModal;
		manageCategory: ManageCategoryModal;
		createCategory: CreateNewCategoryModal;
	};

	constructor(protected page: Page) {
		super(page.getByRole('navigation', { name: 'Sidebar' }));
		this.modals = {
			deleteCategory: new DeleteCategoryModal(page),
			manageCategory: new ManageCategoryModal(page),
			createCategory: new CreateNewCategoryModal(page),
		};
		this.menuOptions = new MenuOptions(page);
		this.menuMoveTo = new MenuMoveTo(page);
	}

	get inboxHeading(): Locator {
		return this.root.getByRole('heading', { name: 'Inbox' });
	}

	get btnSearchRooms(): Locator {
		return this.root.getByRole('button', { name: 'Search rooms' });
	}

	get inputSearchRooms(): Locator {
		return this.root.getByRole('textbox', { name: 'Search rooms' });
	}

	get searchNoResults(): Locator {
		return this.root.getByRole('group', { name: 'No results found' });
	}

	get teamsHeading(): Locator {
		return this.root.getByRole('heading', { name: 'Teams', level: 2, exact: true });
	}

	get teamsList(): Locator {
		return this.root.getByRole('list', { name: 'Teams', exact: true });
	}

	get btnSearchTeams(): Locator {
		return this.root.getByRole('button', { name: 'Search teams and rooms' });
	}

	get inputSearchTeams(): Locator {
		return this.root.getByRole('textbox', { name: 'Search teams and rooms' });
	}

	getTeamRoomLink(name: string): Locator {
		return this.teamsList.locator(this.getRoomLink(name));
	}

	getTeamToggle(name: string): Locator {
		return this.getCollapseGroupByName(name).getByRole('button', { name });
	}

	async selectTeamMenuItem(teamName: string, item: string): Promise<void> {
		const team = this.getCollapseGroupByName(teamName);
		await team.hover();
		await team.getByRole('button', { name: 'Options', exact: true }).click();
		await this.menuOptions.getCheckboxItem(item).click();
	}

	async getTeamOrder(): Promise<string[]> {
		const labels = await this.teamsList
			.getByRole('listitem', { name: /^(Collapse|Expand) / })
			.evaluateAll((items) => items.map((item) => item.getAttribute('aria-label') ?? ''));

		return labels.map((label) => label.replace(/^(Collapse|Expand) /, ''));
	}

	async dragTeamAbove(teamName: string, targetName: string): Promise<void> {
		await this.dragWithPointer(this.getTeamToggle(teamName), this.getTeamToggle(targetName), 'top');
	}

	get teamCollabFilters(): Locator {
		return this.root.getByRole('tablist', { name: 'Team collaboration filters' });
	}

	get omnichannelFilters(): Locator {
		return this.root.getByRole('tablist', { name: 'Omnichannel filters' });
	}

	get allTeamCollabFilter(): Locator {
		return this.teamCollabFilters.getByRole('tab', { name: 'All' });
	}

	get favoritesTeamCollabFilter(): Locator {
		return this.teamCollabFilters.getByRole('tab', { name: 'Favorites' });
	}

	get discussionsTeamCollabFilter(): Locator {
		return this.teamCollabFilters.getByRole('tab', { name: 'Discussions' });
	}

	get channelsList(): Locator {
		// TODO: fix this filter, workaround due to virtuoso
		// return this.sidebar.getByRole('list', { name: 'Channels' }).filter({ has: this.page.getByRole('listitem') });
		return this.root.getByTestId('virtuoso-item-list');
	}

	/** The whole row, so tests reach the badges, avatar, preview and menu that sit beside the room link. */
	getSidebarItemByName(name: string) {
		return this.channelsList.getByRole('listitem').filter({ has: this.getRoomLink(name) });
	}

	getSidebarItemLinkByName(name: string) {
		return this.channelsList.locator(this.getRoomLink(name));
	}

	private getRoomLink(name: string) {
		return this.page.getByRole('link', { name }).filter({ has: this.page.getByText(name, { exact: true }) });
	}

	getFilterItemByName(name: string): Locator {
		return this.root.getByRole('link', { name }).filter({ has: this.page.getByText(name, { exact: true }) });
	}

	getSidebarListItem(name: string): Locator {
		return this.root.getByRole('listitem').filter({ has: this.page.getByText(name, { exact: true }) });
	}

	get firstCollapser(): Locator {
		return this.channelsList.getByRole('listitem').first().getByRole('button').first();
	}

	get teamsCollapser(): Locator {
		return this.root.getByRole('group', { name: 'Collapse Teams' }).first();
	}

	get channelsCollapser(): Locator {
		return this.channelsList.getByRole('group', { name: 'Collapse Channels' });
	}

	get directMessagesCollapser(): Locator {
		return this.channelsList.getByRole('group', { name: 'Collapse Direct messages' });
	}

	get firstChannelFromList(): Locator {
		return this.channelsList.getByRole('listitem').first();
	}

	async markItemAsUnread(item: Locator): Promise<void> {
		await item.hover();
		await item.getByRole('link').focus();
		await item.getByRole('button', { name: 'Options', exact: true }).click();
		await this.page.getByRole('menuitem', { name: 'Mark unread' }).click();
	}

	getCollapseGroupByName(name: string): Locator {
		const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
		return this.root.getByRole('listitem', { name: new RegExp(`^(Collapse|Expand) ${escapedName}$`) });
	}

	getItemUnreadBadge(item: Locator): Locator {
		return item.getByRole('status', { name: 'unread' });
	}

	getBadgeIndicator(name: string, title: string): Locator {
		return this.getSidebarItemByName(name).getByTitle(title);
	}

	async selectPriority(name: string, priority: string) {
		const sidebarItem = this.getSidebarItemByName(name);
		await sidebarItem.hover();
		await sidebarItem.getByRole('link').focus();
		await sidebarItem.getByRole('button', { name: 'Options', exact: true }).click();
		await this.page.getByRole('menuitem', { name: priority }).click();
	}

	getSidebarListItemByName(name: string): Locator {
		return this.getSidebarItemByName(name);
	}

	getCategoryCollapser(name: string): Locator {
		return this.root.getByRole('listitem', { name: `Collapse ${name}`, exact: true }).first();
	}

	getNonCollapsibleCategory(name: string): Locator {
		return this.root
			.getByRole('listitem', { name, exact: true })
			.filter({ has: this.page.getByRole('button', { name, exact: true, disabled: true }) });
	}

	getCategoryKebab(name: string): Locator {
		return this.getCategoryCollapser(name).getByRole('button', { name: 'Options', exact: true });
	}

	async openCategoryMenu(name: string): Promise<void> {
		await this.getCategoryCollapser(name).hover();
		await this.getCategoryKebab(name).click();
	}

	async renameCategory(name: string, newName: string): Promise<void> {
		await this.openCategoryMenu(name);
		await this.page.getByRole('menuitemcheckbox', { name: 'Manage', exact: true }).click();
		await this.modals.manageCategory.rename(newName);
	}

	async deleteCategory(name: string): Promise<void> {
		await this.openCategoryMenu(name);
		await this.page.getByRole('menuitemcheckbox', { name: 'Delete', exact: true }).click();
		await this.modals.deleteCategory.delete();
	}

	get moveToOption(): Locator {
		return this.page.getByRole('menuitem', { name: 'Move to', exact: true });
	}

	async openRoomMenu(name: string): Promise<void> {
		const item = this.getSidebarItemByName(name);
		await item.hover();
		await item.getByRole('link').focus();
		await item.getByRole('button', { name: 'Options', exact: true }).click();
		await this.menuOptions.waitForDisplay();
	}

	/** The open submenu keeps the first Escape, so the kebab menu itself needs a second one. */
	async closeRoomMenu(): Promise<void> {
		await this.page.keyboard.press('Escape');
		await this.page.keyboard.press('Escape');
		await expect(this.moveToOption).toBeHidden();
	}

	/** Move a room into a custom category (or to "Favorites") through the kebab "Move to ▸" submenu. */
	async moveRoomToCategory(roomName: string, categoryName: string): Promise<void> {
		await this.openRoomMoveToSubmenu(roomName);
		await this.menuMoveTo.selectMenuItem(categoryName);
	}

	async removeRoomFromCategory(roomName: string, categoryName: string): Promise<void> {
		await this.openRoomMoveToSubmenu(roomName);
		await this.menuMoveTo.selectMenuItem(`Remove from ${categoryName}`);
	}

	async createCategoryFromRoom(roomName: string, name: string): Promise<void> {
		await this.openRoomMoveToSubmenu(roomName);
		await this.menuMoveTo.selectMenuItem('New category');
		await this.modals.createCategory.inputName.fill(name);
		await this.modals.createCategory.create(true);
	}

	async moveRoomToFavorites(roomName: string): Promise<void> {
		await this.openRoomMoveToSubmenu(roomName);
		await this.menuMoveTo.selectMenuItem('Favorites');
	}

	async removeRoomFromFavorites(roomName: string): Promise<void> {
		await this.openRoomMoveToSubmenu(roomName);
		await this.menuMoveTo.selectMenuItem('Remove from Favorites');
	}

	async openRoomMoveToSubmenu(roomName: string): Promise<void> {
		await this.openRoomMenu(roomName);
		await this.menuOptions.selectMenuItem('Move to', true);
		await this.menuMoveTo.waitForDisplay();
	}

	/** The names of the groups, in the order the sidebar lists them. */
	async getCategoryOrder(): Promise<string[]> {
		const labels = await this.root
			.getByRole('listitem', { name: /^(Collapse|Expand) / })
			.evaluateAll((elements) => elements.map((element) => element.getAttribute('aria-label') ?? ''));
		return labels.map((label) => label.replace(/^(Collapse|Expand) /, ''));
	}

	async getNonCollapsibleCategoryOrder(): Promise<string[]> {
		return this.root
			.getByRole('listitem')
			.filter({ has: this.page.getByRole('button', { disabled: true, expanded: true }) })
			.evaluateAll((elements) =>
				elements.map((element) => document.getElementById(element.getAttribute('aria-labelledby') ?? '')?.textContent ?? ''),
			);
	}

	async dragRoomToCategory(roomName: string, categoryName: string): Promise<void> {
		await this.dragWithPointer(this.getSidebarItemLinkByName(roomName), this.getCategoryCollapser(categoryName), 'middle');
	}

	async dragCategoryAbove(categoryName: string, targetName: string): Promise<void> {
		await this.dragWithPointer(this.getCategoryCollapser(categoryName), this.getCategoryCollapser(targetName), 'top');
	}

	async dragRoomToNonCollapsibleCategory(roomName: string, categoryName: string): Promise<void> {
		await this.dragWithPointer(this.getSidebarItemLinkByName(roomName), this.getNonCollapsibleCategory(categoryName), 'middle');
	}

	async dragNonCollapsibleCategoryAbove(categoryName: string, targetName: string): Promise<void> {
		await this.dragWithPointer(this.getNonCollapsibleCategory(categoryName), this.getNonCollapsibleCategory(targetName), 'top');
	}

	/** Presses, moves in steps and releases, so the list sees a drag rather than a click. */
	private async dragWithPointer(source: Locator, target: Locator, edge: 'top' | 'middle'): Promise<void> {
		const from = await source.boundingBox();
		const to = await target.boundingBox();
		if (!from || !to) {
			throw new Error('Drag source or target is not visible');
		}

		await this.page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
		await this.page.mouse.down();
		await this.page.mouse.move(to.x + to.width / 2, to.y + to.height * (edge === 'top' ? 0.25 : 0.5), { steps: 10 });
		await this.page.mouse.up();
	}
}

export class AdminSidebar extends Sidebar {
	constructor(page: Page) {
		super(page.getByRole('navigation', { name: 'Administration' }));
	}

	get linkEmoji() {
		return this.root.getByRole('link', { name: 'Emoji' });
	}

	async close(): Promise<void> {
		await this.btnClose.click();
		await this.waitForDismissal();
	}
}

export class AccountSidebar extends Sidebar {
	constructor(page: Page) {
		super(page.getByRole('navigation', { name: 'Account' }));
	}

	get linkSecurity(): Locator {
		return this.root.getByRole('link', { name: 'Security' });
	}

	get linkPasskeys(): Locator {
		return this.root.getByRole('link', { name: 'Passkeys' });
	}

	async close(): Promise<void> {
		await this.btnClose.click();
		await this.waitForDismissal();
	}
}

export class OmnichannelSidebar extends Sidebar {
	constructor(page: Page) {
		super(page.getByRole('navigation', { name: 'Omnichannel' }));
	}

	getSidebarLinkByName(name: string): Locator {
		return this.root.getByRole('link', { name, exact: true });
	}
}
