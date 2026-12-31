import type { IMessage, MessageAttachment } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { createFakeUser } from '../../../../tests/mocks/data';
import { ImageGalleryContext } from '../../../contexts/ImageGalleryContext';
import { Messages } from '../../../stores';
import MessageHighlightContext from '../../../views/room/MessageList/contexts/MessageHighlightContext';
import { selectedMessageStore } from '../../../views/room/providers/SelectedMessagesProvider';
import { MessageListContext, messageListContextDefaultValue } from '../list/MessageListContext';
import RoomMessage from './RoomMessage';

const fileMessage = (_id: string, attachment: MessageAttachment, overrides: Partial<IMessage> = {}): IMessage => ({
	_id,
	rid: 'roomId',
	msg: '',
	ts: new Date('2026-01-10T10:00:00.000Z'),
	_updatedAt: new Date('2026-01-10T10:00:00.000Z'),
	u: { _id: 'userId', username: 'alice', name: 'Alice' },
	urls: [],
	mediaGroupId: 'main',
	attachments: [attachment],
	...overrides,
});

const mainMessage = (overrides: Partial<IMessage> = {}): IMessage => ({
	_id: 'main',
	rid: 'roomId',
	msg: '',
	ts: new Date('2026-01-10T10:00:00.000Z'),
	_updatedAt: new Date('2026-01-10T10:00:00.000Z'),
	u: { _id: 'userId', username: 'alice', name: 'Alice' },
	urls: [],
	mediaGroupType: 'album',
	...overrides,
});

const row = (files: IMessage[] | undefined, overrides?: Partial<IMessage>) => (
	<RoomMessage
		message={mainMessage(overrides)}
		files={files}
		showUserAvatar
		sequential={false}
		unread={false}
		mention={false}
		all={false}
	/>
);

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

const renderGroup = (files: IMessage[] | undefined, overrides?: Partial<IMessage>) =>
	render(row(files, overrides), {
		wrapper: mockAppRoot().build(),
	});

it('should show the files of the group in one message with one header', () => {
	renderGroup([fileMessage('a', image('one.png')), fileMessage('b', image('two.png')), fileMessage('c', document('report.pdf'))], {
		msg: 'screenshots',
		md: [{ type: 'PARAGRAPH', value: [{ type: 'PLAIN_TEXT', value: 'screenshots' }] }],
	});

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

	const renderWithGallery = (files: IMessage[], overrides?: Partial<IMessage>) =>
		render(row(files, overrides), {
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
		renderWithGallery([fileMessage('a', image('one.png')), fileMessage('b', document('two.pdf'))], { mediaGroupType: 'files' });

		expect(screen.queryByRole('group', { name: 'Images_count' })).not.toBeInTheDocument();

		await userEvent.click(screen.getByRole('link', { name: 'one.png' }));

		expect(open).toHaveBeenCalledWith('file-one.png');
	});

	it.each(['album', 'files'] as const)(
		'should select the group instead of opening an image of type %s while selecting',
		async (mediaGroupType) => {
			selectedMessageStore.setIsSelecting(true);
			renderWithGallery([fileMessage('a', image('one.png')), fileMessage('b', image('two.png'))], { mediaGroupType });

			await userEvent.click(screen.getByRole(mediaGroupType === 'album' ? 'button' : 'link', { name: 'one.png' }));

			expect(open).not.toHaveBeenCalled();
			expect(selectedMessageStore.getSelectedMessages()).toEqual(['main', 'a', 'b']);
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
	const { container } = render(<div role='list'>{row(messages)}</div>, { wrapper: mockAppRoot().build() });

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

	beforeEach(() => {
		react.mockClear();
	});

	const renderWithReactions = (files: IMessage[], overrides?: Partial<IMessage>) =>
		render(row(files, overrides), {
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

	it('should react to the main message from the reactions of the group', async () => {
		renderWithReactions([fileMessage('a', image('one.png'))], { reactions: { ':tada:': { usernames: ['carol'] } } });

		await userEvent.click(screen.getByRole('button', { name: 'React_with__reaction__' }));

		await waitFor(() => expect(react).toHaveBeenCalledWith({ messageId: 'main', reaction: ':tada:' }));
	});

	it('should show the reactions of one file apart, and react to that file', async () => {
		renderWithReactions([
			fileMessage('a', image('one.png')),
			fileMessage('b', image('two.png'), { reactions: { ':tada:': { usernames: ['carol'] } } }),
		]);

		const status = screen.getByRole('group', { name: 'two.png' });
		await userEvent.click(within(status).getByRole('button', { name: 'React_with__reaction__' }));

		await waitFor(() => expect(react).toHaveBeenCalledWith({ messageId: 'b', reaction: ':tada:' }));
	});
});

describe('a link to one file', () => {
	const open = jest.fn();

	const highlight = (_id: string, files: IMessage[]) =>
		render(row(files), {
			wrapper: mockAppRoot()
				.wrap((children) => (
					<ImageGalleryContext.Provider value={{ imageId: '', isOpen: false, onClose: () => undefined, open }}>
						<MessageHighlightContext.Provider value={{ highlightMessageId: _id }}>{children}</MessageHighlightContext.Provider>
					</ImageGalleryContext.Provider>
				))
				.build(),
		});

	beforeEach(() => {
		open.mockClear();
	});

	it('should unfold the list when the file is hidden in it', () => {
		highlight(
			'5',
			['1', '2', '3', '4', '5'].map((n) => fileMessage(n, document(`${n}.pdf`))),
		);

		expect(screen.getByText('5.pdf')).toBeInTheDocument();
	});

	it('should open the gallery on an image past the last tile, and not on one that is shown', () => {
		const files = ['1', '2', '3', '4', '5', '6', '7'].map((n) => fileMessage(n, image(`${n}.png`)));

		highlight('2', files);
		expect(open).not.toHaveBeenCalled();

		highlight('7', files);
		expect(open).toHaveBeenCalledWith('file-7.png');
	});
});

describe('listed without its files', () => {
	afterEach(() => {
		Messages.state.replaceAll([]);
	});

	it('should show the files that are loaded', () => {
		Messages.state.replaceAll([fileMessage('b', image('two.png')), fileMessage('x', image('other.png'), { mediaGroupId: 'another' })]);
		renderGroup(undefined);

		expect(screen.getByRole('button', { name: 'two.png' })).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'other.png' })).not.toBeInTheDocument();
	});

	it('should tell that there are files when none is loaded', () => {
		renderGroup(undefined);

		expect(screen.getByText('Message_with_attachment')).toBeInTheDocument();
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

		expect(selectedMessageStore.getSelectedMessages()).toEqual(['main', 'a', 'b']);

		await userEvent.click(screen.getByRole('listitem', { name: /./ }));

		expect(selectedMessageStore.getSelectedMessages()).toEqual([]);
	});

	it('should select the rest of the group when only some of it is selected', async () => {
		selectedMessageStore.setIsSelecting(true);
		selectedMessageStore.toggle('b');
		renderGroup(messages);

		await userEvent.click(screen.getByRole('listitem', { name: /./ }));

		expect(selectedMessageStore.getSelectedMessages().sort()).toEqual(['a', 'b', 'main']);
	});

	it('should offer every message of the group to select all', () => {
		renderGroup(messages);

		expect([...selectedMessageStore.availableMessages].sort()).toEqual(['a', 'b', 'main']);
	});
});
