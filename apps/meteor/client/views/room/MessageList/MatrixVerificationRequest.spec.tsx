import { resolveMatrixRoom, verifyMatrixIdentity, type VerificationState } from '@rocket.chat/e2ee-matrix/MatrixClient';
import { wakeMatrix } from '@rocket.chat/e2ee-matrix/MatrixWake';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { ModalContext } from '@rocket.chat/ui-contexts';
import MatrixVerificationEvent from '@rocket.chat/ui-e2ee/verification/MatrixVerificationEvent';
import { focusManager } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createFakeRoom, createFakeSubscription } from '../../../../tests/mocks/data';
import { withMatrixClient } from '../../../lib/e2ee/tests/withMatrixClient';
import MatrixVerificationRequest from './MatrixVerificationRequest';

jest.mock('@rocket.chat/e2ee-matrix/MatrixClient', () => ({ resolveMatrixRoom: jest.fn(), verifyMatrixIdentity: jest.fn() }));

const userId = '@john:local';
const peer = '@alice:remote';
const encryption = { algorithm: 'm.megolm.v1.aes-sha2' };
const roomId = '!dm:remote';
const room = createFakeRoom({
	_id: 'room',
	t: 'd',
	usersCount: 2,
	federated: true,
	federation: { mrid: roomId, version: 1, origin: 'remote', encryption },
});
const joined = createFakeSubscription({ rid: room._id, t: 'd', u: { _id: 'john.doe', username: 'john.doe' } });
const context = {
	rid: room._id,
	roomId,
	userId,
	peers: [peer, userId],
	encryption,
	deviceId: 'HOME',
	deviceRevision: 'rev',
	audience: 'audience',
};
const verify = jest.mocked(verifyMatrixIdentity);
const resolve = jest.mocked(resolveMatrixRoom);
const incoming: VerificationState = {
	phase: 'incoming',
	devices: [{ deviceId: 'ALICE', fingerprint: 'remote' }],
	deviceId: 'ALICE',
	flowId: '$request',
	timeline: true,
	verified: false,
};
const show = (subscription = joined) =>
	render(<MatrixVerificationRequest room={room} subscription={subscription} />, {
		wrapper: mockAppRoot().wrap(withMatrixClient).withJohnDoe().build(),
	});
const wake = async () => {
	await act(async () => {
		wakeMatrix();
		await jest.advanceTimersByTimeAsync(200);
	});
};
const setup = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

beforeEach(() => {
	jest.useFakeTimers();
	resolve.mockResolvedValue(context);
	verify.mockResolvedValue(incoming);
});

afterEach(() => {
	focusManager.setFocused(undefined);
	jest.useRealTimers();
	verify.mockReset();
	resolve.mockReset();
});

it('waits for the local join and a joined remote participant, never accepting an invitation as consent', async () => {
	const { rerender } = show({ ...joined, status: 'INVITED' });
	await wake();
	expect(resolve).not.toHaveBeenCalled();
	resolve.mockResolvedValueOnce({ ...context, peers: [userId] });
	rerender(<MatrixVerificationRequest room={room} subscription={joined} />);
	await waitFor(() => expect(resolve).toHaveBeenCalledWith(room, 'readInfo'));
	expect(verify).not.toHaveBeenCalled();
	await act(async () => jest.advanceTimersByTimeAsync(60_000));
	const row = await screen.findByRole('listitem');
	expect(row).toHaveAttribute('tabindex', '0');
	expect(within(row).getByRole('button', { name: 'Accept' })).toHaveAccessibleDescription('Federation_Matrix_Verify_timeline_notice');
	expect(within(row).getByRole('button', { name: 'Decline' })).toBeEnabled();
	expect(verify.mock.calls).toEqual([[peer, { type: 'poll' }, room]]);
});

it('shows a request after the peer joins an already open DM without waiting for the idle refresh', async () => {
	resolve.mockResolvedValueOnce({ ...context, peers: [userId] });
	verify.mockResolvedValue({ ...incoming, timeline: false });
	show();
	await waitFor(() => expect(resolve).toHaveBeenCalledTimes(1));
	expect(verify).not.toHaveBeenCalled();
	await wake();
	expect(await screen.findByRole('button', { name: 'Accept' })).toBeEnabled();
	expect(resolve).toHaveBeenCalledTimes(2);
	expect(verify).toHaveBeenCalledWith(peer, { type: 'poll' }, room);
});

it('does not present an idle or previously verified identity as a new verification event', async () => {
	verify.mockResolvedValueOnce({ phase: 'idle', devices: [], verified: false });
	show();
	await waitFor(() => expect(verify).toHaveBeenCalledTimes(1));
	expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
	verify.mockResolvedValueOnce({ phase: 'done', devices: [], verified: true, trustedIdentity: true });
	await wake();
	expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
	await wake();
	const user = setup();
	verify.mockResolvedValue({ phase: 'cancelled', devices: incoming.devices, verified: false });
	await user.click(await screen.findByRole('button', { name: 'Decline' }));
	expect(verify).toHaveBeenLastCalledWith(peer, { type: 'cancel', flowId: '$request' }, room);
	await waitFor(() => expect(screen.queryByRole('button', { name: 'Accept' })).not.toBeInTheDocument());
	expect(screen.queryByTestId('matrix-verify-confirm')).not.toBeInTheDocument();
});

