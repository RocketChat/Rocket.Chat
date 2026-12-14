import { Box } from '@rocket.chat/fuselage';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { Contextualbar } from '@rocket.chat/ui-client';
import type { Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';

import TeamsChannels from './TeamsChannels';
import '../../../../lib/rooms/roomTypes/public';
import { createFakeRoom } from '../../../../../tests/mocks/data';

const mainRoom = createFakeRoom({ name: 'Main Room', teamMain: true });
const channels = Array.from({ length: 10 }, (_, index) => createFakeRoom({ t: 'c', name: `channel-${index}`, teamDefault: index === 0 }));

export default {
	component: TeamsChannels,
	parameters: {
		layout: 'fullscreen',
	},
	decorators: [
		(Story) => {
			const AppRoot = mockAppRoot().withPermission('remove-team-channel').withPermission('edit-team-channel').build();
			return (
				<AppRoot>
					<Box height='100vh'>
						<Contextualbar>
							<Story />
						</Contextualbar>
					</Box>
				</AppRoot>
			);
		},
	],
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
