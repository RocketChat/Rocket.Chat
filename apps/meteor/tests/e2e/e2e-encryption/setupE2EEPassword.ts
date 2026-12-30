import type { Page } from '@playwright/test';

import { EncryptionSetup } from '../page-objects/fragments/e2ee';
import { expect } from '../utils/test';

export const setupE2EEPassword = async (page: Page) => {
	const setup = new EncryptionSetup(page);
	const modal = await setup.openSavePassword();
	const password = await modal.getPassword();
	expect(password).toBeTruthy();
	await modal.confirm();
	await setup.waitForCompletion();

	return password;
};