it('keeps consent in the timeline but cancels the exact comparison when its dialog closes', async () => {
	const user = setup();
	show();
	const accept = await screen.findByRole('button', { name: 'Accept' });
	expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	verify.mockResolvedValue({
		...incoming,
		phase: 'sas',
		emoji: ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
		emojiDescriptions: ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
	});
	await user.click(accept);
	const dialog = await screen.findByRole('dialog', { name: 'Federation_Matrix_Verify_sas' });
	expect(within(dialog).getByTestId('matrix-verify-emoji')).toBeVisible();
	expect(screen.queryByTestId('matrix-verify-event')).not.toBeInTheDocument();
	verify.mockResolvedValue({ phase: 'cancelled', devices: incoming.devices, verified: false });
	await user.click(within(dialog).getByRole('button', { name: 'Close' }));
	expect(verify).toHaveBeenLastCalledWith(peer, { type: 'cancel', flowId: '$request' }, room);
	expect(await screen.findByText('Federation_Matrix_Verify_cancelled')).toBeVisible();
	expect(screen.queryByTestId('matrix-verify-emoji')).not.toBeInTheDocument();
});

it('does not claim completion for a previously trusted peer whose request was never accepted here', async () => {
	show();
	expect(await screen.findByTestId('matrix-verify-accept')).toBeEnabled();
	verify.mockResolvedValue({ phase: 'done', devices: incoming.devices, verified: true, trustedIdentity: true });
	await wake();
	expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-verify-event')).not.toBeInTheDocument();
});

it('does not silently reuse a previously reviewed request when a new one arrives', async () => {
	const user = setup();
	verify.mockResolvedValue({ phase: 'cancelled', expired: true, devices: incoming.devices, verified: false });
	show();
	await user.click(await screen.findByRole('button', { name: 'Federation_Matrix_Verify_restart' }));
	expect(await screen.findByTestId('matrix-verify-request')).toBeEnabled();
	verify.mockResolvedValue({ ...incoming, flowId: '$replacement' });
	await wake();
	expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	expect(screen.getByTestId('matrix-verify-accept')).toBeEnabled();
	expect(verify.mock.calls.every(([, action]) => action.type === 'poll')).toBe(true);
});

it('removes expired codes, starts a distinct signed request only on retry, and requires fresh confirmation', async () => {
	const user = setup();
	show();
	const accept = await screen.findByRole('button', { name: 'Accept' });
	const sas: VerificationState = {
		...incoming,
		phase: 'sas',
		emoji: ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
		emojiDescriptions: ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
	};
	verify.mockResolvedValue(sas);
	await user.click(accept);
	expect(verify).toHaveBeenLastCalledWith(peer, { type: 'accept', flowId: '$request' }, room);
	expect(await screen.findByTestId('matrix-verify-confirm')).toBeEnabled();
	verify.mockResolvedValue({ phase: 'cancelled', devices: incoming.devices, verified: false, expired: true });
	await wake();
	expect(screen.getByText('Federation_Matrix_Verify_expired')).toBeVisible();
	expect(screen.queryByTestId('matrix-verify-emoji')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-verify-confirm')).not.toBeInTheDocument();
	expect(verify.mock.calls.map(([, action]) => action.type)).toEqual(['poll', 'accept', 'poll']);
	const retry = screen.getByRole('button', { name: 'Federation_Matrix_Verify_restart' });
	await user.click(retry);
	const request = await screen.findByTestId('matrix-verify-request');
	expect(request).toHaveAccessibleDescription('Federation_Matrix_Verify_timeline_notice');
	expect(verify.mock.calls.every(([, action]) => action.type !== 'requestRoom')).toBe(true);
	verify.mockResolvedValue({ ...incoming, phase: 'requested', flowId: '$new' });
	await user.click(request);
	expect(verify).toHaveBeenLastCalledWith(peer, { type: 'requestRoom', timeline: true }, room);
	verify.mockResolvedValue({ ...sas, flowId: '$new' });
	await wake();
	verify.mockResolvedValue({ ...incoming, phase: 'waiting', confirmed: true, flowId: '$new' });
	await user.click(await screen.findByTestId('matrix-verify-confirm'));
	expect(verify).toHaveBeenLastCalledWith(peer, { type: 'confirm', flowId: '$new' }, room);
	expect(screen.queryByText('Federation_Matrix_Verify_person_done')).not.toBeInTheDocument();
	verify.mockResolvedValue({ phase: 'done', devices: incoming.devices, verified: true });
	await wake();
	expect(screen.getByText('Federation_Matrix_Verify_person_done')).toBeVisible();
});

it('leaves one active transaction in the details panel and suspends checks in a hidden tab', async () => {
	const modal = { setModal: jest.fn() };
	const view = (open: boolean) => (
		<ModalContext.Provider value={{ modal, currentModal: { component: open ? 'details' : null } }}>
			<MatrixVerificationRequest room={room} subscription={joined} />
			{open && <MatrixVerificationEvent userId={userId} room={room} peer={peer} onClose={jest.fn()} onTrustChange={jest.fn()} />}
		</ModalContext.Provider>
	);
	const { rerender } = render(view(false), { wrapper: mockAppRoot().wrap(withMatrixClient).withJohnDoe().build() });
	expect(await screen.findByRole('listitem')).toBeVisible();
	rerender(view(true));
	expect(await screen.findByRole('button', { name: 'Accept' })).toBeEnabled();
	expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
	verify.mockClear();
	await wake();
	expect(verify).toHaveBeenCalledTimes(1);
	act(() => focusManager.setFocused(false));
	await wake();
	await act(async () => jest.advanceTimersByTimeAsync(60_000));
	expect(verify).toHaveBeenCalledTimes(1);
	act(() => focusManager.setFocused(true));
	await waitFor(() => expect(screen.getByRole('button', { name: 'Accept' })).toBeEnabled());
	rerender(view(false));
	expect(await screen.findByRole('listitem')).toBeVisible();
	expect(verify.mock.calls.every(([, action]) => action.type === 'poll')).toBe(true);
});
