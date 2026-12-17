import { faker } from '@faker-js/faker';
import type { Locator, Page } from '@playwright/test';
import type { IRoom } from '@rocket.chat/core-typings';

import { BASE_URL, IS_EE } from './config/constants';
import { createAuxContext } from './fixtures/createAuxContext';
import { Users } from './fixtures/userStates';
import { ConferenceWindow, HomeChannel } from './page-objects';
import {
	createConferenceLink,
	createTargetChannelAndReturnFullRoom,
	deleteChannel,
	emptyConference,
	getVideoConferenceProviderName,
	leaveCallAs,
	listConferenceLinks,
	listJoinableCalls,
	setSettingValueById,
	startConferenceFromLink,
} from './utils';
import { preserveSettings } from './utils/preserveSettings';
import type { BaseTest } from './utils/test';
import { expect, test } from './utils/test';

test.use({ storageState: Users.user1.state });

// A real LiveKit server, for the case that stays in a call. Without one, a call window that cannot connect leaves
// the call and closes, so that case is skipped.
const sfu = {
	url: process.env.E2E_LIVEKIT_URL,
	apiKey: process.env.E2E_LIVEKIT_API_KEY,
	apiSecret: process.env.E2E_LIVEKIT_API_SECRET,
};
const hasSfu = Boolean(sfu.url && sfu.apiKey && sfu.apiSecret);

// The server never contacts the SFU on its own, so placeholder values are enough to register the native provider.
// The browser does: only a case that joins media needs the real ones.
const nativeProviderSettings = {
	VideoConf_LiveKit_Enabled: true,
	VideoConf_LiveKit_Url: sfu.url || 'wss://livekit.invalid',
	VideoConf_LiveKit_Api_Key: sfu.apiKey || 'api-key',
	VideoConf_LiveKit_Api_Secret: sfu.apiSecret || 'api-secret',
	VideoConf_Conference_Window_Enabled: true,
	VideoConf_Default_Provider: 'livekit',
} as const;

const callers = [Users.user1, Users.user2];

const phone = { width: 375, height: 812 };

// Earlier runs leave links behind, so every title carries a token of its own.
const runToken = () => faker.string.alpha({ length: 10, casing: 'lower' });

const addressOf = (url: string) => `${BASE_URL}/conference/r/${url}`;

const callAddressOf = (callId: string) => `${BASE_URL}/conference/${callId}`;

const expectInsideViewport = async (locator: Locator, width: number) => {
	await expect(locator).toBeVisible();
	const box = await locator.boundingBox();

	expect(box).not.toBeNull();
	expect(box?.x).toBeGreaterThanOrEqual(0);
	expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);
};

/**
 * Conference links, walked through the room's calls panel, reached from the video call menu, and the call window
 * they open.
 *
 * Every other suite runs on the tester app's provider, which runs no call inside Rocket.Chat and so never offers
 * links. This one switches the workspace to the native provider for its own cases and puts every setting back
 * afterwards.
 *
 * A conference that has to be running while a case looks at it is started through the API by a user who opens no
 * window: nobody joins it, so nothing ends it until the case empties it on the way out.
 */
