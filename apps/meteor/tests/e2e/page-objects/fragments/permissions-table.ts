import type { Locator } from '@playwright/test';

import { Table } from './table';

export class PermissionsTable extends Table {
	findPermissionByName(name: string): Locator {
		return this.root.getByRole('link').filter({ has: this.root.page().getByText(name, { exact: true }) });
	}
}
