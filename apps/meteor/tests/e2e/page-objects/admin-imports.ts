import type { Locator } from '@playwright/test';

import { Admin, AdminSectionsHref } from './admin';

export class AdminImports extends Admin {
	protected readonly route = AdminSectionsHref.import;

	protected readonly title = 'Import';

	override async waitForReady(): Promise<void> {
		await this.btnImportNewFile.waitFor({ state: 'visible' });
	}

	get btnImportNewFile(): Locator {
		return this.page.locator('.rcx-button--primary.rcx-button >> text="Import new file"');
	}

	async getOptionFileType(option: string): Promise<Locator> {
		await this.page.locator('.rcx-select').click();
		return this.page.locator(`.rcx-option__content >> text="${option}"`);
	}

	get inputFile(): Locator {
		return this.page.locator('input[type=file]');
	}

	get selectFileType(): Locator {
		return this.page.getByLabel('File type', { exact: true });
	}

	get inputFileURL(): Locator {
		return this.page.getByRole('textbox', { name: 'File URL', exact: true });
	}

	get btnImport(): Locator {
		return this.page.locator('.rcx-button--primary.rcx-button >> text="Import"');
	}

	get btnStartImport(): Locator {
		return this.page.locator('.rcx-button--primary.rcx-button >> text="Start importing"');
	}

	get importStatusTableFirstRowCell(): Locator {
		return this.page.locator('[data-qa-id="ImportTable"] tbody tr:first-child td >> text="Completed successfully"');
	}
}
