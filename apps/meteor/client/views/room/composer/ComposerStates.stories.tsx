import { mockAppRoot } from '@rocket.chat/mock-providers';
import type { Meta, StoryObj } from '@storybook/react';

import ComposerAirGappedRestricted from './ComposerAirGappedRestricted';
import ComposerAnonymous from './ComposerAnonymous';
import ComposerSkeleton from './ComposerSkeleton';
import RoomComposer from './RoomComposer/RoomComposer';

const meta = {
	title: 'Room/Composer/States',
	decorators: [
		mockAppRoot().buildStoryDecorator(),
		(Story) => (
			<div style={{ width: 640 }}>
				<RoomComposer>
					<Story />
				</RoomComposer>
			</div>
		),
	],
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

export const AirGappedRestricted: Story = { render: () => <ComposerAirGappedRestricted /> };

export const Anonymous: Story = { render: () => <ComposerAnonymous /> };

export const Skeleton: Story = { render: () => <ComposerSkeleton /> };
