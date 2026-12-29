import { MatrixBackupQueue } from '@rocket.chat/e2ee-matrix/MatrixBackupQueue';
import { readMatrixDeviceStatus, type MatrixDeviceList } from '@rocket.chat/e2ee-matrix/MatrixClient';
import { MatrixDeviceRevokedError } from '@rocket.chat/e2ee-matrix/MatrixFailures';
import { MatrixLocalKeysError } from '@rocket.chat/e2ee-matrix/MatrixLocalKeys';
import { hasMatrixKeyPending, markMatrixUse, notifyMatrixRecoveryChanged, setMatrixKeyPending } from '@rocket.chat/e2ee-matrix/MatrixUse';
import { reconnectMatrix, wakeMatrix } from '@rocket.chat/e2ee-matrix/MatrixWake';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { onlineManager } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';

import { useMatrixRecoveryStatus, useMatrixSessionUserId } from './useMatrixRecoveryStatus';

let mockUserId: string | null;
jest.mock('@rocket.chat/ui-contexts', () => ({ ...jest.requireActual('@rocket.chat/ui-contexts'), useUserId: () => mockUserId }));
jest.mock('@rocket.chat/e2ee-matrix/MatrixClient', () => ({
	readMatrixDeviceStatus: jest.fn(),
	MatrixDeviceRevokedError: class extends Error {
		constructor(readonly identityReset: boolean) {
			super('revoked');
		}
	},
}));

const active: MatrixDeviceList = {
	userId: '@john:rc.test',
	currentDeviceId: 'ONE',
	devices: [{ deviceId: 'ONE', fingerprint: 'one', status: 'active' }],
	recoveryEnabled: false,
};
const ready = { ...active, recoveryEnabled: true, hasBackupKey: true, backupState: { backedUp: 1, total: 1, pending: false } };
const device = JSON.stringify([active.userId, active.currentDeviceId]);
const other = JSON.stringify(['@mary:rc.test', 'ONE']);
const store = `rc-matrix:${device}`;
const read = jest.mocked(readMatrixDeviceStatus);
const mount = () =>
	renderHook(({ enabled, login }) => useMatrixRecoveryStatus(enabled, login), {
		wrapper: mockAppRoot().build(),
		initialProps: { enabled: true, login: device },
	});

beforeEach(() => {
	mockUserId = 'john';
	useMatrixSessionUserId.setState(mockUserId);
	read.mockReset().mockResolvedValue(active);
});

afterEach(() => {
	useMatrixSessionUserId.setState(undefined);
	jest.useRealTimers();
	onlineManager.setOnline(true);
	for (const id of [device, other]) {
		for (const field of ['used', 'unconfirmed-key', 'backup-retry']) localStorage.removeItem(`rc-matrix:${id}:${field}`);
	}
});

it('ignores automatic enrollment, other accounts and repeated marks, but notices first use in this tab', async () => {
	const { result } = mount();
	await act(async () => {
		markMatrixUse(`rc-matrix:${other}`);
		notifyMatrixRecoveryChanged();
		wakeMatrix();
		reconnectMatrix();
		result.current.refresh();
	});
	expect(read).not.toHaveBeenCalled();
	expect(result.current.status).toBeUndefined();
	act(() => markMatrixUse(store));
	await waitFor(() => expect(result.current.status).toEqual(active));
	await act(async () => markMatrixUse(store));
	expect(read).toHaveBeenCalledTimes(1);
});

it('observes first use and cleanup by the crypto owner in another tab', async () => {
	const { result } = mount();
	const key = `${store}:used`;
	act(() => {
		localStorage.setItem(key, '1');
		window.dispatchEvent(new StorageEvent('storage', { key, newValue: '1' }));
	});
	await waitFor(() => expect(result.current.status).toEqual(active));
	act(() => {
		localStorage.removeItem(key);
		window.dispatchEvent(new StorageEvent('storage', { key }));
	});
	expect(result.current.status).toBeUndefined();
});

