import type { Meta, StoryObj } from '@storybook/react';

import { Box } from '../Box';
import VideoPlayer from './VideoPlayer';

export default {
	title: 'Media/VideoPlayer',
	component: VideoPlayer,
	decorators: [
		(Story) => (
			<Box maxWidth='x368'>
				<Story />
			</Box>
		),
	],
} satisfies Meta<typeof VideoPlayer>;

type Story = StoryObj<typeof VideoPlayer>;

export const Default: Story = {
	args: {
		src: './media/flower.webm',
		type: 'video/webm',
	},
};

export const LoadError: Story = {
	args: {
		src: 'https://example.invalid/missing.mp4',
		type: 'video/mp4',
	},
};
