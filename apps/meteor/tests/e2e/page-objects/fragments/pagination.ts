import type { Locator } from '@playwright/test';

import { expect } from '../../utils/test';

export class Pagination {
	constructor(protected root: Locator) {}

	getPageButton(page: number): Locator {
		return this.root.getByRole('button', { name: `Page ${page}`, exact: true });
	}

	async goToPage(page: number): Promise<void> {
		await this.getPageButton(page).click();
		await expect(this.getPageButton(page)).toBeDisabled();
	}
}
