import type { IMessage, MessageAttachment } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import RoomMessageFileGroup from './RoomMessageFileGroup';
import { createFakeUser } from '../../../../tests/mocks/data';
import { selectedMessageStore } from '../../../views/room/providers/SelectedMessagesProvider';
import { MessageListContext, messageListContextDefaultValue } from '../list/MessageListContext';

const fileMessage = (_id: string, attachment: MessageAttachment, overrides: Partial<IMessage> = {}): IMessage => ({
	_id,
	rid: 'roomId',
	msg: '',
	ts: new Date('2026-01-10T10:00:00.000Z'),
	_updatedAt: new Date('2026-01-10T10:00:00.000Z'),
	u: { _id: 'userId', username: 'alice', name: 'Alice' },
	urls: [],
	attachments: [attachment],
	...overrides,
});

const image = (name: string): MessageAttachment => ({
	type: 'file',
	title: name,
	title_link: `/file-upload/${name}`,
	title_link_download: true,
	image_url: `/file-upload/${name}`,
	image_type: 'image/png',
	fileId: `file-${name}`,
});

const document = (name: string): MessageAttachment => ({
	type: 'file',
	title: name,
	title_link: `/file-upload/${name}`,
	title_link_download: true,
	format: 'PDF',
	size: 100,
});

const renderGroup = (messages: IMessage[]) =>
	render(<RoomMessageFileGroup messages={messages} showUserAvatar sequential={false} unread={false} />, {
		wrapper: mockAppRoot().build(),
	});

it('should show the files of the group in one message with one header', () => {
	renderGroup([
		fileMessage('a', image('one.png'), {
			msg: 'screenshots',
			md: [{ type: 'PARAGRAPH', value: [{ type: 'PLAIN_TEXT', value: 'screenshots' }] }],
		}),
		fileMessage('b', image('two.png')),
		fileMessage('c', document('report.pdf')),
	]);

	expect(screen.getAllByRole('listitem', { name: /./ })).toHaveLength(1);
	expect(screen.getByText('screenshots')).toBeInTheDocument();
	expect(screen.getByRole('group', { name: 'Files_from_user' })).toBeInTheDocument();
	expect(screen.getByRole('button', { name: 'one.png' })).toHaveClass('gallery-item');
	expect(screen.getByRole('button', { name: 'two.png' })).toHaveClass('gallery-item');
	expect(screen.getByRole('link', { name: 'report.pdf' })).toBeInTheDocument();
});

it('should have no accessibility violations', async () => {
	const messages = [
		fileMessage('a', image('one.png')),
		fileMessage('b', image('two.png'), { reactions: { ':tada:': { usernames: ['bob'] } } }),
		fileMessage('c', document('report.pdf')),
	];
	// a message is a row of the message list
	const { container } = render(
		<div role='list'>
			<RoomMessageFileGroup messages={messages} showUserAvatar sequential={false} unread={false} />
		</div>,
		{ wrapper: mockAppRoot().build() },
	);

	expect(await axe(container)).toHaveNoViolations();
});

it('should show the only image of a group at its own size', () => {
	renderGroup([
		fileMessage('a', { ...image('small.png'), image_dimensions: { width: 200, height: 100 } }),
		fileMessage('b', document('report.pdf')),
	]);

	const [tile] = within(screen.getByRole('group', { name: 'Files_from_user' })).getAllByRole('listitem');

	expect(tile).toHaveClass('rcx-message-file-group__tile--natural');
	expect(tile.style.getPropertyValue('--rcx-message-file-group-tile-natural-width')).toBe('200');
});

it('should let images that share the group fill their row', () => {
	renderGroup([
		fileMessage('a', { ...image('one.png'), image_dimensions: { width: 200, height: 100 } }),
		fileMessage('b', { ...image('two.png'), image_dimensions: { width: 200, height: 100 } }),
	]);

	const [tile] = within(screen.getByRole('group', { name: 'Files_from_user' })).getAllByRole('listitem');

	expect(tile).not.toHaveClass('rcx-message-file-group__tile--natural');
});

it('should fold the tiles past four behind a count, and show them all on demand', async () => {
	renderGroup(['1', '2', '3', '4', '5', '6'].map((n) => fileMessage(n, image(`${n}.png`))));

	expect(screen.getAllByRole('button', { name: /\.png$/ })).toHaveLength(3);
	expect(screen.getByText('+3')).toHaveAttribute('aria-hidden', 'true');

	const [overflowTile] = screen.getAllByRole('button', { name: 'Show_more_files' });
	await userEvent.click(overflowTile);

	expect(screen.getAllByRole('button', { name: /\.png$/ })).toHaveLength(6);
	expect(screen.queryByText('+3')).not.toBeInTheDocument();
});

