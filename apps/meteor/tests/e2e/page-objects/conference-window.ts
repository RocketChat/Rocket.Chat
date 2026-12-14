import type { Locator, Page } from '@playwright/test';

import { expect } from '../utils/test';
import { Listbox } from './fragments/listbox';

/**
 * The call window: the separate browser window `VideoConf_Conference_Window_Enabled` opens a conference in.
 *
 * It is a page of its own rather than a surface inside the app, so it takes a `Page` — the one handed over by
 * `context.waitForEvent('page')` — and every locator here is scoped to that window. Nothing in it is reachable
 * from the main app's page object, and the main app is deliberately not reachable from here: the window renders
 * standalone, with no navbar and no sidebar.
 *
 * Two screens live behind the same URL. `/conference/new?rid=…` is the preflight for a call that does not exist
 * yet — confirming it is what creates the conference — and `/conference/<callId>` is either the join preflight
 * or the call itself, depending on whether this window has joined. A conference link, `/conference/r/<address>`,
 * is the preflight that starts the link's conference, and moves to `/conference/<callId>` once it runs.
 */
export class ConferenceWindow {
	constructor(public readonly page: Page) {}

	/**
	 * The call window as it is actually reached: something in the main app is clicked, the browser opens a window
	 * for it, and this is the handle on it.
	 *
	 * The wait is armed before the click, because `window.open` happens synchronously inside the click handler —
	 * asking for the page afterwards is a race with the window already being there.
	 */
	static async openedBy(page: Page, action: () => Promise<unknown>): Promise<ConferenceWindow> {
		const opening = page.context().waitForEvent('page');

		await action();

		const opened = await opening;
		const window = new ConferenceWindow(opened);
		window.recordDdp();
		await opened.waitForLoadState('domcontentloaded');

		// The test provider's relative iframe URL would boot another Rocket.Chat client and steal focus.
		await opened.route('**/test/videoconference/**', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));

