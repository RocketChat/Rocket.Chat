import type { IRoom } from '@rocket.chat/core-typings';
import { inspectMatrixRoom, readMatrixDeviceStatus } from '@rocket.chat/e2ee-matrix/MatrixClient';
import type { MatrixRoomDirectory } from '@rocket.chat/e2ee-matrix/MatrixDevice';
import { MatrixDeviceRevokedError } from '@rocket.chat/e2ee-matrix/MatrixFailures';
import { watchPeerTrust } from '@rocket.chat/e2ee-matrix/MatrixPeerChanges';
import { useDebouncedCallback } from '@rocket.chat/fuselage-hooks';
import { useUserId } from '@rocket.chat/ui-contexts';
import { useMatrixDevicesRefresh } from '@rocket.chat/ui-e2ee/devices/useMatrixDevicesRefresh';
import { skipToken, useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';

export type MatrixRoomPerson = { peer: string; sessions: MatrixRoomDirectory['devices']; changed: boolean };

export const matrixPersonTrust = ({ sessions, changed }: MatrixRoomPerson) => {
	const unsigned = sessions.some((session) => session.unsigned);
	const verified = !changed && !unsigned && sessions.length > 0 && sessions.every((session) => session.verified);
	return { unsigned, verified };
};

const groupByOwner = ({ userId, devices, changed }: MatrixRoomDirectory) => {
	const owners = new Map<string, MatrixRoomPerson>();
	for (const session of devices) {
		const peer = session.userId;
		const person = owners.get(peer);
		if (person) person.sessions.push(session);
		else owners.set(peer, { peer, sessions: [session], changed: false });
	}
	// A changed identity still needs attention if its last device disappeared.
	for (const peer of changed) {
		const person = owners.get(peer);
		if (person) person.changed = true;
		else owners.set(peer, { peer, sessions: [], changed: true });
	}
	return {
		userId,
		people: Array.from(owners.values()),
		ownChanged: changed.includes(userId),
		peerChanged: changed.some((peer) => peer !== userId),
	};
};

export const useMatrixRoomStatus = (room?: IRoom) => {
	const uid = useUserId();
	const account = useQuery({
		queryKey: ['matrix-room-account', room && uid],
		queryFn: room ? readMatrixDeviceStatus : skipToken,
		staleTime: 10_000,
		retry: false,
		gcTime: 0,
	});
	const list = room && account.isSuccess && !account.isPaused ? account.data : undefined;
	const current = list?.devices.find(({ deviceId }) => deviceId === list.currentDeviceId);
	const directory = useQuery({
		queryKey: ['matrix-room-devices', uid, list?.currentDeviceId, room?._id, room?.federation?.mrid],
		queryFn: room ? () => inspectMatrixRoom(room) : skipToken,
		select: groupByOwner,
		enabled: current?.status === 'active',
		staleTime: 10_000,
		retry: false,
		gcTime: 0,
	});

	const { refetch } = directory;
	const data = directory.isSuccess ? directory.data : undefined;
	const refresh = useDebouncedCallback(() => void refetch(), 150, [refetch]);
	const active = current?.status === 'active' && !!data && data.userId === list?.userId;
	useEffect(() => {
		if (!active) return;
		const stop = watchPeerTrust(JSON.stringify([data.userId, current.deviceId]), (peer) => {
			if (!peer || data.people.some((person) => person.peer === peer)) refresh();
		});
		return () => {
			stop();
			refresh.cancel();
		};
	}, [active, current, data, refresh]);
	useMatrixDevicesRefresh(account.dataUpdatedAt, list ? 'idle' : 'paused', async () => {
		const next = await account.refetch({ cancelRefetch: false });
		if (
			current?.status === 'active' &&
			next.isSuccess &&
			next.data.currentDeviceId === current.deviceId &&
			next.data.devices.some(({ deviceId, status }) => deviceId === current.deviceId && status === 'active')
		) {
			await refetch({ cancelRefetch: false });
		}
	});

	const error = account.error ?? directory.error;
	return {
		list,
		current,
		revoked: error && error instanceof MatrixDeviceRevokedError ? error : undefined,
		checking: account.isLoading || directory.isLoading,
		directory: active && !directory.isPaused ? data : undefined,
		retry: () => (current?.status === 'active' ? directory.refetch() : account.refetch()),
	};
};
