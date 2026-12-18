import type { Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';

import { conferenceAppRoot, withConferenceWindow } from '../fixtures/storyFixtures.js';
import { WindowFailure } from '../lib/windowFailures.js';
import ConferenceFailurePage from './ConferenceFailurePage.js';

/** What the call window shows when it has no call to show: it stays open and says why. */
const meta = {
	component: ConferenceFailurePage,
	parameters: { layout: 'fullscreen' },
	decorators: [
		(Story) => (
			<div style={{ display: 'flex', flexDirection: 'column', height: '100dvh' }}>
				<Story />
			</div>
		),
		withConferenceWindow(conferenceAppRoot()),
	],
	args: { onRetry: action('onRetry'), onClose: action('onClose') },
} satisfies Meta<typeof ConferenceFailurePage>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Creating the call, or entering the one just created, got no answer. Trying again returns to the preflight. */
export const StartFailed: Story = {
	args: { failure: WindowFailure.StartFailed },
};

/** The server said no to the start: no permission, no room, or no calls on this workspace. Nothing to retry. */
export const StartRefused: Story = {
	args: { failure: WindowFailure.StartRefused },
};

/** The server said no to the join: the call ended meanwhile, or the reader lost access to it. */
export const JoinRefused: Story = {
	args: { failure: WindowFailure.JoinRefused },
};

/** The join was accepted and the call could not be reached: a wrong address, a firewall, the media server down. */
export const MediaUnreachable: Story = {
	args: { failure: WindowFailure.MediaUnreachable },
};

/** The workspace has no calls to offer: the provider is not set up, or no longer licensed. Nothing to retry. */
export const CallsUnavailable: Story = {
	args: { failure: WindowFailure.CallsUnavailable },
};

/** The call was up and the connection went, after the provider gave up reconnecting. */
export const ConnectionLost: Story = {
	args: { failure: WindowFailure.ConnectionLost },
};

/** The same person joined from another browser or device, which took the call from this window. */
export const JoinedElsewhere: Story = {
	args: { failure: WindowFailure.JoinedElsewhere },
};

export const Removed: Story = {
	args: { failure: WindowFailure.Removed },
};

/** The call was ended for everyone while this window was in it. */
export const CallEnded: Story = {
	args: { failure: WindowFailure.CallEnded },
};
