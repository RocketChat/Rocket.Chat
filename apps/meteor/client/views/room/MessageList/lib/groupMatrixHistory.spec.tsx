import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, render, renderHook, screen, waitFor } from '@testing-library/react';

import type { MatrixHistoryAbsences } from '../../../../../lib/matrixHistory';
import MatrixHistoryGap from '../../../../components/message/variants/room/MatrixHistoryGap';
import { readMatrixHistoryAbsences } from '../../../../lib/e2ee/matrix/MatrixClient';
import type { MatrixMessage } from '../../../../lib/e2ee/matrix/MatrixFailures';
import { useMatrixHistoryAbsences } from '../hooks/useMatrixHistoryAbsences';
import { groupMatrixHistory } from './groupMatrixHistory';

jest.mock('../../../../lib/e2ee/matrix/MatrixClient', () => ({ readMatrixHistoryAbsences: jest.fn() }));

const event = (_id: string, overrides: Partial<MatrixMessage> = {}): MatrixMessage => ({
	_id,
	rid: 'room',
	ts: new Date(0),
	_updatedAt: new Date(0),
	u: { _id: 'alice', username: 'alice' },
	t: 'e2e',
	e2e: 'pending',
	msg: 'untrusted text',
	content: { algorithm: 'm.megolm.v1.aes-sha2', ciphertext: 'encrypted', session_id: 'session' },
	matrixError: 'delayed',
	...overrides,
});

const renderGaps = (source: MatrixMessage[]) => {
	const { messages, gaps } = groupMatrixHistory(source, {});
	const wrapper = mockAppRoot().withTranslations('en', 'core', { message_counter: '{{count}} messages' }).build();
	return render(
		<div role='list'>
			{messages.map(({ _id }, index) => {
				const gap = gaps?.get(index);
				return gap && <MatrixHistoryGap key={_id} mid={_id} {...gap} />;
			})}
		</div>,
		{ wrapper },
	);
};

it('separates late keys, missing earlier history and withholding without implying a membership gap', () => {
	const { container } = renderGaps([event('a'), event('b'), event('c', { matrixError: 'history' }), event('d', { matrixError: 'denied' })]);
	expect(screen.getAllByRole('listitem')).toHaveLength(3);
	expect(screen.getByText('2 messages')).toBeInTheDocument();
	expect(screen.getByText('Federation_Matrix_History_delayed')).toBeInTheDocument();
	expect(screen.getByText('Federation_Matrix_History_earlier')).toBeInTheDocument();
	expect(screen.getByText('Federation_Matrix_Key_denied')).toBeInTheDocument();
	expect(screen.getByRole('link')).toHaveAttribute('href', '/account/security#matrix-restore');
	expect(container.textContent).not.toContain('untrusted text');
});

it('groups pre-reset and missing-backup messages separately across senders without offering restore', () => {
	const bob = { _id: 'bob', username: 'bob' };
	renderGaps([
		event('a', { matrixError: 'before-reset' }),
		event('b', { matrixError: 'before-reset', u: bob }),
		event('c', { matrixError: 'not-backed-up' }),
		event('d', { matrixError: 'not-backed-up', u: bob }),
	]);
	expect(screen.getAllByRole('listitem').map(({ id }) => id)).toEqual(['a', 'c']);
	expect(screen.getAllByText('2 messages')).toHaveLength(2);
	expect(screen.getByText('Federation_Matrix_History_before_reset')).toBeInTheDocument();
	expect(screen.getByText('Federation_Matrix_History_not_backed_up')).toBeInTheDocument();
	expect(screen.queryByRole('link')).not.toBeInTheDocument();
});

it.each(['before-reset', 'not-backed-up'] as const)('splits a %s gap when the middle message decrypts', (matrixError) => {
	const middle = event('middle', { matrixError, e2e: 'done' });
	const { messages, gaps } = groupMatrixHistory([event('a', { matrixError }), middle, event('b', { matrixError })], {});
	expect(messages[1]).toBe(middle);
	expect(gaps?.has(1)).toBe(false);
	expect(gaps?.get(0)).toEqual({ reason: matrixError, count: 1 });
	expect(gaps?.get(2)).toEqual({ reason: matrixError, count: 1 });
});

it('groups only confirmed absences across senders and key errors, with no restore action', () => {
	const source = [
		event('a', { federation: { eventId: '$a' } }),
		event('b', { federation: { eventId: '$b' }, matrixError: 'history', u: { _id: 'bob', username: 'bob' } }),
		event('c', { federation: { eventId: '$c' }, matrixError: 'denied' }),
		event('d', { federation: { eventId: '$d' }, matrixError: 'denied' }),
		event('e', { federation: { eventId: '$e' }, matrixError: 'recovery' }),
		event('f', { federation: { eventId: '$f' }, matrixError: 'before-reset' }),
		event('g', { federation: { eventId: '$g' }, matrixError: 'not-backed-up' }),
	];
	const away = new Set(['$a', '$b', '$c', '$e', '$f', '$g']);
	const { messages, gaps } = groupMatrixHistory(source, { away });
	expect(messages.map(({ _id }) => _id)).toEqual(['a', 'd', 'e']);
	expect(Array.from(gaps?.values() ?? [])).toEqual([
		{ reason: 'away', count: 3 },
		{ reason: 'denied', count: 1 },
		{ reason: 'away', count: 3 },
	]);
	const wrapper = mockAppRoot().withTranslations('en', 'core', { message_counter: '{{count}} messages' }).build();
	const firstGap = gaps?.get(0);
	if (!firstGap) throw new Error('Expected the first message to start a history gap');
	render(<MatrixHistoryGap mid='a' {...firstGap} />, { wrapper });
	expect(screen.getByText('3 messages')).toBeInTheDocument();
	expect(screen.getByText('Federation_Matrix_History_away')).toBeInTheDocument();
	expect(screen.queryByRole('link')).not.toBeInTheDocument();
	expect(groupMatrixHistory(source, { away, firstUnreadMessageId: 'b' }).gaps?.get(0)?.count).toBe(1);
	expect(groupMatrixHistory(source, { away, selecting: true }).messages).toBe(source);
});

