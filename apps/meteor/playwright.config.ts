import { readdirSync } from 'node:fs';
import { join, sep } from 'node:path';

import type { PlaywrightTestConfig } from '@playwright/test';
import { escapeRegExp } from '@rocket.chat/tools';

import * as constants from './tests/e2e/config/constants';

const testDir = join(__dirname, 'tests/e2e');

const excludeOtherShards = (): RegExp[] => {
	const { E2E_SHARD, E2E_TOTAL_SHARD } = process.env;
	if (!E2E_SHARD && !E2E_TOTAL_SHARD) {
		return [];
	}

	// Pair two ranges per shard so slow suites in the same directory don't all land together.
	const boundaries = constants.IS_EE
		? [
				'administration.spec.ts',
				'e2e-encryption/e2ee-encryption-decryption.spec.ts',
				'file-upload.spec.ts',
				'omnichannel/omnichannel-canned-responses-sidebar.spec.ts',
				'omnichannel/omnichannel-contact-center-chats.spec.ts',
				'omnichannel/omnichannel-livechat-read-receipts.spec.ts',
				'omnichannel/omnichannel-sla-policies-sidebar.spec.ts',
				'reset-password.spec.ts',
				'search-discussion.spec.ts',
			]
		: [
				'delete-account.spec.ts',
				'forgot-password.spec.ts',
				'message-attachment-collapse.spec.ts',
				'omnichannel/omnichannel-chat-transfers.spec.ts',
				'omnichannel/omnichannel-livechat.spec.ts',
				'omnichannel/omnichannel-triggers-setDepartment.spec.ts',
				'sidebar-menu.spec.ts',
			];
	const total = (boundaries.length + 1) / 2;
	if (!Number.isInteger(total)) {
		throw new Error('E2E shard boundaries must define two file ranges per shard. Use an odd number of boundaries.');
	}

	const shard = Number(E2E_SHARD);
	if (Number(E2E_TOTAL_SHARD) !== total || !Number.isInteger(shard) || shard < 1 || shard > total) {
		throw new Error(`Invalid E2E shard ${E2E_SHARD}/${E2E_TOTAL_SHARD}. Expected ${total} shards.`);
	}

	return readdirSync(testDir, { recursive: true, encoding: 'utf8' })
		.filter((file) => {
			const path = file.split(sep).join('/');
			const range = boundaries.filter((start) => path >= start).length;
			return (range % total) + 1 !== shard;
		})
		.map((file) => new RegExp(`^${escapeRegExp(join(testDir, file))}$`));
};

export default {
	// Keep commit metadata without fetching the base branch in every PR shard.
	captureGitInfo: process.env.GITHUB_EVENT_NAME === 'pull_request' ? { diff: false } : undefined,
	globalSetup: require.resolve('./tests/e2e/config/global-setup.ts'),
	use: {
		channel: 'chromium',
		headless: true,
		ignoreHTTPSErrors: true,
		trace: 'retain-on-failure',
		baseURL: constants.BASE_URL,
		screenshot: process.env.CI ? 'off' : 'only-on-failure',
		video: process.env.CI ? 'off' : 'retain-on-failure',
		launchOptions: {
			// force GPU hardware acceleration
			// (even in headless mode)
			args: ['--use-gl=egl', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
		},
		permissions: ['microphone'],
	},
	outputDir: 'tests/e2e/.playwright',
	reporter: [
		['list'],
		process.env.GITHUB_ACTIONS === 'true' && ['github'],
		process.env.REPORTER_ROCKETCHAT_REPORT === 'true' && [
			'./reporters/rocketchat.ts',
			{
				url: process.env.REPORTER_ROCKETCHAT_URL,
				apiKey: process.env.REPORTER_ROCKETCHAT_API_KEY,
				branch: process.env.REPORTER_ROCKETCHAT_BRANCH,
				run: Number(process.env.REPORTER_ROCKETCHAT_RUN),
				draft: process.env.REPORTER_ROCKETCHAT_DRAFT === 'true',
				headSha: process.env.REPORTER_ROCKETCHAT_HEAD_SHA,
			},
		],
		process.env.REPORTER_ROCKETCHAT_REPORT === 'true' && [
			'./reporters/jira.ts',
			{
				url: `https://rocketchat.atlassian.net`,
				apiKey: process.env.REPORTER_JIRA_ROCKETCHAT_API_KEY ?? process.env.JIRA_TOKEN,
				branch: process.env.REPORTER_ROCKETCHAT_BRANCH,
				run: Number(process.env.REPORTER_ROCKETCHAT_RUN),
				headSha: process.env.REPORTER_ROCKETCHAT_HEAD_SHA,
				author: process.env.REPORTER_ROCKETCHAT_AUTHOR,
				run_url: process.env.REPORTER_ROCKETCHAT_RUN_URL,
				pr: Number(process.env.REPORTER_ROCKETCHAT_PR),
				draft: process.env.REPORTER_ROCKETCHAT_DRAFT === 'true',
			},
		],
		process.env.FLAKINESS_PROJECT && ['@flakiness/playwright', { flakinessProject: process.env.FLAKINESS_PROJECT }],
		(process.env.GITHUB_ACTIONS !== 'true' || process.env.QASE_REPORT === 'true') && [
			'playwright-qase-reporter',
			{
				apiToken: `${process.env.QASE_API_TOKEN}`,
				rootSuiteTitle: 'Rocket.chat automation',
				projectCode: 'RC',
				runComplete: true,
				basePath: 'https://api.qase.io/v1',
				logging: true,
				uploadAttachments: false,
				environmentId: '1',
			},
		],
	].filter(Boolean) as unknown as PlaywrightTestConfig['reporter'],
	testDir,
	testIgnore: excludeOtherShards(),
	workers: 1,
	timeout: 60 * 1000,
	globalTimeout: (process.env.IS_EE === 'true' ? 50 : 40) * 60 * 1000,
	maxFailures: process.env.CI ? 5 : undefined,
	// Retry on CI only.
	retries: parseInt(String(process.env.PLAYWRIGHT_RETRIES)) || 0,
} as PlaywrightTestConfig;
