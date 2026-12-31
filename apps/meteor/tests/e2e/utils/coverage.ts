import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

import type { BrowserContext, CDPSession, Page } from '@playwright/test';

const RAW_COVERAGE_DIR = path.join(process.cwd(), '.v8_coverage');

const sessions = new WeakMap<Page, Promise<CDPSession>>();

const openSession = async (page: Page): Promise<CDPSession> => {
	const session = await page.context().newCDPSession(page);
	await session.send('Profiler.enable');
	await session.send('Profiler.startPreciseCoverage', { callCount: false, detailed: true });
	return session;
};

/** Resolves once the browser records which code the page runs. A page already being recorded is left as it is. */
export const startPageCoverage = (page: Page): Promise<CDPSession> => {
	const session = sessions.get(page) ?? openSession(page);
	sessions.set(page, session);
	return session;
};

/** Records the pages the context has and the ones it opens later. */
export const startContextCoverage = async (context: BrowserContext): Promise<void> => {
	// A page can close before its recording starts; one still open reports the failure when its coverage is written.
	context.on('page', (page) => void startPageCoverage(page).catch(() => undefined));
	await Promise.all(context.pages().map(startPageCoverage));
};

/** Writes what the open pages of the context ran, for `vite/clientCoverage.mjs` to report, and closes them. */
export const writeContextCoverage = async (context: BrowserContext): Promise<void> => {
	await fs.promises.mkdir(RAW_COVERAGE_DIR, { recursive: true });
	await Promise.all(
		context.pages().map(async (page) => {
			const session = await startPageCoverage(page);
			const { result } = await session.send('Profiler.takePreciseCoverage');
			const bundle = result.filter(({ url }) => url.includes('/bundle/'));
			await fs.promises.writeFile(path.join(RAW_COVERAGE_DIR, `${randomUUID()}.json`), JSON.stringify({ result: bundle }));
			await page.close();
		}),
	);
};
