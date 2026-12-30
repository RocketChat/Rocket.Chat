import type { IRoom } from '@rocket.chat/core-typings';
import type { VerificationState } from '@rocket.chat/e2ee-matrix/MatrixClient';
import { wakeMatrix } from '@rocket.chat/e2ee-matrix/MatrixWake';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';

import { mockMatrixClient } from '../testing/mockMatrixClient.js';
import MatrixVerificationEvent from './MatrixVerificationEvent.js';
import MatrixVerificationPanel, { type MatrixVerificationPanelProps } from './MatrixVerificationPanel.js';

const { verifyMatrixIdentity, withMatrixClient } = mockMatrixClient();

const self = '@user:local';
const peer = '@other:remote:8448';
const device = { deviceId: 'second', fingerprint: 'B'.repeat(43) };
const current = { deviceId: 'here', fingerprint: 'A'.repeat(43), status: 'pending' } as const;
const third = { deviceId: 'third', fingerprint: 'C'.repeat(43) };
const inventory = {
	currentDeviceId: current.deviceId,
	devices: [
		current,
		{ ...device, displayName: 'Firefox', status: 'active' as const },
		{ ...third, displayName: 'Firefox', status: 'active' as const },
		{ deviceId: 'pending', fingerprint: 'D'.repeat(43), status: 'pending' as const },
	],
};
const rows: MatrixVerificationPanelProps['children'] = ({ verify: request, busy }) =>
	inventory.devices.map(({ deviceId }) => (
		<button key={deviceId} disabled={busy} onClick={() => request(deviceId)}>{`Verify ${deviceId}`}</button>
	));
const verify = jest.mocked(verifyMatrixIdentity);
const comparison = {
	emoji: ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
	emojiDescriptions: ['Dog', 'Cat', 'Lion', 'Horse', 'Unicorn', 'Pig', 'Elephant'],
};
const state = (phase: VerificationState['phase']): VerificationState => ({
	phase,
	flowId: 'displayed-flow',
	devices: [device],
	deviceId: device.deviceId,
	verified: phase === 'done',
});
const room = { _id: 'room', t: 'd', federated: true, federation: { mrid: '!dm:remote' } } as IRoom;
const notice = 'Federation_Matrix_Verify_timeline_notice';
const renderPanel = (dmRoom?: IRoom) => {
	const onVerified = jest.fn();
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	const panel = (identityChanges?: string[]) =>
		dmRoom ? (
			<MatrixVerificationEvent userId={self} room={dmRoom} peer={peer} onClose={jest.fn()} onTrustChange={onVerified} />
		) : (
			<MatrixVerificationPanel userId={self} onVerified={onVerified} {...inventory} identityChanges={identityChanges}>
				{rows}
			</MatrixVerificationPanel>
		);
	const { unmount, rerender } = render(panel(), { wrapper: mockAppRoot().wrap(withMatrixClient).build() });
	return { onVerified, user, unmount, updateChanges: (identityChanges: string[]) => rerender(panel(identityChanges)) };
};
const click = async (user: UserEvent, id: string) => {
	const button = await screen.findByTestId(`matrix-verify-${id}`);
	await waitFor(() => expect(button).toBeEnabled());
	await user.click(button);
};
const chooseSibling = async (user: UserEvent) => {
	const here = screen.getByRole('button', { name: 'Verify here' });
	await waitFor(() => expect(here).toBeEnabled());
	await user.click(here);
};
const poll = async () => {
	await act(async () => {
		await jest.advanceTimersByTimeAsync(5000);
	});
};

beforeEach(() => {
	jest.useFakeTimers();
	verify.mockResolvedValue(state('idle'));
});

afterEach(() => {
	jest.useRealTimers();
	verify.mockReset();
});

