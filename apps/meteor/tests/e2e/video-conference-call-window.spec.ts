import { faker } from '@faker-js/faker';
import type { APIRequestContext, Browser, Page } from '@playwright/test';

import { BASE_API_URL, IS_EE } from './config/constants';
import { createAuxContext } from './fixtures/createAuxContext';
import type { IUserState } from './fixtures/userStates';
import { Users } from './fixtures/userStates';
import { ConferenceWindow, HomeChannel } from './page-objects';
import { createTargetChannel, deleteChannel, isChannelMember, setSettingValueById } from './utils';
import { preserveSettings } from './utils/preserveSettings';
import type { BaseTest } from './utils/test';
import { expect, test } from './utils/test';

test.use({ storageState: Users.user1.state });

type Session = { page: Page; poHomeChannel: HomeChannel };

type JoinableCall = { callId: string; name: string; joined: boolean };

const asUser = (user: IUserState) => ({ 'X-Auth-Token': user.data.loginToken, 'X-User-Id': user.data._id });

/** The calls `user` would be offered in the navbar right now — what the ongoing-calls button counts. */
const listJoinableCalls = async (request: APIRequestContext, user: IUserState): Promise<JoinableCall[]> => {
	const response = await request.get(`${BASE_API_URL}/video-conference.joinable`, { headers: asUser(user) });
	expect(response.status()).toBe(200);

	const { calls } = (await response.json()) as { calls: JoinableCall[] };
	return calls;
};

/** Takes `user` out of a call on the server, whatever state their call window was left in. */
const leaveCallAs = async (request: APIRequestContext, user: IUserState, callId: string): Promise<void> => {
	const response = await request.post(`${BASE_API_URL}/video-conference.leave`, { headers: asUser(user), data: { callId } });
	expect(response.status()).toBe(200);
};

/**
 * Every user this suite puts in a call. Nothing else runs against the workspace at the same time
 * (`workers: 1`), so whatever they are offered after a test is something that test left behind.
 */
const callers = [Users.user1, Users.user2, Users.user3];

/**
 * How light one of a page's palette tokens is, 0 to 1.
 *
 * A palette is read off the document root as CSS custom properties, so this is the only way to ask a page which
 * palette it ended up with — and asking in luminance rather than in hex means a case can say "this surface is
 * dark" without being a copy of Fuselage's colour values.
 */
const rootTokenLuminance = async (page: Page, token: string): Promise<number> => {
	// The palette is written by a style tag the app mounts, so on a window that has only just loaded there is a
	// moment where the token is not there yet. Waiting for it is a wait on a condition, not a pause.
	await page.waitForFunction((name) => !!getComputedStyle(document.documentElement).getPropertyValue(name).trim(), token);

	return page.evaluate((name) => {
		const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
		const channels = value.replace('#', '').match(/../g);

		if (!channels || channels.length < 3) {
			throw new Error(`${name} is ${value || 'unset'}, which is not a hex colour this can weigh`);
		}

		const [r, g, b] = channels.map((channel) => parseInt(channel, 16) / 255);

		return 0.2126 * r + 0.7152 * g + 0.0722 * b;
	}, token);
};

/**
 * The flow `VideoConf_Conference_Window_Enabled` turns on: a conference is placed, answered, joined and left in a
 * window of its own, and an incoming call is a row in the navbar's ongoing-calls list rather than a popup that
 * takes over the callee's screen.
 *
 * `video-conference-ring.spec.ts` is the proof the setting leaves the old flow alone, and is byte-identical to
 * develop for exactly that reason. This file is the proof of what replaces it, and nearly all of it needs two
 * browser contexts and two windows: a call has a caller and a callee, and the caller's own call lives in a
 * separate window from the app that placed it.
 *
 * Deliberate choices worth knowing before changing anything here:
 *
 * - **Names are how rows are addressed.** A call row is a link named after the call, so a call started in a
 *   channel is given a unique name at the preflight and that name is what picks its row out of the list. Unique
 *   rather than merely descriptive because these tests run alongside each other: it means one test cannot
 *   mistake another test's call for its own.
 * - **A call drops out of the joinable list the moment its last participant leaves** (`listJoinableCalls` skips
 *   calls nobody is in), so closing the call windows a test opened is the cleanup for the next one — the
 *   ten-second empty-call grace only governs when the conference is *ended*, not when it stops being offered.
 *   Closing reports the leave on a best-effort basis, though, so `afterEach` waits until nobody is offered a
 *   call, and fails the case that left one behind rather than the cases that trip over it.
 * - **A conference in a channel rings nobody** on this branch (`ee/server/configuration/videoConference.ts`
 *   registers ringing for DMs and group DMs only), so the other side discovers it through the list's own
 *   twenty-second poll. Those assertions carry an explicit timeout, which is a wait on a condition rather than
 *   a pause.
 */
