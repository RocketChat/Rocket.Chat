import type { Locator, Page } from '@playwright/test';

import { expect } from '../../utils/test';

/**
 * How the button is drawn: `split` for someone who may start, where a trigger next to the button opens the menu;
 * `menu` for someone who may not, where the button alone opens it.
 */
type VideoCallButtonMode = 'split' | 'menu';

/** The room header's video call button when the room has calls to show: it starts a call, beside a menu. */
export class VideoCallMenu {
	constructor(
		private readonly page: Page,
		readonly btnVideoCall: Locator,
		readonly btnVideoCallOptions: Locator,
	) {}

	private get selectVideoCallMenu(): Locator {
		return this.page.getByRole('menu', { name: /^Video call( options)?$/ });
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

	/** Waits for the button to be drawn as `mode`, since it is a plain start button until the room's calls are known. */
	async open(mode: VideoCallButtonMode): Promise<void> {
		if (mode === 'split') {
			await this.btnVideoCallOptions.click();
		} else {
			await expect(this.btnVideoCall).toHaveAttribute('aria-haspopup', 'true');
			await this.btnVideoCall.click();
		}

		await expect(this.selectVideoCallMenu).toBeVisible();
	}

	/** Starts a call from the button itself, as the header did before it had a menu. */
	async start(): Promise<void> {
		await this.btnVideoCall.click();
	}

	async startNew(): Promise<void> {
		await this.open('split');
		await this.btnStartNew.click();
	}

	/** Opens the room's calls panel on its links, by tap where the test runs on a touch screen. */
	async openConferenceLinks({ mode, tap = false }: { mode: VideoCallButtonMode; tap?: boolean }): Promise<void> {
		await this.open(mode);
		await (tap ? this.btnConferenceLinks.tap() : this.btnConferenceLinks.click());
	}

	async openHistory(mode: VideoCallButtonMode): Promise<void> {
		await this.open(mode);
		await this.btnHistory.click();
	}
}
