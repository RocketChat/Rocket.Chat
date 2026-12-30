import type { MatrixDeviceList } from '@rocket.chat/e2ee-matrix/MatrixClient';
import { setMatrixKeyPending } from '@rocket.chat/e2ee-matrix/MatrixUse';
import { onlineManager } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';

import { useMatrixClient, type MatrixClient } from '../client/MatrixClientContext.js';
import { useMatrixLogin } from '../client/useMatrixLogin.js';
import { confirmMatrixKey, matrixKeyDevice } from '../recovery/matrixKeyConfirmation.js';
import { matrixDeviceFailure, type MatrixDeviceFailure } from './matrixDeviceFailure.js';
import { useMatrixDevicesRefresh } from './useMatrixDevicesRefresh.js';

type Failure =
	| 'setup-error'
	| 'recovery-error'
	| 'key-rejected'
	| 'restore-error'
	| 'reset-error'
	| 'rotation-error'
	| 'rotation-changed'
	| 'backup-error';
type Notice =
	| 'sent'
	| 'requested'
	| 'received'
	| 'rotated'
	| 'reset'
	| 'saved'
	| { revoked: string }
	| { cancelled: string }
	| Failure
	| number;
type Inventory = {
	list?: MatrixDeviceList;
	notice?: Notice;
	requests?: string[];
	pollFailed?: boolean;
	offline?: boolean;
	check?: 'gossip' | 'refresh';
};
type DisplayKey = { recoveryKey: string; version?: string; offline?: boolean; device: string; fingerprint: string; login: string | null };
export type MatrixDeviceStatus = 'loading' | 'preparing' | 'committing' | 'unconfirmed' | MatrixDeviceFailure | Inventory;
export type MatrixDeviceState = MatrixDeviceStatus | DisplayKey;

const rotationChanged = (error: unknown) => error instanceof Error && error.message === 'Matrix rotation changed';

const isActive = (list: MatrixDeviceList, id: string) =>
	list.devices.some(({ deviceId, status }) => deviceId === id && status === 'active');

const receive = async (
	{ restoreMatrixKeys }: MatrixClient,
	{ received, hasBackupKey }: { received: boolean; hasBackupKey: boolean },
	list?: MatrixDeviceList,
): Promise<Notice | undefined> => {
	if (!received) return;
	if (!hasBackupKey || (list?.hasBackupKey && !list.backupStale)) return 'received';
	try {
		return await restoreMatrixKeys();
	} catch (error) {
		if (matrixDeviceFailure(error)) throw error;
		return 'restore-error';
	}
};

const refreshedNotice = (notice: Notice | undefined, latest: MatrixDeviceList, previous?: MatrixDeviceList) => {
	if (notice === 'requested' && latest.canSign && (!latest.recoveryEnabled || (latest.hasBackupKey && !latest.backupStale))) return;
	if (
		notice === 'rotation-error' &&
		previous?.backupState?.rotation === 'committing' &&
		!latest.backupState?.rotation &&
		!latest.backupStale
	)
		return;
	if (notice === 'backup-error' && previous?.backupState?.pending && !latest.backupState?.pending) return;
	if (notice === 'restore-error' && previous?.backupState?.restorePending && !latest.backupState?.restorePending) return;
	if (typeof notice === 'number' && latest.backupState?.restorePending) return;
	return notice;
};

const checkInventory = async (client: MatrixClient, state: Inventory, stopped: () => boolean): Promise<Inventory> => {
	const { listMatrixDevices, matrixGossip } = client;
	const { list } = state;
	if (!list) {
		return { list: await listMatrixDevices(), check: 'gossip' };
	}
	let { notice } = state;
	let requests: string[] = [];
	let pollFailed = false;
	const active = isActive(list, list.currentDeviceId);
	if (active && !list.identityChanges?.includes(list.userId)) {
		try {
			const result = await matrixGossip();
			if (stopped()) {
				return state;
			}
			requests = result.requests;
			if (result.received) {
				notice = await receive(client, result, list);
			} else if (state.check === 'gossip') {
				const outdated = (list.hasBackupKey && !list.backupStale && !result.hasBackupKey) || requests.some((id) => !isActive(list, id));
				if (!outdated) {
					return { list, requests, notice };
				}
			}
		} catch (error) {
			if (matrixDeviceFailure(error)) throw error;
			pollFailed = true;
		}
	}

	if (stopped()) {
		return state;
	}

	// A quiet mailbox is not proof that this device or its backup is still current.
	const latest = await listMatrixDevices();
	notice = refreshedNotice(notice, latest, list);
	const approved = !active && isActive(latest, latest.currentDeviceId);
	return { list: latest, requests, pollFailed, notice, check: approved ? 'gossip' : undefined };
};