it('drops cached status and event handlers when permission is lost and checks again on return', async () => {
	markMatrixUse(store);
	const { result, rerender } = mount();
	await waitFor(() => expect(result.current.status).toEqual(active));
	rerender({ enabled: false, login: device });
	expect(result.current.status).toBeUndefined();
	await act(async () => {
		result.current.refresh();
		notifyMatrixRecoveryChanged();
		reconnectMatrix();
	});
	expect(read).toHaveBeenCalledTimes(1);
	read.mockResolvedValue(ready);
	rerender({ enabled: true, login: device });
	await waitFor(() => expect(result.current.status).toEqual(ready));
});

it('never carries an old account result into a new login or accepts a mismatched account for the same device id', async () => {
	const first = Promise.withResolvers<MatrixDeviceList>();
	read.mockReturnValueOnce(first.promise);
	markMatrixUse(store);
	const { result, rerender } = mount();
	await waitFor(() => expect(read).toHaveBeenCalledTimes(1));
	mockUserId = 'mary';
	rerender({ enabled: true, login: other });
	await act(async () => first.resolve(active));
	expect(result.current.status).toBeUndefined();
	act(() => markMatrixUse(`rc-matrix:${other}`));
	expect(read).toHaveBeenCalledTimes(1);
	act(() => useMatrixSessionUserId.setState(mockUserId ?? undefined));
	await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
	expect(result.current.status).toBeUndefined();
	const mary = { ...ready, userId: '@mary:rc.test' };
	read.mockResolvedValue(mary);
	act(() => result.current.refresh());
	await waitFor(() => expect(result.current.status).toEqual(mary));
	mockUserId = null;
	rerender({ enabled: true, login: other });
	expect(result.current.status).toBeUndefined();
});

it('retains the last known inventory on a failed check, then shows stale backup state on reconnect', async () => {
	markMatrixUse(store);
	const { result } = mount();
	await waitFor(() => expect(result.current.status).toEqual(active));
	read.mockRejectedValueOnce(new Error('offline'));
	act(() => wakeMatrix());
	await waitFor(() => expect(result.current.offline).toBe(true));
	expect(result.current.status).toEqual(active);
	const stale = { ...ready, backupStale: true, hasBackupKey: false };
	read.mockResolvedValue(stale);
	act(() => reconnectMatrix());
	await waitFor(() => expect(result.current.status).toEqual(stale));
	expect(result.current.offline).toBe(false);
});

it('waits for the browser to come online before reading an enrolled and used login', async () => {
	onlineManager.setOnline(false);
	markMatrixUse(store);
	const { result } = mount();
	expect(result.current.offline).toBe(true);
	expect(read).not.toHaveBeenCalled();
	act(() => onlineManager.setOnline(true));
	await waitFor(() => expect(result.current.status).toEqual(active));
	expect(result.current.offline).toBe(false);
});

it('withdraws cached recovery actions when local device keys stop matching', async () => {
	markMatrixUse(store);
	const { result } = mount();
	await waitFor(() => expect(result.current.status).toEqual(active));
	read.mockRejectedValueOnce(new MatrixLocalKeysError());
	act(() => notifyMatrixRecoveryChanged());
	await waitFor(() => expect(result.current.status).toBe('local-keys-missing'));
	expect(result.current.offline).toBe(false);
});

it.each([false, true])('replaces previously usable status on revocation (identity reset: %s)', async (reset) => {
	markMatrixUse(store);
	const { result } = mount();
	await waitFor(() => expect(result.current.status).toEqual(active));
	read.mockRejectedValueOnce(new MatrixDeviceRevokedError(reset));
	act(() => notifyMatrixRecoveryChanged());
	await waitFor(() => expect(result.current.status).toBe(reset ? 'identity-reset' : 'revoked'));
	expect(result.current.offline).toBe(false);
});

