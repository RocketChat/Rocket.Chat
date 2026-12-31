import type { IMessage } from '@rocket.chat/core-typings';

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
		mediaGroupId: 'main',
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

const mainMessage = (_id = 'main', secondsAfterStart = 0, overrides: Partial<IMessage> = {}): IMessage =>
	textMessage(_id, secondsAfterStart, { msg: '', mediaGroupType: 'album', ...overrides });

const rowIds = (messages: IMessage[]) => groupFileMessages(messages).map(({ message, files }) => [message, ...files].map(({ _id }) => _id));

it('should leave every message on its own when none is a file', () => {
	const groupedMessages = groupFileMessages([textMessage('a'), textMessage('b', 10)]);

	expect(groupedMessages.map(({ files }) => files)).toEqual([[], []]);
	expect(groupedMessages[1].previous?._id).toBe('a');
});

it('should show files with their main message', () => {
	expect(rowIds([textMessage('a'), mainMessage('main', 1), fileMessage('b', 2), fileMessage('c', 3)])).toEqual([['a'], ['main', 'b', 'c']]);
});

it('should show files with their main message when someone else posts between them', () => {
	const messages = [
		mainMessage(),
		fileMessage('a', 1),
		textMessage('hi', 2, { u: { _id: 'bob', username: 'bob' } }),
		fileMessage('b', 3),
		textMessage('bye', 4),
	];

	expect(rowIds(messages)).toEqual([['main', 'a', 'b'], ['hi'], ['bye']]);
	expect(groupFileMessages(messages)[2].previous?._id).toBe('hi');
});

it('should keep apart files sent together at different times', () => {
	expect(
		rowIds([
			mainMessage('one'),
			fileMessage('a', 1, { mediaGroupId: 'one' }),
			mainMessage('two', 2),
			fileMessage('b', 3, { mediaGroupId: 'two' }),
		]),
	).toEqual([
		['one', 'a'],
		['two', 'b'],
	]);
});

it('should show files on their own when their main message is not listed', () => {
	expect(rowIds([fileMessage('a'), fileMessage('b', 1)])).toEqual([['a'], ['b']]);
});

it('should show files on their own when their main message was removed', () => {
	expect(rowIds([mainMessage('main', 0, { t: 'rm' }), fileMessage('a', 1)])).toEqual([['main'], ['a']]);
});

it.each<[string, Partial<IMessage>]>([
	['a file of another user', { u: { _id: 'bob', username: 'bob' } }],
	['a file with thread replies', { tcount: 2, tlm: start }],
	['a discussion', { drid: 'discussion' }],
	['a file still encrypted', { e2e: 'pending' }],
	['a file with a text', { msg: 'edited' }],
	['a removed file', { t: 'rm', attachments: [] }],
])('should keep %s out of a file group', (_case, overrides) => {
	expect(rowIds([mainMessage(), fileMessage('a', 1), fileMessage('b', 2, overrides)])).toEqual([['main', 'a'], ['b']]);
});

it('should keep a pinned file and one with a description in the group', () => {
	const described = fileMessage('b', 2, { attachments: [{ type: 'file', title: 'b.png', title_link: '/b.png', description: 'Before' }] });

	expect(rowIds([mainMessage(), fileMessage('a', 1, { pinned: true }), described])).toEqual([['main', 'a', 'b']]);
});

it('should map every message to its position in the list, and every file to the position of its main message', () => {
	const groupedMessages = groupFileMessages([textMessage('a'), mainMessage('main', 1), fileMessage('b', 2), textMessage('d', 3)]);

	expect(Object.fromEntries(getMessageIndexById(groupedMessages))).toEqual({ a: 0, main: 1, b: 1, d: 2 });
});
