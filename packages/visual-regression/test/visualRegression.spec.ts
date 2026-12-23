import fs from 'fs';
import path from 'path';

import type { Page, TestInfo } from '@playwright/test';
import { expect, test } from '@playwright/test';

const packageDir = process.env.PACKAGE_DIR ?? process.cwd();

const storybookStaticDir = path.join(packageDir, 'storybook-static') ?? path.join(process.cwd(), 'storybook-static');

const storybook = JSON.parse(fs.readFileSync(path.join(storybookStaticDir, 'index.json'), 'utf-8'));

// Only run tests on stories, not other documentation pages; g0 characterization specs assert behavior and benchmark stories measure time, not pixels.
// A story opts out with the `no-visual-regression` tag.
const stories = Object.values(storybook.entries).filter(
	(e: any) =>
		e.type === 'story' && !e.tags?.includes('g0') && !e.tags?.includes('no-visual-regression') && !e.title.startsWith('Benchmarks/'),
);

const screenshotOptions = { fullPage: true, animations: 'disabled' } as const;

/**
 * Keeps what other sites answer, and how fast, out of the screenshots: a story that loads from one stays in its loading
 * state. An `.invalid` host is how a story asks for a failed request, so it gets one.
 */
async function holdExternalRequests(page: Page, storybookUrl: string): Promise<void> {
	const { origin } = new URL(storybookUrl);

	await page.route(
		(url) => url.origin !== origin,
		async (route, request) => {
			if (new URL(request.url()).hostname.endsWith('.invalid')) {
				await route.abort();
			}
		},
	);
}

/** Takes a screenshot once the page stops changing, and fails if it never does. */
async function takeSettledScreenshot(page: Page): Promise<Buffer> {
	let screenshot = await page.screenshot(screenshotOptions);

	await expect(async () => {
		const previous = screenshot;
		screenshot = await page.screenshot(screenshotOptions);
		expect(previous.equals(screenshot), 'the page keeps changing').toBe(true);
	}).toPass({ timeout: 5_000 });

	return screenshot;
}

/** Fails if the story or its play function threw: Storybook then shows an error page or a half-played story, and goes on. */
async function expectStoryToHaveWorked(page: Page): Promise<void> {
	const failure = await page.evaluate(() =>
		['storyThrewException', 'storyErrored', 'playFunctionThrewException', 'unhandledErrorsWhilePlaying'].find((event) =>
			(globalThis as any).__STORYBOOK_ADDONS_CHANNEL__.last(event),
		),
	);

	expect(failure, 'the story failed').toBeUndefined();
}

/** Takes a new baseline of a story. If that fails, the old one stays: without it, the story would pass as new from then on. */
async function updateBaseline(page: Page, testInfo: TestInfo, snapshotName: string): Promise<void> {
	const baselinePath = testInfo.snapshotPath(snapshotName);
	const previous = fs.existsSync(baselinePath) ? fs.readFileSync(baselinePath) : undefined;

	// Over an existing baseline, Playwright writes the last screenshot even if the page never settled.
	fs.rmSync(baselinePath, { force: true });

	try {
		await expect(page).toHaveScreenshot([snapshotName], screenshotOptions);
		await expectStoryToHaveWorked(page);
	} catch (error) {
		fs.rmSync(baselinePath, { force: true });
		if (previous) {
			fs.writeFileSync(baselinePath, previous);
		}
		throw error;
	}
}

for (const story of stories as any[]) {
	test(`${story.title} ${story.name}`, async ({ page, baseURL }, testInfo) => {
		await holdExternalRequests(page, baseURL as string);

		const params = new URLSearchParams({
			id: story.id,
			viewMode: 'story',
		});

		await page.goto(`/iframe.html?${params.toString()}`, {
			waitUntil: 'domcontentloaded',
		});

		await page.evaluate(() => document.fonts.ready);

		const storybookRoot = page.locator('#storybook-root');
		await storybookRoot.waitFor({ state: 'visible' });

		// The root is visible before addons such as pseudo-states have changed the story. A comparison retries until it
		// matches, but a new baseline would keep the unfinished story.
		await page.waitForFunction(() => (globalThis as any).__STORYBOOK_ADDONS_CHANNEL__?.last('storyFinished'));

		const snapshotName = `${story.id}.png`;
		const isUpdating = testInfo.config.updateSnapshots === 'changed' || testInfo.config.updateSnapshots === 'all';

		if (isUpdating) {
			await updateBaseline(page, testInfo, snapshotName);
			return;
		}

		if (!fs.existsSync(testInfo.snapshotPath(snapshotName))) {
			testInfo.annotations.push({ type: 'new', description: 'This story has no baseline to compare with' });
			const screenshotPath = testInfo.outputPath(snapshotName);
			fs.writeFileSync(screenshotPath, await takeSettledScreenshot(page));
			await testInfo.attach(snapshotName, { path: screenshotPath, contentType: 'image/png' });
			await expectStoryToHaveWorked(page);
			return;
		}

		try {
			await expect(page).toHaveScreenshot([snapshotName], screenshotOptions);
		} catch (error) {
			// A page that doesn't settle and a story that failed don't match either, but they are broken, not visually different.
			await expectStoryToHaveWorked(page);

			// Playwright logs this once two screenshots in a row are the same. Without it, the page never settled, or there was
			// not even a screenshot to compare.
			if ((error as Error).message.includes('captured a stable screenshot')) {
				testInfo.annotations.push({ type: 'visual-difference' });
			}

			throw error;
		}

		await expectStoryToHaveWorked(page);
	});
}