it('updates the local confirmation state even when the device inventory is unchanged', async () => {
	markMatrixUse(store);
	read.mockResolvedValue(ready);
	const { result } = renderHook(
		() => ({
			status: useMatrixRecoveryStatus(true, device).status,
			pending: hasMatrixKeyPending(device),
		}),
		{ wrapper: mockAppRoot().build() },
	);
	await waitFor(() => expect(result.current.status).toEqual(ready));
	act(() => setMatrixKeyPending(device, true));
	expect(result.current.pending).toBe(true);
	expect(hasMatrixKeyPending(other)).toBe(false);
	act(() => setMatrixKeyPending(device, false));
	expect(result.current.pending).toBe(false);
});

it('does not lose an account change behind an upload finishing during the first check', async () => {
	const initial = Promise.withResolvers<MatrixDeviceList>();
	read.mockReturnValueOnce(initial.promise).mockResolvedValue(ready);
	markMatrixUse(store);
	const { result } = mount();
	await waitFor(() => expect(read).toHaveBeenCalledTimes(1));
	const queue = new MatrixBackupQueue(store, async () => undefined);
	try {
		await act(() => queue.runNow());
		act(() => notifyMatrixRecoveryChanged());
		await act(async () => initial.resolve(active));
		await waitFor(() => expect(result.current.status).toEqual(ready));
	} finally {
		queue.close();
	}
});

it('reports a new backup failure without waiting for another room event and clears it on a successful retry', async () => {
	jest.useFakeTimers();
	markMatrixUse(store);
	read.mockResolvedValue(ready);
	const { result } = mount();
	await waitFor(() => expect(result.current.status).toEqual(ready));
	const work = jest.fn<Promise<void>, []>().mockRejectedValueOnce(new Error('interrupted')).mockResolvedValue(undefined);
	const queue = new MatrixBackupQueue(store, work);
	try {
		const failed = { ...ready, backupState: { backedUp: 0, total: 1, pending: true, retryAt: Date.now() + 1000 } };
		read.mockResolvedValue(failed);
		await act(async () => {
			await expect(queue.runNow()).rejects.toThrow('interrupted');
		});
		await waitFor(() => expect(result.current.status).toEqual(failed));
		read.mockResolvedValue(ready);
		await act(() => queue.runNow());
		await waitFor(() => expect(result.current.status).toEqual(ready));
	} finally {
		queue.close();
	}
});

it('does not poll for an approval outside the blocked room', async () => {
	jest.useFakeTimers();
	markMatrixUse(store);
	const pending: MatrixDeviceList = { ...active, devices: [{ ...active.devices[0], status: 'pending' }] };
	read.mockResolvedValue(pending);
	const { result } = mount();
	await waitFor(() => expect(result.current.status).toEqual(pending));
	await act(async () => jest.advanceTimersByTimeAsync(180_000));
	expect(read).toHaveBeenCalledTimes(1);
});

it('refreshes after setup and the last queued backup, not after routine uploads or idle time', async () => {
	jest.useFakeTimers();
	markMatrixUse(store);
	const { result } = mount();
	await waitFor(() => expect(result.current.status).toEqual(active));
	const pending = { ...ready, backupState: { backedUp: 0, total: 1, pending: true } };
	read.mockResolvedValue(pending);
	act(() => notifyMatrixRecoveryChanged());
	await waitFor(() => expect(result.current.status).toEqual(pending));
	const queue = new MatrixBackupQueue(store, async () => undefined);
	try {
		read.mockResolvedValue(ready);
		await act(() => queue.runNow());
		await waitFor(() => expect(result.current.status).toEqual(ready));
		await act(() => queue.runNow());
		await act(async () => jest.advanceTimersByTimeAsync(180_000));
		expect(read).toHaveBeenCalledTimes(3);
	} finally {
		queue.close();
	}
});
