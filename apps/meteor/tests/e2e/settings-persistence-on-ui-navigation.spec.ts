import { Users } from './fixtures/userStates';
import { AdminSettings } from './page-objects';
import { setSettingValueById } from './utils';
import { test, expect } from './utils/test';

test.use({ storageState: Users.admin.state });

test.describe.serial('settings-persistence-on-ui-navigation', () => {
	test.beforeAll(({ api }) => setSettingValueById(api, 'Hide_System_Messages', []));

	test.afterAll(({ api }) => setSettingValueById(api, 'Hide_System_Messages', []));

	test('expect settings to persist in ui when navigating back and forth', async ({ page }) => {
		const poAdminSettings = new AdminSettings(page);
		await poAdminSettings.gotoSection('Message');

		let releaseSave: () => void = () => undefined;
		const saveHeld = new Promise<void>((resolve) => {
			releaseSave = resolve;
		});
		await page.route('**/api/v1/settings', async (route) => {
			const response = await route.fetch();
			await saveHeld;
			await route.fulfill({ response });
		});

		const settingInput = page.getByRole('combobox', { name: 'Hide_System_Messages' });
		await settingInput.click();
		await page.getByRole('option', { name: 'User joined', exact: true }).click();
		await page.keyboard.press('Escape');

		const responsePromise = page.waitForResponse((response) => response.url().includes('/api/v1/settings') && response.status() === 200);
		await page.getByRole('button', { name: 'Save changes' }).click();
		await poAdminSettings.btnBack.click();
		releaseSave();
		await responsePromise;

		await page.locator('a[href="/admin/settings/Message"] >> text=Open').click();

		await expect(page.getByRole('button', { name: 'User joined', exact: true })).toBeVisible();
	});
});
