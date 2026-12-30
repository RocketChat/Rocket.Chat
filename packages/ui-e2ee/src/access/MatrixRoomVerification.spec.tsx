import type { MatrixDeviceList, VerificationState } from '@rocket.chat/e2ee-matrix/MatrixClient';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { mockMatrixClient } from '../testing/mockMatrixClient.js';
import MatrixRoomAccess from './MatrixRoomAccess.js';

const { verifyMatrixIdentity, withMatrixClient } = mockMatrixClient();

const verify = jest.mocked(verifyMatrixIdentity);
const target = { deviceId: 'desk-1234', fingerprint: 'one', displayName: 'Chrome on macOS', status: 'active' as const };
const second = { ...target, deviceId: 'desk-5678', fingerprint: 'two' };
const pending = { ...target, deviceId: 'current', fingerprint: 'here', status: 'pending' as const };
const list = { userId: '@julio:rc1', currentDeviceId: pending.deviceId, devices: [pending, target, second], recoveryEnabled: true };
const state = (phase: VerificationState['phase'], changes?: Partial<VerificationState>): VerificationState => ({
	phase,
	devices: [target, second],
	deviceId: target.deviceId,
	flowId: 'first',
	verified: false,
	...changes,
});
const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const open = async (initial: VerificationState) => {
	verify.mockResolvedValue(initial);
	const refresh = jest.fn();
	const gate = (devices: MatrixDeviceList['devices'] = list.devices, active = false) => (
		<MatrixRoomAccess list={{ ...list, devices }} active={active} refresh={refresh}>
			Timeline
		</MatrixRoomAccess>
	);
	const view = render(gate(), { wrapper: mockAppRoot().wrap(withMatrixClient).build() });
	await user.click(screen.getByRole('button', { name: 'Federation_Matrix_Access_another' }));
	return { refresh, update: (devices: MatrixDeviceList['devices'], active = false) => view.rerender(gate(devices, active)) };
};
const click = async (id: string) => user.click(await screen.findByTestId(`matrix-verify-${id}`));
const poll = async (next: VerificationState) => {
	verify.mockResolvedValue(next);
	await act(async () => jest.advanceTimersByTimeAsync(5000));
};

beforeEach(() => {
	jest.useFakeTimers();
	verify.mockReset();
});
afterEach(() => {
	jest.useRealTimers();
});

it('opens one modal, ignores a past stopped request, and cancels only the chosen flow without a warning', async () => {
	await open(state('cancelled', { expired: true }));
	const requests = await screen.findAllByTestId('matrix-verify-request');
	expect(requests).toHaveLength(2);
	expect(screen.getByRole('dialog')).toContainElement(requests[0]);
	expect(screen.queryByTestId('matrix-verify-cancelled')).not.toBeInTheDocument();
	verify.mockResolvedValue(state('requested', { deviceId: second.deviceId, flowId: 'second' }));
	await user.click(requests[1]);
	expect(verify).toHaveBeenLastCalledWith(list.userId, { type: 'request', deviceId: second.deviceId });
	expect(await screen.findByTestId('matrix-verify-cancel')).toBeEnabled();
	const waiting = within(screen.getByRole('dialog'));
	expect(waiting.getByText(/Chrome on macOS.*5678/)).toBeVisible();
	await user.click(waiting.getByText('Federation_Matrix_Access_missing_request'));
	expect(waiting.getByText('Federation_Matrix_Access_other_hint')).toBeVisible();
	verify.mockResolvedValue(state('cancelled', { deviceId: second.deviceId }));
	await click('cancel');
	expect(verify).toHaveBeenLastCalledWith(list.userId, { type: 'cancel', flowId: 'second' });
	expect(await screen.findAllByTestId('matrix-verify-request')).toHaveLength(2);
	expect(screen.queryByTestId('matrix-verify-cancelled')).not.toBeInTheDocument();
});

