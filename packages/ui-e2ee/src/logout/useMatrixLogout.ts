import type { MatrixDeviceList } from '@rocket.chat/e2ee-matrix/MatrixClient';
import type { MatrixRecoveryProof } from '@rocket.chat/e2ee-matrix/MatrixRecovery';
import { setMatrixKeyPending } from '@rocket.chat/e2ee-matrix/MatrixUse';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useMatrixClient, type MatrixClient } from '../client/MatrixClientContext.js';
import { useMatrixLogin } from '../client/useMatrixLogin.js';
import { matrixDeviceFailure, type MatrixDeviceFailure } from '../devices/matrixDeviceFailure.js';
import { confirmMatrixKey, hasUnconfirmedKey, matrixKeyDevice } from '../recovery/matrixKeyConfirmation.js';

type InventoryStatus =
	| 'identity-changed'
	| 'stale'
	| 'unprotected'
	| 'unconfirmed'
	| 'locked'
	| 'rotating'
	| 'incomplete'
	| 'delivery-unavailable'
	| 'restore-pending'
	| 'unsaved'
	| 'normal'
	| 'ready';

export const matrixLogoutStatus = (list: MatrixDeviceList): InventoryStatus => {
	if (list.identityChanges?.includes(list.userId)) return 'identity-changed';
	if (list.backupStale) return 'stale';
	if (list.recoveryEnabled === false) return 'unprotected';
	if (!list.recoveryEnabled) return 'unconfirmed';
	if (!list.hasBackupKey || !list.devices.some(({ deviceId, status }) => deviceId === list.currentDeviceId && status === 'active'))
		return 'locked';
	const backup = list.backupState;
	if (backup?.rotation) return 'rotating';
	if (!backup || !list.backupVersion) return 'unconfirmed';
	if (backup.backedUp !== backup.total) return 'incomplete';
	const sibling = list.devices.some(
		({ deviceId, status, interruptedRecovery }) =>
			deviceId === list.verifiedSiblingId && deviceId !== list.currentDeviceId && status === 'active' && !interruptedRecovery,
	);
	if (!sibling && list.offlineDelivery !== 'ready') return 'delivery-unavailable';
	if (backup.pending || backup.retryAt !== undefined) return 'incomplete';
	if (backup.restorePending) return 'restore-pending';
	return sibling ? 'normal' : 'ready';
};

export type MatrixLogoutNotice = 'check-error' | 'backup-error' | 'setup-error' | 'key-only' | 'changed';

export type MatrixLogoutReview = {
	status: InventoryStatus | MatrixDeviceFailure | 'offline';
	list?: MatrixDeviceList;
	notice?: MatrixLogoutNotice;
};

type State = Omit<MatrixLogoutReview, 'status'> & { proof?: MatrixRecoveryProof } & (
		| { status: MatrixLogoutReview['status'] | 'loading' | 'finishing' | 'verified' }
		| { status: 'save'; recoveryKey: string }
	);

type Action =
	| { type: 'refresh' | 'setup' | 'saved' | 'backup' }
	| { type: 'check'; key: string }
	| { type: 'confirm'; proof: MatrixRecoveryProof }
	| { type: 'logout'; list: MatrixDeviceList };

const online = () => navigator.onLine;

const inventory = async ({ readMatrixLogoutStatus }: MatrixClient, device: string) => {
	const list = await readMatrixLogoutStatus();
	if (matrixKeyDevice(list) !== device) throw new Error('Matrix login changed');
	const status = matrixLogoutStatus(list);
	if ((status === 'ready' || status === 'normal') && hasUnconfirmedKey(device)) return { list, status: 'unsaved' as const };
	return { list, status };
};

const useLogoutFailure = () => {
	const { t } = useTranslation();
	const toast = useToastMessageDispatch();
	const { getDevice, getToken } = useMatrixClient().login;

	return (failure: MatrixDeviceFailure | undefined, login: string | null): MatrixLogoutReview => {
		// Retirement can close the dialog before the account request rejects. Resets have their own alert.
		if (failure === 'revoked' && !getDevice() && login && login === getToken()) {
			toast({ type: 'error', message: t('Federation_Matrix_Device_revoked') });
		}
		return { status: failure ?? (online() ? 'unconfirmed' : 'offline') };
	};
};

const recheck = (previous: MatrixDeviceList, list: MatrixDeviceList, status: 'ready' | 'normal'): MatrixLogoutReview | 'exit' => {
	if (list.backupVersion !== previous.backupVersion) return { status: 'unconfirmed', list, notice: 'changed' };
	if (status === 'normal' || matrixLogoutStatus(previous) === 'ready') return 'exit';
	return { status, list };
};

// Only a clean, live inventory can skip the dialog. A refresh or a repair is not consent to exit.
export const useReviewMatrixLogout = () => {
	const client = useMatrixClient();
	const failed = useLogoutFailure();

	return async (device: string, login: string | null, active: () => boolean): Promise<MatrixLogoutReview | 'exit'> => {
		if (!online()) return { status: 'offline' };
		try {
			const first = await inventory(client, device);
			if (!online()) return { status: 'offline' };
			if (first.status !== 'normal' || !active()) return first;
			const latest = await inventory(client, device);
			if (!online()) return { status: 'offline' };
			if (latest.status !== 'normal' && latest.status !== 'ready') return latest;
			return recheck(first.list, latest.list, latest.status);
		} catch (error) {
			return failed(matrixDeviceFailure(error), login);
		}
	};
};

