import type { Locator, Page } from 'playwright-core';

import { Modal } from './modal';

export class ConfirmDeleteModal extends Modal {
	constructor(root: Locator) {
		super(root);
	}

	get btnDelete() {
		return this.root.getByRole('button', { name: 'Delete' });
	}

	async confirmDelete() {
		await this.btnDelete.click();
		await this.waitForDismissal();
	}
}

export class ConfirmDeleteRoomModal extends Modal {
	constructor(page: Page) {
		super(page.getByRole('dialog', { name: 'Delete' }));
	}

	get btnDelete() {
		return this.root.getByRole('button', { name: 'Yes, delete', exact: true });
	}

	async confirmDelete() {
		await this.btnDelete.click();
		await this.waitForDismissal();
	}
}

export class ConfirmDeleteDepartmentModal extends ConfirmDeleteModal {
	constructor(page: Page) {
		super(page.getByRole('dialog', { name: 'Delete department?' }));
	}

	get inputConfirmDepartmentName() {
		return this.root.getByRole('textbox', {
			name: 'Are you sure you want to delete this department? This action cannot be undone. Please enter the department name to confirm.',
		});
	}

	async deleteDepartment(departmentName: string) {
		await this.inputConfirmDepartmentName.fill(departmentName);
		await this.confirmDelete();
	}
}

export class ConfirmDeleteTeamModal extends Modal {
	constructor(page: Page) {
		super(page.getByRole('dialog', { name: 'Delete team', exact: true }));
	}

	private get btnDelete() {
		return this.root.getByRole('button', { name: 'Yes, delete', exact: true });
	}

	async confirmDelete() {
		await this.btnDelete.click();
		await this.waitForDismissal();
	}
}
