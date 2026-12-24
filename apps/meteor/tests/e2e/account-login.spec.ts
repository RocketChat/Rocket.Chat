import { createHash, randomBytes } from 'node:crypto';

import type { Page } from '@playwright/test';
import { UsersRaw } from '@rocket.chat/models';

import { withDatabase } from '../data/database.helper';
import type { IUserState } from './fixtures/userStates';
import { storeState } from './fixtures/userStates';
import { HomeChannel, Login } from './page-objects';
import { test as base, expect } from './utils/test';
import { createTestUser, loginTestUser } from './utils/user-helpers';

const readSession = (page: Page) =>
	page.evaluate(() => ({
		userId: localStorage.getItem('Meteor.userId'),
		token: localStorage.getItem('Meteor.loginToken'),
		expires: localStorage.getItem('Meteor.loginTokenExpires'),
		privateKey: localStorage.getItem('private_key'),
		publicKey: localStorage.getItem('public_key'),
		randomPassword: localStorage.getItem('e2e.randomPassword'),
	}));

type NativeSession = {
	state: IUserState['state'];
	initial: {
		userId: string;
		token: string;
		privateKey: string | null;
		publicKey: string | null;
		randomPassword: string | null;
	};
};

const test = base.extend<{ nativeSession: NativeSession }>({
	nativeSession: async ({ api, browser }, provide) => {
		const user = await createTestUser(api);
		try {
			const session = await loginTestUser(api, user);
			const page = await browser.newPage({ storageState: session.state });
			let initial: NativeSession['initial'];
			try {
				const home = new HomeChannel(page);
				await home.goto();
				await expect.poll(async () => Boolean((await readSession(page)).randomPassword)).toBe(true);

				const { userId, token, expires, ...keys } = await readSession(page);
				expect(userId).toBe(user.data._id);
				expect(token).toBe(session.data.loginToken);
				expect(Date.parse(expires ?? '')).toBeGreaterThan(Date.now());
				expect(keys.privateKey).toBeTruthy();
				expect(keys.publicKey).toBeTruthy();
				expect(keys.randomPassword).toBeTruthy();

				initial = { userId: user.data._id, token: session.data.loginToken, ...keys };
				await storeState(page, session);
			} finally {
				await page.close();
			}

			// Only the next cold load should see the stale deadline, never a connected client.
			const deadline = session.state.origins[0].localStorage.find(({ name }) => name === 'Meteor.loginTokenExpires');
			if (!deadline) throw new Error('Missing login deadline');
			deadline.value = new Date(0).toISOString();
			await provide({ state: session.state, initial });
		} finally {
			await user.delete();
		}
	},
});

test.describe('Account Login', () => {
	test.beforeAll(async ({ api }) => {
		await api.post('/settings/E2E_Enable', { value: true });
		await api.post('/settings/E2E_Allow_Unencrypted_Messages', { value: true });
	});

	test.afterAll(async ({ api }) => {
		await api.post('/settings/E2E_Enable', { value: false });
		await api.post('/settings/E2E_Allow_Unencrypted_Messages', { value: false });
	});

	test('should renew a stale local deadline and keep the native keys when the server session is valid', async ({
		browser,
		nativeSession,
	}) => {
		const { state, initial } = nativeSession;
		const page = await browser.newPage({ storageState: state });
		try {
			const home = new HomeChannel(page);
			await home.goto();
			await expect.poll(async () => Date.parse((await readSession(page)).expires ?? '')).toBeGreaterThan(Date.now());

			expect(await readSession(page)).toMatchObject(initial);
		} finally {
			await page.close();
		}
	});

	test('should remove private_key and public_key from localStorage when token expires', async ({ browser, nativeSession }) => {
		const { state, initial } = nativeSession;
		const token = randomBytes(32).toString('hex');
		const hashedToken = createHash('sha256').update(token).digest('base64');
		const result = await withDatabase((db) => new UsersRaw(db).addLoginToken(initial.userId, { hashedToken, when: new Date(0) }));
		expect(result.modifiedCount).toBe(1);

		const storedToken = state.origins[0].localStorage.find(({ name }) => name === 'Meteor.loginToken');
		const cookie = state.cookies.find(({ name }) => name === 'rc_token');
		if (!storedToken || !cookie) throw new Error('Missing login token');
		storedToken.value = token;
		cookie.value = token;

		const page = await browser.newPage({ storageState: state });
		try {
			const login = new Login(page);
			await login.goto('/home', login.form.root);
			await expect
				.poll(() => readSession(page))
				.toEqual({
					userId: null,
					token: null,
					expires: null,
					privateKey: null,
					publicKey: null,
					randomPassword: null,
				});
		} finally {
			await page.close();
		}
	});
});
