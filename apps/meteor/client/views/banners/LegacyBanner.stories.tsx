import type { Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';

import LegacyBanner from './LegacyBanner';

const meta = {
	component: LegacyBanner,
	parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof LegacyBanner>;

export default meta;

type Story = StoryObj<typeof meta>;

export const EnterE2EEPassword: Story = {
	args: {
		config: {
			id: 'e2e',
			title: 'Enter your E2E password',
			html: 'Click here to enter your password',
			modifiers: ['large'],
			closable: false,
			icon: 'key',
			action: action('action'),
		},
	},
};

export const UserBanner: Story = {
	args: {
		config: {
			id: 'user-banner',
			title: 'Workspace update',
			text: 'A new version of Rocket.Chat is available.',
			action: action('action'),
		},
	},
};
