import type { IRoom, ISubscription } from '@rocket.chat/core-typings';
import { resolveMatrixRoom } from '@rocket.chat/e2ee-matrix/MatrixClient';
import { onMatrixWake } from '@rocket.chat/e2ee-matrix/MatrixWake';
import { useCurrentModal, useUserId } from '@rocket.chat/ui-contexts';
import MatrixVerificationEvent from '@rocket.chat/ui-e2ee/verification/MatrixVerificationEvent';
import { focusManager, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { useRoomEncryption } from '../Header/icons/useRoomEncryption';

type MatrixVerificationRequestProps = {
	room: IRoom;
	subscription: ISubscription;
};

const MatrixVerificationRequest = ({ room, subscription }: MatrixVerificationRequestProps) => {
	const uid = useUserId();
	const client = useQueryClient();
	const modal = useCurrentModal();
	const encryption = useRoomEncryption(room);
	const enabled = Boolean(
		!modal &&
		uid &&
		subscription.u._id === uid &&
		subscription.rid === room._id &&
		!subscription.status &&
		!subscription.blocked &&
		!subscription.blocker &&
		!subscription.archived &&
		!room.archived &&
		room.t === 'd' &&
		(!room.uids || room.uids.length === 2) &&
		encryption === 'matrix',
	);
	const membership = useQuery({
		queryKey: ['matrix-verification-participants', uid, room._id, room.federation?.mrid],
		enabled,
		queryFn: async () => {
			const context = await resolveMatrixRoom(room, 'readInfo');
			if (context?.peers.length !== 2) return null;
			const peer = context.peers.find((id) => id !== context.userId);
			return peer ? { userId: context.userId, peer } : null;
		},
		refetchInterval: ({ state }) => (state.data ? false : 60_000),
		gcTime: 0,
		retry: false,
	});

	// An invitation can become a joined DM while the sender is still viewing it.
	const { data, refetch } = membership;
	useEffect(() => {
		if (!enabled || data) return;
		return onMatrixWake(() => {
			if (focusManager.isFocused()) void refetch({ cancelRefetch: false });
		});
	}, [enabled, data, refetch]);

	// The modal owns the same transaction while it covers the conversation.
	if (!enabled || !membership.isSuccess || membership.isPaused || !membership.data) return null;
	const { peer, userId } = membership.data;
	return (
		<MatrixVerificationEvent
			key={JSON.stringify([room._id, userId, peer])}
			room={room}
			userId={userId}
			peer={peer}
			onTrustChange={() => void client.invalidateQueries({ queryKey: ['matrix-room-devices', uid] })}
		/>
	);
};

export default MatrixVerificationRequest;
