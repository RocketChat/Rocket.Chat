import type { Locator, Page } from '@playwright/test';

import { expect } from '../../utils/test';

/** The menu the room header's video call button opens when the room has calls to show. */
export class VideoCallMenu {
	constructor(
		private readonly page: Page,
		readonly btnVideoCall: Locator,
	) {}

	private get selectVideoCallMenu(): Locator {
		return this.page.getByRole('menu', { name: 'Video call', exact: true });
	}

	get btnStartNew(): Locator {
		return this.selectVideoCallMenu.getByRole('menuitem', { name: 'Start new', exact: true });
	}

	get btnConferenceLinks(): Locator {
		return this.selectVideoCallMenu.getByRole('menuitem', { name: 'Conference links', exact: true });
	}

	get btnHistory(): Locator {
		return this.selectVideoCallMenu.getByRole('menuitem', { name: 'History', exact: true });
	}

	async open(): Promise<void> {
		await this.btnVideoCall.click();
		await expect(this.selectVideoCallMenu).toBeVisible();
	}

	async startNew(): Promise<void> {
		await this.open();
		await this.btnStartNew.click();
	}

	/** Opens the room's calls panel on its links, by tap where the test runs on a touch screen. */
	async openConferenceLinks({ tap = false } = {}): Promise<void> {
		await this.open();
		await (tap ? this.btnConferenceLinks.tap() : this.btnConferenceLinks.click());
	}

	async openHistory(): Promise<void> {
		await this.open();
		await this.btnHistory.click();
	}
}