const checkDisplayedKey = async ({ listMatrixDevices }: MatrixClient, state: DisplayKey): Promise<Inventory | DisplayKey> => {
	const list = await listMatrixDevices();
	const current = list.devices.find(({ deviceId }) => deviceId === list.currentDeviceId);
	if (matrixKeyDevice(list) !== state.device || current?.status !== 'active' || current.fingerprint !== state.fingerprint) {
		return { list };
	}
	if (state.version && (list.backupState?.rotationVersion !== state.version || list.backupState.rotation !== 'ready')) {
		return { list, notice: 'rotation-changed' };
	}
	if (
		list.identityChanges?.includes(list.userId) ||
		list.backupStale ||
		!list.recoveryEnabled ||
		(!state.version && list.backupState?.rotation)
	) {
		return { list, notice: state.version ? 'rotation-error' : undefined };
	}
	return { ...state, offline: false };
};

function refreshMode(state: MatrixDeviceState) {
	if (typeof state === 'string') return 'paused';
	if ('recoveryKey' in state) return state.offline ? 'failed' : 'idle';
	if (state.check === 'refresh' || (state.check === 'gossip' && state.list && isActive(state.list, state.list.currentDeviceId))) {
		return 'immediate';
	}
	if (state.offline || state.pollFailed) return 'failed';
	if (state.list?.signingTransferPending) return 'active';
	const backup = state.list?.backupState;
	if (
		backup?.pending ||
		backup?.restorePending ||
		backup?.rotation === 'preparing' ||
		backup?.rotation === 'committing' ||
		state.requests?.length
	) {
		return 'active';
	}
	return 'idle';
}

const settingUp = new Set<string>();

