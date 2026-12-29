import { faker } from '@faker-js/faker';
import { MongoClient } from 'mongodb';

import { DEFAULT_USER_CREDENTIALS, URL_MONGODB } from './config/constants';
import { Authenticated, Login, Registration } from './page-objects';
import { preserveSettings } from './utils/preserveSettings';
import { setSettingValueById } from './utils/setSettingValueById';
import { test, expect } from './utils/test';
import type { ITestUser } from './utils/user-helpers';
import { createTestUser } from './utils/user-helpers';

const setPasswordResetToken = async (username: string, email: string, token: string): Promise<void> => {
	const connection = await MongoClient.connect(URL_MONGODB);

	try {
		await connection
			.db()
			.collection('users')
			.updateOne({ username }, { $set: { 'services.password.reset': { token, email, when: new Date(), reason: 'reset' } } });
	} finally {
		await connection.close();
	}
};

test.describe.parallel('Reset Password', () => {
	let poRegistration: Registration;

	test.beforeEach(async ({ api, page }) => {
		poRegistration = new Registration(page);
		await setSettingValueById(api, 'Accounts_RequirePasswordConfirmation', true);

		await poRegistration.gotoResetPassword('someToken');
	});

	test.afterAll(async ({ api }) => {
		await setSettingValueById(api, 'Accounts_RequirePasswordConfirmation', true);
	});

	test('should confirm password be invalid', async () => {
		await poRegistration.inputPassword.fill('P@ssw0rd1234.!');
		await poRegistration.inputPasswordConfirm.fill('Password4321.!');
		await poRegistration.btnReset.click();
		await expect(poRegistration.inputPasswordConfirm).toBeInvalid();
	});

	test('should confirm password not be visible', async ({ api }) => {
		await setSettingValueById(api, 'Accounts_RequirePasswordConfirmation', false);
		await expect(poRegistration.inputPasswordConfirm).not.toBeVisible();
	});

	test('should not have any accessibility violations', async ({ makeAxeBuilder }) => {
		const results = await makeAxeBuilder().analyze();
		expect(results.violations).toEqual([]);
	});
});

test.describe('Reset Password from the email link', () => {
	const email = faker.internet.email().toLowerCase();
	const newPassword = 'Reset.P4ssw0rd!';
	let user: ITestUser;
	let poRegistration: Registration;

	preserveSettings(['Accounts_RequirePasswordConfirmation']);

	test.beforeAll(async ({ api }) => {
		await setSettingValueById(api, 'Accounts_RequirePasswordConfirmation', true);
		user = await createTestUser(api, { email });
	});

	test.afterAll(async () => {
		await user.delete();
	});

	test.beforeEach(async ({ page }) => {
		poRegistration = new Registration(page);
	});

	test('should change the password and log the user in', async ({ page }) => {
		const token = faker.string.alphanumeric(43);
		await setPasswordResetToken(user.data.username, email, token);

		await poRegistration.gotoResetPassword(token);
		await poRegistration.inputPassword.fill(newPassword);
		await poRegistration.inputPasswordConfirm.fill(newPassword);
		await poRegistration.btnReset.click();

		await new Authenticated(page).waitForDisplay();
		await expect(page).toHaveURL(/\/home$/);
	});

	test('should keep a user who was already logged in logged in with the new password', async ({ api, page }) => {
		const loggedInUser = await createTestUser(api, { email: faker.internet.email().toLowerCase() });

		try {
			const token = faker.string.alphanumeric(43);
			await setPasswordResetToken(loggedInUser.data.username, loggedInUser.data.emails?.[0].address ?? '', token);
			await page.goto('/home');
			await new Login(page).login(loggedInUser.data.username, DEFAULT_USER_CREDENTIALS.password);
			await new Authenticated(page).waitForDisplay();

			await poRegistration.gotoResetPassword(token);
			await poRegistration.inputPassword.fill(newPassword);
			await poRegistration.inputPasswordConfirm.fill(newPassword);
			await poRegistration.btnReset.click();

			await expect(page).toHaveURL(/\/home$/);
			await page.reload();
			await new Authenticated(page).waitForDisplay();
		} finally {
			await loggedInUser.delete();
		}
	});
});
