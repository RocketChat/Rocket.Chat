import { mockAppRoot } from '@rocket.chat/mock-providers';
import type { Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';

import DropTargetOverlay from './DropTargetOverlay';
import JumpToRecentMessageButton from './JumpToRecentMessageButton';
import UnreadMessagesIndicator from './UnreadMessagesIndicator';
import UploadProgressIndicator from './UploadProgress/UploadProgressIndicator';

const meta = {
	title: 'Room/Body/Bubbles',
	decorators: [
		mockAppRoot().buildStoryDecorator(),
		(Story) => (
			<div style={{ position: 'relative', width: 640, height: 240 }}>
				<Story />
			</div>
		),
	],
	parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

export const JumpToRecent: Story = {
	render: () => <JumpToRecentMessageButton visible onClick={action('onClick')} text='Jump to recent messages' />,
};

export const UnreadMessages: Story = {
	render: () => (
		<UnreadMessagesIndicator count={12} onJumpButtonClick={action('onJump')} onMarkAsReadButtonClick={action('onMarkAsRead')} />
	),
};

export const UploadProgress: Story = {
	render: () => (
		<UploadProgressIndicator
			uploads={[
				{ id: 'a', file: new File([''], 'a.png'), percentage: 40 },
				{ id: 'b', file: new File([''], 'b.png'), percentage: 60 },
			]}
		/>
	),
};

export const DropTarget: Story = { render: () => <DropTargetOverlay enabled /> };

export const DropTargetDisabled: Story = { render: () => <DropTargetOverlay enabled={false} reason='File upload is disabled' /> };
