import type { IMessage, MessageAttachment } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { createFakeUser } from '../../../../tests/mocks/data';
import { ImageGalleryContext } from '../../../contexts/ImageGalleryContext';
import { selectedMessageStore } from '../../../views/room/providers/SelectedMessagesProvider';
import { MessageListContext, messageListContextDefaultValue } from '../list/MessageListContext';
import RoomMessageFileGroup from './RoomMessageFileGroup';

const fileMessage = (_id: string, attachment: MessageAttachment, overrides: Partial<IMessage> = {}): IMessage => ({
	_id,
	rid: 'roomId',
	msg: '',
	ts: new Date('2026-01-10T10:00:00.000Z'),
	_updatedAt: new Date('2026-01-10T10:00:00.000Z'),
	u: { _id: 'userId', username: 'alice', name: 'Alice' },
	urls: [],
	mediaGroupId: 'group',
	mediaGroupType: 'album',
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
	expect(screen.getByRole('group', { name: 'Images_count' })).toBeInTheDocument();
	expect(screen.getByRole('button', { name: 'one.png' })).toBeInTheDocument();
	expect(screen.getByRole('button', { name: 'two.png' })).toBeInTheDocument();
	expect(screen.getByText('report.pdf')).toBeInTheDocument();
});

describe('opening files', () => {
	const open = jest.fn();

	const renderWithGallery = (messages: IMessage[]) =>
		render(<RoomMessageFileGroup messages={messages} showUserAvatar sequential={false} unread={false} />, {
			wrapper: mockAppRoot()
				.wrap((children) => (
					<ImageGalleryContext.Provider value={{ imageId: '', isOpen: false, onClose: () => undefined, open }}>
						{children}
					</ImageGalleryContext.Provider>
				))
				.build(),
		});

	beforeEach(() => {
		open.mockClear();
	});

	it('should open the image gallery on the image pressed', async () => {
		renderWithGallery([fileMessage('a', image('one.png')), fileMessage('b', image('two.png'))]);

		await userEvent.click(screen.getByRole('button', { name: 'two.png' }));

		expect(open).toHaveBeenCalledWith('file-two.png');
	});

	it('should open the image gallery on images sent before attachments stored their file id', async () => {
		renderWithGallery([
			fileMessage('a', image('one.png')),
			fileMessage('b', { ...image('two.png'), fileId: undefined } as MessageAttachment, {
				files: [{ _id: 'legacy-two', name: 'two.png', type: 'image/png', size: 10, format: 'png' }],
			}),
		]);

		await userEvent.click(screen.getByRole('button', { name: 'two.png' }));

		expect(open).toHaveBeenCalledWith('legacy-two');
	});

	it('should list the images of a group of files and open them in the gallery', async () => {
		renderWithGallery([
			fileMessage('a', image('one.png'), { mediaGroupType: 'files' }),
			fileMessage('b', document('two.pdf'), { mediaGroupType: 'files' }),
		]);

		expect(screen.queryByRole('group', { name: 'Images_count' })).not.toBeInTheDocument();

		await userEvent.click(screen.getByRole('link', { name: 'one.png' }));

		expect(open).toHaveBeenCalledWith('file-one.png');
	});

	it.each(['album', 'files'] as const)(
		'should select the group instead of opening an image of type %s while selecting',
		async (mediaGroupType) => {
			selectedMessageStore.setIsSelecting(true);
			renderWithGallery([fileMessage('a', image('one.png'), { mediaGroupType }), fileMessage('b', image('two.png'), { mediaGroupType })]);

			await userEvent.click(screen.getByRole(mediaGroupType === 'album' ? 'button' : 'link', { name: 'one.png' }));

			expect(open).not.toHaveBeenCalled();
			expect(selectedMessageStore.getSelectedMessages()).toEqual(['a', 'b']);
			selectedMessageStore.reset();
		},
	);

	it('should link the title of a document to its file', () => {
		renderGroup([fileMessage('a', document('one.pdf')), fileMessage('b', document('two.pdf'))]);

		expect(screen.getByRole('link', { name: 'two.pdf' })).toHaveAttribute('href', expect.stringContaining('/file-upload/two.pdf'));
	});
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

it('should show five images and count the rest on the last one', () => {
	renderGroup(['1', '2', '3', '4', '5', '6', '7'].map((n) => fileMessage(n, image(`${n}.png`))));

	expect(screen.getAllByRole('button', { name: /\.png$/ })).toHaveLength(4);
	expect(screen.getByRole('button', { name: 'Name_and_count_more' })).toBeInTheDocument();
	expect(screen.getByText('+2')).toBeInTheDocument();
});

it('should list three files and fold the rest', async () => {
	renderGroup(['1', '2', '3', '4', '5'].map((n) => fileMessage(n, document(`${n}.pdf`))));

	expect(screen.getAllByText(/\.pdf$/)).toHaveLength(3);

	await userEvent.click(screen.getByRole('button', { name: 'Show_more_files' }));

	expect(screen.getAllByText(/\.pdf$/)).toHaveLength(5);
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
