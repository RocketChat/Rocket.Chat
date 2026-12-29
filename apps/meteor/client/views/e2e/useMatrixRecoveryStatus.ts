import { hasMatrixKeyPending, hasMatrixUse, watchMatrixRecovery, watchMatrixUse } from '@rocket.chat/e2ee-matrix/MatrixUse';
import { onMatrixWake } from '@rocket.chat/e2ee-matrix/MatrixWake';
import { useDebouncedCallback } from '@rocket.chat/fuselage-hooks';
import { useUserId } from '@rocket.chat/ui-contexts';
import { onlineManager, skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { create } from 'zustand';

import type { RecoveryStatus } from './recoveryTasks';

type Status = NonNullable<RecoveryStatus>;

// The global recovery banner can mount before the signed-in area starts Matrix.
export const useMatrixSessionUserId = create<string | undefined>(() => undefined);

const readStatus = async (device: string): Promise<Status | null> => {
	// The web-only Matrix crypto runtime must stay out of unused logins and native rooms.
	const { readMatrixDeviceStatus } = await import('@rocket.chat/e2ee-matrix/MatrixClient');
	try {
		const list = await readMatrixDeviceStatus();
		return JSON.stringify([list.userId, list.currentDeviceId]) === device ? list : null;
	} catch (error) {
		// Classifying these errors also requires the web-only Matrix client.
		const { matrixDeviceFailure } = await import('./matrixDeviceFailure');
		const failure = matrixDeviceFailure(error);
		if (failure) return failure;
		throw error;
	}
};

const pendingAccess = (list: Status | null | undefined) =>
	list && typeof list !== 'string' && list.devices.some(({ deviceId, status }) => deviceId === list.currentDeviceId && status === 'pending')
		? list
		: undefined;

const subscribeOnline = (update: () => void) => onlineManager.subscribe(update);
const isOnline = () => onlineManager.isOnline();

const useDeviceStatus = (enabled: boolean, device: string | null | undefined, room: boolean) => {
	const uid = useUserId();
	const sessionUserId = useMatrixSessionUserId();
	const store = enabled && uid && uid === sessionUserId && device ? `rc-matrix:${device}` : undefined;
	const used = useSyncExternalStore(
		useCallback((update: () => void) => (store ? watchMatrixUse(store, update) : () => undefined), [store]),
		() => store && device && hasMatrixUse(store) && (hasMatrixKeyPending(device) ? 'unconfirmed' : 'used'),
	);
	const login = used && device ? device : null;
	const online = useSyncExternalStore(subscribeOnline, isOnline);
	const client = useQueryClient();
	const { data, isError, isPaused, refetch } = useQuery({
		queryKey: ['matrix-recovery-status', uid, login],
		queryFn: login ? () => readStatus(login) : skipToken,
		gcTime: 0,
		staleTime: room ? Infinity : 0,
		retry: false,
		refetchOnReconnect: 'always',
		refetchOnWindowFocus: 'always',
		// Only a blocked room needs a fallback when its approval hint is lost.
		refetchInterval: ({ state }) => (room && pendingAccess(state.data) ? 15_000 : false),
	});
	const status = login && data ? data : undefined;
	const refresh = useCallback(() => {
		if (login) void refetch({ cancelRefetch: false });
	}, [login, refetch]);
	const wake = useDebouncedCallback(refresh, 150, [refresh]);
	const watching = login && typeof status !== 'string' && (!room || Boolean(pendingAccess(status)));

	useEffect(() => {
		if (!watching || !login || !store) return;
		const offWake = onMatrixWake(wake, refresh);
		let stopped = false;
		let queued: 'account' | 'backup' | undefined;
		// An inventory already in flight cannot acknowledge a later setup or backup completion.
		const update = (reason: 'account' | 'backup') => {
			if (queued) {
				if (reason === 'account') queued = reason;
				return;
			}
			const state = client.getQueryState<Status | null>(['matrix-recovery-status', uid, login]);
			if (state?.fetchStatus !== 'fetching') {
				if (reason === 'account' || (typeof state?.data === 'object' && state.data?.backupState?.pending)) refresh();
				return;
			}
			queued = reason;
			void refetch({ cancelRefetch: false }).then(({ data }) => {
				if (!stopped && (queued === 'account' || (typeof data === 'object' && data?.backupState?.pending))) refresh();
				queued = undefined;
			});
		};
		const offRecovery =
			!room &&
			watchMatrixRecovery(
				store,
				() => update('account'),
				() => update('backup'),
			);
		return () => {
			stopped = true;
			wake.cancel();
			offWake();
			if (offRecovery) offRecovery();
		};
	}, [watching, login, store, uid, client, wake, refresh, refetch, room]);

	return { status, offline: Boolean(login && (!online || isPaused || isError)), refresh, checking: data === undefined };
};

export const useMatrixRecoveryStatus = (enabled: boolean, device: string | null | undefined) => useDeviceStatus(enabled, device, false);

export const useMatrixRoomAccess = (enabled: boolean, device: string | null | undefined) => useDeviceStatus(enabled, device, true);