it('should list three files and fold the rest', async () => {
	renderGroup(['1', '2', '3', '4', '5'].map((n) => fileMessage(n, document(`${n}.pdf`))));

	expect(screen.getAllByRole('link', { name: /\.pdf$/ })).toHaveLength(3);

	await userEvent.click(screen.getByRole('button', { name: 'Show_more_files' }));

	expect(screen.getAllByRole('link', { name: /\.pdf$/ })).toHaveLength(5);
	expect(screen.getByRole('button', { name: 'Show_fewer' })).toBeInTheDocument();
});

it('should hide the files when the group is collapsed', async () => {
	renderGroup([fileMessage('a', image('one.png')), fileMessage('b', image('two.png'))]);

	await userEvent.click(screen.getByRole('button', { name: 'Collapse' }));

	expect(screen.queryByRole('button', { name: 'one.png' })).not.toBeInTheDocument();
});

describe('reactions', () => {
	const react = jest.fn();

	const renderWithReactions = (messages: IMessage[]) =>
		render(<RoomMessageFileGroup messages={messages} showUserAvatar sequential={false} unread={false} />, {
			wrapper: mockAppRoot()
				.withUser(createFakeUser({ username: 'bob' }))
				.withEndpoint('POST', '/v1/chat.react', react)
				.wrap((children) => (
					<MessageListContext.Provider value={{ ...messageListContextDefaultValue, username: 'bob' }}>
						{children}
					</MessageListContext.Provider>
				))
				.build(),
		});

	beforeEach(() => {
		react.mockClear();
	});

	it('should show the reactions of every file together, counting each user once', () => {
		renderWithReactions([
			fileMessage('a', image('one.png'), { reactions: { ':smile:': { usernames: ['bob'] } } }),
			fileMessage('b', image('two.png'), { reactions: { ':smile:': { usernames: ['bob', 'carol'] }, ':tada:': { usernames: ['carol'] } } }),
		]);

		const [smile, tada] = screen.getAllByRole('button', { name: 'React_with__reaction__' });

		expect(within(smile).getByText('2')).toBeInTheDocument();
		expect(within(tada).getByText('1')).toBeInTheDocument();
	});

	it('should add a reaction to the first file of the group', async () => {
		renderWithReactions([
			fileMessage('a', image('one.png')),
			fileMessage('b', image('two.png'), { reactions: { ':tada:': { usernames: ['carol'] } } }),
		]);

		await userEvent.click(screen.getByRole('button', { name: 'React_with__reaction__' }));

		await waitFor(() => expect(react).toHaveBeenCalledTimes(1));
		expect(react).toHaveBeenCalledWith({ messageId: 'a', reaction: ':tada:' });
	});

	it('should remove a reaction from every file the user reacted to', async () => {
		renderWithReactions([
			fileMessage('a', image('one.png')),
			fileMessage('b', image('two.png'), { reactions: { ':tada:': { usernames: ['bob'] } } }),
			fileMessage('c', image('three.png'), { reactions: { ':tada:': { usernames: ['bob', 'carol'] } } }),
		]);

		await userEvent.click(screen.getByRole('button', { name: 'React_with__reaction__' }));

		await waitFor(() => expect(react).toHaveBeenCalledTimes(2));
		expect(react).toHaveBeenCalledWith({ messageId: 'b', reaction: ':tada:' });
		expect(react).toHaveBeenCalledWith({ messageId: 'c', reaction: ':tada:' });
	});
});

describe('selecting messages', () => {
	const messages = [fileMessage('a', image('one.png')), fileMessage('b', image('two.png'))];

	afterEach(() => {
		selectedMessageStore.reset();
	});

	it('should select and clear every message of the group at once', async () => {
		selectedMessageStore.setIsSelecting(true);
		renderGroup(messages);

		expect(screen.getByRole('checkbox', { name: 'Select_files_from_user' })).toBeInTheDocument();

		await userEvent.click(screen.getByRole('listitem', { name: /./ }));

		expect(selectedMessageStore.getSelectedMessages()).toEqual(['a', 'b']);

		await userEvent.click(screen.getByRole('listitem', { name: /./ }));

		expect(selectedMessageStore.getSelectedMessages()).toEqual([]);
	});

	it('should select the rest of the group when only some of it is selected', async () => {
		selectedMessageStore.setIsSelecting(true);
		selectedMessageStore.toggle('b');
		renderGroup(messages);

		await userEvent.click(screen.getByRole('listitem', { name: /./ }));

		expect(selectedMessageStore.getSelectedMessages().sort()).toEqual(['a', 'b']);
	});

	it('should offer every message of the group to select all', () => {
		renderGroup(messages);

		expect([...selectedMessageStore.availableMessages].sort()).toEqual(['a', 'b']);
	});
});
