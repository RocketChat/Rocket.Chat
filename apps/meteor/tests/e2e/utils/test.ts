/* oxlint-disable react-hooks/rules-of-hooks */
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

import AxeBuilder from '@axe-core/playwright';
import type { Locator, APIResponse, APIRequestContext, BrowserContext, ExpectMatcherState, Page, TestInfo } from '@playwright/test';
import { test as baseTest, request as baseRequest } from '@playwright/test';

import { BASE_API_URL, API_PREFIX, ADMIN_CREDENTIALS } from '../config/constants';
import { Users } from '../fixtures/userStates';
import type { FileCoverage } from './coverage';
import { installCoverage, restoreCoverage } from './coverage';

const PATH_NYC_OUTPUT = path.join(process.cwd(), '.nyc_output');

export type AnyObj = { [key: string]: any };

export type BaseTest = {
	api: {
		recreateContext(): Promise<void>;
		login(credentials: { username: string; password: string }): Promise<APIRequestContext>;
		get(uri: string, params?: AnyObj, prefix?: string): Promise<APIResponse>;
		post(uri: string, data: AnyObj, prefix?: string): Promise<APIResponse>;
		put(uri: string, data: AnyObj, prefix?: string): Promise<APIResponse>;
		delete(uri: string, params?: AnyObj, prefix?: string): Promise<APIResponse>;
	};
	makeAxeBuilder: () => AxeBuilder;
};
const coverageFiles = new Map<string, FileCoverage>();

let apiContext: APIRequestContext;

const cacheFromCredentials = new Map<string, string>();

async function installContextCoverage(context: BrowserContext, testInfo: TestInfo) {
	await context.addInitScript(installCoverage, [...coverageFiles.keys()]);

	await fs.promises.mkdir(PATH_NYC_OUTPUT, { recursive: true });

	// Keeps each coverage file attributable to its spec, so CI can select specs by the code they exercise
	const spec = encodeURIComponent(path.relative(testInfo.project.testDir, testInfo.file));

	await context.exposeFunction('collectIstanbulCoverage', (coverageJSON: string) => {
		if (coverageJSON) {
			fs.writeFileSync(
				path.join(PATH_NYC_OUTPUT, `playwright_coverage_${spec}_${randomUUID()}.json`),
				restoreCoverage(coverageJSON, coverageFiles),
			);
		}
	});
}

async function flushContextCoverage(context: BrowserContext) {
	await Promise.all(
		context.pages().map(async (page) => {
			await page.evaluate(() => window.flushIstanbulCoverage());
			await page.close();
		}),
	);
}

export const test = baseTest.extend<BaseTest>({
	context: async ({ context }, use, testInfo) => {
		if (!process.env.E2E_COVERAGE) {
			await use(context);
			await context.close();
			return;
		}

		await installContextCoverage(context, testInfo);
		await use(context);
		await flushContextCoverage(context);
	},

	api: async ({ request }, use) => {
		const newContext = async (token: string, userId: string) =>
			baseRequest.newContext({
				baseURL: BASE_API_URL,
				extraHTTPHeaders: {
					'X-Auth-Token': token,
					'X-User-Id': userId,
				},
			});

		const login = async (credentials: { username: string; password: string }): Promise<APIRequestContext> => {
			if (credentials.username === Users.admin.data.username) {
				return newContext(Users.admin.data.loginToken, Users.admin.data.username);
			}

			const cachedToken = cacheFromCredentials.get(credentials.username + credentials.password);
			if (cachedToken !== undefined) {
				return newContext(cachedToken, credentials.username);
			}

			const resp = await request.post(`${BASE_API_URL}/login`, { data: credentials });
			const json = await resp.json();

			cacheFromCredentials.set(credentials.username + credentials.password, json.data.authToken);

			return newContext(json.data.authToken, json.data.userId);
		};

		const recreateContext = async () => {
			apiContext = await login(ADMIN_CREDENTIALS);
		};

		await recreateContext();

		await use({
			recreateContext,
			login,
			get(uri: string, params?: AnyObj, prefix = API_PREFIX) {
				return apiContext.get(prefix + uri, { params });
			},
			post(uri: string, data: AnyObj, prefix = API_PREFIX) {
				return apiContext.post(prefix + uri, { data });
			},
			put(uri: string, data: AnyObj, prefix = API_PREFIX) {
				return apiContext.put(prefix + uri, { data });
			},
			delete(uri: string, params?: AnyObj, prefix = API_PREFIX) {
				return apiContext.delete(prefix + uri, { params });
			},
		});
	},
	makeAxeBuilder: async ({ page }, use) => {
		const SELECT_KNOW_ISSUES = ['aria-hidden-focus', 'nested-interactive'];

		const makeAxeBuilder = () =>
			new AxeBuilder({ page })
				.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
				.include('body')
				.disableRules([...SELECT_KNOW_ISSUES]);
		await use(makeAxeBuilder);
	},
});

/** For serial tests that leave the same signed-in page ready for the next case. */
export function useSerialPage(open: (page: Page) => Promise<void>) {
	let page: Page;

	test.beforeAll(async ({ browser, storageState }, testInfo) => {
		page = await browser.newPage({ storageState });
		if (process.env.E2E_COVERAGE) {
			await installContextCoverage(page.context(), testInfo);
		}
		await open(page);
	});

	test.use({
		// oxlint-disable-next-line no-empty-pattern -- Playwright requires destructuring even for a fixture with no dependencies.
		page: async ({}, use) => {
			await use(page);
		},
	});

	test.afterAll(async () => {
		if (!page) {
			return;
		}
		try {
			if (process.env.E2E_COVERAGE) {
				await flushContextCoverage(page.context());
			}
		} finally {
			await page.context().close();
		}
	});
}

export const { expect } = test;

/** Keep checking during app startup without the long backoff for slow navigations. */
export async function waitForApp(locator: Locator, timeout = 0): Promise<void> {
	await expect.poll(() => locator.isVisible(), { intervals: [20, 50, 100], timeout, message: `Waiting for ${locator}` }).toBe(true);
}

/**
 * Waits for `attribute="true"`, or under `.not` for it to clear.
 */
const matchAriaState = async (state: ExpectMatcherState, received: Locator, attribute: 'aria-invalid' | 'aria-busy', adjective: string) => {
	const message = () => `expected ${received} ${state.isNot ? 'not ' : ''}to be ${adjective}`;

	try {
		await (state.isNot ? expect(received).not : expect(received)).toHaveAttribute(attribute, 'true');

		return { message, pass: !state.isNot };
	} catch {
		return { message, pass: state.isNot };
	}
};

expect.extend({
	toBeInvalid(this: ExpectMatcherState, received: Locator) {
		return matchAriaState(this, received, 'aria-invalid', 'invalid');
	},
	toBeBusy(this: ExpectMatcherState, received: Locator) {
		return matchAriaState(this, received, 'aria-busy', 'busy');
	},
	async hasAttribute(received: Locator, attribute: string) {
		const pass = await received.evaluate((node, attribute) => node.hasAttribute(attribute), attribute);

		return {
			message: () => `expected ${received} to have attribute \`${attribute}\``,
			pass,
		};
	},
});
