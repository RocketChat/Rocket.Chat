import type { IEditedMessage, IMessage } from '@rocket.chat/core-typings';

import { getMessageIndexById, groupFileMessages } from './groupFileMessages';

const start = new Date('2026-01-10T10:00:00.000Z');

const textMessage = (_id: string, secondsAfterStart = 0, overrides: Partial<IMessage> = {}): IMessage => ({
	_id,
	rid: 'room',
	msg: `text ${_id}`,
	ts: new Date(start.getTime() + secondsAfterStart * 1000),
	_updatedAt: start,
	u: { _id: 'alice', username: 'alice', name: 'Alice' },
	urls: [],
	...overrides,
});

const fileMessage = (_id: string, secondsAfterStart = 0, overrides: Partial<IMessage> = {}): IMessage =>
	textMessage(_id, secondsAfterStart, {
		msg: '',
		groupable: false,
		mediaGroupId: 'group',
		file: { _id: `file-${_id}`, name: `${_id}.png`, type: 'image/png', size: 10, format: 'png' },
		files: [{ _id: `file-${_id}`, name: `${_id}.png`, type: 'image/png', size: 10, format: 'png' }],
		attachments: [
			{
				type: 'file',
				title: `${_id}.png`,
				title_link: `/file-upload/file-${_id}/${_id}.png`,
				image_url: `/file-upload/file-${_id}/${_id}.png`,
				image_type: 'image/png',
				fileId: `file-${_id}`,
			},
		],
		...overrides,
	});

const groupIds = (groupedMessages: ReturnType<typeof groupFileMessages>) => groupedMessages.map(({ group }) => group.map(({ _id }) => _id));

it('should leave every message on its own when none is a file', () => {
	const groupedMessages = groupFileMessages([textMessage('a'), textMessage('b', 10)]);

	expect(groupIds(groupedMessages)).toEqual([['a'], ['b']]);
	expect(groupedMessages[1].previous?._id).toBe('a');
});

it('should group files sent together', () => {
	const groupedMessages = groupFileMessages([textMessage('a'), fileMessage('b', 10), fileMessage('c', 20), fileMessage('d', 30)]);

	expect(groupIds(groupedMessages)).toEqual([['a'], ['b', 'c', 'd']]);
	expect(groupedMessages[1].message._id).toBe('b');
	expect(groupedMessages[1].previous?._id).toBe('a');
});

it('should let the first file of a group carry the text sent with it, but not the others', () => {
	const groupedMessages = groupFileMessages([
		fileMessage('a', 0, { msg: 'screenshots' }),
		fileMessage('b', 10),
		fileMessage('c', 20, { msg: 'and a note' }),
		fileMessage('d', 30),
	]);

	expect(groupIds(groupedMessages)).toEqual([
		['a', 'b'],
		['c', 'd'],
	]);
});

it.each<[string, Partial<IEditedMessage>]>([
	['another user', { u: { _id: 'bob', username: 'bob' } }],
	['another alias', { alias: 'Bot' }],
	['a thread reply', { tmid: 'parent' }],
	['a message with thread replies', { tcount: 2, tlm: start }],
	['a discussion', { drid: 'discussion' }],
	['a pinned message', { pinned: true }],
	['an edited message', { editedAt: start, editedBy: { _id: 'alice', username: 'alice' } }],
	['a message still encrypted', { e2e: 'pending' }],
	['a message with a link preview', { urls: [{ url: 'https://rocket.chat', meta: {} }] }],
	[
		'a file with a description',
		{ attachments: [{ type: 'file', title: 'b.png', title_link: '/file-upload/file-b/b.png', fileId: 'file-b', description: 'Before' }] },
	],
	[
		'a file sent with a quote',
		{
			attachments: [
				{ text: 'quoted', message_link: 'https://open.rocket.chat/x' },
				{ type: 'file', title: 'b.png', title_link: '/file-upload/file-b/b.png', fileId: 'file-b' },
			],
		},
	],
])('should keep %s out of a file group', (_case, overrides) => {
	const groupedMessages = groupFileMessages([fileMessage('a'), fileMessage('b', 10, overrides), fileMessage('c', 20)]);

	expect(groupedMessages.find(({ group }) => group.some(({ _id }) => _id === 'b'))?.group).toHaveLength(1);
});

it('should group files sent together however long they took to be sent', () => {
	const groupedMessages = groupFileMessages([fileMessage('a'), fileMessage('b', 600)]);

	expect(groupIds(groupedMessages)).toEqual([['a', 'b']]);
});

it('should leave files sent one at a time on their own', () => {
	const groupedMessages = groupFileMessages([
		fileMessage('a', 0, { mediaGroupId: undefined }),
		fileMessage('b', 10, { mediaGroupId: undefined }),
	]);

	expect(groupIds(groupedMessages)).toEqual([['a'], ['b']]);
});

it('should keep apart files sent together at different times', () => {
	const groupedMessages = groupFileMessages([
		fileMessage('a'),
		fileMessage('b', 1),
		fileMessage('c', 2, { mediaGroupId: 'other' }),
		fileMessage('d', 3, { mediaGroupId: 'other' }),
	]);

	expect(groupIds(groupedMessages)).toEqual([
		['a', 'b'],
		['c', 'd'],
	]);
});

it('should split a group at a new day', () => {
	const lateEvening = new Date('2026-01-10T23:59:50.000Z');
	const groupedMessages = groupFileMessages([
		fileMessage('a', 0, { ts: lateEvening }),
		fileMessage('b', 0, { ts: new Date(lateEvening.getTime() + 20_000) }),
	]);

	expect(groupIds(groupedMessages)).toEqual([['a'], ['b']]);
});

it('should split a group at the unread divider', () => {
	const groupedMessages = groupFileMessages([fileMessage('a'), fileMessage('b', 10), fileMessage('c', 20)], {
		firstUnreadMessageId: 'c',
	});

	expect(groupIds(groupedMessages)).toEqual([['a', 'b'], ['c']]);
});

it('should not group the files of an ignored user', () => {
	const groupedMessages = groupFileMessages([fileMessage('a'), fileMessage('b', 10)], { ignoredUserIds: ['alice'] });

	expect(groupIds(groupedMessages)).toEqual([['a'], ['b']]);
});

it('should map every message to its position in the list, and every file of a group to the position of the group', () => {
	const groupedMessages = groupFileMessages([textMessage('a'), fileMessage('b', 10), fileMessage('c', 20), textMessage('d', 30)]);

	expect(Object.fromEntries(getMessageIndexById(groupedMessages))).toEqual({ a: 0, b: 1, c: 1, d: 2 });
});