test.describe('video conference call window', () => {
	let poHomeChannel: HomeChannel;
	let auxSessions: Page[] = [];
	let disposableChannels: string[] = [];

	test.skip(!IS_EE, 'Enterprise Only');

	// Put back whatever the workspace had, rather than a value this suite assumes: it shares a workspace with
	// every other suite, and one of the tests below turns persistent chat off part-way through.
	preserveSettings(['VideoConf_Conference_Window_Enabled', 'VideoConf_Enable_Persistent_Chat']);

	test.beforeAll(async ({ api }) => {
		await setSettingValueById(api, 'VideoConf_Conference_Window_Enabled', true);
	});

	test.beforeEach(async ({ page }) => {
		// These are multi-window journeys, and two of them wait on the joinable list's twenty-second poll for a
		// conference in a channel, which rings nobody. The default sixty seconds is not enough for that.
		test.setTimeout(150_000);

		poHomeChannel = new HomeChannel(page);
	});

	const openDirectChat = async () => {
		await poHomeChannel.goto();
		await poHomeChannel.navbar.openChat('user2');
	};

	test.afterEach(async ({ api, page, request }) => {
		// The aux contexts go first, and whole: closing a context takes the call windows opened inside it with it,
		// and each of those reports its user leaving on the way out. That is what keeps a call from being offered
		// to the next test.
		await Promise.all(auxSessions.map((auxPage) => auxPage.context().close()));
		auxSessions = [];

		await Promise.all(
			page
				.context()
				.pages()
				.filter((openPage) => openPage !== page)
				.map((callWindow) => callWindow.close()),
		);

		await Promise.all(disposableChannels.map((name) => deleteChannel(api, name)));
		disposableChannels = [];

		// Closing a window only *asks* for the leave: it is a best-effort `keepalive` request, and a window that is
		// closed before it has worked out how far its user got sends none. A leave that is lost keeps the call
		// offered to everyone in its room, and every later case that expects an empty ongoing-calls list fails on
		// it. So the leaves are waited for, and a call nobody left is cleared here and charged to the case that
		// opened it.
		const leftovers = async () =>
			(await Promise.all(callers.map(async (user) => ({ user, calls: await listJoinableCalls(request, user) })))).filter(
				({ calls }) => calls.length > 0,
			);

		await expect
			.poll(async () => (await leftovers()).length, { timeout: 10_000 })
			.toBe(0)
			.catch(() => undefined);

		const leaked = await leftovers();
		if (!leaked.length) {
			return;
		}

		await Promise.all(
			leaked.flatMap(({ user, calls }) => calls.filter(({ joined }) => joined).map(({ callId }) => leaveCallAs(request, user, callId))),
		);

		const report = leaked.map(
			({ user, calls }) => `${user.data.username}: ${calls.map(({ callId, name }) => `${name} (${callId})`).join(', ')}`,
		);
		throw new Error(`This case left calls running after its windows closed; they have been cleared through the API.\n${report.join('\n')}`);
	});

	const openSessionAs = async (browser: Browser, user: IUserState, channel?: string): Promise<Session> => {
		const page = await browser.newPage({ storageState: user.state });
		auxSessions.push(page);

		const home = new HomeChannel(page);
		if (channel) {
			await home.gotoChannel(channel);
		} else {
			await home.goto();
		}

		return { page, poHomeChannel: home };
	};

	const createSharedChannel = async (api: BaseTest['api'], members = ['user1', 'user2']): Promise<string> => {
		const name = await createTargetChannel(api, { members });
		disposableChannels.push(name);

		return name;
	};

	const openCallWindow = (session: { page: Page; poHomeChannel: HomeChannel }): Promise<ConferenceWindow> =>
		ConferenceWindow.openedBy(session.page, () => session.poHomeChannel.content.btnVideoCall.click());

	/**
	 * Starts a conference in a channel under a name of this test's own, and lands in it.
	 *
	 * The name is what makes the call addressable in the ongoing-calls list, and unique enough that no other
	 * test's call can answer for it.
	 */
	const startNamedConference = async (session: Session, channel: string, name: string): Promise<ConferenceWindow> => {
		const callWindow = await openCallWindow(session);

		await expect(callWindow.inputCallName).toHaveValue(`Meeting in "${channel}"`);
		await callWindow.inputCallName.fill(name);
		await callWindow.btnStartCall.click();
		await expect(callWindow.getBtnMembers(1)).toBeVisible();

		return callWindow;
	};

	/** Answers, or joins, the call listed under `name`, and returns the window it opened. */
	const joinFromList = async (session: Session, name: string): Promise<ConferenceWindow> => {
		await session.poHomeChannel.ongoingCalls.ensureOpen();

		return ConferenceWindow.openedBy(session.page, () => session.poHomeChannel.ongoingCalls.getCall(name).click());
	};

	test('should open the call in its own window instead of asking in the room', async ({ page }) => {
		await openDirectChat();

		const callWindow = await openCallWindow({ page, poHomeChannel });

		await test.step('opens a window on the conference route', async () => {
			await expect(callWindow.page).toHaveURL(/\/conference\/new\?.*rid=/);
		});

		await test.step('asks nothing in the room', async () => {
			// Neither the popup that used to ask about mic and camera, nor the one that used to hold the wait: the
			// window does both now.
			await expect(poHomeChannel.content.getVideoConfPopup('Start a call with user2')).not.toBeVisible();
			await expect(poHomeChannel.content.getVideoConfPopup('Calling user2')).not.toBeVisible();
		});

		await callWindow.page.close();
	});

	// Qase case 10.
	test('should leave no trace when the start preflight is cancelled', async ({ api, page, browser }) => {
		const channel = await createSharedChannel(api);
		const callName = `Meeting in "${channel}"`;
		const [user2] = await Promise.all([openSessionAs(browser, Users.user2), poHomeChannel.gotoChannel(channel)]);

		const callWindow = await openCallWindow({ page, poHomeChannel });

		await test.step('the window opens on a preflight for a conference that does not exist yet', async () => {
			await expect(callWindow.page).toHaveURL(/\/conference\/new\?.*rid=/);
			await expect(callWindow.getPreflightHeading('Start a new conference')).toBeVisible();
		});

		await test.step('cancelling closes the window', async () => {
			await callWindow.btnCancel.click();
			await expect.poll(() => callWindow.page.isClosed()).toBe(true);
		});

		await test.step('no conference message was posted', async () => {
			await expect(poHomeChannel.content.videoConfMessageBlock).toHaveCount(0);
		});

		await test.step('no call is listed in the room history', async () => {
			await poHomeChannel.roomToolbar.openCalls();
			await expect(page.getByRole('dialog', { name: 'Calls', exact: true }).getByText('No history')).toBeVisible();
		});

		await test.step('and nobody was offered a call', async () => {
			await expect(user2.poHomeChannel.ongoingCalls.findCallAnywhere(callName)).toHaveCount(0);
		});
	});

	// Qase case 11, and the half of case 49 that can be asserted from outside the window.
	test('should create the conference when the preflight is confirmed and settle the window on it', async ({ page, request }) => {
		await openDirectChat();

		const conferencesBefore = await poHomeChannel.content.videoConfMessageBlock.count();
		const callWindow = await openCallWindow({ page, poHomeChannel });

		await test.step('a direct call names the person being called', async () => {
			await expect(callWindow.getPreflightHeading('Start conference with user2')).toBeVisible();
		});

		await callWindow.getBtnCall('user2').click();

		await test.step('the window settles on the conference it just created', async () => {
			await expect(callWindow.page).toHaveURL(/\/conference\/[^/?]+$/);
			await expect(callWindow.getBtnMembers(1)).toBeVisible();
			await expect(callWindow.frameProvider).toBeVisible();
		});

		await test.step('and the room has the conference message', async () => {
			await expect(poHomeChannel.content.videoConfMessageBlock).toHaveCount(conferencesBefore + 1);
		});

		const conferenceUrl = callWindow.page.url();

		await test.step('reloading the window does not start a second conference', async () => {
			await callWindow.page.reload();

			// Only that the window comes back on the same conference and that the room still holds one call. What
			// it *shows* on the way back is deliberately not asserted here: the join lives in the window's own
			// query cache, so a reload asks the join preflight again — see the note in the report.
			await expect(callWindow.page).toHaveURL(conferenceUrl);
			await expect(poHomeChannel.content.videoConfMessageBlock).toHaveCount(conferencesBefore + 1);
		});

		// The reload is where this case gives up the one exit the others rely on: the leave the first page sent on
		// its way out can be lost with it, and the reloaded window has not joined, so closing it may report nothing.
		// user1 is taken out of the call explicitly instead, or it stays offered to user2 for the rest of the file.
		await leaveCallAs(request, Users.user1, new URL(conferenceUrl).pathname.split('/').pop() as string);
	});

	// Qase case 12, and case 41's "a call to offer is what puts the button there".
	test('should name a group conference on the way in and list it under that name', async ({ api, page, browser }) => {
		const channel = await createSharedChannel(api);
		const callName = `Sprint sync ${faker.string.uuid()}`;
		const [user2] = await Promise.all([openSessionAs(browser, Users.user2), poHomeChannel.gotoChannel(channel)]);

		await test.step('nothing is offered to user2 before the call', async () => {
			await expect(user2.poHomeChannel.ongoingCalls.btnOngoingCalls).toBeHidden();
		});

		const callWindow = await openCallWindow({ page, poHomeChannel });

		await test.step('the preflight offers the room as the name and asks nothing about ringing', async () => {
			await expect(callWindow.getPreflightHeading('Start a new conference')).toBeVisible();
			await expect(callWindow.inputCallName).toHaveValue(`Meeting in "${channel}"`);
			// A channel announces a call rather than ringing it, so there is nothing for the switch to change.
			await expect(callWindow.checkboxRingPeople).toHaveCount(0);
		});

		await callWindow.inputCallName.fill(callName);
		await callWindow.btnStartCall.click();

		await test.step('the name the caller chose is what the call is called', async () => {
			await expect(callWindow.getBtnMembers(1)).toBeVisible();
			await expect(callWindow.topBar.getByText(callName)).toBeVisible();
		});

		await test.step('and what the other side finds it listed under', async () => {
			// A conference in a channel rings nobody, so this is the joinable list's own poll finding it.
			await expect(user2.poHomeChannel.ongoingCalls.btnOngoingCalls).toBeVisible({ timeout: 45_000 });
			await user2.poHomeChannel.ongoingCalls.ensureOpen();
			await expect(user2.poHomeChannel.ongoingCalls.getCall(callName)).toBeVisible();
			await expect(user2.poHomeChannel.ongoingCalls.regionOngoingCalls.getByText('1 person joined')).toBeVisible();
		});
	});

	// Qase case 13.
	test('should honour the ring choice on a direct call', async ({ page, browser }) => {
		// Opened before the call and looking at the very room it will be placed in: a ring only reaches a client
		// that is there to receive it, so a callee opened afterwards would prove nothing by staying quiet.
		const [user2] = await Promise.all([openSessionAs(browser, Users.user2), openDirectChat()]);
		await user2.poHomeChannel.navbar.openChat('user1');
		// Counted only once the history has finished arriving, or the baseline would be a room still loading.
		await user2.poHomeChannel.content.waitForChannel();

		// This DM carries the other tests' calls too, so what the last step waits for is one *more* than this.
		const conferencesBefore = await user2.poHomeChannel.content.videoConfMessageBlock.count();

		const callWindow = await openCallWindow({ page, poHomeChannel });

		await test.step('the preflight asks, and says what saying yes means', async () => {
			await expect(callWindow.checkboxRingPeople).toBeChecked();
			await expect(callWindow.textWillBeNotified).toBeVisible();
		});

		await test.step('saying no takes the promise back', async () => {
			await callWindow.labelRingPeople.click();
			await expect(callWindow.checkboxRingPeople).not.toBeChecked();
			await expect(callWindow.textWillBeNotified).toBeHidden();
		});

		await callWindow.getBtnCall('user2').click();
		await expect(callWindow.getBtnMembers(1)).toBeVisible();

		await test.step('the call is the caller alone, because declining the ring declined the direct call', async () => {
			// Turning the switch off is not "a direct call that stays quiet". `videoConfTypes` offers the
			// `direct` type only when ringing is allowed (`ee/server/configuration/videoConference.ts`), so with
			// it off the server falls through to an ordinary group conference in the DM — and `startDirect`,
			// which is the only thing that puts a callee on the roster before they answer, never runs. There is
			// no "Not in the call" section here for the same reason there is no phone button: `canRing` is
			// `info.type === 'direct'`.
			//
			// Asserted as the one row it is rather than as the absence of a second, so that a change to any of
			// the above fails here instead of passing on something that was never rendered.
			await callWindow.getBtnMembers(1).click();
			await expect(callWindow.listInCall).toBeVisible();
			await expect(callWindow.memberRows).toHaveCount(1);
			await expect(callWindow.getMember('user1')).toBeVisible();
		});

		await test.step('and nothing rings on the other side', async () => {
			// The call's own message is waited for first, which is what makes the silence below mean something
			// rather than merely being early: it reaches user2 over the same live connection a ring would have,
			// so a client that has the message is a client that would have been rung.
			await expect(user2.poHomeChannel.content.videoConfMessageBlock).toHaveCount(conferencesBefore + 1);

			// The exact reverse of the ring-on case below, where the dropdown opens itself and the row reads
			// Ringing within a second of the caller arriving. Asserted on the dropdown rather than on the navbar
			// button, because the joinable list's own twenty-second poll can put this call *behind* that button
			// at any moment; what a ring does, and a poll never does, is open the list unasked.
			await expect(user2.poHomeChannel.ongoingCalls.regionOngoingCalls).toBeHidden();
		});
	});

	// Qase case 15, and case 42's "the button announces itself".
	test('should ring the callee when the caller arrives, not when they click', async ({ page, browser }) => {
		const [user2] = await Promise.all([openSessionAs(browser, Users.user2), openDirectChat()]);

		await test.step('nothing is offered to the callee to begin with', async () => {
			await expect(user2.poHomeChannel.ongoingCalls.btnOngoingCalls).toBeHidden();
		});

		const callWindow = await openCallWindow({ page, poHomeChannel });

		await test.step('the caller is still choosing, so nobody is ringing', async () => {
			await expect(callWindow.getPreflightHeading('Start conference with user2')).toBeVisible();
			await expect(user2.poHomeChannel.ongoingCalls.btnOngoingCalls).toBeHidden();
		});

		await callWindow.getBtnCall('user2').click();

		await test.step("the caller entering the call is what rings the callee's phone", async () => {
			await expect(callWindow.getBtnMembers(1)).toBeVisible();
			await callWindow.getBtnMembers(1).click();
			await expect(callWindow.getMemberStatus('Ringing')).toBeVisible();
			// There is nothing left to ask of a phone that is already ringing.
			await expect(callWindow.getBtnRingMember('user2')).toHaveCount(0);
		});

		await test.step('and the callee is told without being taken over', async () => {
			// The ring opens the dropdown itself: nothing below clicked the button.
			await expect(user2.poHomeChannel.ongoingCalls.btnOngoingCalls).toBeVisible();
			await expect(user2.poHomeChannel.ongoingCalls.regionOngoingCalls).toBeVisible();
			await expect(user2.poHomeChannel.ongoingCalls.getCall('user1')).toBeVisible();
			await expect(user2.poHomeChannel.ongoingCalls.textRinging).toBeVisible();

			// Qase case 16: a ringing call is listed, not popped — no incoming popup and no backdrop over the app.
			await expect(user2.poHomeChannel.content.getVideoConfPopup('Incoming call from user1')).toHaveCount(0);
		});
	});

	// Qase case 17.
	test('should answer a ringing call through the join preflight', async ({ page, browser }) => {
		const [user2] = await Promise.all([openSessionAs(browser, Users.user2), openDirectChat()]);

		const callWindow = await openCallWindow({ page, poHomeChannel });
		await callWindow.getBtnCall('user2').click();
		await expect(callWindow.getBtnMembers(1)).toBeVisible();

		await expect(user2.poHomeChannel.ongoingCalls.btnOngoingCalls).toBeVisible();

		const calleeWindow = await joinFromList(user2, 'user1');

		await test.step('clicking the row opens a preflight rather than dropping them into the call', async () => {
			await expect(calleeWindow.page).toHaveURL(/\/conference\/[^/?]+$/);
			// The heading names the call, which for a direct call is the people on it — so this is deliberately
			// not pinned to a single name. See the report on Qase case 17.
			await expect(calleeWindow.getPreflightHeading(/^Join conference with /)).toBeVisible();
			await expect(calleeWindow.btnJoinCall).toBeVisible();
			await expect(calleeWindow.inputCallName).toHaveCount(0);
		});

		await calleeWindow.btnJoinCall.click();

		await test.step('confirming is what puts them in the call', async () => {
			// The count is read off the window that joined, which is the one that can be asked: the *caller's*
			// window does not follow a join it did not make. That is a product bug, and it has the fixme'd case
			// below to itself rather than a longer wait here.
			await expect(calleeWindow.getBtnMembers(2)).toBeVisible();
			await expect(calleeWindow.frameProvider).toBeVisible();
		});
	});

	// Qase case 18.
	test('should record a decline from the row without ending the call, and still allow joining', async ({ page, browser }) => {
		const [user2] = await Promise.all([openSessionAs(browser, Users.user2), openDirectChat()]);

		const callWindow = await openCallWindow({ page, poHomeChannel });
		await callWindow.getBtnCall('user2').click();
		await expect(callWindow.getBtnMembers(1)).toBeVisible();

		await expect(user2.poHomeChannel.ongoingCalls.btnOngoingCalls).toBeVisible();
		await user2.poHomeChannel.ongoingCalls.ensureOpen();

		await test.step('declining keeps the row, saying what happened where its actions were', async () => {
			await user2.poHomeChannel.ongoingCalls.btnDecline.click();

			await expect(user2.poHomeChannel.ongoingCalls.getCall('user1')).toBeVisible();
			await expect(user2.poHomeChannel.ongoingCalls.textDeclined).toBeVisible();
			await expect(user2.poHomeChannel.ongoingCalls.btnDecline).toHaveCount(0);
			await expect(user2.poHomeChannel.ongoingCalls.textRinging).toHaveCount(0);
		});

		await test.step('and it does not end the call the caller is in', async () => {
			// Which is what separates declining a conference from rejecting a 1:1 call, and the half of it the
			// caller's window can be asked for without following anyone else's move: it is still in the call it
			// was in, with the provider up and the clock running. What its People panel makes of the decline is
			// the fixme'd case below — the caller's window never learns of it.
			await expect(callWindow.frameProvider).toBeVisible();
			await expect(callWindow.getBtnMembers(1)).toBeVisible();
			await expect(callWindow.timer).toHaveText(/\d{1,2}:\d{2}/);
		});

		await test.step('and declining does not bar joining afterwards', async () => {
			const calleeWindow = await joinFromList(user2, 'user1');

			await expect(calleeWindow.btnJoinCall).toBeVisible();
			await calleeWindow.btnJoinCall.click();

			await expect(calleeWindow.getBtnMembers(2)).toBeVisible();
		});
	});

	/**
	 * Qase case 17 step 3, case 18 steps 2 and 4, and case 47 step 2 — the caller's own window following a call
	 * as other people arrive, turn it down and go.
	 *
	 * Runs instrumented: on failure it attaches the call window's DDP frames.
	 *
	 * What the frames have already ruled out. The window *does* subscribe — `sub stream-video-conference` for
	 * `<callId>/updated` goes out, after two `notify-user` events have already been received on the same socket,
	 * so the connection is alive and authenticated. Nothing for that stream ever comes back. Reading the call
	 * again once the subscription is made did not help either, and could not: it covers what changed *during*
	 * the subscribe round trip, while the decline happens a couple of seconds after it.
	 *
	 * So the question left is whether the server accepted that subscription at all, and the previous capture
	 * could not answer it — it filtered on the stream name, and a `ready` or a `nosub` carries only the
	 * subscription's id. It keeps everything now.
	 *
	 * Not reproducible locally: with LiveKit the call renders in our own window, while CI's tester app answers
	 * with a *relative* URL, so the window carries an iframe running a second Rocket.Chat client on the same
	 * origin — visible in the run's console output.
	 */
	test('should follow the call from the caller window as others join, decline and leave', async ({ page, browser }) => {
		const [user2] = await Promise.all([openSessionAs(browser, Users.user2), openDirectChat()]);

		const callWindow = await openCallWindow({ page, poHomeChannel });
		await callWindow.getBtnCall('user2').click();
		await expect(callWindow.getBtnMembers(1)).toBeVisible();

		// Opened now and left open: the panel is what every step below reads the callee's standing off, and the
		// members button's own name changes as the count does.
		await callWindow.getBtnMembers(1).click();
		await expect(callWindow.panelTitle).toHaveText('People');

		await expect(user2.poHomeChannel.ongoingCalls.btnOngoingCalls).toBeVisible();
		await user2.poHomeChannel.ongoingCalls.ensureOpen();

		await test.step('a decline is reported where the ring was, and ringing back is offered', async () => {
			await user2.poHomeChannel.ongoingCalls.btnDecline.click();

			await expect(callWindow.listNotInTheCall).toBeVisible();
			try {
				await expect(callWindow.getMemberStatus('Declined')).toBeVisible();
			} catch (error) {
				// The window not reacting and the window never having asked to are indistinguishable from the
				// outside, and traces carry no WebSocket frames — so when this fails, say which it was.
				await test.info().attach('call-window-ddp', {
					body: callWindow.ddpFrames().join('\n') || '(no frames recorded)',
					contentType: 'text/plain',
				});
				throw error;
			}
			// Turned down is exactly when ringing back is the point.
			await expect(callWindow.getBtnRingMember('user2')).toBeVisible();
		});

		const calleeWindow = await joinFromList(user2, 'user1');
		await calleeWindow.btnJoinCall.click();
		await expect(calleeWindow.getBtnMembers(2)).toBeVisible();

		await test.step('a join moves them into the call and clears what they were before', async () => {
			await expect(callWindow.getBtnMembers(2)).toBeVisible();
			await expect(callWindow.listInCall).toBeVisible();
			await expect(callWindow.getMemberStatus('Declined')).toHaveCount(0);
			await expect(callWindow.listNotInTheCall).toHaveCount(0);
		});

		await test.step('and closing their window is the leave the panel is told about', async () => {
			await calleeWindow.page.close();

			await expect(callWindow.getBtnMembers(1)).toBeVisible();
			await expect(callWindow.getMemberStatus('Left')).toBeVisible();
			// One member leaving is not the call ending.
			await expect(callWindow.frameProvider).toBeVisible();
		});
	});

	// Qase cases 27 and 30.
	test('should be a standalone window with one side panel at a time', async ({ api, page }) => {
		const channel = await createSharedChannel(api);
		const callName = `Layout ${faker.string.uuid()}`;

		await poHomeChannel.gotoChannel(channel);
		const callWindow = await startNamedConference({ page, poHomeChannel }, channel, callName);

		await test.step('the window carries none of the app around the call', async () => {
			await expect(callWindow.appNavigation).toHaveCount(0);
			await expect(callWindow.frameProvider).toBeVisible();
		});

		await test.step('and is dark, whichever theme the app around it is read in', async () => {
			// Not a colour value, which the palette is free to tune, but the relationship a dark surface has:
			// light text over a dark surface. A light theme inverts exactly this, and used to — the window is
			// pinned dark by its route, which is the one link in that chain no unit test can reach.
			expect(await rootTokenLuminance(callWindow.page, '--rcx-color-font-default')).toBeGreaterThan(0.5);
			expect(await rootTokenLuminance(callWindow.page, '--rcx-color-surface-light')).toBeLessThan(0.5);
		});

		await test.step('its own bar carries the timer, the name and exactly two controls', async () => {
			// What the clock reads is not pinned to a value — it is counting — only to being a clock reading a time.
			await expect(callWindow.timer).toHaveText(/\d{1,2}:\d{2}/);
			await expect(callWindow.topBar.getByText(callName)).toBeVisible();
			await expect(callWindow.topBar.getByRole('button')).toHaveCount(2);
		});

		await test.step('the members panel opens on its button', async () => {
			await callWindow.getBtnMembers(1).click();
			await expect(callWindow.panelTitle).toHaveText('People');
			await expect(callWindow.listInCall).toBeVisible();
		});

		await test.step('the chat panel replaces it in the same slot', async () => {
			await callWindow.btnChat.click();

			// The panel is identified by the composer, which names the room it posts to, rather than by its
			// title: whether that title should read `Chat in` or `Thread in` is a separate claim, and one the
			// code currently gets wrong — see the fixme'd case below. The slot is what this case is about.
			await expect(callWindow.getChatComposer(channel)).toBeVisible();
			// Never both, and never two: one header means one panel, and the members list is gone from it.
			await expect(callWindow.panelTitle).toHaveCount(1);
			await expect(callWindow.listInCall).toHaveCount(0);
		});

		await test.step('the same button closes it again', async () => {
			await callWindow.btnChat.click();
			await expect(callWindow.panelTitle).toHaveCount(0);
		});

		await test.step('and so does the cross in the panel header', async () => {
			await callWindow.getBtnMembers(1).click();
			await expect(callWindow.panelTitle).toHaveText('People');
			await callWindow.btnClosePanel.click();
			await expect(callWindow.panelTitle).toHaveCount(0);
		});
	});

	/**
	 * Qase case 52 step 2 — with persistent chat off, the call's chat panel is the room the call started in.
	 *
	 * This failed in CI run 33428535519 with the panel headed `Thread in <channel>`, following a thread the
	 * server had subscribed nobody to: the window read `VideoConf_Persistent_Chat_Mode` alone, whose registered
	 * default is `thread`, while the server takes three answers before it will thread a call's chat — persistent
	 * chat enabled, the mode, and a provider that declares it supports it. The window asks all three now.
	 */
	test('should title the chat panel after the room when persistent chat is off', async ({ api, page }) => {
		// Said rather than assumed. The suite shares one workspace, so "off" being the registered default is not
		// the same as it being off when this runs — and if it were on, the panel would read `Thread in …` and the
		// failure would look like the bug this covers rather than like a setting someone else moved.
		await setSettingValueById(api, 'VideoConf_Enable_Persistent_Chat', false);

		const channel = await createSharedChannel(api);
		const callName = `Chat panel ${faker.string.uuid()}`;

		await poHomeChannel.gotoChannel(channel);
		const callWindow = await startNamedConference({ page, poHomeChannel }, channel, callName);

		await callWindow.btnChat.click();
		await expect(callWindow.getPanelTitle(`Chat in ${channel}`)).toBeVisible();
	});

	// Qase cases 34 and 46.
	test('should reuse one call window, leaving the call it is in to join another', async ({ api, page, browser }) => {
		const firstChannel = await createSharedChannel(api, ['user1', 'user2', 'user3']);
		const secondChannel = await createSharedChannel(api, ['user1', 'user2', 'user3']);
		const firstCall = `First call ${faker.string.uuid()}`;
		const secondCall = `Second call ${faker.string.uuid()}`;

		const [user2, user3] = await Promise.all([
			openSessionAs(browser, Users.user2, firstChannel),
			openSessionAs(browser, Users.user3, secondChannel),
		]);

		// Two calls, each with somebody in it — a call nobody is in is not offered at all.
		await startNamedConference(user2, firstChannel, firstCall);
		await startNamedConference(user3, secondChannel, secondCall);

		await poHomeChannel.goto();
		await expect(poHomeChannel.ongoingCalls.btnOngoingCalls).toBeVisible({ timeout: 45_000 });

		const callWindow = await joinFromList({ page, poHomeChannel }, firstCall);
		// The switch prompt can only ask about this call once the main page lists it as joined.
		const listedAsJoined = page.waitForResponse(async (response) => {
			if (!response.url().includes('/v1/video-conference.joinable')) {
				return false;
			}
			const { calls }: { calls: JoinableCall[] } = await response.json();
			return calls.some((call) => call.name === firstCall && call.joined);
		});
		await callWindow.btnJoinCall.click();
		await expect(callWindow.getBtnMembers(2)).toBeVisible();
		await listedAsJoined;

		await test.step('the window is the shared one, and it keeps its opener', async () => {
			expect(await callWindow.page.evaluate(() => window.name)).toBe('rocketchat-conference');
			// `noopener` would sever the link that lets the main app report a leave the window could not.
			expect(await callWindow.page.evaluate(() => window.opener === null)).toBe(false);
		});

		await test.step('asking for the same conference again focuses it rather than stacking a second window', async () => {
			await poHomeChannel.ongoingCalls.ensureOpen();
			await poHomeChannel.ongoingCalls.getCall(firstCall).click();

			await expect(callWindow.topBar.getByText(firstCall)).toBeVisible();
			expect(page.context().pages()).toHaveLength(2);
		});

		await test.step('a different conference asks before taking the one they are in', async () => {
			await poHomeChannel.ongoingCalls.ensureOpen();
			await poHomeChannel.ongoingCalls.getCall(secondCall).click();

			const prompt = page.getByRole('dialog', { name: 'Leave the call you are in?', exact: true });
			await expect(prompt).toBeVisible();
			await expect(prompt).toContainText(firstCall);

			await prompt.getByRole('button', { name: 'Join', exact: true }).click();
		});

		await test.step('and the same window is navigated to it', async () => {
			await expect(callWindow.btnJoinCall).toBeVisible();
			await callWindow.btnJoinCall.click();

			await expect(callWindow.topBar.getByText(secondCall)).toBeVisible();
			expect(page.context().pages()).toHaveLength(2);
		});
	});

	// Qase cases 35, 36 and 37.
	test('should add participants from the call, ring them, and change no room doing it', async ({ api, page, browser }) => {
		const channel = await createSharedChannel(api);
		const callName = `Add people ${faker.string.uuid()}`;

		// Opened before the call, because a ring only reaches a client that is on screen.
		const [user3] = await Promise.all([openSessionAs(browser, Users.user3), poHomeChannel.gotoChannel(channel)]);

		// CI's test provider answers with a relative URL, which loads a second Rocket.Chat client inside the call
		// window. That client takes focus when it starts, and closes the people picker wherever the pick has got to.
		await page
			.context()
			.route('**/test/videoconference/**', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));

		const callWindow = await startNamedConference({ page, poHomeChannel }, channel, callName);

		await callWindow.getBtnMembers(1).click();
		await callWindow.addPeople('user3');

		await test.step('an add rings, and a member who is not in the call is not counted as being in it', async () => {
			await expect(callWindow.listNotInTheCall).toBeVisible();
			await expect(callWindow.getMember('user3')).toBeVisible();
			await expect(callWindow.getMemberStatus('Ringing')).toBeVisible();
			await expect(callWindow.getBtnMembers(1)).toBeVisible();
		});

		await test.step('the ring reaches them', async () => {
			await expect(user3.poHomeChannel.ongoingCalls.btnOngoingCalls).toBeVisible();
			await user3.poHomeChannel.ongoingCalls.ensureOpen();
			await expect(user3.poHomeChannel.ongoingCalls.getCall(callName)).toBeVisible();
		});

		await test.step('and membership of the call is not membership of the room', async () => {
			expect(await isChannelMember(api, channel, 'user3')).toBe(false);
		});
	});

	// Qase case 63.
	test('should open nothing for a call URL that is not a web address', async ({ page }) => {
		// A `javascript:` or `data:` URL that ran would announce itself with an alert. Dismissed as well as
		// recorded: a dialog nobody answers holds the page.
		const dialogs: string[] = [];
		page.on('dialog', (dialog) => {
			dialogs.push(dialog.message());
			void dialog.dismiss();
		});

		const home = poHomeChannel;

		for (const callUrl of ['javascript:alert(document.domain)', 'data:text/html,<script>alert(1)</script>', '/admin/settings']) {
			await test.step(`refuses ${callUrl}`, async () => {
				await page.goto(`/conference/x?callUrl=${encodeURIComponent(callUrl)}`);

				// Nothing opened, so there is nothing to report either: claiming the popup was blocked would be a
				// lie with advice attached, since allowing popups cannot make this succeed.
				await expect(page.getByRole('dialog', { name: 'Open call in new tab', exact: true })).toHaveCount(0);
				await home.waitForHome();

				expect(page.context().pages()).toHaveLength(1);
				expect(dialogs).toEqual([]);
			});
		}
	});
});

