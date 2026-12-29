import type { Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';

import { createFakeRoom } from '../../../../../tests/mocks/data';
import { appRoot } from '../../../../stories/appRoot';
import { contextualbarDecorator } from '../../../../stories/decorators';
import TeamsChannels from './TeamsChannels';

const mainRoom = createFakeRoom({ name: 'Main Room', teamMain: true });
const channels = Array.from({ length: 10 }, (_, index) => createFakeRoom({ t: 'c', name: `channel-${index}`, teamDefault: index === 0 }));

export default {
	tags: ['visual-regression'],
	component: TeamsChannels,
	parameters: {
		layout: 'fullscreen',
		...appRoot((root) => root.withPermission('remove-team-channel').withPermission('edit-team-channel')),
	},
	decorators: [contextualbarDecorator],
	args: {
		text: '',
		type: 'all',
		mainRoom,
		channels,
		total: channels.length,
		loading: false,
		setText: action('setText'),
		setType: action('setType'),
		onClickClose: action('onClickClose'),
		onClickAddExisting: action('onClickAddExisting'),
		onClickCreateNew: action('onClickCreateNew'),
		loadMoreItems: action('loadMoreItems'),
		onClickView: action('onClickView'),
		reload: action('reload'),
	},
} satisfies Meta<typeof TeamsChannels>;

type Story = StoryObj<typeof TeamsChannels>;

export const Default: Story = {};

export const Loading: Story = {
	args: { loading: true, channels: [], total: 0 },
};

export const Empty: Story = {
	args: { channels: [], total: 0 },
};
