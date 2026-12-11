import type { Meta, StoryObj } from '@storybook/react';

import CallStageArea from './CallStageArea.js';
import { buildScreenStream, remoteParticipants, withCall } from '../fixtures/callFixtures.js';
import { CallSurface, conferenceAppRoot, withConferenceWindow } from '../fixtures/storyFixtures.js';

/** The tiles of a call running in this window in each layout, with the reactions rising over them. */
const meta = {
	component: CallStageArea,
	parameters: { layout: 'fullscreen' },
	args: { layout: 'grid' },
	decorators: [
		(Story) => (
			<CallSurface height='100dvh'>
				<Story />
			</CallSurface>
		),
		withConferenceWindow(conferenceAppRoot()),
	],
} satisfies Meta<typeof CallStageArea>;

export default meta;

type Story = StoryObj<typeof meta>;

const everyone = withCall({ state: { remoteParticipants } });

export const Grid: Story = {
	decorators: [everyone],
};

/** Whoever is speaking, large, with the reader in the corner. */
export const Spotlight: Story = {
	args: { layout: 'spotlight' },
	decorators: [everyone],
};

/** The speaker large, and as many of the rest as fit beside them. */
export const Sidebar: Story = {
	args: { layout: 'sidebar' },
	decorators: [everyone],
};

/** Nobody else has arrived yet. */
export const Alone: Story = {
	decorators: [withCall()],
};

/** A queue of raised hands, numbered on each tile, and reactions from two of the people in it. */
export const HandsAndReactions: Story = {
	decorators: [
		withCall({
			state: {
				remoteParticipants,
				raisedHands: [
					{ id: 'alan', raisedAt: 1 },
					{ id: 'ada', raisedAt: 2 },
				],
				activeReactions: [
					{ id: 'r1', participantId: 'ada', emoji: '👍', sentAt: 0, expiresAt: Number.MAX_SAFE_INTEGER },
					{ id: 'r2', participantId: 'grace', emoji: '🎉', sentAt: 0, expiresAt: Number.MAX_SAFE_INTEGER },
				],
			},
		}),
	],
};

/** The reader's own screen on the stage, shared with its audio: they can mute it or stop sharing from its corner. */
export const SharingScreenWithAudio: Story = {
	decorators: [
		withCall({ state: { remoteParticipants, self: { screenSharing: true, screenStream: buildScreenStream(), screenAudioMuted: false } } }),
	],
};

export const SharingScreenWithAudioMuted: Story = {
	decorators: [
		withCall({ state: { remoteParticipants, self: { screenSharing: true, screenStream: buildScreenStream(), screenAudioMuted: true } } }),
	],
};

/** Shared without audio, so there is none to mute. */
export const SharingScreenWithoutAudio: Story = {
	decorators: [withCall({ state: { remoteParticipants, self: { screenSharing: true, screenStream: buildScreenStream() } } })],
};

/** The reader's tile while their background effect starts. */
export const CameraStarting: Story = {
	decorators: [withCall({ state: { remoteParticipants, self: { cameraStarting: true } } })],
};
