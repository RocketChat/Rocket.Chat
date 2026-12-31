import type { Locator, Page } from '@playwright/test';

export class Sidepanel {
	private readonly page: Page;

	constructor(page: Page) {
		this.page = page;
	}

	get sidepanel(): Locator {
		return this.page.getByRole('tabpanel', { name: 'Side panel' });
	}

	get sidepanelList(): Locator {
		return this.sidepanel.getByRole('list', { name: 'Channels' });
	}

	get firstChannelFromList(): Locator {
		return this.sidepanelList.getByRole('listitem').first();
	}

	get unreadCheckbox(): Locator {
		return this.sidepanel.getByRole('heading').getByRole('checkbox', { name: 'Unread' });
	}

	get unreadToggleLabel(): Locator {
		return this.sidepanel.getByRole('heading').locator('label', { hasText: 'Unread' });
	}

	get sidepanelBackButton(): Locator {
		return this.sidepanel.getByRole('button', { name: 'Back' });
	}

	getSidepanelHeader(name: string): Locator {
		return this.sidepanel.getByRole('heading', { name, exact: true });
	}

	getTeamItemByName(name: string): Locator {
		return this.sidepanelList.locator(this.getTeamLink(name));
	}

	getMainRoomByName(name: string): Locator {
		return this.sidepanelList.getByRole('listitem').filter({ has: this.getTeamLink(name) });
	}

	getItemByName(name: string): Locator {
		return this.sidepanelList.getByRole('listitem').filter({ has: this.getRoomLink(name) });
	}

	getItemLinkByName(name: string): Locator {
		return this.sidepanelList.locator(this.getRoomLink(name));
	}

	private getTeamLink(name: string): Locator {
		return this.page
			.getByRole('link')
			.filter({ hasText: name })
			.filter({ hasNot: this.page.getByRole('button', { name }) });
	}

	private getRoomLink(name: string): Locator {
		return this.page.getByRole('link', { name });
	}

	getSidepanelItem(name: string, subtitle?: string): Locator {
		const regex = new RegExp(`${name}.*${subtitle}`);
		return this.sidepanelList.getByRole('link', { name: regex });
	}

	getItemUnreadBadge(item: Locator): Locator {
		return item.getByRole('status', { name: 'unread' });
	}
}
