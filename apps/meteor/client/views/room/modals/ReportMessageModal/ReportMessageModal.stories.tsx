import type { IMessage } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import type { Meta, StoryFn } from '@storybook/react';
import { action } from 'storybook/actions';

import ReportMessageModal from '.';

const message = {
	_id: 'message-id',
	rid: 'room-id',
	ts: new Date('2024-01-01T10:00:00.000Z'),
	_updatedAt: new Date('2024-01-01T10:00:00.000Z'),
	msg: 'Check https://example.com/a-very-long-link-without-spaces-that-has-to-break-somewhere-inside-the-modal-content-area',
	u: { _id: 'user-1', username: 'john.doe', name: 'John Doe' },
} as IMessage;

export default {
	component: ReportMessageModal,
	decorators: [mockAppRoot().buildStoryDecorator()],
	parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof ReportMessageModal>;

export const Default: StoryFn<typeof ReportMessageModal> = () => <ReportMessageModal message={message} onClose={action('close')} />;
