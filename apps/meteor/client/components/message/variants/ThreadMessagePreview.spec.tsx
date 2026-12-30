import type { IMessage, IThreadMessage } from '@rocket.chat/core-typings';
import type { MatrixMessage } from '@rocket.chat/e2ee-matrix/MatrixFailures';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { updateMatrixThreadCache } from '../../../lib/chats/matrixThreadCache';
import { onClientMessageReceived } from '../../../lib/onClientMessageReceived';
import { queryClient } from '../../../lib/queryClient';
import { sdk } from '../../../lib/SDKClient';
import { Messages } from '../../../stores/Messages';
import ThreadMessagePreview from './ThreadMessagePreview';

const goToThread = jest.fn();

jest.mock('../../../views/room/hooks/useGoToThread', () => ({
	useGoToThread: () => goToThread,
}));

const parentMessage: IMessage = {
	ts: new Date('2021-10-27T00:00:00.000Z'),
	u: { _id: 'userId', name: 'userName', username: 'userName' },
	msg: 'parent body',
	md: [{ type: 'PARAGRAPH', value: [{ type: 'PLAIN_TEXT', value: 'parent body' }] }],
	rid: 'roomId',
	_id: 'threadId',
	_updatedAt: new Date('2021-10-27T00:00:00.000Z'),
};

jest.mock('../../../lib/SDKClient', () => ({ sdk: { rest: { post: jest.fn() } } }));

const encryptedParent = {
	...parentMessage,
	t: 'e2e',
	e2e: 'done',
	matrixText: true,
	content: { algorithm: 'm.megolm.v1.aes-sha2', ciphertext: 'encrypted', session_id: 'session' },
	federation: { eventId: '$parent', sender: '@alice:host' },
} satisfies MatrixMessage;

const message: IThreadMessage = {
	ts: new Date('2021-10-27T00:00:00.000Z'),
	u: { _id: 'userId', name: 'userName', username: 'userName' },
	msg: 'reply body',
	md: [{ type: 'PARAGRAPH', value: [{ type: 'PLAIN_TEXT', value: 'reply body' }] }],
	rid: 'roomId',
	tmid: 'threadId',
	_id: 'replyId',
	_updatedAt: new Date('2021-10-27T00:00:00.000Z'),
};

beforeEach(() => {
	goToThread.mockClear();
	Messages.state.store(parentMessage);
});

afterEach(() => {
	Messages.state.replaceAll([]);
	queryClient.clear();
	jest.mocked(sdk.rest.post).mockReset();
});

const preview = <ThreadMessagePreview message={message} sequential={false} showUserAvatar />;

it('updates the native parent title on edit and replaces it with the removal status even if markdown remains', async () => {
	render(preview, { wrapper: mockAppRoot().build() });
	expect(await screen.findByText('parent body')).toBeVisible();

	const edited = { ...parentMessage, msg: 'New title', md: undefined };
	act(() => Messages.state.store(edited));
	expect(screen.getByText('New title')).toBeVisible();
	act(() => Messages.state.store({ ...parentMessage, t: 'rm', msg: '' }));
	expect(screen.getByText('message_removed')).toBeVisible();
	expect(screen.queryByText(/parent body|New title/)).not.toBeInTheDocument();
	expect(screen.getByText('reply body')).toBeVisible();
});

it('hides the old decrypted title during an edit and never falls back to it after removal', async () => {
	Messages.state.store(encryptedParent);
	render(preview, { wrapper: mockAppRoot().build() });
	expect(await screen.findByText('parent body')).toBeVisible();

	const edit = { ...encryptedParent, federation: { ...encryptedParent.federation, replacementRevision: 1 } };
	act(() => Messages.state.store({ ...edit, e2e: 'pending' }));
	expect(screen.getByText('Encrypted_message')).toBeVisible();
	expect(screen.queryByText('parent body')).not.toBeInTheDocument();
	act(() => Messages.state.store({ ...edit, msg: 'Edited secret' }));
	expect(screen.getByText('Edited secret')).toBeVisible();
	act(() => Messages.state.store({ ...edit, _hidden: true }));
	expect(screen.queryByText(/parent body|Edited secret/)).not.toBeInTheDocument();
	act(() => Messages.state.delete(edit._id));
	expect(screen.queryByText(/parent body|Edited secret/)).not.toBeInTheDocument();
	expect(sdk.rest.post).not.toHaveBeenCalled();
});