const decide = (
	action: Action,
	list: MatrixDeviceList,
	status: InventoryStatus,
	notice?: MatrixLogoutNotice,
	proof?: MatrixRecoveryProof,
): State | 'exit' => {
	if (status === 'identity-changed') return { status, list };
	const complete = status === 'ready' || status === 'normal';
	if (proof) {
		if (complete && proof.total === list.backupState?.total && proof.version === list.backupVersion) {
			return { status: 'verified', proof };
		}
		notice = 'changed';
	}
	// Another tab can rotate the backup or revoke the last verified sibling while the dialog is open.
	if (action.type === 'logout' && complete && !notice) return recheck(action.list, list, status);
	return { status: complete && notice ? 'unconfirmed' : status, list, notice };
};

const upload = async ({ backupMatrixKeys }: MatrixClient): Promise<MatrixLogoutNotice | undefined> => {
	try {
		await backupMatrixKeys();
	} catch (error) {
		if (matrixDeviceFailure(error)) throw error;
		return 'backup-error';
	}
};

export const useMatrixLogout = (device: string, reset: boolean, onCancel: () => void, onExit: () => void, initial?: MatrixLogoutReview) => {
	const failed = useLogoutFailure();
	const client = useMatrixClient();
	const { checkMatrixRecovery, confirmMatrixRecovery, setupMatrixRecovery } = client;
	const { getDevice, getToken } = client.login;
	const { device: current, token: login } = useMatrixLogin();
	const initialLogin = useRef(login);
	const [state, setState] = useState<State>(initial ?? { status: 'loading' });
	const request = useRef<symbol | undefined>(undefined);
	const attempted = useRef(false);

	const run = useStableCallback(async (action: Action) => {
		const id = Symbol();
		request.current = id;
		const active = () => request.current === id && device === getDevice() && initialLogin.current === getToken();
		if (!active()) return;
		if (!online()) return setState({ status: 'offline' });
		setState({ status: action.type === 'backup' ? 'finishing' : 'loading' });
		const fail = (failure: MatrixDeviceFailure | undefined) => {
			const next = failed(failure, initialLogin.current);
			if (active()) setState(next);
		};
		let notice: MatrixLogoutNotice | undefined;
		let proof: MatrixRecoveryProof | undefined;
		try {
			switch (action.type) {
				case 'setup': {
					setMatrixKeyPending(device, true);
					const recoveryKey = await setupMatrixRecovery();
					if (active()) setState({ status: 'save', recoveryKey });
					return;
				}
				case 'saved':
					confirmMatrixKey(device);
					break;
				case 'backup':
					attempted.current = true;
					notice = await upload(client);
					break;
				case 'check':
					proof = await checkMatrixRecovery(action.key);
					if (!proof) notice = 'key-only';
					break;
				case 'confirm':
					await confirmMatrixRecovery(action.proof);
					break;
			}
		} catch (error) {
			const failure = matrixDeviceFailure(error);
			if (failure) return fail(failure);
			if (action.type === 'check') notice = 'check-error';
			if (action.type === 'confirm') notice = 'changed';
			if (action.type === 'setup') notice = 'setup-error';
		}
		if (!active()) return;
		if (!online()) return setState({ status: 'offline' });
		if (action.type === 'confirm' && !notice && !hasUnconfirmedKey(device)) return onExit();
		let next: State | 'exit';
		try {
			let review = await inventory(client, device);
			if (!active()) return;
			if (!online()) return setState({ status: 'offline' });
			if (review.status === 'incomplete' && !attempted.current && !notice) {
				attempted.current = true;
				setState({ status: 'finishing' });
				notice = await upload(client);
				if (!active()) return;
				review = await inventory(client, device);
				if (!active()) return;
				if (!online()) return setState({ status: 'offline' });
			}
			next = decide(action, review.list, review.status, notice, proof);
		} catch (error) {
			return fail(matrixDeviceFailure(error));
		}
		if (next === 'exit') return onExit();
		setState(next);
	});

	useEffect(() => {
		if (current !== device || login !== initialLogin.current) {
			onCancel();
			return;
		}
		if (!initial) void run({ type: 'refresh' });
		if (initial?.status === 'incomplete') void run({ type: 'backup' });
		return () => {
			request.current = undefined;
		};
	}, [current, device, initial, login, onCancel, run]);

	const { status, list } = state;
	const direct = !reset && (status === 'ready' || status === 'normal');
	const canCheck =
		status === 'ready' ||
		(reset && status === 'normal') ||
		status === 'locked' ||
		status === 'stale' ||
		(status === 'unconfirmed' && list?.recoveryEnabled);
	const manage =
		!direct &&
		status !== 'verified' &&
		status !== 'loading' &&
		status !== 'finishing' &&
		status !== 'revoked' &&
		status !== 'identity-reset' &&
		status !== 'local-keys-missing';
	return { state, run, direct, canCheck, manage };
};
