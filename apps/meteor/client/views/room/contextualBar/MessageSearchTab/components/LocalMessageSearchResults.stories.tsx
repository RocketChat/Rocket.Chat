import { Box } from '@rocket.chat/fuselage';
import { Contextualbar } from '@rocket.chat/ui-client';
import type { Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';

import LocalMessageSearchResults from './LocalMessageSearchResults';

const hits = Array.from({ length: 12 }, (_, index) => ({
	id: `m${index}`,
	rid: 'r1',
	uid: 'u1',
	username: index % 2 ? 'alice' : 'bob',
	// Two hits on each day, so the list shows a day divider every two hits.
	ts: Date.UTC(2026, 9, 26 - Math.floor(index / 2), 12, index % 2),
	snippet: `The <mark>invoice</mark> number ${index}`,
	encrypted: true,
}));

const meta = {
	component: LocalMessageSearchResults,
	parameters: {
		layout: 'fullscreen',
	},
	decorators: [
		(fn) => (
			<Box height='100vh'>
				<Contextualbar>{fn()}</Contextualbar>
			</Box>
		),
	],
	args: {
		id: 'search-results',
		hits,
		showUserAvatar: true,
	},
} satisfies Meta<typeof LocalMessageSearchResults>;

export default meta;

type Story = StoryObj<typeof meta>;

export const WithDayDividers: Story = {};

export const WithoutAvatars: Story = {
	args: {
		showUserAvatar: false,
	},
};

// The page that loads adds no hit, so the list offers the button instead of loading again.
export const WithLoadMoreFooter: Story = {
	args: {
		hits: hits.slice(0, 2),
		onEndReached: action('onEndReached'),
	},
};
