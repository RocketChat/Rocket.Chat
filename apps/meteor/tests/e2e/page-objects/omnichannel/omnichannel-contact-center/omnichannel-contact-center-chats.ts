import type { Locator, Page } from '@playwright/test';

import { FlexTab } from '../../fragments/flextabs/flextab';
import { Listbox } from '../../fragments/listbox';
import { OmnichannelConfirmRemoveChat } from '../../fragments/modals';
import { Table } from '../../fragments/table';
import { OmnichannelSectionsHref } from '../omnichannel-admin';
import { OmnichannelContactCenter } from './omnichannel-contact-center';

class OmnichannelConversationFlexTab extends FlexTab {
	constructor(page: Page) {
		super(page.getByRole('dialog', { name: 'Conversation' }));
	}

	private get btnOpenChat(): Locator {
		return this.root.getByRole('button', { name: 'Open chat' });
	}

	async openChat() {
		await this.btnOpenChat.click();
		await this.waitForDismissal();
	}
}

export class OmnichannelChatsFilters extends FlexTab {
	readonly listbox: Listbox;

	constructor(page: Page) {
		super(page.getByRole('dialog', { name: 'Filters' }));
		this.listbox = new Listbox(page);
	}

	get inputFrom(): Locator {
		return this.root.locator('input[name="from"]');
	}

	get inputTo(): Locator {
		return this.root.locator('input[name="to"]');
	}

	get btnApply(): Locator {
		return this.root.getByRole('button', { name: 'Apply' });
	}

	get inputServedBy(): Locator {
		return this.root.getByLabel('Served by');
	}

	get inputDepartment(): Locator {
		return this.root.getByLabel('Department');
	}

	get selectStatusContainer(): Locator {
		return this.root.getByRole('combobox', { name: 'Status' });
	}

	get inputTags(): Locator {
		return this.root.getByLabel('Tags');
	}

	get inputUnits(): Locator {
		return this.root.getByLabel('Units');
	}

	get btnClearFilters(): Locator {
		return this.root.getByRole('button', { name: 'Clear filters' });
	}

	private async selectMultiOption(input: Locator, option: string) {
		await input.click();
		await input.fill(option);
		await this.listbox.selectOption(option);
		// Close the list so the next field is accessible before Apply.
		await input.click();
	}

	selectServedBy(option: string) {
		return this.selectMultiOption(this.inputServedBy, option);
	}

	async selectStatus(option: string) {
		await this.selectStatusContainer.click();
		await this.listbox.selectOption(option);
	}

	selectDepartment(option: string) {
		return this.selectMultiOption(this.inputDepartment, option);
	}

	selectTag(option: string) {
		return this.selectMultiOption(this.inputTags, option);
	}

	async removeTag(option: string) {
		await this.inputTags.click();
		await this.listbox.selectOption(option);
		await this.inputTags.click();
	}

	selectUnit(unitName: string) {
		return this.selectMultiOption(this.inputUnits, unitName);
	}
}

class OmnichannelContactCenterChatsTable extends Table {
	visitorNames(names: [string, ...string[]]): Locator {
		return names
			.map((name) => this.root.getByText(name, { exact: true }))
			.reduce((matches, name) => matches.or(name))
			.filter({ visible: true });
	}

	btnRemoveByName(name: string): Locator {
		return this.findRowByName(name).getByRole('button', { name: 'Remove' });
	}
}

export class OmnichannelContactCenterChats extends OmnichannelContactCenter {
	protected readonly route = OmnichannelSectionsHref.currentChats;

	protected override readonly tableName = 'Omnichannel contact center chats';

	readonly filters: OmnichannelChatsFilters;

	readonly confirmRemoveChatModal: OmnichannelConfirmRemoveChat;

	readonly conversation: OmnichannelConversationFlexTab;

	constructor(page: Page) {
		super(page);
		this.filters = new OmnichannelChatsFilters(page);
		this.confirmRemoveChatModal = new OmnichannelConfirmRemoveChat(page);
		this.conversation = new OmnichannelConversationFlexTab(page);
	}

	override get table(): OmnichannelContactCenterChatsTable {
		return new OmnichannelContactCenterChatsTable(this.page.getByRole('table', { name: this.tableName }));
	}

	async removeChatByName(name: string) {
		await this.table.btnRemoveByName(name).click();
		await this.confirmRemoveChatModal.confirm();
	}

	async openChat(name: string) {
		await this.inputSearch.fill(name);
		await this.table.findRowByName(name).click();
		await this.conversation.openChat();
		await this.page.locator('#main-content').waitFor();
	}

	get btnFilters(): Locator {
		return this.page.getByRole('button', { name: 'Filters' });
	}

	btnStatusChip(name: string): Locator {
		return this.page.getByRole('button', { name: `Status: ${name}` });
	}

	btnServedByChip(name: string): Locator {
		return this.page.getByRole('button', { name: `Served by: ${name}` });
	}

	btnDepartmentChip(name: string): Locator {
		return this.page.getByRole('button', { name: `Department: ${name}` });
	}

	btnSearchChip(name: string): Locator {
		return this.page.getByRole('button', { name: `Text: ${name}` });
	}

	btnTagsChip(name: string): Locator {
		return this.page.getByRole('button', { name: `Tags: ${name}` });
	}

	btnUnitsChip(name: string): Locator {
		return this.page.getByRole('button', { name: `Units: ${name}` });
	}
}
