import type { Meta, StoryObj } from '@storybook/react';
import { expect, userEvent, within } from 'storybook/test';

import WindowFlowsSimulator from './WindowFlowsSimulator.js';
import { conferenceAppRoot, withConferenceWindow } from '../../fixtures/storyFixtures.js';

/**
 * How call windows are opened, found again and kept: one window per conference, which never closes itself.
 *
 * The workspace on the left and the windows' names are simulated. What each window shows is the real conference
 * window, told about its call instead of fetching it. Each story plays one flow and leaves the result on screen;
 * the simulator stays usable afterwards.
 */
const meta = {
	component: WindowFlowsSimulator,
	parameters: { layout: 'fullscreen' },
	decorators: [withConferenceWindow(conferenceAppRoot())],
	args: { mediaServer: 'reachable' },
} satisfies Meta<typeof WindowFlowsSimulator>;

export default meta;

type Story = StoryObj<typeof meta>;

const callWindow = (root: HTMLElement, name: RegExp): Promise<HTMLElement> => within(root).findByRole('region', { name });

/** A window that is in its call says so with the control that leaves it. */
const inTheCall = (opened: HTMLElement): Promise<HTMLElement> => within(opened).findByRole('button', { name: 'Leave call' });

/** Asks the workspace for a call and confirms its preflight, leaving the window on its way into the call. */
const joinCall = async (root: HTMLElement, call: string, windowName: RegExp): Promise<HTMLElement> => {
	await userEvent.click(await within(root).findByRole('button', { name: `Join ${call}` }));

	const opened = await callWindow(root, windowName);
	await userEvent.click(await within(opened).findByRole('button', { name: 'Join call' }));

	return opened;
};

/** Nothing played: every control is there to try. */
export const Workspace: Story = {};

/**
 * Two different conferences at once. Each gets a window of its own, named after its call, so joining the second
 * touches nothing of the first: there is no call to leave and nothing to warn about.
 */
export const TwoCallsAtOnce: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);

		await inTheCall(await joinCall(canvasElement, 'Weekly sync', /conference-weekly-sync/));
		await inTheCall(await joinCall(canvasElement, 'Ada Lovelace', /conference-ada/));

		await expect(await canvas.findAllByRole('button', { name: 'Leave call' })).toHaveLength(2);
	},
};

/**
 * The same conference asked for twice. The second click finds the window by its name and focuses it: no second
 * window, no reload, no second join.
 */
export const SameCallAskedTwice: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);

		await inTheCall(await joinCall(canvasElement, 'Weekly sync', /conference-weekly-sync/));

		await userEvent.click(await canvas.findByRole('button', { name: 'Open Weekly sync' }));

		await expect(await canvas.findAllByRole('region', { name: /^Window / })).toHaveLength(1);
		await canvas.findByText(/focused, not reloaded/);
	},
};

/**
 * Starting a call. The window opens on the preflight under a name for the room, and takes its call's name once
 * the call exists, which is what lets the workspace find it afterwards.
 */
export const StartingACall: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);

		await userEvent.click(await canvas.findByRole('button', { name: /Start a call/ }));

		const preflight = within(await callWindow(canvasElement, /conference-new-general/));
		await userEvent.click(await preflight.findByRole('button', { name: 'Join call' }));

		await inTheCall(await callWindow(canvasElement, /conference-general-1/));
	},
};

/**
 * The media server cannot be reached. The window stays, says what failed and offers to try again, which goes
 * into the call once the media server is reachable again.
 */
export const MediaServerUnreachable: Story = {
	args: { mediaServer: 'unreachable' },
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const opened = await joinCall(canvasElement, 'Weekly sync', /conference-weekly-sync/);

		await within(opened).findByRole('heading', { name: "Couldn't connect to the call" });

		await userEvent.click(canvas.getByRole('combobox', { name: 'Media server' }));
		await userEvent.click(await within(canvasElement.ownerDocument.body).findByRole('option', { name: 'Reachable' }));
		await userEvent.click(await within(opened).findByRole('button', { name: 'Try again' }));

		await inTheCall(opened);
	},
};

/** Conference calls are not set up or not licensed: an answer, so there is nothing to retry. */
export const CallsUnavailable: Story = {
	args: { mediaServer: 'not-configured' },
	play: async ({ canvasElement }) => {
		const opened = within(await joinCall(canvasElement, 'Weekly sync', /conference-weekly-sync/));

		await opened.findByRole('heading', { name: 'Conference calls are unavailable' });
		await expect(opened.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
	},
};

/** The connection drops for good mid-call. The window keeps the reader's place and offers the way back in. */
export const ConnectionLost: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);

		const opened = await joinCall(canvasElement, 'Weekly sync', /conference-weekly-sync/);
		await inTheCall(opened);

		await userEvent.click(await canvas.findByRole('button', { name: 'Drop connection' }));

		await within(opened).findByRole('heading', { name: 'You lost connection to the call' });
		await userEvent.click(await within(opened).findByRole('button', { name: 'Rejoin' }));

		await inTheCall(opened);
	},
};

/**
 * A call already open on another device. The preflight says joining here takes it over, and the window that
 * lost the call says where it went instead of closing.
 */
export const SameCallOnAnotherDevice: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);

		await userEvent.click(await canvas.findByRole('button', { name: 'Join Design review' }));

		const opened = await callWindow(canvasElement, /conference-design-review/);
		await within(opened).findByText(/already in this call somewhere else/);
		await userEvent.click(await within(opened).findByRole('button', { name: 'Join call' }));
		await inTheCall(opened);

		await userEvent.click(await canvas.findByRole('button', { name: 'Join on another device' }));

		await within(opened).findByRole('heading', { name: 'You joined this call somewhere else' });
		await within(opened).findByRole('button', { name: 'Rejoin here' });
	},
};

/** The call ends while the reader is in it. Nothing to go back to, so the page only offers the way out. */
export const CallEndedForEveryone: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);

		const opened = await joinCall(canvasElement, 'Weekly sync', /conference-weekly-sync/);
		await inTheCall(opened);

		await userEvent.click(await canvas.findByRole('button', { name: 'End call' }));

		await within(opened).findByRole('heading', { name: 'Call ended' });
		await userEvent.click(await within(opened).findByRole('button', { name: 'Close' }));

		await canvas.findByText('No call window is open.');
	},
};
