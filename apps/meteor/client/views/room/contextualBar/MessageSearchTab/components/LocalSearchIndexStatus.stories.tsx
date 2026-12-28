import type { Meta, StoryObj } from '@storybook/react';

import LocalSearchIndexStatus from './LocalSearchIndexStatus';

const meta = {
	component: LocalSearchIndexStatus,
	args: {
		coverage: { done: true },
	},
} satisfies Meta<typeof LocalSearchIndexStatus>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Indexed: Story = {};

export const Limited: Story = {
	args: {
		coverage: { done: true, limitedSince: Date.UTC(2026, 4, 1) },
	},
};

export const Pending: Story = {
	args: {
		coverage: { done: false, since: Date.UTC(2026, 8, 1), backfill: 'pending' },
	},
};

export const PendingNotStarted: Story = {
	args: {
		coverage: { done: false, backfill: 'pending' },
	},
};

export const Incomplete: Story = {
	args: {
		coverage: { done: false, since: Date.UTC(2026, 8, 1), backfill: 'skipped' },
	},
};

export const IncompleteNotStarted: Story = {
	args: {
		coverage: { done: false, backfill: 'skipped' },
	},
};

export const WaitingForLostKey: Story = {
	args: {
		coverage: { done: false, backfill: 'finished' },
	},
};
