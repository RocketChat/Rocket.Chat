import type { Meta, StoryObj } from '@storybook/react';
import { expect, userEvent, within } from 'storybook/test';

import { conferenceAppRoot, withConferenceWindow } from '../../fixtures/storyFixtures.js';
import WindowFlowsSimulator from './WindowFlowsSimulator.js';

/**
 * How the call window is opened, found again and kept: it never closes itself.
 *
 * The workspace on the left and the window's name are simulated. What the window shows is the real conference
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
 * The same conference asked for twice. The second click finds the window by its name and focuses it: no second
 * window, no reload, no second join.
 */
export const SameCallAskedTwice: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);

		await inTheCall(await joinCall(canvasElement, 'Weekly sync', /rocketchat-conference$/));

		await userEvent.click(await canvas.findByRole('button', { name: 'Open Weekly sync' }));

		await expect(await canvas.findAllByRole('region', { name: /^Window / })).toHaveLength(1);
		await canvas.findByText(/focused, not reloaded/);
	},
};

/** Starting a call: the window opens on the preflight, and the call exists once that is confirmed. */
export const StartingACall: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);

		await userEvent.click(await canvas.findByRole('button', { name: /Start a call/ }));

		const opened = await callWindow(canvasElement, /rocketchat-conference$/);
		await userEvent.click(await within(opened).findByRole('button', { name: 'Start call' }));

		await inTheCall(opened);
		await canvas.findByRole('button', { name: 'Open Meeting in #general' });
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
		const opened = await joinCall(canvasElement, 'Weekly sync', /rocketchat-conference$/);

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
		const opened = within(await joinCall(canvasElement, 'Weekly sync', /rocketchat-conference$/));

		await opened.findByRole('heading', { name: 'Conference calls are unavailable' });
		await expect(opened.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
	},
};

/** The connection drops for good mid-call. The window keeps the reader's place and offers the way back in. */
export const ConnectionLost: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);

		const opened = await joinCall(canvasElement, 'Weekly sync', /rocketchat-conference$/);
		await inTheCall(opened);

		await userEvent.click(await canvas.findByRole('button', { name: 'Drop connection' }));

		await within(opened).findByRole('heading', { name: 'You lost connection to the call' });
		await userEvent.click(await within(opened).findByRole('button', { name: 'Rejoin' }));

		await inTheCall(opened);
	},
};

/** The call is joined from another browser or device. The window that lost it says where it went instead of closing. */
export const JoinedOnAnotherDevice: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);

		const opened = await joinCall(canvasElement, 'Weekly sync', /rocketchat-conference$/);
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

		const opened = await joinCall(canvasElement, 'Weekly sync', /rocketchat-conference$/);
		await inTheCall(opened);

		await userEvent.click(await canvas.findByRole('button', { name: 'End call' }));

		await within(opened).findByRole('heading', { name: 'Call ended' });
		await userEvent.click(await within(opened).findByRole('button', { name: 'Close' }));

		await canvas.findByText('No call window is open.');
	},
};
