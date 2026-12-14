import type { Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';

import { allCapabilities, conferenceAppRoot, onPhone, storeCallPreferences, withConferenceWindow } from '../fixtures/storyFixtures.js';
import ConferenceLinkPreflight from './ConferenceLinkPreflight.js';

/** A conference link opened before anyone started its conference, by someone who may start it. */
const meta = {
	component: ConferenceLinkPreflight,
	parameters: { layout: 'fullscreen' },
	args: {
		title: 'Weekly sync',
		capabilities: allCapabilities,
		media: null,
		onConfirm: action('onConfirm'),
		onCancel: action('onCancel'),
	},
	decorators: [
		// `100dvh` and no minimum: a floor would prop the phone stories up to a height they do not have.
		(Story) => (
			<div style={{ display: 'flex', flexDirection: 'column', height: '100dvh' }}>
				<Story />
			</div>
		),
		withConferenceWindow(conferenceAppRoot()),
	],
	beforeEach: storeCallPreferences({ cam: false }),
} satisfies Meta<typeof ConferenceLinkPreflight>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** A link of a group DM, started by someone allowed to ring its members. */
export const WithRinging: Story = {
	args: { canChooseRinging: true },
};

/** A name with no spaces to break on still has to wrap inside its column. */
export const LongTitle: Story = {
	args: { title: 'Quarterly-planning-for-the-platform-and-infrastructure-teams-with-every-stakeholder-invited' },
};

export const Starting: Story = {
	args: { confirming: true },
};

export const OnPhone: Story = {
	...onPhone('phonePortrait'),
};
