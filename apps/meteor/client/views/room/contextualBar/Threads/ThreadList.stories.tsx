import type { IThreadMainMessage, Serialized } from '@rocket.chat/core-typings';
import type { Meta, StoryObj } from '@storybook/react';

import { createFakeMessage } from '../../../../../tests/mocks/data';
import type { AppRootCustomizer } from '../../../../stories/appRoot';
import { appRoot } from '../../../../stories/appRoot';
import { contextualbarDecorator, roomDecorator } from '../../../../stories/decorators';
import { serialize } from '../../../../stories/serialize';
import ThreadList from './ThreadList';

const ROOM_ID = 'general';
const ts = new Date('2026-12-01T14:30:00.000Z');

const thread = (_id: string, msg: string, tcount: number, username: string): IThreadMainMessage =>
	createFakeMessage<IThreadMainMessage>({
		_id,
		rid: ROOM_ID,
		msg,
		ts,
		tlm: ts,
		tcount,
		replies: ['john.doe', username],
		u: { _id: username, username, name: username },
	});

const threads = [
	thread('thread-1', 'Release checklist for 8.1: who owns the migration notes?', 12, 'jane.doe'),
	thread('thread-2', 'Flaky e2e test in the room header suite', 3, 'rocket.cat'),
	thread('thread-3', 'Design review for the new navigation, feedback welcome before Friday', 27, 'jane.doe'),
];

const withThreads =
	(
		response: () => Promise<{ threads: Serialized<IThreadMainMessage>[]; count: number; offset: number; total: number }>,
	): AppRootCustomizer =>
	(root) =>
		root.withJohnDoe().withEndpoint('GET', '/v1/chat.getThreadsList', response);

export default {
	tags: ['visual-regression'],
	component: ThreadList,
	parameters: {
		layout: 'fullscreen',
	},
	decorators: [contextualbarDecorator, roomDecorator({ roomOverrides: { _id: ROOM_ID, t: 'c', name: 'general' } })],
} satisfies Meta<typeof ThreadList>;

type Story = StoryObj<typeof ThreadList>;

export const Default: Story = {
	parameters: appRoot(withThreads(async () => ({ threads: serialize(threads), count: threads.length, offset: 0, total: threads.length }))),
};

export const Empty: Story = {
	parameters: appRoot(withThreads(async () => ({ threads: [], count: 0, offset: 0, total: 0 }))),
};

export const Loading: Story = {
	parameters: appRoot(withThreads(() => new Promise(() => undefined))),
};

export const Error: Story = {
	parameters: appRoot(withThreads(() => Promise.reject(new globalThis.Error('error-not-allowed')))),
};
