import type { Browser, Page } from '@playwright/test';

import { waitForApp } from '../utils/test';
import type { IUserState } from './userStates';

export const createAuxContext = async (
	browser: Browser,
	userState: IUserState,
	route = '/',
	waitForMainContent = true,
): Promise<{ page: Page }> => {
	const page = await browser.newPage({ storageState: userState.state });
	await page.goto(route);

	if (waitForMainContent) {
		await waitForApp(page.locator('#main-content'));
	}

	return { page };
};
