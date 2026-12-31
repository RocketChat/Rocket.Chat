import type { IMessage } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import type { Meta, StoryFn } from '@storybook/react';
import { action } from 'storybook/actions';

import PinMessageModal from '.';

const message = {
	_id: 'message-id',
	rid: 'room-id',
	ts: new Date('2024-01-01T10:00:00.000Z'),
	_updatedAt: new Date('2024-01-01T10:00:00.000Z'),
	msg: 'The release candidate is ready for testing on staging.',
	u: { _id: 'user-1', username: 'john.doe', name: 'John Doe' },
} as IMessage;

export default {
	component: PinMessageModal,
	decorators: [mockAppRoot().buildStoryDecorator()],
	parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof PinMessageModal>;

export const Default: StoryFn<typeof PinMessageModal> = () => (
	<PinMessageModal message={message} onConfirm={action('confirm')} onCancel={action('cancel')} />
);
