import type { IMessage } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import RoomMessage from '../../components/message/variants/RoomMessage';
import ThreadMessage from '../../components/message/variants/ThreadMessage';
import { selectedMessageStore } from '../../views/room/providers/SelectedMessagesProvider';
import type { MatrixPending } from './matrixOutbox';
import { toOutboxRow } from './matrixOutboxRow';

const entry: MatrixPending = {
	id: 'first',
	rid: 'room-id',
	uid: 'user-id',
	text: '<a href="https://example.com">first</a>',
	ts: new Date('2026-04-04T12:00:00Z'),
	status: 'sending',
	retry: jest.fn(),
	dismiss: jest.fn(),
};
const user = { username: 'john', name: 'John' };
const wrapper = mockAppRoot().build();

const row = (fields: Partial<MatrixPending> = {}) => {
	const { message, delivery } = toOutboxRow({ ...entry, ...fields }, user);
	return <RoomMessage message={message} delivery={delivery} sequential={false} showUserAvatar unread={false} mention={false} all={false} />;
};

const threadRow = (fields: Partial<MatrixPending> = {}) => {
	const { message, delivery } = toOutboxRow({ ...entry, tmid: 'root', ...fields }, user);
	return (
		<ThreadMessage
			message={message as IMessage & { tmid: string }}
			delivery={delivery}
			sequential={false}
			showUserAvatar={false}
			unread={false}
		/>
	);
};

beforeEach(() => jest.clearAllMocks());
afterEach(() => selectedMessageStore.reset());

it.each([
	['the room', row],
	['a thread', threadRow],
])('shows text on its way in %s as a busy message without markup or actions', (_, element) => {
	render(element(), { wrapper });
	expect(screen.getByRole('listitem', { busy: true })).toHaveTextContent('first</a>');
	expect(screen.queryByRole('toolbar')).not.toBeInTheDocument();
	expect(screen.queryByRole('status')).not.toBeInTheDocument();
	expect(screen.queryByRole('button', { name: /Cancel|Retry|Dismiss/ })).not.toBeInTheDocument();
});

it.each([
	['the room', row],
	['a thread', threadRow],
])('allows cancellation in %s only while waiting, and offers retry and dismissal only on failure', async (_, element) => {
	const cancel = jest.fn();
	const { rerender, container } = render(element({ cancel }), { wrapper });
	expect(screen.getByRole('status')).toHaveTextContent('Federation_Matrix_Send_waiting_devices');
	await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
	expect(cancel).toHaveBeenCalledTimes(1);
	expect(screen.queryByRole('button', { name: /Dismiss|Retry/ })).not.toBeInTheDocument();

	rerender(element({ status: 'failed', error: 'Federation_Matrix_Unsigned_device' }));
	expect(screen.getByRole('alert')).toHaveTextContent('Federation_Matrix_Unsigned_device');
	expect(screen.queryByRole('listitem', { busy: true })).not.toBeInTheDocument();
	expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
	await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
	expect(entry.retry).toHaveBeenCalledTimes(1);
	await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
	expect(entry.dismiss).toHaveBeenCalledTimes(1);
	expect(
		await axe(container, { rules: { 'listitem': { enabled: false }, 'aria-required-parent': { enabled: false } } }),
	).toHaveNoViolations();
});

it('separates reviewing sealed recipients from sending to them', async () => {
	const review = jest.fn();
	const failed = { status: 'failed' as const, review, error: 'Federation_Matrix_Outbox_sealed_recipients' };
	const { rerender } = render(row(failed), { wrapper });
	expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
	await userEvent.click(screen.getByRole('button', { name: 'Federation_Matrix_Outbox_review' }));
	expect(review).toHaveBeenCalledTimes(1);
	expect(entry.retry).not.toHaveBeenCalled();
	const reviewed = { peers: ['@me:rc1', '@new:rc2'], confirm: jest.fn(), cancel: jest.fn() };
	rerender(row({ ...failed, reviewed }));
	for (const peer of reviewed.peers) expect(screen.getByText(peer)).toBeVisible();
	await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
	expect(reviewed.cancel).toHaveBeenCalledTimes(1);
	expect(reviewed.confirm).not.toHaveBeenCalled();
	await userEvent.click(screen.getByRole('button', { name: 'Federation_Matrix_Outbox_send_new' }));
	expect(reviewed.confirm).toHaveBeenCalledTimes(1);
});

it('never joins a selection of messages', async () => {
	selectedMessageStore.setIsSelecting(true);
	render(row(), { wrapper });
	expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
	await userEvent.click(screen.getByRole('listitem'));
	expect(selectedMessageStore.isSelected(entry.id)).toBe(false);
	expect(selectedMessageStore.availableMessagesCount()).toBe(0);
});