it('decrypts a parent outside the timeline, tracks key changes and gives a live removal priority over the cached title', async () => {
	Messages.state.delete(parentMessage._id);
	const pending = { ...encryptedParent, e2e: 'pending', msg: '', md: undefined, matrixText: undefined } satisfies MatrixMessage;
	jest.mocked(sdk.rest.post).mockResolvedValue({ messages: [pending] });
	const stop = onClientMessageReceived.use(async (parent) => ({ ...parent, e2e: 'done', msg: 'Fetched secret', matrixText: true }));
	try {
		render(preview, { wrapper: mockAppRoot().withQueryClient(queryClient).build() });
		expect(await screen.findByText('Fetched secret')).toBeVisible();
		expect(Messages.state.has(parentMessage._id)).toBe(false);
		act(() => updateMatrixThreadCache(() => pending));
		expect(await screen.findByText('Encrypted_message')).toBeVisible();
		expect(screen.queryByText('Fetched secret')).not.toBeInTheDocument();
		act(() => updateMatrixThreadCache(() => ({ ...encryptedParent, msg: 'Recovered secret' })));
		expect(await screen.findByText('Recovered secret')).toBeVisible();
		act(() => Messages.state.store({ ...parentMessage, t: 'rm', msg: '' }));
		expect(screen.getByText('message_removed')).toBeVisible();
		act(() => Messages.state.delete(parentMessage._id));
		expect(screen.queryByText(/Fetched secret|Recovered secret/)).not.toBeInTheDocument();
	} finally {
		stop();
	}
});

it('should open the thread at the reply when the reply is clicked under the parent header', async () => {
	render(<ThreadMessagePreview message={message} sequential={false} showUserAvatar />, { wrapper: mockAppRoot().build() });

	await userEvent.click(screen.getByText('reply body'));

	expect(goToThread).toHaveBeenCalledTimes(1);
	expect(goToThread).toHaveBeenCalledWith({ rid: 'roomId', tmid: 'threadId', msg: 'replyId' });
});

it('should open the thread at the reply when the parent header is clicked', async () => {
	render(<ThreadMessagePreview message={message} sequential={false} showUserAvatar />, { wrapper: mockAppRoot().build() });

	await userEvent.click(screen.getByText('parent body'));

	expect(goToThread).toHaveBeenCalledTimes(1);
	expect(goToThread).toHaveBeenCalledWith({ rid: 'roomId', tmid: 'threadId', msg: 'replyId' });
});

it('should open the thread at the reply when a sequential reply is clicked', async () => {
	render(<ThreadMessagePreview message={message} sequential showUserAvatar />, { wrapper: mockAppRoot().build() });

	await userEvent.click(screen.getByText('reply body'));

	expect(goToThread).toHaveBeenCalledWith({ rid: 'roomId', tmid: 'threadId', msg: 'replyId' });
});

it.each(['{Enter}', ' '])('should open the thread at the reply when %s is pressed on the focused preview', async (key) => {
	render(<ThreadMessagePreview message={message} sequential={false} showUserAvatar />, { wrapper: mockAppRoot().build() });

	screen.getByRole('link').focus();
	await userEvent.keyboard(key);

	expect(goToThread).toHaveBeenCalledTimes(1);
	expect(goToThread).toHaveBeenCalledWith({ rid: 'roomId', tmid: 'threadId', msg: 'replyId' });
});

it('explains why a reply cannot be read, and shows a file by the text every file has', () => {
	const reply = {
		...encryptedParent,
		_id: 'encrypted',
		tmid: 'threadId',
		e2e: 'pending',
		matrixError: 'before-reset',
	} satisfies MatrixMessage;
	const { rerender } = render(<ThreadMessagePreview message={reply} sequential showUserAvatar />, { wrapper: mockAppRoot().build() });
	expect(screen.getByText('Federation_Matrix_Key_before_reset')).toBeVisible();
	expect(screen.queryByText('parent body')).not.toBeInTheDocument();
	const media = { ...reply, e2e: 'done', matrixError: undefined, msg: 'caption', matrixMedia: {} } satisfies MatrixMessage;
	rerender(<ThreadMessagePreview message={media} sequential showUserAvatar />);
	expect(screen.getByText('Message_with_attachment')).toBeVisible();
});