it('does not apply absence to a recovered message, a different original, or an identity failure', () => {
	const source = [
		event('same', { federation: { eventId: '$new' }, matrixError: 'history' }),
		event('recovered', { federation: { eventId: '$read' }, e2e: 'done' }),
		event('changed', { federation: { eventId: '$changed' }, matrixError: 'identity' }),
	];
	const { gaps } = groupMatrixHistory(source, { away: new Set(['$old', '$read', '$changed']) });
	expect(Array.from(gaps?.values() ?? [])).toEqual([{ reason: 'history', count: 1 }]);
});

describe('history evidence', () => {
	const read = jest.mocked(readMatrixHistoryAbsences);
	const scope = { rid: 'room', uid: 'me', roomId: '!room:rc' };
	const rows = Array.from({ length: 102 }, (_, index) => event(`m${index}`, { federation: { eventId: `$${index}` } }));
	beforeEach(() => {
		read.mockReset();
	});

	it('batches unresolved originals once across pages and ignores unsolicited events', async () => {
		read.mockResolvedValueOnce({ ...scope, events: ['$0', '$1', '$101', '$extra'] }).mockResolvedValueOnce({ ...scope, events: ['$100'] });
		const { result, rerender } = renderHook((source) => useMatrixHistoryAbsences(source, scope), { initialProps: rows });
		await waitFor(() => expect(result.current).toEqual(new Set(['$0', '$1', '$100'])));
		expect(read.mock.calls.map(([, ids]) => ids.length)).toEqual([100, 2]);
		read.mockResolvedValueOnce({ ...scope, events: ['$later'] });
		rerender([...rows, event('later', { federation: { eventId: '$later' } }), event('done', { e2e: 'done' })]);
		await waitFor(() => expect(result.current?.has('$later')).toBe(true));
		expect(read).toHaveBeenLastCalledWith('room', ['later']);
	});

	it('drops in-flight results after a user change and rejects evidence for another Matrix room', async () => {
		const pending = Promise.withResolvers<MatrixHistoryAbsences>();
		read.mockReturnValueOnce(pending.promise).mockResolvedValueOnce({ ...scope, uid: 'new', roomId: '!other:rc', events: ['$0'] });
		const { result, rerender } = renderHook((uid) => useMatrixHistoryAbsences(rows.slice(0, 1), { ...scope, uid }), { initialProps: 'me' });
		await waitFor(() => expect(read).toHaveBeenCalledTimes(1));
		rerender('new');
		await act(async () => pending.resolve({ ...scope, events: ['$0'] }));
		await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
		expect(result.current?.has('$0')).toBeFalsy();
	});

	it('does not show a restore action for a confirmed absence even when the device also needs recovery', async () => {
		const source = [event('outside', { federation: { eventId: '$outside' }, matrixError: 'recovery' })];
		read.mockResolvedValueOnce({ ...scope, events: ['$outside'] });
		const { result } = renderHook(() => useMatrixHistoryAbsences(source, scope));
		await waitFor(() => expect(groupMatrixHistory(source, { away: result.current }).gaps?.get(0)?.reason).toBe('away'));
	});

	it('keeps ordinary key guidance when the membership query fails', async () => {
		read.mockRejectedValueOnce(new Error('offline'));
		const { result } = renderHook(() => useMatrixHistoryAbsences(rows.slice(0, 1), scope));
		await waitFor(() => expect(read).toHaveBeenCalledTimes(1));
		expect(groupMatrixHistory(rows, { away: result.current }).gaps?.get(0)?.reason).toBe('delayed');
	});
});

it('joins pages and preserves unread, permalink and day boundaries independently of sender and session', () => {
	const source = [
		event('older'),
		event('a', {
			u: { _id: 'bob', username: 'bob' },
			content: { algorithm: 'm.megolm.v1.aes-sha2', ciphertext: 'other', session_id: 'other-session' },
		}),
		event('unread'),
		event('b'),
		event('jump'),
		event('next-day', { ts: new Date(86_400_000) }),
	];
	const { messages, gaps } = groupMatrixHistory(source, { firstUnreadMessageId: 'unread', messageJumpParam: 'jump' });
	expect(messages.map(({ _id }) => _id)).toEqual(['older', 'unread', 'jump', 'next-day']);
	expect(Array.from(gaps?.values() ?? [], ({ count }) => count)).toEqual([2, 2, 1, 1]);
	expect(groupMatrixHistory(source, { selecting: true }).messages).toBe(source);
});

it.each<Partial<MatrixMessage>>([
	{ e2e: 'done' },
	{ content: { algorithm: 'rc.v1.aes-sha2', ciphertext: 'native' } },
	{ t: undefined },
	{ matrixError: 'identity' },
	{ matrixError: 'media' },
	{ matrixError: undefined },
	{ tmid: 'thread' },
	{ tcount: 1, tlm: new Date(0) },
	{ groupable: false },
	{ u: { _id: 'ignored', username: 'ignored' } },
])('never consumes a non-gap row: %j', (overrides) => {
	const middle = event('middle', overrides);
	const { messages, gaps } = groupMatrixHistory([event('a'), middle, event('b')], { ignored: ['ignored'] });
	expect(messages[1]).toBe(middle);
	expect(gaps?.has(1)).toBe(false);
	expect(gaps?.get(2)).toEqual({ reason: 'delayed', count: 1 });
});
