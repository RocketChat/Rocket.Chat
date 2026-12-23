import type { IRoom } from '@rocket.chat/core-typings';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useMutation, useQuery } from '@tanstack/react-query';

import { resolveMatrixRoom } from '../../../../../lib/e2ee/matrix/MatrixClient';
import { mapRoomFromApi } from '../../../../../lib/utils/mapRoomFromApi';
import { isMatrixPeerDm, useMatrixPeerAccess } from './useMatrixPeerAccess';

export class MatrixMemberUnavailable extends Error {}

export const useVerificationDm = (room: IRoom, peer: string, memberId?: string) => {
	const access = useMatrixPeerAccess(room, peer, memberId);
	const create = useEndpoint('POST', '/v1/im.create');
	const getRoom = useEndpoint('GET', '/v1/rooms.info');

	// A cached profile is not proof of current membership. Check again before inviting anyone.
	const checkChannel = async () => {
		const source = await resolveMatrixRoom(room, 'readInfo');
		if (!source || source.userId === peer || !source.peers.includes(peer)) {
			throw new MatrixMemberUnavailable();
		}
		return source.userId;
	};

	const invitation = useMutation({
		mutationFn: async () => {
			const userId = await checkChannel();
			const { room: direct } = await create({ username: peer });
			return { rid: direct.rid, userId };
		},
		retry: false,
	});
	const rid = invitation.data?.rid ?? access?.rid;
	const direct = useQuery({
		queryKey: ['matrix-verification-dm', access?.uid, room._id, room.federation?.mrid, rid, peer, memberId],
		enabled: !!access && room.t === 'p' && !!rid && !invitation.isPending,
		queryFn: async () => {
			if (!rid || !access) throw new Error('Missing Matrix DM');
			const userId = invitation.data?.userId ?? (await checkChannel());
			const { room: result } = await getRoom({ roomId: rid });
			if (!result || result._id !== rid || result.federation?.mrid === room.federation?.mrid) throw new Error('Unexpected Matrix DM');
			const dm = mapRoomFromApi(result);
			if (!isMatrixPeerDm(dm, access.uid, peer, memberId)) throw new Error('Unexpected Matrix peer');
			return { room: dm, userId };
		},
		staleTime: Infinity,
		gcTime: 0,
		retry: false,
	});

	return {
		dm: access && (room.t === 'd' ? { room, userId: undefined } : direct.data),
		invite: access && !rid ? invitation.mutate : undefined,
		inviting: invitation.isPending,
		error: access ? (invitation.error ?? direct.error) : new Error('Cannot open Matrix DM'),
		retry: access && direct.isError ? direct.refetch : undefined,
	};
};
