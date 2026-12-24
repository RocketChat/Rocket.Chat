import { faker } from '@faker-js/faker';

import { DEFAULT_USER_CREDENTIALS } from './config/constants';
import { createAuxContext } from './fixtures/createAuxContext';
import { Users } from './fixtures/userStates';
import { AccountProfile, HomeChannel, Login } from './page-objects';
import { expectPollUserStatus } from './utils/expectPollUserStatus';
import { test, expect, useSerialPage } from './utils/test';
import type { ITestUser } from './utils/user-helpers';
import { createTestUser, loginTestUser } from './utils/user-helpers';

test.describe.serial('Presence', () => {
	let poLogin: Login;
	let poHomeChannel: HomeChannel;
	let poAccountProfile: AccountProfile;

	test.beforeEach(async ({ page }) => {
		poLogin = new Login(page);
		poHomeChannel = new HomeChannel(page);
		poAccountProfile = new AccountProfile(page);
	});

	test.describe('Login using default settings', () => {
		test('should user be online after log in', async () => {
			await poLogin.goto();
			await poLogin.login('user1', DEFAULT_USER_CREDENTIALS.password);

			await expect(poHomeChannel.navbar.btnUserMenu).toBeVisible();
		});
	});

	test.describe('Disconnection', () => {
		let user: ITestUser;

		test.beforeAll(async ({ api }) => {
			user = await createTestUser(api);
		});

		test.afterAll(async () => {
			await user.delete();
		});

		test('should user be offline right after closing their only tab', async ({ api, browser }) => {
			const { page } = await createAuxContext(browser, await loginTestUser(api, user));
			await expectPollUserStatus(api, user.data.username, 'online');

			await page.close();

			await expectPollUserStatus(api, user.data.username, 'offline');
		});
	});

	test.describe('Custom status', () => {
		const customStatus = faker.string.alpha(10);
		test.use({ storageState: Users.admin.state });

		test('should user custom status be reactive', async ({ browser }) => {
			const user1Page = await browser.newPage({ storageState: Users.user1.state });
			const user1Channel = new HomeChannel(user1Page);
			try {
				await Promise.all([poHomeChannel.gotoDirect('user1'), user1Channel.goto()]);

				await test.step('user1 custom status should be empty', async () => {
					await expect(poHomeChannel.content.channelHeader).not.toContainText(customStatus);
				});

				await test.step('update user1 custom status', async () => {
					await user1Channel.navbar.changeUserCustomStatus(customStatus);
				});
			} finally {
				await user1Page.close();
			}

			await test.step('should user1 custom status be updated', async () => {
				await expect(poHomeChannel.content.channelHeader).toContainText(customStatus);
			});
		});

		test('should be able to erase custom status', async ({ page }) => {
			await poHomeChannel.goto();
			await poHomeChannel.navbar.changeUserCustomStatus(customStatus);
			await poHomeChannel.navbar.btnUserMenu.click();
			await expect(poHomeChannel.navbar.userMenu).toContainText(customStatus);
			await page.keyboard.press('Escape');

			await poHomeChannel.navbar.changeUserCustomStatus('');

			await poHomeChannel.navbar.btnUserMenu.click();
			await expect(async () => expect(poHomeChannel.navbar.userMenu).not.toContainText(customStatus)).toPass();
		});

		test('should not save custom status as `undefined` if nothing changes', async ({ page }) => {
			await poHomeChannel.goto();
			await poHomeChannel.navbar.openEditStatusModal();

			const { editStatusModal } = poHomeChannel.navbar;

			await test.step('Save stays disabled while the form is untouched', async () => {
				await expect(editStatusModal.btnSubmit).toBeDisabled();
			});

			await test.step('closing without changes leaves stored status untouched', async () => {
				await editStatusModal.close();
				expect(await page.evaluate(() => localStorage.getItem('fuselage-localStorage-Local_Custom_Status'))).not.toBe('undefined');
			});
		});

		test('should show both Custom Status action and active status row when a custom status is set', async ({ page }) => {
			await poHomeChannel.goto();
			const text = faker.string.alpha(8);

			await test.step('Custom Status entry visible while no status is set', async () => {
				await poHomeChannel.navbar.btnUserMenu.click();
				await expect(poHomeChannel.navbar.btnCustomStatus).toBeVisible();
				await page.keyboard.press('Escape');
			});

			await test.step('after setting a status, Custom Status entry stays visible alongside the active row', async () => {
				await poHomeChannel.navbar.changeUserCustomStatus(text);
				await poHomeChannel.navbar.btnUserMenu.click();
				await expect(poHomeChannel.navbar.btnCustomStatus).toBeVisible();
				await expect(poHomeChannel.navbar.userMenu).toContainText(text);
				await page.keyboard.press('Escape');
			});

			await test.step('cleanup', async () => {
				await poHomeChannel.navbar.changeUserCustomStatus('');
			});
		});
	});

	test.describe('Status expiration', () => {
		test.use({ storageState: Users.admin.state });

		useSerialPage((page) => new HomeChannel(page).goto());

		test('should toggle custom date/time inputs when selecting duration', async () => {
			await poHomeChannel.navbar.openEditStatusModal();

			const { editStatusModal } = poHomeChannel.navbar;

			await editStatusModal.setStatusMessage('available');

			await editStatusModal.selectDuration('Choose date and time');
			await expect(editStatusModal.customDateInput).toBeVisible();
			await expect(editStatusModal.customTimeInput).toBeVisible();

			await editStatusModal.selectDuration("Don't clear");
			await expect(editStatusModal.customDateInput).not.toBeVisible();
			await expect(editStatusModal.customTimeInput).not.toBeVisible();

			await editStatusModal.close();
		});

		test('should reject custom expiration in the past', async () => {
			await poHomeChannel.navbar.openEditStatusModal();

			const { editStatusModal } = poHomeChannel.navbar;

			await editStatusModal.setStatusMessage('available');

			await editStatusModal.selectDuration('Choose date and time');

			const today = new Date().toLocaleDateString('en-CA');

			await editStatusModal.customDateInput.fill(today);
			await editStatusModal.customTimeInput.fill('00:00');
			await editStatusModal.btnSubmit.click();

			await expect(editStatusModal.durationError).toBeVisible();
			await editStatusModal.close();
		});

		test('should reject custom expiration when date/time is missing', async () => {
			await poHomeChannel.navbar.openEditStatusModal();

			const { editStatusModal } = poHomeChannel.navbar;

			await editStatusModal.setStatusMessage('available');

			await editStatusModal.selectDuration('Choose date and time');
			await editStatusModal.customDateInput.fill('');
			await editStatusModal.btnSubmit.click();

			await expect(editStatusModal.durationMissingError).toBeVisible();
			await editStatusModal.close();
		});

		test('should set status with custom date/time expiration', async ({ page }) => {
			const tomorrow = new Date();
			tomorrow.setDate(tomorrow.getDate() + 1);
			const dateStr = tomorrow.toLocaleDateString('en-CA');
			const timeStr = '12:00';

			await test.step('set status with custom expiration', async () => {
				await poHomeChannel.navbar.changeUserCustomStatusWithExpiration({
					message: 'custom deadline',
					duration: 'Choose date and time',
					customDate: dateStr,
					customTime: timeStr,
				});
			});

			await test.step('verify expiration is displayed in user menu', async () => {
				await poHomeChannel.navbar.btnUserMenu.click();
				await expect(poHomeChannel.navbar.userMenu).toContainText('custom deadline');
				await expect(poHomeChannel.navbar.userMenu).toContainText('Until');
				await page.keyboard.press('Escape');
			});

			await test.step('clear status', async () => {
				await poHomeChannel.navbar.changeUserStatus('online');
			});
		});

		test('should set status with expiration, show it, and clear it', async ({ page }) => {
			await test.step('set busy status with 30-minute expiration', async () => {
				await poHomeChannel.navbar.changeUserCustomStatusWithExpiration({
					message: 'focus time',
					statusType: 'Busy',
					duration: '30 minutes',
				});
			});

			await test.step('verify expiration is displayed in user menu', async () => {
				await poHomeChannel.navbar.btnUserMenu.click();
				await expect(poHomeChannel.navbar.userMenu).toContainText('focus time');
				await expect(poHomeChannel.navbar.userMenu).toContainText('Until');
				await page.keyboard.press('Escape');
			});

			await test.step('clear status and verify expiration is removed', async () => {
				await poHomeChannel.navbar.changeUserStatus('online');

				await poHomeChannel.navbar.btnUserMenu.click();
				await expect(poHomeChannel.navbar.userMenu).not.toContainText('Until');
				await expect(poHomeChannel.navbar.userMenu).not.toContainText('focus time');
			});
		});
	});

	test.describe('Status set from account profile', () => {
		test.use({ storageState: Users.admin.state });

		test('should save status with expiration from the profile form and surface it in the user menu', async ({ page }) => {
			const text = faker.string.alpha(10);

			await test.step('fill Status field + Clear-after on /account/profile and save', async () => {
				await poAccountProfile.goto();
				await poAccountProfile.inputStatusText.fill(text);
				await poAccountProfile.chooseClearStatusAfter('30 minutes');
				await Promise.all([
					page.waitForResponse((r) => r.url().endsWith('/v1/users.setStatus') && r.ok()),
					poAccountProfile.btnSaveChanges.click(),
				]);
				await expect(page.getByText('Profile saved successfully')).toBeVisible();
			});

			await test.step('status with expiration appears in user menu', async () => {
				await poHomeChannel.goto();
				await poHomeChannel.navbar.btnUserMenu.click();
				await expect(poHomeChannel.navbar.userMenu).toContainText(text);
				await expect(poHomeChannel.navbar.userMenu).toContainText('Until');
				await page.keyboard.press('Escape');
			});

			await test.step('cleanup', async () => {
				await poHomeChannel.navbar.changeUserCustomStatus('');
			});
		});
	});
});
