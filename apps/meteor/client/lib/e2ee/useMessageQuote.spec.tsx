import type { MatrixMessage } from '@rocket.chat/e2ee-matrix/MatrixFailures';
import { getMatrixQuote, invalidateMatrixQuote, subscribeMatrixQuote } from '@rocket.chat/e2ee-matrix/MatrixQuoteCache';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { QueryClient } from '@tanstack/react-query';
import { act, render, screen, within } from '@testing-library/react';

import { roomsQueryKeys } from '../queryKeys';
import { Messages } from '../../stores/Messages';
import RoomMessageContent from '../../components/message/variants/room/RoomMessageContent';
import ThreadMessageContent from '../../components/message/variants/thread/ThreadMessageContent';
import ThreadMessagePreview from '../../components/message/variants/ThreadMessagePreview';

jest.mock('../../views/room/MessageList/hooks/useParentMessage', () => ({ useParentMessage: () => ({}) }));
jest.mock(
	'@rocket.chat/e2ee-matrix/MatrixQuoteCache',
	() => ({
		getMatrixQuote: jest.fn(),
		subscribeMatrixQuote: jest.fn(),
		invalidateMatrixQuote: jest.fn(),
	}),
	{ virtual: true },
);

const original = {
	_id: 'target',
	rid: 'room',
	u: { _id: 'alice', name: 'Alice', username: 'alice' },
	ts: new Date(0),
	_updatedAt: new Date(0),
	t: 'e2e',
	e2e: 'done',
	content: { algorithm: 'm.megolm.v1.aes-sha2', ciphertext: 'encrypted', session_id: 'session' },
	federation: { eventId: '$target', sender: '@alice:host' },
	matrixText: true,
	msg: 'Original text',
} satisfies MatrixMessage;

const replyTo = { 'm.in_reply_to': { event_id: '$target' } };
const reply = {
	...original,
	_id: 'reply',
	federation: { eventId: '$reply', sender: '@bob:host' },
	content: { ...original.content, 'm.relates_to': replyTo },
	msg: 'My response',
	md: [{ type: 'PARAGRAPH', value: [{ type: 'PLAIN_TEXT', value: 'My response' }] }],
} satisfies MatrixMessage;
const threadRelation = { ...replyTo, rel_type: 'm.thread', event_id: '$root', is_falling_back: false };
const threadReply = { ...reply, tmid: 'root', content: { ...reply.content, 'm.relates_to': threadRelation } };
const timeline = (message: MatrixMessage) => <RoomMessageContent message={message} unread={false} mention={false} all={false} />;
const root = () => mockAppRoot().withSetting('UI_Use_Real_Name', true);
const wrapper = root().build();
const unavailable = 'Federation_Matrix_Quote_unavailable';

const fetched = new Map<string, MatrixMessage>();
const listeners = new Map<string, () => void>();

beforeEach(() => {
	jest.mocked(getMatrixQuote).mockImplementation((rid, eventId) => fetched.get(`${rid}:${eventId}`));
	jest.mocked(subscribeMatrixQuote).mockImplementation((rid, eventId, notify) => {
		const key = `${rid}:${eventId}`;
		listeners.set(key, notify);
		return () => listeners.delete(key);
	});
	jest.mocked(invalidateMatrixQuote).mockImplementation((rid, eventId) => fetched.delete(`${rid}:${eventId}`));
});

afterEach(() => {
	Messages.state.replaceAll([]);
	listeners.clear();
	fetched.clear();
	jest.clearAllMocks();
});

function publish(message: MatrixMessage & { ignored?: boolean }) {
	const key = `${message.rid}:${message.federation?.eventId}`;
	fetched.set(key, message);
	act(() => listeners.get(key)?.());
}

it('updates a missing quote when keys arrive and releases the old subscription on room change and unmount', () => {
	const { rerender, unmount } = render(timeline(reply), { wrapper });
	const quote = screen.getByRole('blockquote');
	expect(quote).toHaveTextContent(unavailable);
	publish({ ...original, matrixError: 'delayed' });
	expect(quote).toHaveTextContent(unavailable);
	publish(original);
	expect(quote).toHaveTextContent(original.msg);
	expect(quote).toHaveTextContent('Alice');
	publish({ ...original, ignored: true });
	expect(quote).toHaveTextContent(unavailable);
	expect(quote).not.toHaveTextContent('Alice');
	publish(original);
	rerender(timeline({ ...reply, rid: 'other' }));
	expect(listeners.has('room:$target')).toBe(false);
	publish({ ...original, msg: 'Late old-room edit' });
	const other = screen.getByRole('blockquote');
	expect(other).toHaveTextContent(unavailable);
	expect(other).not.toHaveTextContent(/Original text|Late old-room edit/);
	publish({ ...original, rid: 'other', msg: 'Other room' });
	expect(other).toHaveTextContent('Other room');
	unmount();
	expect(listeners.size).toBe(0);
});

