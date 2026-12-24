import type { Locator, Page } from '@playwright/test';

import { expect } from '../../utils/test';
import { EnterE2EEPasswordModal, SaveE2EEPasswordModal } from './modals';
import { Navbar } from './navbar';
import { ToastMessages } from './toast-messages';

export class EncryptionSetup {
	constructor(private readonly page: Page) {}

	private get dialog(): Locator {
		return this.page.getByRole('dialog', { name: 'Encryption setup', exact: true });
	}

	private nativeTask(dialog: Locator): Locator {
		return dialog.getByRole('group', { name: 'Rocket.Chat encryption', exact: true });
	}

	get btnViewPassword(): Locator {
		return this.nativeTask(this.dialog).getByRole('button', { name: 'View password', exact: true });
	}

	get btnEnterPassword(): Locator {
		return this.nativeTask(this.dialog).getByRole('button', { name: 'Enter your E2E password', exact: true });
	}

	async open() {
		await this.page.getByRole('button', { name: 'Finish setup', exact: true }).click();
		await expect(this.dialog).toBeVisible();
	}

	async finishLater() {
		await this.dialog.getByRole('button', { name: 'Finish later', exact: true }).click();
		await expect(this.dialog).not.toBeVisible();
	}

	async openSavePassword() {
		await this.open();
		await this.btnViewPassword.click();
		const modal = new SaveE2EEPasswordModal(this.page);
		await modal.waitForDisplay();
		return modal;
	}

	async openEnterPassword() {
		await this.open();
		await this.btnEnterPassword.click();
		const modal = new EnterE2EEPasswordModal(this.page);
		await modal.waitForDisplay();
		return modal;
	}

	async unlock(password: string) {
		const modal = await this.openEnterPassword();
		await modal.enterPassword(password);
		await this.waitForCompletion();
	}

	async waitForCompletion() {
		const toast = new ToastMessages(this.page);
		await toast.waitForDisplay({ type: 'success', message: 'E2E encryption enabled' });

		const summary = this.dialog.or(this.page.getByRole('dialog', { name: 'Steps completed', exact: true }));
		if (await summary.isVisible()) {
			await expect(this.nativeTask(summary).getByText('Completed', { exact: true })).toBeVisible();
			await summary.getByRole('button', { name: /^(Finish later|Back to chat)$/ }).click();
			await expect(summary).not.toBeVisible();
		}

		await toast.dismissToast();
	}
}

export class CreateE2EEChannel {
	private readonly navbar: Navbar;

	constructor(page: Page) {
		this.navbar = new Navbar(page);
	}

	async create(name: string): Promise<void> {
		await this.navbar.createEncryptedChannel(name);
	}

	async createAndStore(name: string, createdChannels: string[]): Promise<void> {
		await this.create(name);
		this.store(name, createdChannels);
	}

	store(name: string, createdChannels: string[]): void {
		createdChannels.push(name);
	}
}