it('requests the exact device from its row even while reviewing a changed identity', async () => {
	const { user, onVerified, updateChanges } = renderPanel();
	expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(
		inventory.devices.map(({ deviceId }) => `Verify ${deviceId}`),
	);
	expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-verify-request')).not.toBeInTheDocument();
	updateChanges([peer]);
	await click(user, 'changed');
	expect(verify).toHaveBeenLastCalledWith(peer, { type: 'poll' });
	const sending = Promise.withResolvers<VerificationState>();
	verify.mockReturnValueOnce(sending.promise);
	await user.click(screen.getByRole('button', { name: 'Verify third' }));
	expect(verify).toHaveBeenLastCalledWith(self, { type: 'request', deviceId: third.deviceId });
	expect(screen.getByRole('button', { name: 'Verify second' })).toBeDisabled();
	await act(async () => sending.resolve({ ...state('requested'), deviceId: third.deviceId }));
	expect(screen.getByTestId('matrix-verify-cancel')).toBeEnabled();
	expect(screen.getByTestId('matrix-verify-peer')).toHaveValue(self);
	expect(screen.getByText('Verify second')).toBeDisabled();
	expect(onVerified).not.toHaveBeenCalled();
});

it('lets a pending browser choose an active sibling by ID, never itself or another pending browser', async () => {
	verify.mockResolvedValue({ ...state('idle'), devices: inventory.devices });
	const { user } = renderPanel();
	await chooseSibling(user);
	const requests = await screen.findAllByTestId('matrix-verify-request');
	expect(requests.map((button) => button.dataset.peerDevice)).toEqual(['second', 'third']);
	expect(screen.getAllByText('Firefox')).toHaveLength(2);
	expect(screen.getByText('third')).toBeVisible();
	expect(verify.mock.calls.every(([, action]) => action.type === 'poll')).toBe(true);
	await user.click(screen.getByRole('button', { name: 'Federation_Matrix_Verify_request: third' }));
	expect(verify).toHaveBeenLastCalledWith(self, { type: 'request', deviceId: third.deviceId });
});