it('does not request a target already in the timeline, even if unreadable or removed', () => {
	Messages.state.store({ ...original, e2e: 'pending' });
	render(timeline(reply), { wrapper });
	const quote = screen.getByRole('blockquote');
	expect(quote).toHaveTextContent(unavailable);
	act(() => Messages.state.store(original));
	expect(quote).toHaveTextContent(original.msg);
	act(() => Messages.state.delete(original._id));
	expect(quote).toHaveTextContent(unavailable);
	expect(subscribeMatrixQuote).not.toHaveBeenCalled();
});

it('discards fetched text when a local edit arrives and does not resurrect it after deletion', () => {
	fetched.set('room:$target', original);
	const { unmount } = render(timeline(reply), { wrapper });
	const quote = screen.getByRole('blockquote');
	expect(quote).toHaveTextContent(original.msg);
	const edit = { ...original, msg: 'Local edit', federation: { ...original.federation, replacementRevision: 1 } };
	act(() => Messages.state.store({ ...edit, e2e: 'pending' }));
	expect(quote).toHaveTextContent(unavailable);
	expect(listeners.size).toBe(0);
	act(() => Messages.state.store(edit));
	expect(quote).toHaveTextContent('Local edit');
	act(() => Messages.state.delete(original._id));
	expect(quote).toHaveTextContent(unavailable);
	expect(listeners.size).toBe(0);
	unmount();
	render(timeline(reply), { wrapper });
	expect(screen.getByRole('blockquote')).toHaveTextContent(unavailable);
});

it('prefers a loaded thread page without fetching, and can look up the event after page eviction', () => {
	const client = new QueryClient();
	const key = roomsQueryKeys.threadMessages('room', 'root');
	client.setQueryData(key, { pages: [{ items: [{ ...original, tmid: 'root' }] }] });
	const { unmount } = render(<ThreadMessageContent message={threadReply} />, { wrapper: root().withQueryClient(client).build() });
	const quote = screen.getByRole('blockquote');
	expect(quote).toHaveTextContent(original.msg);
	expect(subscribeMatrixQuote).not.toHaveBeenCalled();
	act(() => client.removeQueries({ queryKey: key }));
	expect(quote).toHaveTextContent(unavailable);
	publish({ ...original, msg: 'Revised thread message' });
	expect(quote).toHaveTextContent('Revised thread message');
	act(() => {
		client.setQueryData(roomsQueryKeys.threadMainMessage('room', 'target'), { ...original, e2e: 'pending' });
	});
	expect(quote).toHaveTextContent(unavailable);
	expect(listeners.size).toBe(0);
	unmount();
	client.clear();
});

it('quotes only the same-room event, without its own quote, and follows edits and removal', () => {
	Messages.state.store({ ...original, rid: 'another-room', _id: 'other', msg: 'Wrong room' });
	Messages.state.store({ ...original, _id: '$target', federation: { eventId: '$different' }, msg: 'Wrong event' });
	render(timeline(reply), { wrapper });
	const quote = screen.getByRole('blockquote');
	expect(quote).toHaveTextContent(unavailable);
	expect(screen.getByText('My response')).toBeVisible();
	act(() =>
		Messages.state.store({
			...original,
			content: { ...original.content, 'm.relates_to': { 'm.in_reply_to': { event_id: '$reply' } } },
			msg: `<img src="https://host">\n${'x'.repeat(250)} end of secret`,
		}),
	);
	expect(quote).toHaveTextContent('Alice');
	expect(quote).toHaveTextContent('<img src="https://host">');
	expect(quote).toHaveTextContent('end of secret');
	expect(within(quote).queryAllByRole('img', { hidden: true })).toHaveLength(0);
	expect(screen.getAllByRole('blockquote')).toHaveLength(1);
	act(() => Messages.state.store({ ...original, msg: 'Edited text', federation: { ...original.federation, replacementRevision: 1 } }));
	expect(quote).toHaveTextContent('Edited text');
	act(() => Messages.state.delete(original._id));
	expect(quote).toHaveTextContent(unavailable);
	expect(quote).not.toHaveTextContent(/Alice|Edited text|Wrong/);
});