test.describe('video conference links', () => {
	let poHomeChannel: HomeChannel;
	let auxPages: Page[] = [];
	let disposableChannels: string[] = [];
	let startedConferences: string[] = [];

	test.skip(!IS_EE, 'Enterprise Only');

	preserveSettings(Object.keys(nativeProviderSettings));

	test.beforeAll(async ({ api }) => {
		for (const [id, value] of Object.entries(nativeProviderSettings)) {
			await setSettingValueById(api, id, value);
		}

		// Without the `video-conference-native` license module the provider never registers, and every case below
		// would be asserting against a header button that is not a menu. Said in the output, never a quiet pass.
		let providerName: string | undefined;
		await expect
			.poll(async () => {
				providerName = await getVideoConferenceProviderName(api);
				return providerName;
			})
			.toBe('livekit')
			.catch(() => undefined);

		test.skip(
			providerName !== 'livekit',
			`The native provider did not register (the workspace license has no video-conference-native module?); the active provider is ${providerName ?? 'none'}.`,
		);
	});

	test.beforeEach(async ({ page }) => {
		poHomeChannel = new HomeChannel(page);
	});

	test.afterEach(async ({ api, page, request }) => {
		await Promise.all(auxPages.map((auxPage) => auxPage.context().close()));
		auxPages = [];

		await Promise.all(
			page
				.context()
				.pages()
				.filter((openPage) => openPage !== page)
				.map((openPage) => openPage.close()),
		);

		// A window reloaded or closed mid-call may never report its leave, so whoever is still in a call is taken out
		// of it here.
		await Promise.all(
			callers.map(async (user) => {
				const calls = await listJoinableCalls(request, user);
				await Promise.all(calls.filter(({ joined }) => joined).map(({ callId }) => leaveCallAs(request, user, callId)));
			}),
		);

		// A conference nobody ever joined would otherwise stay live for a day.
		await Promise.all(startedConferences.map((callId) => emptyConference(api, callId)));
		startedConferences = [];

		await Promise.all(disposableChannels.map((name) => deleteChannel(api, name)));
		disposableChannels = [];

		await expect.poll(async () => (await Promise.all(callers.map((user) => listJoinableCalls(request, user)))).flat().length).toBe(0);
	});

	// The tester moderates every channel, so it may manage its links; user2 is a plain member.
	const createChannel = async (api: BaseTest['api']): Promise<IRoom & { name: string }> => {
		const { channel } = await createTargetChannelAndReturnFullRoom(api, { members: ['user1', 'user2'] });
		const name = channel.name as string;
		disposableChannels.push(name);
		expect((await api.post('/channels.addModerator', { roomId: channel._id, userId: Users.user1.data._id })).status()).toBe(200);

		return { ...channel, name };
	};

	const startConference = async (api: BaseTest['api'], conferenceRoomId: string): Promise<string> => {
		const callId = await startConferenceFromLink(api, conferenceRoomId);
		startedConferences.push(callId);

		return callId;
	};

	test('should create a link, copy it, open it, and offer to join it while its conference runs', async ({
		api,
		browser,
		context,
		page,
	}) => {
		// Two users, call windows and the app behind them: more than the default minute on a loaded runner.
		test.setTimeout(120_000);
		await context.grantPermissions(['clipboard-read', 'clipboard-write']);

		const channel = await createChannel(api);
		const title = `Planning ${runToken()}`;
		const menu = poHomeChannel.videoCallMenu;
		const { calls } = poHomeChannel.tabs;

		await poHomeChannel.gotoChannel(channel.name);

		await test.step('the header button offers to start a call, the conference links and the call history', async () => {
			await menu.open('split');

			await expect(menu.btnStartNew).toBeVisible();
			await expect(menu.btnConferenceLinks).toBeVisible();
			await expect(menu.btnHistory).toBeVisible();
			await page.keyboard.press('Escape');
		});

		await test.step('Conference links opens the calls panel on its Links tab, with no links yet', async () => {
			await menu.openConferenceLinks({ mode: 'split' });

			await expect(calls.btnLinksTab).toHaveAttribute('aria-selected', 'true');
			await expect(calls.btnHistoryTab).toHaveAttribute('aria-selected', 'false');
			await expect(calls.textNoConferenceLinks).toBeVisible();
		});

		const link = await test.step('a link created from the panel is listed under its title, at an address of random words', async () => {
			await calls.btnCreateLink.click();
			await expect(calls.textCreateLinkTitle).toBeVisible();

			await calls.inputLinkName.fill(title);
			await calls.btnCreate.click();

			await expect(calls.textCreateLinkTitle).toHaveCount(0);
			await poHomeChannel.toastMessage.waitForDisplay({ type: 'success', message: 'Link created' });
			await expect(calls.getBtnLink(title)).toBeVisible();

			const links = await listConferenceLinks(api, channel._id);
			expect(links.map(({ url }) => url)).toEqual([expect.stringMatching(/^[a-z]+-[a-z]+-[a-z]+$/)]);

			return links[0];
		});
		const address = addressOf(link.url);

		await test.step('copying the link puts its address on the clipboard', async () => {
			await calls.useLinkAction(title, 'Copy link');

			await poHomeChannel.toastMessage.waitForDisplay({ type: 'success', message: 'Copied' });
			await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(address);
		});

		await test.step('opening the link shows the start preflight, named after the link, at its address', async () => {
			const callWindow = await ConferenceWindow.openedBy(page, () => calls.getBtnLink(title).click());

			await expect(callWindow.getPreflightHeading('Start a new conference')).toBeVisible();
			await expect(callWindow.getTextCallName(title)).toBeVisible();
			await expect(callWindow.inputCallName).toHaveCount(0);
			await expect(callWindow.page).toHaveURL(address);

			// Starting from here would join media, which needs a real SFU: the case below does that.
			await callWindow.page.close();
		});

		const callId = await test.step('a conference started from the link is the only one it runs', async () => {
			const started = await startConference(api, link._id);

			await expect(poHomeChannel.content.videoConfMessageBlock).toHaveCount(1);
			expect(await listConferenceLinks(api, channel._id)).toEqual([expect.objectContaining({ url: link.url, ongoingCallId: started })]);

			// A second start answers the conference already running rather than starting another.
			expect(await startConferenceFromLink(api, link._id)).toBe(started);
			await expect(poHomeChannel.content.videoConfMessageBlock).toHaveCount(1);

			return started;
		});

		await test.step("a second user opening the same address is taken to that conference's join preflight", async () => {
			const { page: user2Page } = await createAuxContext(browser, Users.user2);
			auxPages.push(user2Page);

			const user2Window = await ConferenceWindow.openAt(user2Page, address, (window) => window.getPreflightHeading('Join the conference'));

			await expect(user2Window.btnJoinCall).toBeVisible();
			await expect(user2Window.page).toHaveURL(callAddressOf(callId));
		});

		await test.step('the panel marks the link as ongoing', async () => {
			// Read afresh: the list in the page was read before the conference started.
			await poHomeChannel.gotoChannel(channel.name);
			await menu.openConferenceLinks({ mode: 'split' });

			await expect(calls.getTextOngoing(title)).toBeVisible();
			await expect(calls.getBtnLink(title)).toHaveAccessibleDescription('Ongoing');
		});

		await test.step('opening the ongoing link reaches the same conference, and starts nothing', async () => {
			const callWindow = await ConferenceWindow.openedBy(page, () => calls.getBtnLink(title).click());

			await expect(callWindow.getPreflightHeading('Join the conference')).toBeVisible();
			await expect(callWindow.page).toHaveURL(callAddressOf(callId));
			await expect(poHomeChannel.content.videoConfMessageBlock).toHaveCount(1);
			expect((await listConferenceLinks(api, channel._id))[0].ongoingCallId).toBe(callId);
		});
	});

	test("should take the starter and a joiner of a link to its conference's address, and keep them there on reload", async ({
		api,
		browser,
		page,
	}) => {
		test.skip(
			!hasSfu,
			'Joining a conference needs a real LiveKit server: set E2E_LIVEKIT_URL, E2E_LIVEKIT_API_KEY and E2E_LIVEKIT_API_SECRET.',
		);
		test.setTimeout(120_000);

		const channel = await createChannel(api);
		const title = `Planning ${runToken()}`;
		const { calls } = poHomeChannel.tabs;

		const address = addressOf((await createConferenceLink(api, channel._id, title)).url);
		await poHomeChannel.gotoChannel(channel.name);

		const { callWindow, callId } =
			await test.step("starting from the link puts the starter in the call, at the call's address", async () => {
				await poHomeChannel.videoCallMenu.openConferenceLinks({ mode: 'split' });
				const window = await ConferenceWindow.openedBy(page, () => calls.getBtnLink(title).click());
				await expect(window.page).toHaveURL(address);
				await window.btnStartCall.click();

				await expect(window.getBtnMembers(1)).toBeVisible();
				await expect(poHomeChannel.content.videoConfMessageBlock).toHaveCount(1);

				const [{ ongoingCallId }] = await listConferenceLinks(api, channel._id);
				expect(ongoingCallId).toBeDefined();
				await expect(window.page).toHaveURL(callAddressOf(ongoingCallId as string));

				return { callWindow: window, callId: ongoingCallId as string };
			});

		await test.step("a second user opening the link joins the same call, at the call's address", async () => {
			const { page: user2Page } = await createAuxContext(browser, Users.user2);
			auxPages.push(user2Page);

			const user2Window = await ConferenceWindow.openAt(user2Page, address, (window) => window.getPreflightHeading('Join the conference'));
			await expect(user2Window.page).toHaveURL(callAddressOf(callId));
			await user2Window.btnJoinCall.click();

			await expect(user2Window.getBtnMembers(2)).toBeVisible();
			await expect(callWindow.getBtnMembers(2)).toBeVisible();
		});

		await test.step('reloading the starter window lands on the join preflight of the same call', async () => {
			await callWindow.page.reload();

			await expect(callWindow.getPreflightHeading('Join the conference')).toBeVisible();
			await expect(callWindow.page).toHaveURL(callAddressOf(callId));
			await expect(poHomeChannel.content.videoConfMessageBlock).toHaveCount(1);
			expect((await listConferenceLinks(api, channel._id))[0].ongoingCallId).toBe(callId);
		});
	});

	test('should rename a link and keep its address', async ({ api, context, page }) => {
		await context.grantPermissions(['clipboard-read', 'clipboard-write']);

		const channel = await createChannel(api);
		const token = runToken();
		const oldTitle = `Planning ${token}`;
		const newTitle = `Retro ${token}`;
		const { calls } = poHomeChannel.tabs;

		const address = addressOf((await createConferenceLink(api, channel._id, oldTitle)).url);

		await poHomeChannel.gotoChannel(channel.name);
		await poHomeChannel.videoCallMenu.openConferenceLinks({ mode: 'split' });

		await test.step('Edit opens a dialog holding the title', async () => {
			await calls.useLinkAction(oldTitle, 'Edit');

			await expect(calls.textRenameLinkTitle).toBeVisible();
			await expect(calls.inputLinkName).toHaveValue(oldTitle);
		});

		await test.step('a new name replaces the old one in the panel', async () => {
			await calls.inputLinkName.fill(newTitle);
			await calls.btnRename.click();

			await poHomeChannel.toastMessage.waitForDisplay({ type: 'success', message: 'Link renamed' });

			await expect(calls.getBtnLink(newTitle)).toBeVisible();
			await expect(calls.getBtnLink(oldTitle)).toHaveCount(0);
		});

		await test.step('the link is copied with the address it had', async () => {
			await calls.useLinkAction(newTitle, 'Copy link');

			await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(address);
		});

		await test.step('the address opens the link under its new name', async () => {
			const callWindow = await ConferenceWindow.openAt(await context.newPage(), address, (window) =>
				window.getPreflightHeading('Start a new conference'),
			);

			await expect(callWindow.getTextCallName(newTitle)).toBeVisible();
		});
	});

	test('should delete a link and stop its address', async ({ api, context }) => {
		const channel = await createChannel(api);
		const title = `Planning ${runToken()}`;
		const { calls } = poHomeChannel.tabs;

		const address = addressOf((await createConferenceLink(api, channel._id, title)).url);

		await poHomeChannel.gotoChannel(channel.name);
		await poHomeChannel.videoCallMenu.openConferenceLinks({ mode: 'split' });

		await test.step('Delete asks first, naming the link', async () => {
			await calls.useLinkAction(title, 'Delete');

			await expect(calls.textDeleteLinkTitle).toBeVisible();
			await expect(calls.getTextDeleteLink(title)).toBeVisible();
		});

		await test.step('confirming takes it out of the panel, and the panel has no links left', async () => {
			await calls.btnConfirmDelete.click();

			await poHomeChannel.toastMessage.waitForDisplay({ type: 'success', message: 'Link deleted' });

			await expect(calls.getBtnLink(title)).toHaveCount(0);
			await expect(calls.textNoConferenceLinks).toBeVisible();
			await expect(calls.btnCreateLink).toBeVisible();

			expect(await listConferenceLinks(api, channel._id)).toEqual([]);
		});

		await test.step('its address says the link no longer exists', async () => {
			const callWindow = await ConferenceWindow.openAt(await context.newPage(), address, (window) => window.textLinkGone);

			await expect(callWindow.textLinkGone).toBeVisible();
		});
	});

	test('should list the links to a plain member, with nothing to create, rename or delete', async ({ api, browser }) => {
		const channel = await createChannel(api);
		const title = `Planning ${runToken()}`;

		await createConferenceLink(api, channel._id, title);

		const { page: user2Page } = await createAuxContext(browser, Users.user2);
		auxPages.push(user2Page);
		const user2Channel = new HomeChannel(user2Page);
		const { calls } = user2Channel.tabs;

		await user2Channel.gotoChannel(channel.name);
		await user2Channel.videoCallMenu.openConferenceLinks({ mode: 'split' });

		await calls.getBtnLink(title).hover();
		await expect(calls.getBtnLinkAction(title, 'Copy link')).toBeVisible();
		await expect(calls.getBtnLinkAction(title, 'Edit')).toHaveCount(0);
		await expect(calls.getBtnLinkAction(title, 'Delete')).toHaveCount(0);
		await expect(calls.btnCreateLink).toHaveCount(0);
	});

	test.describe('at phone width', () => {
		test.use({ viewport: phone, hasTouch: true });

		test('should reach the menu, the create dialog, the link actions and the start preflight at phone width', async ({ api, page }) => {
			const channel = await createChannel(api);
			const token = runToken();
			const seededTitle = `Planning ${token}`;
			const createdTitle = `Standup ${token}`;
			const menu = poHomeChannel.videoCallMenu;
			const { calls } = poHomeChannel.tabs;

			const seededAddress = addressOf((await createConferenceLink(api, channel._id, seededTitle)).url);

			await poHomeChannel.gotoChannel(channel.name);

			await test.step('the video call button stays on the header and its menu opens the calls panel by tap', async () => {
				await expect(menu.btnVideoCall).toBeVisible();
				await menu.openConferenceLinks({ mode: 'split', tap: true });

				await expectInsideViewport(calls.getBtnLink(seededTitle), phone.width);
				await expectInsideViewport(calls.btnCreateLink, phone.width);
			});

			await test.step('the create dialog fits the screen and creates a link', async () => {
				await calls.btnCreateLink.tap();

				for (const locator of [calls.textCreateLinkTitle, calls.inputLinkName, calls.btnCreate, calls.btnCancelCreate]) {
					await expectInsideViewport(locator, phone.width);
				}

				await calls.inputLinkName.fill(createdTitle);
				await calls.btnCreate.tap();
				await poHomeChannel.toastMessage.waitForDisplay({ type: 'success', message: 'Link created' });

				await expect(calls.getBtnLink(createdTitle)).toBeVisible();
			});

			await test.step("a link's actions fit the screen", async () => {
				await calls.getBtnLink(seededTitle).hover();

				for (const action of ['Copy link', 'Edit', 'Delete'] as const) {
					await expectInsideViewport(calls.getBtnLinkAction(seededTitle, action), phone.width);
				}
			});

			await test.step("tapping a link shows the start preflight within the screen, at the link's address", async () => {
				const callWindow = await ConferenceWindow.openedBy(page, () => calls.getBtnLink(seededTitle).tap());

				await expect(callWindow.getPreflightHeading('Start a new conference')).toBeVisible();
				await expectInsideViewport(callWindow.btnStartCall, phone.width);
				await expect(callWindow.page).toHaveURL(seededAddress);
			});
		});
	});
});