		return window;
	}

	/**
	 * The call window as someone reaches it with an address they were given, such as a conference link: `page` is
	 * taken to that address and handed back once it shows `screen`, the one the caller expects there.
	 */
	static async openAt(page: Page, address: string, screen: (window: ConferenceWindow) => Locator): Promise<ConferenceWindow> {
		const window = new ConferenceWindow(page);
		window.recordDdp();
		await page.goto(address);
		await expect(screen(window)).toBeVisible();

		return window;
	}

	/**
	 * The DDP frames this window sends and receives, for a test that needs to say *why* the window did not
	 * react — a subscription refused, or one never asked for, looks exactly like one that simply went quiet.
	 *
	 * Recorded from the moment the window is handed over, since the subscription it is opened for is made during
	 * load. Traces do not carry WebSocket frames, so a test that wants them has to keep them itself.
	 */
	readonly ddp: string[] = [];

	private recordDdp(): void {
		this.page.on('websocket', (ws) => {
			this.ddp.push(`>>> open ${ws.url()}`);
			ws.on('framesent', ({ payload }) => this.ddp.push(`>>> ${String(payload).slice(0, 400)}`));
			ws.on('framereceived', ({ payload }) => this.ddp.push(`<<< ${String(payload).slice(0, 400)}`));
			ws.on('close', () => this.ddp.push('>>> closed'));
		});
	}

	/**
	 * Every frame, unfiltered.
	 *
	 * Filtering on the stream name is what hid the answer last time: a `ready` or a `nosub` names only the
	 * subscription's id, never the stream, and those two are the whole difference between a subscription that
	 * was refused and one that was accepted and then stayed silent. Frames are already capped at 400 characters
	 * each, so keeping all of them costs little and cannot leave out the line that matters.
	 */
	ddpFrames(): string[] {
		return this.ddp;
	}

	// ---------------------------------------------------------------------------------------------------------
	// Preflight
	// ---------------------------------------------------------------------------------------------------------

	/** The screen's own heading, and the only `h2` on it. */
	getPreflightHeading(text: string | RegExp): Locator {
		return this.page.getByRole('heading', { level: 2, name: text });
	}

	get inputCallName(): Locator {
		return this.page.getByRole('textbox', { name: 'Call name' });
	}

	/** The name a conference link's preflight shows, which nobody can change there. */
	getTextCallName(title: string): Locator {
		return this.page.getByRole('heading', { level: 3, name: title, exact: true });
	}

	get checkboxRingPeople(): Locator {
		return this.page.getByRole('checkbox', { name: 'Ring people' });
	}

	/**
	 * What is actually clicked to answer the ring question: the checkbox's own input is drawn over by Fuselage,
	 * and the label beside it is what a user hits.
	 */
	get labelRingPeople(): Locator {
		return this.page.getByText('Ring people', { exact: true });
	}

	get textWillBeNotified(): Locator {
		return this.page.getByText('will be notified when you start the call');
	}

	get btnStartCall(): Locator {
		return this.page.getByRole('button', { name: 'Start call', exact: true });
	}

	getBtnCall(name: string): Locator {
		return this.page.getByRole('button', { name: `Call ${name}`, exact: true });
	}

	get btnJoinCall(): Locator {
		return this.page.getByRole('button', { name: 'Join call', exact: true });
	}

	get btnCancel(): Locator {
		return this.page.getByRole('button', { name: 'Cancel', exact: true });
	}

	get textPeopleInTheCall(): Locator {
		return this.page.getByText('People in the call', { exact: true });
	}

	/** The provider's device toggles, of which only the ones it declares a capability for are rendered. */
	get btnMic(): Locator {
		return this.page.getByRole('button', { name: /^Mic (On|Off)$/ });
	}

	get btnCam(): Locator {
		return this.page.getByRole('button', { name: /^Cam (On|Off)$/ });
	}

	// ---------------------------------------------------------------------------------------------------------
	// The call
	// ---------------------------------------------------------------------------------------------------------

	/**
	 * The window's own bar above the call and its panels: `CallTopBar` renders a named `<header>`.
	 *
	 * Named, and matched by that name, because it is *not* the only banner a modal can put in the window —
	 * Fuselage's `ModalHeader` is a `header` too, and a `dialog` ancestor does not stop it being one. The
	 * chat-access notice above the bar is a `status` rather than a banner, and the room header inside the chat
	 * panel is suppressed by the embedded layout.
	 */
	get topBar(): Locator {
		return this.page.getByRole('banner', { name: 'Call', exact: true });
	}

	/** How long the call has been running — a live region counting up, which is what `timer` says. */
	get timer(): Locator {
		return this.topBar.getByRole('timer');
	}

	/**
	 * The members button, whose accessible name carries the count of who is in the call — the badge that draws
	 * it is `aria-hidden`, so the name is the only place the number is readable. Its `title` says the same.
	 */
	get btnMembers(): Locator {
		return this.page.getByRole('button', { name: /\d+ (person|people) in the call/ });
	}

	getBtnMembers(count: number): Locator {
		return this.page.getByRole('button', { name: `${count} ${count === 1 ? 'person' : 'people'} in the call`, exact: true });
	}

	get btnChat(): Locator {
		return this.page.getByRole('button', { name: /^Chat(,|$)/ });
	}

	/** The provider's page, framed rather than handed a tab of its own. Named with `aria-label`, never `title`. */
	get frameProvider(): Locator {
		return this.page.getByLabel('Conference call', { exact: true });
	}

	// ---------------------------------------------------------------------------------------------------------
	// Side panels — members and chat share one slot
	// ---------------------------------------------------------------------------------------------------------

	get panelTitle(): Locator {
		return this.page.getByRole('heading', { level: 5 });
	}

	/**
	 * The panel title addressed by what it says. The chat's title has an icon between its words, so its own name
	 * is the label on the span around them — `Chat in <room>` — rather than the text as it happens to be laid out.
	 */
	getPanelTitle(name: string | RegExp): Locator {
		return this.page.getByRole('heading', { level: 5, name });
	}

	get btnClosePanel(): Locator {
		return this.page.locator('[data-qa="ContextualbarActionClose"]');
	}

	/**
	 * The composer inside the chat panel, named after the room it posts to.
	 *
	 * Which room's chat the panel is showing, asked of the thing that would actually send a message there. The
	 * panel's *title* is a separate claim, and one the code and the setting currently disagree about — see the
	 * fixme'd case in `video-conference-call-window.spec.ts` — so anything that only needs "the chat for this
	 * room took the slot" asks here instead.
	 */
	getChatComposer(room: string): Locator {
		return this.page.getByRole('textbox', { name: `Message #${room}`, exact: true });
	}

	get btnAddPeople(): Locator {
		return this.page.getByRole('button', { name: 'Add people', exact: true });
	}

	get listInCall(): Locator {
		return this.groupMembers.getByRole('list', { name: 'In call', exact: true });
	}

	get listNotInTheCall(): Locator {
		return this.groupMembers.getByRole('list', { name: 'Not in the call', exact: true });
	}

	/**
	 * Everything the People panel lists. A `group` rather than a list: the panel holds one list per section —
	 * `In call` and `Not in the call` — because the headings between them are not list items.
	 */
	get groupMembers(): Locator {
		return this.page.getByRole('group', { name: 'Members', exact: true });
	}

	/**
	 * The member rows themselves, across both sections. Exists so a roster can be asserted by what is on it
	 * rather than by what is missing from it.
	 */
	get memberRows(): Locator {
		return this.groupMembers.getByRole('listitem');
	}

	/**
	 * A member's status line in the People panel: `Ringing`, `Waiting for answer`, `Declined` or `Left`. A
	 * member who is in the call has no status line at all.
	 *
	 * A member's name and their status are two text nodes in one row, so they are asserted on separately —
	 * scoped to the list, which is what keeps them from matching the same words elsewhere in the window.
	 */
	getMemberStatus(status: 'Ringing' | 'Waiting for answer' | 'Declined' | 'Left'): Locator {
		return this.groupMembers.getByText(status, { exact: true });
	}

	getBtnRingMember(name: string): Locator {
		return this.groupMembers.getByRole('button', { name: `Ring ${name}`, exact: true });
	}

	getMember(name: string): Locator {
		return this.groupMembers.getByText(name, { exact: true });
	}

	// ---------------------------------------------------------------------------------------------------------
	// Add participants
	// ---------------------------------------------------------------------------------------------------------

	get dialogAddPeople(): Locator {
		return this.page.getByRole('dialog', { name: 'Add people', exact: true });
	}

	/** Labelled rather than named by its placeholder, which the first keystroke takes away. */
	get inputAddPeople(): Locator {
		return this.dialogAddPeople.getByRole('combobox', { name: 'People', exact: true });
	}

	get btnConfirmAddPeople(): Locator {
		return this.dialogAddPeople.getByRole('button', { name: 'Add', exact: true });
	}

	get listboxPeople(): Listbox {
		return new Listbox(this.page);
	}

	async addPeople(username: string): Promise<void> {
		await this.btnAddPeople.click();
		await this.inputAddPeople.click();
		await this.inputAddPeople.fill(username);
		await this.listboxPeople.selectOption(username, true);
		// The list stays open after a pick, over the dialog's buttons.
		await this.inputAddPeople.press('Tab');
		await this.btnConfirmAddPeople.click();
	}

	// ---------------------------------------------------------------------------------------------------------
	// States
	// ---------------------------------------------------------------------------------------------------------

	getStateTitle(title: string): Locator {
		return this.page.getByRole('heading', { name: title, level: 3 });
	}

	/** What a conference link shows someone who may not start it, until its conference starts. */
	getTextNotStarted(title: string): Locator {
		return this.getStateTitle(`${title} has not started yet`);
	}

	/** What the address of a conference link shows once the link is renamed or deleted. */
	get textLinkGone(): Locator {
		return this.page.getByText('This conference link no longer exists.');
	}

	get btnClose(): Locator {
		return this.page.getByRole('button', { name: 'Close', exact: true });
	}

	/** The call window carries none of the app's navigation, which is what "standalone" means for it. */
	get appNavigation(): Locator {
		return this.page.getByRole('navigation');
	}
}
