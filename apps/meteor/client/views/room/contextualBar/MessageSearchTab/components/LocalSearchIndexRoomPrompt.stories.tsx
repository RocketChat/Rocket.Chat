import type { Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';

import LocalSearchIndexRoomPrompt from './LocalSearchIndexRoomPrompt';

const meta = {
	component: LocalSearchIndexRoomPrompt,
	args: {
		canIndexRoom: true,
		onIndexRoom: action('onIndexRoom'),
		onOpenSettings: action('onOpenSettings'),
	},
} satisfies Meta<typeof LocalSearchIndexRoomPrompt>;

export default meta;

type Story = StoryObj<typeof meta>;

export const CanIndexRoom: Story = {};

export const CannotIndexRoom: Story = {
	args: {
		canIndexRoom: false,
	},
};
