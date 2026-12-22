import type { Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';

import LocalMessageSearchHit from './LocalMessageSearchHit';

const meta = {
	component: LocalMessageSearchHit,
	parameters: {
		layout: 'fullscreen',
	},
	args: {
		hit: {
			id: 'm1',
			rid: 'r1',
			uid: 'u1',
			username: 'alice',
			ts: Date.UTC(2026, 9, 26, 12),
			snippet: 'The <mark>invoice</mark> for the contract is attached',
			encrypted: true,
		},
		author: { username: 'alice', name: 'Alice Doe' },
		showUserAvatar: true,
		onOpen: action('onOpen'),
	},
} satisfies Meta<typeof LocalMessageSearchHit>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Encrypted: Story = {};

export const NotEncrypted: Story = {
	args: {
		hit: { ...meta.args.hit, encrypted: false },
	},
};

export const ThreadReply: Story = {
	args: {
		hit: { ...meta.args.hit, tmid: 'main1' },
	},
};

export const WithoutAvatar: Story = {
	args: {
		showUserAvatar: false,
	},
};

export const FileHit: Story = {
	args: {
		hit: { ...meta.args.hit, snippet: 'Q3 <mark>budget</mark> draft\nbudget-2026.pdf' },
	},
};
