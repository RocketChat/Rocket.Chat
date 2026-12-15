import type { StoryObj, Meta } from '@storybook/react';

import { createFakeOmnichannelRoom } from '../../../../tests/mocks/data';
import ForwardChatModal from './ForwardChatModal';

const mockedRoom = createFakeOmnichannelRoom();

export default {
	component: ForwardChatModal,
	parameters: {
		layout: 'fullscreen',
		actions: { argTypesRegex: '^on.*' },
	},
	args: {
		room: mockedRoom,
		showIdleAgents: true,
	},
} satisfies Meta<typeof ForwardChatModal>;

export const Default: StoryObj<typeof ForwardChatModal> = {};
