import type { Decorator, Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';

import CallMessagePreview from './CallMessagePreview.js';
import CallMessagePreviewList from './CallMessagePreviewList.js';
import { CallSurface, conferenceAppRoot, onPhone, withConferenceWindow } from '../../fixtures/storyFixtures.js';

const inList: Decorator = (Story) => (
	<CallSurface height='16rem'>
		<div style={{ alignSelf: 'flex-end', width: 'min(20rem, 100%)', padding: 12 }}>
			<CallMessagePreviewList aria-label='New messages' onFocusLeave={action('onFocusLeave')}>
				<Story />
			</CallMessagePreviewList>
		</div>
	</CallSurface>
);

const meta = {
	component: CallMessagePreview,
	parameters: { layout: 'fullscreen' },
	args: {
		username: 'ada',
		name: 'Ada Lovelace',
		text: 'Can everyone see my screen?',
		onOpen: action('onOpen'),
		onDismiss: action('onDismiss'),
	},
	decorators: [inList, withConferenceWindow(conferenceAppRoot())],
} satisfies Meta<typeof CallMessagePreview>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const LongMessage: Story = {
	args: {
		username: 'hedy',
		name: 'Hedy Lamarr, Frequency Hopping and Spread Spectrum Working Group',
		text: 'Before we move on, I wanted to point out that the numbers on the third slide come from last quarter, so the totals will not match what Grace showed earlier.',
	},
};

export const Attachment: Story = {
	args: { text: 'quarterly-report.pdf' },
};

export const Encrypted: Story = {
	args: { text: 'Encrypted message' },
};

export const OnPhonePortrait: Story = {
	...LongMessage,
	...onPhone('phonePortrait'),
};

export const OnPhoneLandscape: Story = {
	...LongMessage,
	...onPhone('phoneLandscape'),
};

export const Several: Story = {
	render: (args) => (
		<>
			<CallMessagePreview {...args} />
			<CallMessagePreview {...args} username='grace' name='Grace Hopper' text='Yes, the slides are up.' />
			<CallMessagePreview {...args} username='alan' name='Alan Turing' text='The second chart is cut off on my side.' />
		</>
	),
};

/** For a window with little room over the call. Touch screens can swipe it away. */
export const Compact: Story = {
	args: { compact: true },
};

export const CompactLongMessage: Story = {
	args: { ...LongMessage.args, compact: true },
};

export const CompactOnPhonePortrait: Story = {
	...CompactLongMessage,
	...onPhone('phonePortrait'),
};

export const CompactOnPhoneLandscape: Story = {
	...CompactLongMessage,
	...onPhone('phoneLandscape'),
};
