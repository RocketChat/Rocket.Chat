import { Contextualbar } from '@rocket.chat/ui-client';
import type { Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';

import type { ConferenceLink } from './ConferenceLink';
import ConferenceLinkList from './ConferenceLinkList';

const weekly: ConferenceLink = { _id: 'weekly', title: 'Weekly sync', url: 'weekly-sync', ongoing: false };
const retro: ConferenceLink = { _id: 'retro', title: 'Sprint retro', url: 'sprint-retro', ongoing: false };
const standup: ConferenceLink = { _id: 'standup', title: 'Daily standup', url: 'daily-standup', ongoing: true };

const meta = {
	component: ConferenceLinkList,
	parameters: {
		layout: 'fullscreen',
	},
	decorators: [
		(Story) => (
			<div style={{ display: 'flex', height: '100vh' }}>
				<Contextualbar position='static'>
					<Story />
				</Contextualbar>
			</div>
		),
	],
	args: {
		links: [standup, weekly, retro],
		loading: false,
		canManage: true,
		canCreate: true,
		onOpen: action('onOpen'),
		onCopy: action('onCopy'),
		onEdit: action('onEdit'),
		onDelete: action('onDelete'),
		onCreate: action('onCreate'),
	},
} satisfies Meta<typeof ConferenceLinkList>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** Without manage-conference-links the links can only be opened and copied. */
export const WithoutPermission: Story = {
	args: { canManage: false, canCreate: false },
};

/** Where a call cannot start now, links can be managed but not created. */
export const CreateRefused: Story = {
	args: { canCreate: false },
};

export const LongTitle: Story = {
	args: {
		links: [
			{
				_id: 'long',
				title: 'Quarterly planning for the platform and infrastructure teams with every stakeholder invited',
				url: 'quarterly-planning',
				ongoing: true,
			},
			weekly,
		],
	},
};

export const Empty: Story = {
	args: { links: [] },
};

export const Loading: Story = {
	args: { links: [], loading: true },
};

export const Failed: Story = {
	args: { links: [], error: new Error('The links could not be read') },
};