it.each(['local', 'peer'] as const)('explains a missing signing key (%s) and unlocks other devices', async (missingSelfSigning) => {
	verify.mockResolvedValue({ ...state('cancelled'), missingSelfSigning });
	const { user, onVerified } = renderPanel();
	expect(await screen.findByText(`Federation_Matrix_Verify_missing_signing_${missingSelfSigning}`)).toBeVisible();
	expect(screen.queryByTestId('matrix-verify-error')).not.toBeInTheDocument();
	expect(screen.queryByText('Federation_Matrix_Verify_cancelled')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-verify-accept')).not.toBeInTheDocument();
	expect(onVerified).not.toHaveBeenCalled();
	verify.mockResolvedValue({ ...state('requested'), deviceId: third.deviceId });
	await user.click(screen.getByRole('button', { name: 'Verify third' }));
	expect(verify).toHaveBeenLastCalledWith(self, { type: 'request', deviceId: third.deviceId });
	expect(await screen.findByTestId('matrix-verify-cancel')).toBeEnabled();
	expect(screen.queryByText(`Federation_Matrix_Verify_missing_signing_${missingSelfSigning}`)).not.toBeInTheDocument();
});

it('excludes a sibling whose fingerprint no longer matches and closes the chooser without sending a request', async () => {
	verify.mockResolvedValue({ ...state('idle'), devices: [{ ...device, fingerprint: third.fingerprint }, third] });
	const { user } = renderPanel();
	await chooseSibling(user);
	expect(await screen.findByTestId('matrix-verify-request')).toHaveAttribute('data-peer-device', third.deviceId);
	await user.click(screen.getByRole('button', { name: 'Back' }));
	expect(screen.queryByTestId('matrix-verify-request')).not.toBeInTheDocument();
	expect(screen.queryByRole('button', { name: 'Refresh' })).not.toBeInTheDocument();
	expect(verify.mock.calls.every(([target, action]) => target === self && action.type === 'poll')).toBe(true);
});

it('can refresh an empty device list without exposing the Matrix ID form', async () => {
	verify.mockResolvedValue({ phase: 'idle', devices: [], verified: false });
	const { user } = renderPanel();
	await chooseSibling(user);
	expect(await screen.findByText('Federation_Matrix_Verify_no_devices')).toBeVisible();
	expect(screen.queryByTestId('matrix-verify-peer')).not.toBeInTheDocument();
	verify.mockResolvedValue(state('idle'));
	await user.click(screen.getByRole('button', { name: 'Refresh' }));
	expect(await screen.findByTestId('matrix-verify-request')).toHaveAttribute('data-peer-device', device.deviceId);
	expect(verify.mock.calls.every(([target, action]) => target === self && action.type === 'poll')).toBe(true);
});

it('retries only the changed identity and returns to polling my own devices on Back', async () => {
	const { user, updateChanges } = renderPanel();
	updateChanges([peer]);
	verify.mockRejectedValueOnce(new Error('unavailable'));
	await click(user, 'changed');
	expect(await screen.findByTestId('matrix-verify-error')).toBeVisible();
	expect(screen.getByTestId('matrix-verify-peer')).toBeDisabled();
	verify.mockResolvedValue({ ...state('idle'), devices: [{ ...device, deviceId: 'remote' }] });
	await user.click(screen.getByRole('button', { name: 'Refresh' }));
	expect(verify).toHaveBeenLastCalledWith(peer, { type: 'poll' });
	expect(await screen.findByTestId('matrix-verify-request')).toHaveAttribute('data-peer-device', 'remote');
	verify.mockResolvedValue(state('idle'));
	await user.click(screen.getByRole('button', { name: 'Back' }));
	expect(verify).toHaveBeenLastCalledWith(self, { type: 'poll' });
	expect(screen.queryByTestId('matrix-verify-peer')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-verify-request')).not.toBeInTheDocument();
	await chooseSibling(user);
	expect(await screen.findByTestId('matrix-verify-request')).toHaveAttribute('data-peer-device', device.deviceId);
});

it('replaces device choices with an incoming invitation and locks the device rows', async () => {
	const { user } = renderPanel();
	await chooseSibling(user);
	expect(await screen.findByTestId('matrix-verify-request')).toBeEnabled();
	verify.mockResolvedValue(state('incoming'));
	wakeMatrix();
	await poll();
	expect(screen.getByTestId('matrix-verify-peer')).toHaveValue(self);
	expect(screen.queryByTestId('matrix-verify-request')).not.toBeInTheDocument();
	expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument();
	expect(screen.getByRole('button', { name: 'Verify third' })).toBeDisabled();
	await click(user, 'accept');
	expect(verify).toHaveBeenLastCalledWith(self, { type: 'accept', flowId: 'displayed-flow' });
});

it('uses a slow fallback for missed hints and shows a new request promptly on a burst of hints', async () => {
	renderPanel();
	await waitFor(() => expect(screen.getByRole('button', { name: 'Verify here' })).toBeEnabled());
	await act(async () => jest.advanceTimersByTimeAsync(60_000));
	expect(verify).toHaveBeenCalledTimes(2);
	verify.mockResolvedValue(state('incoming'));
	await act(async () => {
		wakeMatrix();
		wakeMatrix();
		wakeMatrix();
		await jest.advanceTimersByTimeAsync(500);
	});
	expect(screen.getByTestId('matrix-verify-accept')).toBeEnabled();
	expect(verify).toHaveBeenCalledTimes(3);
});

it('pins the changed MXID and device through SAS and refreshes once only after the peer confirms', async () => {
	const { onVerified, user, unmount, updateChanges } = renderPanel();
	updateChanges([peer]);
	expect(screen.queryByText(device.fingerprint)).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-verify-request')).not.toBeInTheDocument();
	verify.mockResolvedValue({ ...state('idle'), devices: [{ ...device, deviceId: 'remote' }] });
	await click(user, 'changed');
	const input = await screen.findByTestId('matrix-verify-peer');
	expect(input).toHaveValue(peer);
	expect(input).toBeDisabled();
	expect(verify).toHaveBeenLastCalledWith(peer, { type: 'poll' });
	expect(await screen.findByText('remote')).toBeInTheDocument();
	expect(screen.getByText(device.fingerprint)).toBeInTheDocument();
	verify.mockResolvedValue({ ...state('requested'), deviceId: 'remote' });
	await click(user, 'request');
	expect(verify).toHaveBeenLastCalledWith(peer, { type: 'request', deviceId: 'remote' });
	expect(screen.getByTestId('matrix-verify-peer')).toHaveValue(peer);
	expect(screen.getByTestId('matrix-verify-peer')).toBeDisabled();
	verify.mockResolvedValue({ ...state('ready'), deviceId: 'remote' });
	await poll();
	verify.mockResolvedValue({ ...state('sas'), deviceId: 'remote', ...comparison });
	await click(user, 'sas');
	expect(within(await screen.findByTestId('matrix-verify-emoji')).getAllByRole('listitem')).toHaveLength(7);
	verify.mockResolvedValue({ ...state('waiting'), deviceId: 'remote' });
	await click(user, 'confirm');
	expect(verify).toHaveBeenLastCalledWith(peer, { type: 'confirm', flowId: 'displayed-flow' });
	await waitFor(() => expect(screen.queryByTestId('matrix-verify-confirm')).not.toBeInTheDocument());
	expect(onVerified).not.toHaveBeenCalled();
	verify.mockResolvedValue({ ...state('done'), deviceId: 'remote' });
	await poll();
	expect(screen.queryByTestId('matrix-verify-done')).not.toBeInTheDocument();
	updateChanges([]);
	await poll();
	expect(screen.getByTestId('matrix-verify-done')).toBeInTheDocument();
	expect(onVerified).toHaveBeenCalledTimes(1);
	unmount();
	verify.mockClear();
	await poll();
	expect(verify).not.toHaveBeenCalled();
});

it('requests signed verification through the selected DM and never offers a device or QR fallback', async () => {
	const { user, onVerified } = renderPanel(room);
	expect(await screen.findByTestId('matrix-verify-request')).toBeEnabled();
	expect(screen.queryByTestId('matrix-verify-peer')).not.toBeInTheDocument();
	expect(verify).toHaveBeenLastCalledWith(peer, { type: 'poll' }, room);
	verify.mockResolvedValue({ ...state('requested'), timeline: true });
	await click(user, 'request');
	expect(verify).toHaveBeenLastCalledWith(peer, { type: 'requestRoom', timeline: true }, room);
	verify.mockResolvedValue({ ...state('ready'), timeline: true });
	await poll();
	expect(screen.getByTestId('matrix-verify-sas')).toBeEnabled();
	expect(screen.queryByTestId('matrix-verify-show')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-verify-scan')).not.toBeInTheDocument();
	verify.mockResolvedValue({ ...state('sas'), timeline: true, ...comparison });
	await click(user, 'sas');
	expect(verify).toHaveBeenLastCalledWith(peer, { type: 'sas', flowId: 'displayed-flow' }, room);
	const codes = await screen.findByTestId('matrix-verify-emoji');
	expect(codes).toHaveAttribute('dir', 'ltr');
	const items = within(codes).getAllByRole('listitem');
	expect(items).toHaveLength(7);
	items.forEach((item, index) => {
		expect(within(item).getByText(comparison.emoji[index])).toHaveAttribute('aria-hidden', 'true');
		expect(within(item).getByText(`${index + 1}. ${comparison.emojiDescriptions[index]}`)).toBeVisible();
	});
	await poll();
	expect(verify).toHaveBeenLastCalledWith(peer, { type: 'poll' }, room);
	expect(onVerified).not.toHaveBeenCalled();
	verify.mockResolvedValue({ ...state('waiting'), timeline: true });
	await click(user, 'confirm');
	expect(verify).toHaveBeenLastCalledWith(peer, { type: 'confirm', flowId: 'displayed-flow' }, room);
	expect(onVerified).not.toHaveBeenCalled();
	verify.mockResolvedValue(state('done'));
	await poll();
	expect(screen.queryByTestId('matrix-verify-emoji')).not.toBeInTheDocument();
	expect(screen.getByTestId('matrix-verify-done')).toBeInTheDocument();
	expect(onVerified).toHaveBeenCalledTimes(1);
});

it('discloses timeline delivery before the only DM request action', async () => {
	renderPanel(room);
	const request = await screen.findByTestId('matrix-verify-request');
	expect(screen.getByText('Federation_Matrix_Verify_dm')).toBeVisible();
	expect(screen.getByText(notice)).toBeVisible();
	expect(request).toHaveAccessibleDescription(notice);
	expect(verify.mock.calls.map(([, action]) => action)).toEqual([{ type: 'poll' }]);
});

it.each([true, false])('discloses only signed timeline requests before explicit acceptance (timeline: %s)', async (timeline) => {
	verify.mockResolvedValue({ ...state('incoming'), timeline });
	const { user, onVerified } = renderPanel(room);
	const accept = await screen.findByTestId('matrix-verify-accept');
	expect(screen.queryByTestId('matrix-verify-request')).not.toBeInTheDocument();
	expect(screen.queryAllByText(notice)).toHaveLength(timeline ? 1 : 0);
	expect(accept).toHaveAccessibleDescription(timeline ? notice : '');
	await poll();
	expect(verify.mock.calls.every(([, action]) => action.type === 'poll')).toBe(true);
	verify.mockResolvedValue({ ...state('ready'), timeline });
	await user.click(accept);
	expect(verify).toHaveBeenLastCalledWith(peer, { type: 'accept', flowId: 'displayed-flow' }, room);
	expect(onVerified).not.toHaveBeenCalled();
});

it('does not transfer keyboard consent to a replacement DM request', async () => {
	verify.mockResolvedValue({ ...state('incoming'), timeline: false });
	const { user } = renderPanel(room);
	const accept = await screen.findByTestId('matrix-verify-accept');
	act(() => accept.focus());
	expect(accept).toHaveFocus();
	verify.mockResolvedValue({ ...state('incoming'), flowId: 'replacement', timeline: true });
	await poll();
	await user.keyboard('{Enter}');
	expect(verify.mock.calls.every(([, action]) => action.type === 'poll')).toBe(true);
	expect(screen.getByText(notice)).toBeVisible();
	await click(user, 'accept');
	expect(verify).toHaveBeenLastCalledWith(peer, { type: 'accept', flowId: 'replacement' }, room);
});

it('removes an interrupted DM comparison and waits for an explicit new request', async () => {
	verify.mockResolvedValue({ ...state('sas'), timeline: true, ...comparison });
	const { user, onVerified } = renderPanel(room);
	expect(await screen.findByTestId('matrix-verify-confirm')).toBeEnabled();
	verify.mockResolvedValue({ phase: 'cancelled', devices: [device], verified: false });
	await poll();
	expect(screen.getByTestId('matrix-verify-cancelled')).toBeVisible();
	expect(screen.queryByTestId('matrix-verify-emoji')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-verify-confirm')).not.toBeInTheDocument();
	const retry = screen.getByRole('button', { name: 'Federation_Matrix_Verify_restart' });
	await user.click(retry);
	const request = await screen.findByTestId('matrix-verify-request');
	expect(request).toHaveAccessibleDescription(notice);
	expect(verify.mock.calls.every(([, action]) => action.type === 'poll')).toBe(true);
	verify.mockResolvedValue({ ...state('requested'), flowId: 'fresh-flow', timeline: true });
	await user.click(request);
	expect(verify).toHaveBeenLastCalledWith(peer, { type: 'requestRoom', timeline: true }, room);
	await waitFor(() => expect(screen.queryByTestId('matrix-verify-cancelled')).not.toBeInTheDocument());
	await click(user, 'cancel');
	expect(verify).toHaveBeenLastCalledWith(peer, { type: 'cancel', flowId: 'fresh-flow' }, room);
	expect(onVerified).not.toHaveBeenCalled();
});

it('interrupts a newly sent request if the dialog was dismissed while sending, but never declines an unread invitation', async () => {
	const sending = Promise.withResolvers<VerificationState>();
	const { user, unmount } = renderPanel(room);
	expect(await screen.findByTestId('matrix-verify-request')).toBeEnabled();
	verify.mockReturnValueOnce(sending.promise);
	await click(user, 'request');
	unmount();
	await act(async () => sending.resolve({ ...state('requested'), timeline: true }));
	expect(verify).toHaveBeenLastCalledWith(peer, { type: 'cancel', flowId: 'displayed-flow' }, room);

	verify.mockResolvedValue({ ...state('incoming'), timeline: true });
	const { unmount: closeInvitation } = renderPanel(room);
	expect(await screen.findByTestId('matrix-verify-accept')).toBeEnabled();
	closeInvitation();
	expect(verify).toHaveBeenLastCalledWith(peer, { type: 'poll' }, room);
});

it('does not withdraw someone else’s invitation if it crossed the outgoing request as the modal closed', async () => {
	const sending = Promise.withResolvers<VerificationState>();
	const { user, unmount } = renderPanel(room);
	expect(await screen.findByTestId('matrix-verify-request')).toBeEnabled();
	verify.mockReturnValueOnce(sending.promise);
	await click(user, 'request');
	unmount();
	await act(async () => sending.resolve({ ...state('incoming'), timeline: true, flowId: '$crossed' }));
	expect(verify.mock.calls.map(([, action]) => action.type)).toEqual(['poll', 'requestRoom']);
});

it('withdraws the comparison when the live device inventory becomes unavailable', async () => {
	verify.mockResolvedValue({ ...state('sas'), ...comparison });
	const onVerified = jest.fn();
	const panel = (offline: boolean) => (
		<MatrixVerificationPanel userId={self} onVerified={onVerified} {...inventory} offline={offline}>
			{rows}
		</MatrixVerificationPanel>
	);
	const { rerender } = render(panel(false), { wrapper: mockAppRoot().wrap(withMatrixClient).build() });
	expect(await screen.findByTestId('matrix-verify-confirm')).toBeEnabled();
	rerender(panel(true));
	expect(screen.getByRole('button', { name: 'Verify second' })).toBeDisabled();
	expect(screen.queryByTestId('matrix-verify-emoji')).not.toBeInTheDocument();
	expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	expect(onVerified).not.toHaveBeenCalled();
});

it('cancels the current request on external dismissal after the comparison opens', async () => {
	verify.mockResolvedValue({ ...state('sas'), timeline: true, ...comparison });
	const { unmount } = renderPanel(room);
	expect(await screen.findByTestId('matrix-verify-confirm')).toBeEnabled();
	unmount();
	expect(verify).toHaveBeenLastCalledWith(peer, { type: 'cancel', flowId: 'displayed-flow' }, room);
});

it('shows a mismatch separately from expiry and never repeats the comparison', async () => {
	verify.mockResolvedValue({ ...state('sas'), timeline: true, ...comparison });
	const { user, onVerified } = renderPanel(room);
	expect(await screen.findByTestId('matrix-verify-confirm')).toBeEnabled();
	verify.mockResolvedValue({ ...state('cancelled'), mismatched: true });
	await click(user, 'mismatch');
	await poll();
	expect(screen.getByText('Federation_Matrix_Verify_mismatched')).toBeVisible();
	expect(screen.getByText('Federation_Matrix_Verify_check_peer')).toBeVisible();
	expect(screen.queryByTestId('matrix-verify-confirm')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-verify-request')).not.toBeInTheDocument();
	expect(onVerified).not.toHaveBeenCalled();
});

it('identifies my own device before choosing a supported method, without sending a method automatically', async () => {
	verify.mockResolvedValue({ ...state('ready'), canSas: true, canShowQr: true });
	renderPanel();
	const dialog = await screen.findByRole('dialog', { name: 'Federation_Matrix_Verify_device' });
	expect(within(dialog).getByText('Federation_Matrix_Verify_own_device')).toBeVisible();
	expect(within(dialog).getByText('Federation_Matrix_Verify_target')).toBeVisible();
	const methods = within(dialog)
		.getAllByRole('button')
		.map((button) => button.dataset.testid);
	expect(methods.indexOf('matrix-verify-sas')).toBeGreaterThanOrEqual(0);
	expect(methods.indexOf('matrix-verify-sas')).toBeLessThan(methods.indexOf('matrix-verify-use-qr'));
	expect(verify.mock.calls.every(([, action]) => action.type === 'poll')).toBe(true);
});

it('never loses the waiting state when the device is still checking the signature after confirmation', async () => {
	verify.mockResolvedValue({ ...state('waiting'), confirmed: true, flowId: undefined });
	renderPanel();
	expect(await screen.findByText('Federation_Matrix_Verify_pending')).toBeVisible();
	expect(screen.queryByTestId('matrix-verify-confirm')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-verify-done')).not.toBeInTheDocument();
});

it('accepts a sibling request but rejects mismatched emoji without granting trust', async () => {
	verify.mockResolvedValueOnce(state('incoming')).mockResolvedValueOnce(state('ready'));
	const { onVerified, user } = renderPanel();
	await click(user, 'accept');
	expect(verify).toHaveBeenLastCalledWith(self, { type: 'accept', flowId: 'displayed-flow' });
	verify.mockResolvedValue({ ...state('sas'), ...comparison });
	await poll();
	verify.mockResolvedValue(state('cancelled'));
	await click(user, 'mismatch');
	expect(verify).toHaveBeenLastCalledWith(self, { type: 'mismatch', flowId: 'displayed-flow' });
	expect(await screen.findByTestId('matrix-verify-cancelled')).toBeInTheDocument();
	expect(screen.queryByTestId('matrix-verify-emoji')).not.toBeInTheDocument();
	expect(onVerified).not.toHaveBeenCalled();
});

it('does not offer to approve an incomplete comparison or make up missing labels', async () => {
	verify.mockResolvedValue({ ...state('sas'), emoji: comparison.emoji, emojiDescriptions: comparison.emojiDescriptions.slice(1) });
	renderPanel();
	expect(await screen.findByTestId('matrix-verify-cancel')).toBeEnabled();
	expect(screen.queryByTestId('matrix-verify-confirm')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-verify-emoji')).not.toBeInTheDocument();
});

it('offers emoji first and no QR controls without negotiated support', async () => {
	verify.mockResolvedValue(state('ready'));
	renderPanel();
	expect(await screen.findByTestId('matrix-verify-sas')).toBeEnabled();
	expect(screen.queryByTestId('matrix-verify-use-qr')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-verify-show')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-verify-scan')).not.toBeInTheDocument();
	expect(verify.mock.calls.every(([, action]) => action.type === 'poll')).toBe(true);
});

it('does not offer an unsupported fallback when neither device can display a code', async () => {
	verify.mockResolvedValue({ ...state('ready'), canSas: false, canScanQr: false, canShowQr: false });
	renderPanel();
	expect(await screen.findByText('Federation_Matrix_Verify_no_method')).toBeVisible();
	expect(screen.queryByTestId('matrix-verify-sas')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-verify-use-qr')).not.toBeInTheDocument();
	expect(screen.getByTestId('matrix-verify-cancel')).toBeEnabled();
});

it('retains the displayed QR while polling and only offers confirmation after a scan', async () => {
	const context = { fillRect: jest.fn() };
	const getContext = jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D);
	try {
		verify
			.mockResolvedValueOnce({ ...state('ready'), canShowQr: true })
			.mockResolvedValue({ ...state('qr'), qr: new Uint8ClampedArray(45 * 45) });
		const { onVerified, user } = renderPanel();
		expect(await screen.findByTestId('matrix-verify-sas')).toBeEnabled();
		expect(screen.queryByTestId('matrix-verify-show')).not.toBeInTheDocument();
		await click(user, 'use-qr');
		expect(screen.queryByTestId('matrix-verify-scan')).not.toBeInTheDocument();
		await click(user, 'show');
		const qr = await screen.findByTestId('matrix-verify-qr');
		await poll();
		expect(screen.getByTestId('matrix-verify-qr')).toBe(qr);
		expect(screen.queryByTestId('matrix-verify-confirm')).not.toBeInTheDocument();
		verify.mockResolvedValue(state('scanned'));
		await poll();
		expect(screen.queryByTestId('matrix-verify-qr')).not.toBeInTheDocument();
		expect(onVerified).not.toHaveBeenCalled();
		verify.mockResolvedValue(state('done'));
		await click(user, 'confirm');
		expect(onVerified).toHaveBeenCalledTimes(1);
	} finally {
		getContext.mockRestore();
	}
});

it('separates QR review from emoji and clears a selected image when switching back', async () => {
	const { createImageBitmap, OffscreenCanvas } = globalThis;
	Object.assign(globalThis, { createImageBitmap: jest.fn(), OffscreenCanvas: jest.fn() });
	try {
		verify.mockResolvedValue({ ...state('ready'), canSas: true, canShowQr: true, canScanQr: true });
		const { user } = renderPanel();
		await click(user, 'use-qr');
		expect(screen.queryByTestId('matrix-verify-sas')).not.toBeInTheDocument();
		expect(screen.getByTestId('matrix-verify-show')).toBeEnabled();
		await user.upload(screen.getByTestId('matrix-verify-scan'), new File(['image'], 'code.png', { type: 'image/png' }));
		expect(screen.getByTestId('matrix-verify-approve-scan')).toBeEnabled();
		await user.click(screen.getByRole('button', { name: 'Back' }));
		expect(screen.getByTestId('matrix-verify-sas')).toBeEnabled();
		await click(user, 'use-qr');
		expect(screen.queryByTestId('matrix-verify-approve-scan')).not.toBeInTheDocument();
		expect(verify.mock.calls.every(([, action]) => action.type === 'poll')).toBe(true);
	} finally {
		Object.assign(globalThis, { createImageBitmap, OffscreenCanvas });
	}
});

it('keeps scanning local on invalid input and removes all approval actions on expiry', async () => {
	const { createImageBitmap, OffscreenCanvas } = globalThis;
	Object.assign(globalThis, { createImageBitmap: jest.fn().mockRejectedValue(new Error('Invalid image')), OffscreenCanvas: jest.fn() });
	try {
		verify.mockResolvedValue({ ...state('ready'), canScanQr: true });
		const { onVerified, user } = renderPanel();
		await click(user, 'use-qr');
		expect(screen.queryByTestId('matrix-verify-show')).not.toBeInTheDocument();
		const input = await screen.findByTestId('matrix-verify-scan');
		await user.upload(input, new File(['invalid'], 'code.png', { type: 'image/png' }));
		expect(globalThis.createImageBitmap).not.toHaveBeenCalled();
		await click(user, 'approve-scan');
		expect(await screen.findByTestId('matrix-verify-error')).toBeInTheDocument();
		expect(verify.mock.calls.every(([, action]) => action.type === 'poll')).toBe(true);
		verify.mockResolvedValue(state('cancelled'));
		await poll();
		expect(screen.getByTestId('matrix-verify-cancelled')).toBeInTheDocument();
		expect(screen.queryByTestId('matrix-verify-scan')).not.toBeInTheDocument();
		expect(screen.queryByTestId('matrix-verify-confirm')).not.toBeInTheDocument();
		expect(onVerified).not.toHaveBeenCalled();
	} finally {
		Object.assign(globalThis, { createImageBitmap, OffscreenCanvas });
	}
});

it('cancels explicitly, accepts a later incoming request and never treats an incomplete result as success', async () => {
	verify.mockResolvedValueOnce(state('requested')).mockResolvedValue(state('cancelled'));
	const { onVerified, user } = renderPanel();
	await click(user, 'cancel');
	expect(verify).toHaveBeenLastCalledWith(self, { type: 'cancel', flowId: 'displayed-flow' });
	verify.mockResolvedValue(state('incoming'));
	wakeMatrix();
	await poll();
	verify.mockResolvedValue({ ...state('done'), verified: false });
	await click(user, 'accept');
	await waitFor(() => expect(screen.queryByTestId('matrix-verify-accept')).not.toBeInTheDocument());
	expect(screen.queryByTestId('matrix-verify-done')).not.toBeInTheDocument();
	expect(onVerified).not.toHaveBeenCalled();
});

it('does not leave approval controls or surface private failures when a verification request fails', async () => {
	verify.mockResolvedValueOnce(state('scanned')).mockRejectedValueOnce(new Error('internal failure'));
	const { user, onVerified } = renderPanel();
	await click(user, 'confirm');
	expect(await screen.findByTestId('matrix-verify-error')).toBeInTheDocument();
	expect(screen.queryByText(/internal failure/)).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-verify-confirm')).not.toBeInTheDocument();
	expect(screen.getByTestId('matrix-verify-peer')).toHaveValue(self);
	expect(screen.getByRole('button', { name: 'Verify second' })).toBeDisabled();
	verify.mockResolvedValue(state('waiting'));
	await user.click(screen.getByRole('button', { name: 'Refresh' }));
	expect(verify).toHaveBeenLastCalledWith(self, { type: 'poll' });
	expect(await screen.findByText('Federation_Matrix_Verify_waiting')).toBeVisible();
	expect(screen.queryByTestId('matrix-verify-error')).not.toBeInTheDocument();
	expect(onVerified).not.toHaveBeenCalled();
});