export const useMatrixDevices = ({ enabled = true, onSaved }: { enabled?: boolean; onSaved?: () => void } = {}) => {
	const client = useMatrixClient();
	const {
		approveMatrixDevice,
		backupMatrixKeys,
		cancelMatrixRotation,
		commitMatrixRotation,
		listMatrixDevices,
		matrixGossip,
		onMatrixIdentityAlert,
		recoverMatrixDevice,
		renameMatrixDevice,
		resetMatrixIdentity,
		restoreMatrixKeys,
		revokeMatrixDevice,
		rotateMatrixRecovery,
		setupMatrixRecovery,
	} = client;
	const [state, setState] = useState<MatrixDeviceState>('loading');
	const { device: login } = useMatrixLogin();
	const inventory = typeof state === 'object' && !('recoveryKey' in state) ? state.list : undefined;
	const displayed = typeof state === 'object' && 'recoveryKey' in state ? state : undefined;
	if (displayed && displayed.login !== login) setState('revoked');

	const refresh = useCallback(
		async (notice?: Notice, stopped?: () => boolean) => {
			let next: MatrixDeviceStatus;
			try {
				const list = await listMatrixDevices();
				next = { list, notice: refreshedNotice(notice, list), check: 'gossip' };
			} catch (error) {
				next = matrixDeviceFailure(error) ?? { offline: true, notice };
			}
			if (!stopped?.()) setState(next);
		},
		[listMatrixDevices],
	);

	useEffect(() => {
		if (!enabled) return;
		let stopped = false;
		void refresh(undefined, () => stopped);
		return () => {
			stopped = true;
		};
	}, [enabled, refresh]);

	useEffect(() => {
		if (!displayed) return;
		const disconnect = () => {
			if (!onlineManager.isOnline() && !displayed.offline) {
				setState((current) => (current === displayed ? { ...displayed, offline: true } : current));
			}
		};
		disconnect();
		const offNetwork = onlineManager.subscribe(disconnect);
		const offIdentity = onMatrixIdentityAlert((reason) => {
			if (reason === 'reset') return setState('identity-reset');
			setState('loading');
			void refresh();
		});
		return () => {
			offNetwork();
			offIdentity();
		};
	}, [displayed, onMatrixIdentityAlert, refresh]);

	useMatrixDevicesRefresh(state, refreshMode(state), async (snapshot, stopped) => {
		if (typeof snapshot === 'string') return;
		let next: MatrixDeviceState;
		try {
			next = 'recoveryKey' in snapshot ? await checkDisplayedKey(client, snapshot) : await checkInventory(client, snapshot, stopped);
		} catch (error) {
			next = matrixDeviceFailure(error) ?? { ...snapshot, offline: true, check: undefined };
		}
		if (!stopped()) setState((current) => (current === snapshot ? next : current));
	});

	const refreshDevices = () => {
		if (typeof state === 'object' && !('recoveryKey' in state)) {
			setState({ ...state, check: 'refresh', notice: undefined });
			return;
		}
		setState('loading');
		void refresh();
	};

	const update = async (action: () => Promise<void | Notice>, failure: 'error' | 'unconfirmed' | Failure, success?: Notice) => {
		setState(success === 'rotated' ? 'committing' : 'loading');
		try {
			const notice = await action();
			await refresh(notice ?? success);
		} catch (error) {
			const deviceFailure = matrixDeviceFailure(error);
			if (deviceFailure) {
				setState(deviceFailure);
			} else if (failure === 'error' || failure === 'unconfirmed') {
				setState(failure === 'error' ? { offline: true } : failure);
			} else if (failure === 'rotation-error' && rotationChanged(error)) {
				await refresh('rotation-changed');
			} else {
				const invalidKey =
					failure === 'recovery-error' &&
					error instanceof Error &&
					(error.message === 'Invalid Matrix recovery key' || error.message === 'Incorrect Matrix recovery key or damaged secret storage');
				await refresh(invalidKey ? 'key-rejected' : failure);
			}
		}
	};

	const createKey = async (replacement: boolean, expectedVersion?: string) => {
		if (!inventory) return;
		const current = inventory.devices.find(({ deviceId }) => deviceId === inventory.currentDeviceId);
		if (current?.status !== 'active' || inventory.identityChanges?.includes(inventory.userId)) return;
		const device = matrixKeyDevice(inventory);
		const owner = { device, fingerprint: current.fingerprint, login };
		setState(replacement ? 'preparing' : 'loading');
		try {
			if (!replacement) {
				if (settingUp.has(device)) return await refresh('setup-error');
				settingUp.add(device);
				try {
					// A tab can close after the server commits but before the key reaches the screen.
					setMatrixKeyPending(device, true);
					setState({ ...owner, recoveryKey: await setupMatrixRecovery() });
				} finally {
					settingUp.delete(device);
				}
				return;
			}
			const key = await rotateMatrixRecovery(expectedVersion);
			if (expectedVersion && key.version !== expectedVersion) {
				await refresh('rotation-changed');
				return;
			}
			setState({ ...owner, ...key });
		} catch (error) {
			const deviceFailure = matrixDeviceFailure(error);
			if (deviceFailure) {
				setState(deviceFailure);
			} else if (replacement && rotationChanged(error)) {
				await refresh('rotation-changed');
			} else {
				await refresh(replacement ? 'rotation-error' : 'setup-error');
			}
		}
	};

	const requestRefresh = () =>
		setState((current) => {
			// Refresh the inventory without dismissing a later action's receipt or replacing a displayed key.
			if (typeof current === 'string' || 'recoveryKey' in current || current.list?.currentDeviceId !== inventory?.currentDeviceId)
				return current;
			return { ...current, check: 'refresh' };
		});

	return {
		state,
		busy:
			typeof state === 'string'
				? state === 'loading' || state === 'preparing' || state === 'committing'
				: 'check' in state && state.check === 'refresh',
		refresh: refreshDevices,
		rename: async (deviceId: string, displayName: string) => {
			try {
				await renameMatrixDevice(deviceId, displayName);
			} finally {
				requestRefresh();
			}
		},
		onVerified: requestRefresh,
		setup: () => createKey(false),
		saved: () => {
			if (!displayed || displayed.version || displayed.offline) return;
			confirmMatrixKey(displayed.device);
			setState('loading');
			if (onSaved) return onSaved();
			void refresh('saved');
		},
		resumeRotation: (version: string) => createKey(true, version),
		commitRotation: (version: string) =>
			update(
				async () => {
					await commitMatrixRotation(version);
					if (displayed) confirmMatrixKey(displayed.device);
					else if (inventory) confirmMatrixKey(matrixKeyDevice(inventory));
				},
				'rotation-error',
				'rotated',
			),
		cancelRotation: (version: string) => update(() => cancelMatrixRotation(version), 'rotation-error', { cancelled: version }),
		recover: (key: string) => update(() => recoverMatrixDevice(key), 'recovery-error'),
		backup: () => update(backupMatrixKeys, 'backup-error'),
		restore: () => update(restoreMatrixKeys, 'restore-error'),
		request: () => update(async () => receive(client, await matrixGossip({ type: 'request' }), inventory), 'recovery-error', 'requested'),
		provide: (deviceId: string) =>
			update(async () => receive(client, await matrixGossip({ type: 'provide', deviceId }), inventory), 'recovery-error', 'sent'),
		rotate: () => createKey(true),
		reset: () => update(resetMatrixIdentity, 'reset-error', 'reset'),
		approve: (deviceId: string, fingerprint: string) => update(() => approveMatrixDevice(deviceId, fingerprint), 'error'),
		revoke: (deviceId: string) => update(() => revokeMatrixDevice(deviceId), 'unconfirmed', { revoked: deviceId }),
	};
};
