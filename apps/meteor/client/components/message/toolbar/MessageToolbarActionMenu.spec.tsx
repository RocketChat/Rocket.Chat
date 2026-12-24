import type { IRoom } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createFakeMessage, createFakeRoom, createFakeSubscription, createFakeUser } from '../../../../tests/mocks/data';
import ReplyInThreadMessageAction from './items/actions/ReplyInThreadMessageAction';
import MessageToolbarActionMenu from './MessageToolbarActionMenu';

const mockEdit = jest.fn();
jest.mock('../../../views/room/contexts/ChatContext', () => ({ useChat: () => ({ messageEditing: { editMessage: mockEdit } }) }));
jest.mock('./useMessageActionAppsActionButtons', () => ({ useMessageActionAppsActionButtons: () => ({ data: [] }) }));
jest.mock('./useCopyAction', () => ({ useCopyAction: () => null }));
jest.mock('./useDeleteMessageAction', () => ({ useDeleteMessageAction: () => null }));
jest.mock('./useFollowMessageAction', () => ({ useFollowMessageAction: () => null }));
jest.mock('./useMarkAsUnreadMessageAction', () => ({ useMarkAsUnreadMessageAction: () => null }));
jest.mock('./useNewDiscussionMessageAction', () => ({ useNewDiscussionMessageAction: () => null }));
jest.mock('./usePermalinkAction', () => ({ usePermalinkAction: () => null }));
jest.mock('./usePinMessageAction', () => ({ usePinMessageAction: () => null }));
jest.mock('./useReadReceiptsDetailsAction', () => ({ useReadReceiptsDetailsAction: () => null }));
jest.mock('./useReplyInDMAction', () => ({ useReplyInDMAction: () => null }));
jest.mock('./useReportMessageAction', () => ({ useReportMessageAction: () => null }));
jest.mock('./useShowMessageReactionsAction', () => ({ useShowMessageReactionsAction: () => null }));
jest.mock('./useStarMessageAction', () => ({ useStarMessageAction: () => null }));
jest.mock('./useTranslateAction', () => ({ useTranslateAction: () => null }));
jest.mock('./useUnFollowMessageAction', () => ({ useUnFollowMessageAction: () => null }));
jest.mock('./useUnpinMessageAction', () => ({ useUnpinMessageAction: () => null }));
jest.mock('./useUnstarMessageAction', () => ({ useUnstarMessageAction: () => null }));
jest.mock('./useViewOriginalTranslationAction', () => ({ useViewOriginalTranslationAction: () => null }));

const user = createFakeUser({ _id: 'me' });
const room = createFakeRoom({
	_id: 'dm',
	t: 'd',
	federated: true,
	federation: { version: 1, mrid: '!dm:example.org', origin: 'example.org', encryption: { algorithm: 'm.megolm.v1.aes-sha2' } },
} as Partial<IRoom>);
const message = {
	...createFakeMessage({
		rid: room._id,
		u: { _id: user._id, username: 'me' },
		msg: 'message',
		t: 'e2e',
		e2e: 'done',
		content: { algorithm: 'm.megolm.v1.aes-sha2', ciphertext: 'encrypted', session_id: 'session' },
		federation: { eventId: '$original', sender: '@me:example.org' },
	}),
	matrixText: true,
};
const subscription = createFakeSubscription();
const wrapper = mockAppRoot().withUser(user).withPermission('edit-message').build();
const actions = (currentRoom = room, currentMessage = message) => {
	const props = { room: currentRoom, message: currentMessage, subscription };
	return (
		<>
			<ReplyInThreadMessageAction {...props} />
			<MessageToolbarActionMenu {...props} context='federated' onChangeMenuVisibility={jest.fn()} />
		</>
	);
};

it('offers a thread on decrypted Matrix roots and keeps Edit usable', async () => {
	render(actions(), { wrapper });
	expect(screen.getByRole('button', { name: 'Reply_in_thread' })).toBeEnabled();
	await userEvent.click(screen.getByRole('button', { name: 'More' }));
	expect(screen.queryByText('Federation_Matrix_Thread_unavailable')).not.toBeInTheDocument();
	await userEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
	expect(mockEdit).toHaveBeenCalledWith(message);
});

it('still explains the restriction when no other menu actions are available and only the message identifies Matrix encryption', async () => {
	render(actions(createFakeRoom({ _id: room._id })), { wrapper });
	await userEvent.click(screen.getByRole('button', { name: 'More' }));
	expect(await screen.findByText('Federation_Matrix_Thread_unavailable')).toBeVisible();
	expect(screen.queryByRole('button', { name: 'Reply_in_thread' })).not.toBeInTheDocument();
});

it('does not open a new thread on a pending message or a nested reply', () => {
	const { rerender } = render(actions(room, { ...message, e2e: 'pending' }), { wrapper });
	expect(screen.queryByRole('button', { name: 'Reply_in_thread' })).not.toBeInTheDocument();
	rerender(actions(room, { ...message, tmid: 'parent' }));
	expect(screen.queryByRole('button', { name: 'Reply_in_thread' })).not.toBeInTheDocument();
});

it('leaves thread replies available in native encrypted rooms', () => {
	const native = createFakeMessage({ t: 'e2e', e2e: 'done', content: { algorithm: 'rc.v1.aes-sha2', ciphertext: 'native' } });
	render(actions(createFakeRoom({ encrypted: true }), { ...native, matrixText: false }), { wrapper });
	expect(screen.getByRole('button', { name: 'Reply_in_thread' })).toBeEnabled();
});
