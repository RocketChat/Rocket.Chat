import fs from 'fs';
import path from 'path';

import { expect, test } from '@playwright/test';

import { config, packageDir } from '../packageConfig.js';

const storybookStaticDir = path.join(packageDir, 'storybook-static') ?? path.join(process.cwd(), 'storybook-static');

const storybook = JSON.parse(fs.readFileSync(path.join(storybookStaticDir, 'index.json'), 'utf-8'));

// Only run tests on stories, not other documentation pages; g0 characterization specs assert behavior and benchmark stories measure time, not pixels.
// A story opts out with the `no-visual-regression` tag; a package that sets `tag` compares only the stories that opt in with it.
const stories = Object.values(storybook.entries).filter(
	(e: any) =>
		e.type === 'story' &&
		(!config.tag || e.tags?.includes(config.tag)) &&
		!e.tags?.includes('g0') &&
		!e.tags?.includes('no-visual-regression') &&
		!e.title.startsWith('Benchmarks/'),
);

for (const story of stories as any[]) {
	test(`${story.title} ${story.name} should not have visual regressions`, async ({ page }) => {
		const params = new URLSearchParams({
			id: story.id,
			viewMode: 'story',
		});

		if (config.fixedTime) {
			await page.clock.setFixedTime(new Date(config.fixedTime));
		}

		await page.goto(`/iframe.html?${params.toString()}`, {
			waitUntil: config.waitForNetworkIdle ? 'networkidle' : 'domcontentloaded',
		});

		await page.evaluate(() => document.fonts.ready);

		const storybookRoot = page.locator('#storybook-root');
		await storybookRoot.waitFor({ state: 'visible' });

		await expect(page).toHaveScreenshot(`${story.id}.png`, {
			fullPage: true,
			animations: 'disabled',
		});
	});
}
