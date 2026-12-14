import type { Locator, Page } from '@playwright/test';

import { FlexTab } from './flextab';

export class ThreadsFlexTab extends FlexTab {
	constructor(private readonly page: Page) {
		super(page.getByRole('dialog'));
	}

	get selectFilter(): Locator {
		return this.root.getByRole('combobox', { name: 'Filter' });
	}

	async filterBy(name: 'All' | 'Following' | 'Unread'): Promise<void> {
		await this.selectFilter.click();
		await this.page.getByRole('option', { name, exact: true }).click();
	}

	getThreadByText(text: string): Locator {
		return this.root.getByText(text, { exact: true });
	}

	private get listThreadMessages(): Locator {
		return this.root.getByRole('list', { name: 'Thread message list' });
	}

	get lastThreadMessage(): Locator {
		return this.listThreadMessages.locator('[data-qa-type="message"]').last().locator('[data-qa-type="message-body"]');
	}

	get ignoredThreads(): Locator {
		return this.root.getByText('This message was ignored');
	}

	getThreadMessageByText(messageText: string): Locator {
		return this.listThreadMessages.getByRole('listitem').getByText(messageText);
	}
}
