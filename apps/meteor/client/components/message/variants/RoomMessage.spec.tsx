import type { IMessage } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { selectedMessageStore } from '../../../views/room/providers/SelectedMessagesProvider';
import { MessageListContext, messageListContextDefaultValue } from '../list/MessageListContext';
import RoomMessage from './RoomMessage';

const message: IMessage = {
	ts: new Date('2021-10-27T00:00:00.000Z'),
	u: {
		_id: 'userId',
		name: 'userName',
		username: 'userName',
	},
	msg: 'message body',
	md: [
		{
			type: 'PARAGRAPH',
			value: [
				{
					type: 'PLAIN_TEXT',
					value: 'message body',
				},
			],
		},
	],
	rid: 'roomId',
	_id: 'messageId',
	_updatedAt: new Date('2021-10-27T00:00:00.000Z'),
	urls: [],
};

it('should show normal message', () => {
	render(
		<RoomMessage
			message={message}
			sequential={false}
			all={false}
			mention={false}
			unread={false}
			ignoredUser={false}
			showUserAvatar={true}
		/>,
		{
			wrapper: mockAppRoot().build(),
		},
	);

	expect(screen.getByRole('figure')).toBeInTheDocument();
	expect(screen.getByText('message body')).toBeInTheDocument();
	expect(screen.queryByRole('button', { name: 'Message_Ignored' })).not.toBeInTheDocument();
});

it.each([
	['an ignored user', { ignoredUser: true }, message],
	['an ignored message', { ignoredUser: false }, { ...message, ignored: true }],
])('should hide the content of %s until the user asks to see it', async (_case, props, ignoredMessage) => {
	render(
		<RoomMessage message={ignoredMessage} sequential={false} all={false} mention={false} unread={false} showUserAvatar={true} {...props} />,
		{ wrapper: mockAppRoot().build() },
	);

	expect(screen.getByRole('figure')).toBeInTheDocument();
	expect(screen.queryByText('message body')).not.toBeInTheDocument();

	await userEvent.click(screen.getByRole('button', { name: 'Message_Ignored' }));

	expect(screen.getByText('message body')).toBeInTheDocument();
});

it('should show read receipt', () => {
	render(
		<RoomMessage
			message={message}
			sequential={false}
			all={false}
			mention={false}
			unread={false}
			ignoredUser={false}
			showUserAvatar={true}
		/>,
		{
			wrapper: mockAppRoot()
				.wrap((children) => (
					<MessageListContext.Provider value={{ ...messageListContextDefaultValue, readReceipts: { enabled: true, storeUsers: false } }}>
						{children}
					</MessageListContext.Provider>
				))
				.build(),
		},
	);

	expect(screen.getByRole('status', { name: 'Message_viewed' })).toBeInTheDocument();
});

it('should not show read receipt if receipt is disabled', () => {
	render(
		<RoomMessage
			message={message}
			sequential={false}
			all={false}
			mention={false}
			unread={false}
			ignoredUser={false}
			showUserAvatar={true}
		/>,
		{
			wrapper: mockAppRoot()
				.wrap((children) => (
					<MessageListContext.Provider value={{ ...messageListContextDefaultValue, readReceipts: { enabled: false, storeUsers: false } }}>
						{children}
					</MessageListContext.Provider>
				))
				.build(),
		},
	);

	expect(screen.queryByRole('status', { name: 'Message_viewed' })).not.toBeInTheDocument();
});

it('should show a placeholder instead of failing when the message content cannot be rendered', () => {
	jest.spyOn(console, 'error').mockImplementation(() => undefined);
	const malformed = { ...message, actionLinks: [null] } as unknown as IMessage;

	render(
		<RoomMessage
			message={malformed}
			sequential={false}
			all={false}
			mention={false}
			unread={false}
			ignoredUser={false}
			showUserAvatar={true}
		/>,
		{
			wrapper: mockAppRoot().build(),
		},
	);

	expect(screen.getByRole('figure')).toBeInTheDocument();
	expect(screen.getByText('Message_could_not_be_displayed')).toBeInTheDocument();
});

it('should name a sequential message after its placeholder', () => {
	jest.spyOn(console, 'error').mockImplementation(() => undefined);
	const malformed = { ...message, actionLinks: [null] } as unknown as IMessage;

	render(
		<RoomMessage
			message={malformed}
			sequential={true}
			all={false}
			mention={false}
			unread={false}
			ignoredUser={false}
			showUserAvatar={true}
		/>,
		{
			wrapper: mockAppRoot().build(),
		},
	);

	expect(screen.getByRole('listitem', { name: 'Message_could_not_be_displayed' })).toBeInTheDocument();
});

it('should render the content again once the message is fixed', () => {
	jest.spyOn(console, 'error').mockImplementation(() => undefined);
	const malformed = { ...message, actionLinks: [null] } as unknown as IMessage;
	const props = { sequential: false, all: false, mention: false, unread: false, ignoredUser: false, showUserAvatar: true };

	const { rerender } = render(<RoomMessage message={malformed} {...props} />, { wrapper: mockAppRoot().build() });
	expect(screen.getByText('Message_could_not_be_displayed')).toBeInTheDocument();

	rerender(<RoomMessage message={{ ...message }} {...props} />);

	expect(screen.queryByText('Message_could_not_be_displayed')).not.toBeInTheDocument();
	expect(screen.getByText('message body')).toBeInTheDocument();
});

describe('selecting messages', () => {
	const renderMessage = () =>
		render(<RoomMessage message={message} sequential={false} all={false} mention={false} unread={false} showUserAvatar={true} />, {
			wrapper: mockAppRoot().build(),
		});

	afterEach(() => {
		selectedMessageStore.reset();
	});

	describe('while selecting', () => {
		beforeEach(() => {
			selectedMessageStore.setIsSelecting(true);
		});

		it('should select the message on a click', async () => {
			renderMessage();

			await userEvent.click(screen.getByRole('listitem'));

			expect(selectedMessageStore.isSelected(message._id)).toBe(true);
		});

		it.each(['Space', 'Enter'])('should select the message with the %s key', async (code) => {
			renderMessage();

			act(() => screen.getByRole('listitem').focus());
			await userEvent.keyboard(`[${code}]`);

			expect(selectedMessageStore.isSelected(message._id)).toBe(true);
		});

		it('should ignore other keys', async () => {
			renderMessage();

			act(() => screen.getByRole('listitem').focus());
			await userEvent.keyboard('[KeyA]');

			expect(selectedMessageStore.isSelected(message._id)).toBe(false);
		});

		it('should replace the avatar with a checkbox', () => {
			renderMessage();

			expect(screen.getByRole('checkbox')).toBeInTheDocument();
		});
	});

	it('should not select the message outside selection', async () => {
		renderMessage();

		await userEvent.click(screen.getByRole('listitem'));
		await userEvent.keyboard('[Enter]');

		expect(selectedMessageStore.isSelected(message._id)).toBe(false);
		expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
	});
});

it('should not show a name the server wrote beside an encrypted message', () => {
	const sealed: IMessage = {
		...message,
		t: 'e2e',
		e2e: 'done',
		alias: 'Someone else',
		content: { algorithm: 'm.megolm.v1.aes-sha2', session_id: 'session', ciphertext: 'sealed' } as IMessage['content'],
	};
	render(<RoomMessage message={sealed} sequential={false} all={false} mention={false} unread={false} showUserAvatar={true} />, {
		wrapper: mockAppRoot().build(),
	});

	expect(screen.queryByText('Someone else')).not.toBeInTheDocument();
	expect(screen.getByText('userName')).toBeInTheDocument();
});