it('never exposes unverifiable, undecrypted or deleted targets', () => {
	render(timeline(reply), { wrapper });
	const quote = screen.getByRole('blockquote');
	for (const target of [
		{ ...original, e2e: 'pending' },
		{ ...original, matrixText: false },
		{ ...original, _hidden: true },
		{ ...original, t: 'rm' },
		{ ...original, content: { algorithm: 'rc.v1.aes-sha2', ciphertext: 'native' } },
	] satisfies MatrixMessage[]) {
		act(() => Messages.state.store(target));
		expect(quote).toHaveTextContent(unavailable);
		expect(quote).not.toHaveTextContent(/Alice|Original text/);
	}
});

it('ignores pending replies, self references, and implicit thread fallbacks', () => {
	Messages.state.store(original);
	const { rerender } = render(timeline({ ...reply, e2e: 'pending' }), { wrapper });
	expect(screen.queryByRole('blockquote')).not.toBeInTheDocument();
	rerender(timeline({ ...reply, federation: original.federation }));
	expect(screen.queryByRole('blockquote')).not.toBeInTheDocument();
	const fallback = { ...threadReply, content: { ...threadReply.content, 'm.relates_to': { ...threadRelation, is_falling_back: true } } };
	rerender(<ThreadMessageContent message={fallback} />);
	expect(screen.queryByRole('blockquote')).not.toBeInTheDocument();
	rerender(<ThreadMessageContent message={threadReply} />);
	expect(screen.getByRole('blockquote')).toHaveTextContent(original.msg);
});

it('resolves explicit thread quotes from the thread pages and main message as the cache changes', () => {
	const client = new QueryClient();
	const key = roomsQueryKeys.threadMessages('room', 'root');
	const { unmount } = render(<ThreadMessageContent message={threadReply} />, { wrapper: root().withQueryClient(client).build() });
	const quote = screen.getByRole('blockquote');
	expect(quote).toHaveTextContent(unavailable);
	act(() => {
		client.setQueryData(key, { pages: [{ items: [{ ...original, tmid: 'root' }] }] });
	});
	expect(quote).toHaveTextContent(original.msg);
	act(() => client.removeQueries({ queryKey: key }));
	expect(quote).toHaveTextContent(unavailable);
	act(() => {
		client.setQueryData(roomsQueryKeys.threadMainMessage('room', 'target'), {
			...original,
			msg: 'From a thread root',
			federation: { ...original.federation, replacementRevision: 1 },
		});
	});
	expect(quote).toHaveTextContent('From a thread root');
	act(() => Messages.state.store({ ...original, msg: 'Newer edit', federation: { ...original.federation, replacementRevision: 2 } }));
	expect(quote).toHaveTextContent('Newer edit');
	act(() => Messages.state.store({ ...original, e2e: 'pending', federation: { ...original.federation, replacementRevision: 3 } }));
	expect(quote).toHaveTextContent(unavailable);
	act(() => Messages.state.store({ ...original, t: 'rm' }));
	expect(quote).toHaveTextContent(unavailable);
	act(() => Messages.state.delete(original._id));
	expect(quote).toHaveTextContent(unavailable);
	expect(quote).not.toHaveTextContent('From a thread root');
	unmount();
	client.clear();
});

it('shows only the response on the compact timeline thread row, as for any other quote', () => {
	Messages.state.store(original);
	render(<ThreadMessagePreview message={threadReply} sequential showUserAvatar={false} />, { wrapper });
	expect(screen.queryByRole('blockquote')).not.toBeInTheDocument();
	expect(screen.getByText(reply.msg)).toBeVisible();
});

it('names an encrypted file instead of showing it inside the quote', () => {
	Messages.state.store({ ...original, msg: '', matrixMedia: { msgtype: 'm.image' } });
	render(timeline(reply), { wrapper });
	expect(screen.getByRole('blockquote')).toHaveTextContent('Message_with_attachment');
});

it('ignores the author and content the server writes beside the ciphertext', () => {
	const md = [{ type: 'PARAGRAPH' as const, value: [{ type: 'PLAIN_TEXT' as const, value: 'Forged text' }] }];
	Messages.state.store({ ...original, alias: 'Forged author', md: md as MatrixMessage['md'], attachments: [{ text: 'Forged file' }] });
	render(timeline(reply), { wrapper });
	expect(screen.getByRole('blockquote')).toHaveTextContent(original.msg);
	expect(screen.getByRole('blockquote')).not.toHaveTextContent('Forged');
});
