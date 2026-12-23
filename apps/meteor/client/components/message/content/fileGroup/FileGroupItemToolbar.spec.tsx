import type { FileAttachmentProps, IRoom } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { EmojiPickerContext } from '@rocket.chat/ui-emoji-picker';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ContextType } from 'react';

import FakeRoomProvider from '../../../../../tests/mocks/client/FakeRoomProvider';
import { createFakeMessage, createFakeRoom, createFakeSubscription, createFakeUser } from '../../../../../tests/mocks/data';
import FileGroupItemMenu from './FileGroupItemMenu';
import FileGroupItemToolbar from './FileGroupItemToolbar';

jest.mock('../../../../lib/getPermaLink', () => ({
	getPermaLink: jest.fn(() => Promise.resolve(null)),
}));

jest.mock('../../../../lib/rooms/roomCoordinator', () => ({
	roomCoordinator: { readOnly: jest.fn(() => false), isLivechatRoom: jest.fn(() => false) },
}));

jest.mock('../../../../views/room/modals/PinMessageModal', () => () => null);

const emojiPicker = {
	addRecentEmoji: jest.fn(),
	handlePreview: jest.fn(),
	handleRemovePreview: jest.fn(),
	quickReactions: [],
} as unknown as ContextType<typeof EmojiPickerContext>;

const attachment: FileAttachmentProps = {
	type: 'file',
	title: 'photo.png',
	title_link: '/file-upload/photo.png',
	title_link_download: true,
	image_url: '/file-upload/photo.png',
};

const renderToolbar = (fileAttachment = attachment, roomOverrides: Partial<IRoom> = {}, Toolbar = FileGroupItemToolbar) => {
	const room = createFakeRoom({ t: 'c', ...roomOverrides });
	const subscription = createFakeSubscription({ rid: room._id });
	const message = createFakeMessage({ rid: room._id, attachments: [fileAttachment] });

	render(
		<FakeRoomProvider roomOverrides={room}>
			<Toolbar message={message} attachment={fileAttachment} room={room} subscription={subscription} onChangeMenuVisibility={jest.fn()} />
		</FakeRoomProvider>,
		{
			wrapper: mockAppRoot()
				.withUser(createFakeUser())
				.withSetting('Threads_enabled', true)
				.wrap((children) => <EmojiPickerContext.Provider value={emojiPicker}>{children}</EmojiPickerContext.Provider>)
				.build(),
		},
	);
};

it('should show the whole message toolbar of the file', () => {
	renderToolbar();

	expect(screen.getByRole('toolbar')).toBeInTheDocument();
	expect(screen.getByRole('button', { name: 'Reply_in_thread' })).toBeInTheDocument();
	expect(screen.getByRole('button', { name: 'More' })).toBeInTheDocument();
});

it('should offer to download the file from the menu', async () => {
	renderToolbar();

	await userEvent.click(screen.getByRole('button', { name: 'More' }));

	expect(await screen.findByRole('menuitem', { name: 'Download' })).toBeInTheDocument();
});

it('should not offer a download the sender disallowed', async () => {
	renderToolbar({ ...attachment, title_link_download: false });

	await userEvent.click(screen.getByRole('button', { name: 'More' }));

	expect(await screen.findByRole('menu')).toBeInTheDocument();
	expect(screen.queryByRole('menuitem', { name: 'Download' })).not.toBeInTheDocument();
});

it('should not offer to forward the file in a federated room', () => {
	renderToolbar(attachment, {
		federated: true,
		federation: { version: 1, mrid: '!room:example.org', origin: 'example.org' },
	} as Partial<IRoom>);

	expect(screen.getByRole('button', { name: 'Reply_in_thread' })).toBeInTheDocument();
	expect(screen.queryByRole('button', { name: 'Forward_message' })).not.toBeInTheDocument();
});

it('should offer to forward the file in other rooms', () => {
	renderToolbar();

	expect(screen.getByRole('button', { name: 'Forward_message' })).toBeInTheDocument();
});

it('should offer every action of an image in a single menu', async () => {
	renderToolbar(attachment, {}, FileGroupItemMenu);

	expect(screen.getAllByRole('button')).toHaveLength(1);

	await userEvent.click(screen.getByRole('button', { name: 'More' }));

	expect(await screen.findByRole('menuitem', { name: 'Reply_in_thread' })).toBeInTheDocument();
	expect(screen.getByRole('menuitem', { name: 'Forward_message' })).toBeInTheDocument();
	expect(screen.getByRole('menuitem', { name: 'Download' })).toBeInTheDocument();
});
