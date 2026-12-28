import type { Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';

import LocalSearchIndexUnavailable from './LocalSearchIndexUnavailable';

const meta = {
	component: LocalSearchIndexUnavailable,
	args: {
		status: 'closed',
		onOpenSettings: action('onOpenSettings'),
	},
} satisfies Meta<typeof LocalSearchIndexUnavailable>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Closed: Story = {};

export const Updating: Story = {
	args: {
		status: 'open',
	},
};

export const Failed: Story = {
	args: {
		status: 'failed',
	},
};

export const Unavailable: Story = {
	args: {
		status: 'unavailable',
	},
};