/**
 * The other half of the setting's promise: with it off, the workspace is exactly what it was.
 *
 * `video-conference-ring.spec.ts` covers the ring itself. What is left, and is this file's business because it
 * only exists because of the flag, is that the ongoing-calls list is not there at all — and in particular that
 * the client does not poll `video-conference.joinable`, which a workspace with the flag off has no way to act on.
 */
test.describe('video conference call window disabled', () => {
	test.skip(!IS_EE, 'Enterprise Only');

	// Explicit rather than left to the default: a run in which the describe above went first would otherwise
	// prove nothing.
	test.beforeAll(async ({ api }) => {
		await setSettingValueById(api, 'VideoConf_Conference_Window_Enabled', false);
	});

	// Qase case 7.
	test('should offer no ongoing-calls button and never ask for joinable calls', async ({ page, browser }) => {
		const joinableRequests: string[] = [];
		page.on('request', (request) => {
			if (request.url().includes('video-conference.joinable')) {
				joinableRequests.push(request.url());
			}
		});

		const poHomeChannel = new HomeChannel(page);
		await page.goto('/home');
		await poHomeChannel.navbar.openChat('user2');

		const { page: auxPage } = await createAuxContext(browser, Users.user2);
		const auxPoHomeChannel = new HomeChannel(auxPage);

		try {
			await test.step('there is no video button in the navbar', async () => {
				await expect(poHomeChannel.ongoingCalls.btnOngoingCalls).toHaveCount(0);
			});

			await test.step('a ring is announced by the incoming popup, as it always was', async () => {
				await auxPoHomeChannel.navbar.openChat('user1');
				await auxPoHomeChannel.content.btnVideoCall.click();
				await auxPoHomeChannel.content.btnStartVideoCall.click();

				await expect(poHomeChannel.content.getVideoConfPopup('Incoming call from user2')).toBeVisible();
				await expect(poHomeChannel.ongoingCalls.btnOngoingCalls).toHaveCount(0);

				await poHomeChannel.content.btnDeclineVideoCall.click();
			});

			await test.step('and nothing ever asked the server for joinable calls', async () => {
				expect(joinableRequests).toEqual([]);
			});
		} finally {
			await auxPage.context().close();
		}
	});
});
