import type { IMessage } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import type { Meta, StoryObj } from '@storybook/react';

import type { ChatAPI } from '../../../../lib/chats/ChatAPI';
import { ChatContext } from '../../contexts/ChatContext';
import MessageBoxReplies from './MessageBoxReplies';

const quoted = [
	{
		_id: 'first',
		rid: 'GENERAL',
		msg: 'Can someone review the release notes before Friday?',
		ts: new Date('2026-12-01T10:00:00Z'),
		u: { _id: 'john', username: 'john.doe', name: 'John Doe' },
	},
	{
		_id: 'second',
		rid: 'GENERAL',
		msg: 'The staging deploy is done.',
		ts: new Date('2026-12-01T10:05:00Z'),
		u: { _id: 'jane', username: 'jane.roe', name: 'Jane Roe' },
	},
] as IMessage[];

const chat = {
	composer: {
		quotedMessages: { subscribe: () => () => undefined, get: () => quoted },
		dismissQuotedMessage: () => undefined,
	},
} as unknown as ChatAPI;

const meta = {
	component: MessageBoxReplies,
	decorators: [
		mockAppRoot().buildStoryDecorator(),
		(Story) => (
			<ChatContext.Provider value={chat}>
				<div style={{ width: 640 }}>
					<Story />
				</div>
			</ChatContext.Provider>
		),
	],
} satisfies Meta<typeof MessageBoxReplies>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