it('explains why the chosen browser cannot approve and lets me choose a different browser or recovery', async () => {
	const { refresh } = await open(state('requested'));
	await poll(state('cancelled', { missingSelfSigning: 'peer' }));
	const dialog = within(screen.getByRole('dialog'));
	expect(dialog.getByText('Federation_Matrix_Verify_missing_signing_peer')).toBeVisible();
	expect(dialog.getByRole('button', { name: 'Federation_Matrix_Access_key_instead' })).toBeEnabled();
	expect(screen.queryByTestId('matrix-verify-error')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-verify-resend')).not.toBeInTheDocument();
	expect(refresh).not.toHaveBeenCalled();
	await user.click(dialog.getByRole('button', { name: 'Back' }));
	expect(screen.queryByText('Federation_Matrix_Verify_missing_signing_peer')).not.toBeInTheDocument();
	verify.mockResolvedValue(state('requested', { deviceId: second.deviceId, flowId: 'second' }));
	await user.click(screen.getAllByTestId('matrix-verify-request')[1]);
	expect(verify).toHaveBeenLastCalledWith(list.userId, { type: 'request', deviceId: second.deviceId });
	expect(await screen.findByTestId('matrix-verify-cancel')).toBeEnabled();
});

it('offers a deliberate resend only for the same eligible device after expiry', async () => {
	const { update } = await open(state('requested'));
	await poll(state('cancelled', { expired: true }));
	expect(screen.getByText('Federation_Matrix_Access_expired')).toBeVisible();
	expect(verify.mock.calls.every(([, action]) => action.type === 'poll')).toBe(true);
	verify.mockResolvedValue(state('requested', { flowId: 'new' }));
	await click('resend');
	expect(verify).toHaveBeenLastCalledWith(list.userId, { type: 'request', deviceId: target.deviceId });
	await poll(state('cancelled', { expired: true }));
	update([pending, { ...target, fingerprint: 'replaced' }, second]);
	expect(screen.queryByTestId('matrix-verify-resend')).not.toBeInTheDocument();
	expect(screen.queryByText('Timeline')).not.toBeInTheDocument();
});

it('withdraws expired requests on Back, and never shows the old expiry again on a refresh', async () => {
	await open(state('requested'));
	await poll(state('cancelled', { expired: true }));
	await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Back' }));
	await act(async () => jest.advanceTimersByTimeAsync(60_000));
	expect(screen.getAllByTestId('matrix-verify-request')).toHaveLength(2);
	expect(screen.queryByTestId('matrix-verify-resend')).not.toBeInTheDocument();
});

it('shows only a mismatch warning after rejecting emoji, not approval controls or another request', async () => {
	const codes = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
	const { refresh } = await open(state('sas', { emoji: codes, emojiDescriptions: codes }));
	verify.mockResolvedValue(state('cancelled', { mismatched: true }));
	await click('mismatch');
	expect(verify).toHaveBeenLastCalledWith(list.userId, { type: 'mismatch', flowId: 'first' });
	expect(await screen.findByText('Federation_Matrix_Access_mismatch')).toBeVisible();
	expect(screen.queryByTestId('matrix-verify-confirm')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-verify-request')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-verify-resend')).not.toBeInTheDocument();
	expect(refresh).not.toHaveBeenCalled();
});

it('accepts a crossing invitation in a single dialog and waits for active inventory before opening the timeline', async () => {
	const { refresh, update } = await open(state('incoming'));
	const accept = await screen.findByTestId('matrix-verify-accept');
	expect(screen.getByRole('dialog')).toContainElement(accept);
	verify.mockResolvedValue(state('ready', { canSas: true }));
	await click('accept');
	const compare = await screen.findByTestId('matrix-verify-sas');
	expect(screen.getByRole('dialog')).toContainElement(compare);
	await poll(state('waiting', { confirmed: true, flowId: undefined }));
	expect(within(screen.getByRole('dialog')).getByText('Federation_Matrix_Verify_pending')).toBeVisible();
	await poll(state('done', { verified: true }));
	expect(refresh).toHaveBeenCalledTimes(1);
	expect(screen.queryByText('Timeline')).not.toBeInTheDocument();
	update([{ ...pending, status: 'active' }, target], true);
	expect(screen.getByText('Timeline')).toBeVisible();
	expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('keeps polling after early device approval until local verification finishes', async () => {
	const { update } = await open(state('waiting', { confirmed: true }));
	expect(await screen.findByRole('dialog')).toBeVisible();
	update([{ ...pending, status: 'active' }, target], true);
	expect(screen.queryByText('Timeline')).not.toBeInTheDocument();

	await poll(state('waiting', { confirmed: true, flowId: undefined }));
	expect(screen.getByText('Federation_Matrix_Verify_pending')).toBeVisible();
	await poll(state('done', { verified: true }));
	expect(screen.getByText('Timeline')).toBeVisible();
	expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('allows independent approval while the device picker is idle', async () => {
	const { update } = await open(state('idle', { flowId: undefined }));
	expect(await screen.findAllByTestId('matrix-verify-request')).toHaveLength(2);
	update([{ ...pending, status: 'active' }, target], true);
	expect(screen.getByText('Timeline')).toBeVisible();
	expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('keeps a failed check in a retryable dialog and does not send a second request', async () => {
	await open(state('requested'));
	verify.mockRejectedValueOnce(new Error('offline'));
	await act(async () => jest.advanceTimersByTimeAsync(5000));
	expect(screen.getByRole('dialog')).toContainElement(screen.getByTestId('matrix-verify-error'));
	verify.mockResolvedValue(state('requested'));
	await user.click(screen.getByRole('button', { name: 'Retry' }));
	expect(await screen.findByTestId('matrix-verify-cancel')).toBeVisible();
	expect(verify.mock.calls.every(([, action]) => action.type === 'poll')).toBe(true);
});
