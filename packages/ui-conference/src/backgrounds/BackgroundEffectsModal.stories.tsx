import type { Meta, StoryObj } from '@storybook/react';

import BackgroundEffectsModal from './BackgroundEffectsModal.js';
import { fakeImages } from '../fixtures/backgroundFixtures.js';
import { withPreviewMedia } from '../fixtures/preflightFixtures.js';
import { conferenceAppRoot, storeCallPreferences, withConferenceWindow } from '../fixtures/storyFixtures.js';

/** The backgrounds dialog over the preflight. Stories have no camera, so the preview shows its placeholder. */
const meta = {
	component: BackgroundEffectsModal,
	parameters: { layout: 'fullscreen' },
	args: { onClose: () => undefined },
	decorators: [withConferenceWindow(conferenceAppRoot())],
	beforeEach: storeCallPreferences({ cam: true }),
} satisfies Meta<typeof BackgroundEffectsModal>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Effects off: the switch is off and no effect is chosen. */
export const EffectsOff: Story = {
	decorators: [withPreviewMedia()],
};

export const OwnImagesOffered: Story = {
	decorators: [withPreviewMedia({ backgroundEffect: { effect: { kind: 'blur', level: 'light' }, images: fakeImages } })],
};
